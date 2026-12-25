import type { AppBindings } from '../appTypes';
import type { projectImagesTable, projectsTable } from '../database/databaseSchema';
import { buildPublicFileUrl } from '../storage/objectStorageService';

type ProjectRow = typeof projectsTable.$inferSelect;
type ProjectImageRow = typeof projectImagesTable.$inferSelect;

function buildOptionalFileUrl(
  storageBindings: AppBindings,
  objectKey: string | null,
): string | null {
  return objectKey ? buildPublicFileUrl(storageBindings, objectKey) : null;
}

// ---------- نسخه‌ی عمومی (برای بازدیدکننده‌ها) ----------

// کارت پروژه در لندینگ
export function serializeProjectSummary(
  storageBindings: AppBindings,
  projectRow: ProjectRow,
) {
  return {
    id: projectRow.id,
    slug: projectRow.slug,
    title: projectRow.title,
    summary: projectRow.summary,
    location: projectRow.location,
    status: projectRow.status,
    // مشخصات اختیاری (اگر ثبت نشده باشند null هستند)
    unitCount: projectRow.unitCount,
    areaSquareMeters: projectRow.areaSquareMeters,
    startDate: projectRow.startDate,
    endDate: projectRow.endDate,
    coverImageUrl: buildOptionalFileUrl(storageBindings, projectRow.coverImageKey),
    hasVideo: projectRow.videoKey !== null,
    hasVirtualTour: projectRow.virtualTourUrl !== null,
    createdAt: projectRow.createdAt,
  };
}

// صفحه‌ی کامل پروژه
export function serializeProjectDetail(
  storageBindings: AppBindings,
  projectRow: ProjectRow,
  imageRows: ProjectImageRow[],
) {
  return {
    ...serializeProjectSummary(storageBindings, projectRow),
    description: projectRow.description,
    videoUrl: buildOptionalFileUrl(storageBindings, projectRow.videoKey),
    virtualTourUrl: projectRow.virtualTourUrl,
    images: imageRows.map((imageRow) => ({
      id: imageRow.id,
      url: buildPublicFileUrl(storageBindings, imageRow.imageKey),
      caption: imageRow.caption,
    })),
  };
}

// ---------- نسخه‌ی ادمین (کلیدها و فیلدهای مدیریتی هم دارد) ----------

export function serializeAdminImage(
  storageBindings: AppBindings,
  imageRow: ProjectImageRow,
) {
  return {
    id: imageRow.id,
    imageKey: imageRow.imageKey,
    url: buildPublicFileUrl(storageBindings, imageRow.imageKey),
    caption: imageRow.caption,
    sortOrder: imageRow.sortOrder,
  };
}

// آیتم لیست پروژه‌ها در پنل ادمین
export function serializeAdminProjectListItem(
  storageBindings: AppBindings,
  projectRow: ProjectRow,
) {
  return {
    ...serializeProjectSummary(storageBindings, projectRow),
    isPublished: projectRow.isPublished,
    sortOrder: projectRow.sortOrder,
    updatedAt: projectRow.updatedAt,
  };
}

// صفحه‌ی ویرایش پروژه در پنل ادمین
export function serializeAdminProjectDetail(
  storageBindings: AppBindings,
  projectRow: ProjectRow,
  imageRows: ProjectImageRow[],
) {
  return {
    ...serializeAdminProjectListItem(storageBindings, projectRow),
    description: projectRow.description,
    coverImageKey: projectRow.coverImageKey,
    videoKey: projectRow.videoKey,
    videoUrl: buildOptionalFileUrl(storageBindings, projectRow.videoKey),
    virtualTourUrl: projectRow.virtualTourUrl,
    images: imageRows.map((imageRow) => serializeAdminImage(storageBindings, imageRow)),
  };
}