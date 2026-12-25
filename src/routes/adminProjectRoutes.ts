import { Hono } from 'hono';
import { and, asc, desc, eq, max } from 'drizzle-orm';
import type { AppBindings, AppEnvironment } from '../appTypes';
import {
  createDatabaseClient,
  type DatabaseClient,
} from '../database/databaseClient';
import { projectImagesTable, projectsTable } from '../database/databaseSchema';
import { requireAdminAuthentication } from '../middleware/requireAdminAuthentication';
import {
  serializeAdminImage,
  serializeAdminProjectDetail,
  serializeAdminProjectListItem,
} from '../projects/projectSerialization';
import { deleteStoredObject } from '../storage/objectStorageService';
import { isValidObjectKey, type UploadKind } from '../storage/uploadPolicy';
import { verifyUploadedObject } from '../storage/uploadedObjectVerification';
import { validateProjectInput } from '../validation/projectInputValidation';

const MAXIMUM_CAPTION_LENGTH = 200;

const adminProjectRoutes = new Hono<AppEnvironment>();
adminProjectRoutes.use('*', requireAdminAuthentication);

// ---------- توابع کمکی ----------

function parsePositiveInteger(rawValue: string): number | null {
  const parsedNumber = Number(rawValue);
  return Number.isInteger(parsedNumber) && parsedNumber > 0 ? parsedNumber : null;
}

async function loadProjectImages(databaseClient: DatabaseClient, projectId: number) {
  return databaseClient
    .select()
    .from(projectImagesTable)
    .where(eq(projectImagesTable.projectId, projectId))
    .orderBy(asc(projectImagesTable.sortOrder), asc(projectImagesTable.id));
}

async function isSlugAlreadyUsed(
  databaseClient: DatabaseClient,
  slug: string,
  ignoredProjectId: number | null,
): Promise<boolean> {
  const conflictingProject = await databaseClient.query.projectsTable.findFirst({
    where: eq(projectsTable.slug, slug),
  });
  return (
    conflictingProject !== undefined && conflictingProject.id !== ignoredProjectId
  );
}

// فقط اگر کلید جدید باشد (با قبلی فرق کند) فایل را بررسی می‌کنیم
async function verifyChangedObjectKey(
  storageBindings: AppBindings,
  uploadKind: UploadKind,
  newObjectKey: string | null,
  previousObjectKey: string | null,
): Promise<string | null> {
  if (newObjectKey === null || newObjectKey === previousObjectKey) return null;
  return verifyUploadedObject(storageBindings, uploadKind, newObjectKey);
}

// حذف چند فایل بدون اینکه خطای یکی بقیه را متوقف کند
async function deleteStoredObjectsQuietly(
  storageBindings: AppBindings,
  objectKeys: Array<string | null>,
): Promise<void> {
  const existingObjectKeys = objectKeys.filter(
    (objectKey): objectKey is string => objectKey !== null,
  );
  await Promise.allSettled(
    existingObjectKeys.map((objectKey) => deleteStoredObject(storageBindings, objectKey)),
  );
}

// ---------- پروژه‌ها ----------

// لیست همه‌ی پروژه‌ها (منتشرشده و پیش‌نویس)
adminProjectRoutes.get('/', async (context) => {
  const databaseClient = createDatabaseClient(context.env.DATABASE);
  const projectRows = await databaseClient
    .select()
    .from(projectsTable)
    .orderBy(asc(projectsTable.sortOrder), desc(projectsTable.createdAt));

  return context.json({
    projects: projectRows.map((projectRow) =>
      serializeAdminProjectListItem(context.env, projectRow),
    ),
  });
});

// جزئیات یک پروژه برای صفحه‌ی ویرایش
adminProjectRoutes.get('/:projectId', async (context) => {
  const projectId = parsePositiveInteger(context.req.param('projectId'));
  if (projectId === null) return context.json({ message: 'شناسه نامعتبر است.' }, 400);

  const databaseClient = createDatabaseClient(context.env.DATABASE);
  const foundProject = await databaseClient.query.projectsTable.findFirst({
    where: eq(projectsTable.id, projectId),
  });
  if (!foundProject) return context.json({ message: 'پروژه پیدا نشد.' }, 404);

  const imageRows = await loadProjectImages(databaseClient, projectId);
  return context.json({
    project: serializeAdminProjectDetail(context.env, foundProject, imageRows),
  });
});

// ساخت پروژه‌ی جدید
adminProjectRoutes.post('/', async (context) => {
  const rawBody: unknown = await context.req.json().catch(() => null);
  const validationResult = validateProjectInput(rawBody);
  if (!validationResult.isValid) {
    return context.json({ message: validationResult.errorMessage }, 400);
  }
  const projectInput = validationResult.value;

  const databaseClient = createDatabaseClient(context.env.DATABASE);

  if (await isSlugAlreadyUsed(databaseClient, projectInput.slug, null)) {
    return context.json({ message: 'این آدرس (slug) قبلاً استفاده شده است.' }, 409);
  }

  const coverVerificationError = await verifyChangedObjectKey(
    context.env,
    'image',
    projectInput.coverImageKey,
    null,
  );
  if (coverVerificationError) {
    return context.json({ message: coverVerificationError }, 400);
  }

  const videoVerificationError = await verifyChangedObjectKey(
    context.env,
    'video',
    projectInput.videoKey,
    null,
  );
  if (videoVerificationError) {
    return context.json({ message: videoVerificationError }, 400);
  }

  const [createdProject] = await databaseClient
    .insert(projectsTable)
    .values(projectInput)
    .returning();

  return context.json(
    { project: serializeAdminProjectDetail(context.env, createdProject, []) },
    201,
  );
});

// ویرایش پروژه (همه‌ی فیلدها را می‌فرستیم)
adminProjectRoutes.put('/:projectId', async (context) => {
  const projectId = parsePositiveInteger(context.req.param('projectId'));
  if (projectId === null) return context.json({ message: 'شناسه نامعتبر است.' }, 400);

  const rawBody: unknown = await context.req.json().catch(() => null);
  const validationResult = validateProjectInput(rawBody);
  if (!validationResult.isValid) {
    return context.json({ message: validationResult.errorMessage }, 400);
  }
  const projectInput = validationResult.value;

  const databaseClient = createDatabaseClient(context.env.DATABASE);
  const existingProject = await databaseClient.query.projectsTable.findFirst({
    where: eq(projectsTable.id, projectId),
  });
  if (!existingProject) return context.json({ message: 'پروژه پیدا نشد.' }, 404);

  if (await isSlugAlreadyUsed(databaseClient, projectInput.slug, projectId)) {
    return context.json({ message: 'این آدرس (slug) قبلاً استفاده شده است.' }, 409);
  }

  const coverVerificationError = await verifyChangedObjectKey(
    context.env,
    'image',
    projectInput.coverImageKey,
    existingProject.coverImageKey,
  );
  if (coverVerificationError) {
    return context.json({ message: coverVerificationError }, 400);
  }

  const videoVerificationError = await verifyChangedObjectKey(
    context.env,
    'video',
    projectInput.videoKey,
    existingProject.videoKey,
  );
  if (videoVerificationError) {
    return context.json({ message: videoVerificationError }, 400);
  }

  const [updatedProject] = await databaseClient
    .update(projectsTable)
    .set({ ...projectInput, updatedAt: new Date() })
    .where(eq(projectsTable.id, projectId))
    .returning();

  // فایل‌هایی که جایگزین یا حذف شده‌اند از صندوقچه پاک می‌شوند
  await deleteStoredObjectsQuietly(context.env, [
    existingProject.coverImageKey !== projectInput.coverImageKey
      ? existingProject.coverImageKey
      : null,
    existingProject.videoKey !== projectInput.videoKey
      ? existingProject.videoKey
      : null,
  ]);

  const imageRows = await loadProjectImages(databaseClient, projectId);
  return context.json({
    project: serializeAdminProjectDetail(context.env, updatedProject, imageRows),
  });
});

// حذف پروژه به‌همراه همه‌ی فایل‌هایش
adminProjectRoutes.delete('/:projectId', async (context) => {
  const projectId = parsePositiveInteger(context.req.param('projectId'));
  if (projectId === null) return context.json({ message: 'شناسه نامعتبر است.' }, 400);

  const databaseClient = createDatabaseClient(context.env.DATABASE);
  const existingProject = await databaseClient.query.projectsTable.findFirst({
    where: eq(projectsTable.id, projectId),
  });
  if (!existingProject) return context.json({ message: 'پروژه پیدا نشد.' }, 404);

  // قبل از حذف ردیف‌ها، کلید فایل‌ها را نگه می‌داریم (ردیف تصاویر با cascade پاک می‌شود)
  const imageRows = await loadProjectImages(databaseClient, projectId);

  await databaseClient.delete(projectsTable).where(eq(projectsTable.id, projectId));

  await deleteStoredObjectsQuietly(context.env, [
    existingProject.coverImageKey,
    existingProject.videoKey,
    ...imageRows.map((imageRow) => imageRow.imageKey),
  ]);

  return context.json({ message: 'پروژه حذف شد.' });
});

// ---------- گالری تصاویر ----------

// ثبت یک تصویر آپلودشده در گالری؛ بدنه: { imageKey, caption? }
adminProjectRoutes.post('/:projectId/images', async (context) => {
  const projectId = parsePositiveInteger(context.req.param('projectId'));
  if (projectId === null) return context.json({ message: 'شناسه نامعتبر است.' }, 400);

  const rawBody: unknown = await context.req.json().catch(() => null);
  const requestBody = (
    typeof rawBody === 'object' && rawBody !== null ? rawBody : {}
  ) as Record<string, unknown>;

  const imageKey = requestBody.imageKey;
  if (typeof imageKey !== 'string' || !isValidObjectKey('image', imageKey)) {
    return context.json({ message: 'کلید تصویر نامعتبر است.' }, 400);
  }

  const captionText =
    typeof requestBody.caption === 'string' ? requestBody.caption.trim() : '';
  if (captionText.length > MAXIMUM_CAPTION_LENGTH) {
    return context.json({ message: 'توضیح تصویر خیلی بلند است.' }, 400);
  }

  const databaseClient = createDatabaseClient(context.env.DATABASE);
  const existingProject = await databaseClient.query.projectsTable.findFirst({
    where: eq(projectsTable.id, projectId),
  });
  if (!existingProject) return context.json({ message: 'پروژه پیدا نشد.' }, 404);

  const verificationError = await verifyUploadedObject(context.env, 'image', imageKey);
  if (verificationError) return context.json({ message: verificationError }, 400);

  // تصویر جدید در انتهای گالری قرار می‌گیرد
  const [sortOrderResult] = await databaseClient
    .select({ highestSortOrder: max(projectImagesTable.sortOrder) })
    .from(projectImagesTable)
    .where(eq(projectImagesTable.projectId, projectId));
  const nextSortOrder = (sortOrderResult?.highestSortOrder ?? -1) + 1;

  const [createdImage] = await databaseClient
    .insert(projectImagesTable)
    .values({
      projectId,
      imageKey,
      caption: captionText.length > 0 ? captionText : null,
      sortOrder: nextSortOrder,
    })
    .returning();

  return context.json({ image: serializeAdminImage(context.env, createdImage) }, 201);
});

// ویرایش توضیح یا ترتیب یک تصویر؛ بدنه: { caption?, sortOrder? }
adminProjectRoutes.patch('/:projectId/images/:imageId', async (context) => {
  const projectId = parsePositiveInteger(context.req.param('projectId'));
  const imageId = parsePositiveInteger(context.req.param('imageId'));
  if (projectId === null || imageId === null) {
    return context.json({ message: 'شناسه نامعتبر است.' }, 400);
  }

  const rawBody: unknown = await context.req.json().catch(() => null);
  const requestBody = (
    typeof rawBody === 'object' && rawBody !== null ? rawBody : {}
  ) as Record<string, unknown>;

  const fieldsToUpdate: { caption?: string | null; sortOrder?: number } = {};

  if ('caption' in requestBody) {
    const captionText =
      typeof requestBody.caption === 'string' ? requestBody.caption.trim() : '';
    if (captionText.length > MAXIMUM_CAPTION_LENGTH) {
      return context.json({ message: 'توضیح تصویر خیلی بلند است.' }, 400);
    }
    fieldsToUpdate.caption = captionText.length > 0 ? captionText : null;
  }

  if ('sortOrder' in requestBody) {
    const requestedSortOrder = requestBody.sortOrder;
    if (
      typeof requestedSortOrder !== 'number' ||
      !Number.isInteger(requestedSortOrder) ||
      Math.abs(requestedSortOrder) > 100000
    ) {
      return context.json({ message: 'ترتیب باید یک عدد صحیح باشد.' }, 400);
    }
    fieldsToUpdate.sortOrder = requestedSortOrder;
  }

  if (Object.keys(fieldsToUpdate).length === 0) {
    return context.json({ message: 'چیزی برای ویرایش ارسال نشده است.' }, 400);
  }

  const databaseClient = createDatabaseClient(context.env.DATABASE);
  const [updatedImage] = await databaseClient
    .update(projectImagesTable)
    .set(fieldsToUpdate)
    .where(
      and(
        eq(projectImagesTable.id, imageId),
        eq(projectImagesTable.projectId, projectId),
      ),
    )
    .returning();

  if (!updatedImage) return context.json({ message: 'تصویر پیدا نشد.' }, 404);
  return context.json({ image: serializeAdminImage(context.env, updatedImage) });
});

// حذف یک تصویر از گالری (ردیف و فایل)
adminProjectRoutes.delete('/:projectId/images/:imageId', async (context) => {
  const projectId = parsePositiveInteger(context.req.param('projectId'));
  const imageId = parsePositiveInteger(context.req.param('imageId'));
  if (projectId === null || imageId === null) {
    return context.json({ message: 'شناسه نامعتبر است.' }, 400);
  }

  const databaseClient = createDatabaseClient(context.env.DATABASE);
  const [deletedImage] = await databaseClient
    .delete(projectImagesTable)
    .where(
      and(
        eq(projectImagesTable.id, imageId),
        eq(projectImagesTable.projectId, projectId),
      ),
    )
    .returning();

  if (!deletedImage) return context.json({ message: 'تصویر پیدا نشد.' }, 404);

  await deleteStoredObjectsQuietly(context.env, [deletedImage.imageKey]);
  return context.json({ message: 'تصویر حذف شد.' });
});

export default adminProjectRoutes;