import { Hono } from 'hono';
import type { AppEnvironment } from '../appTypes';
import { requireAdminAuthentication } from '../middleware/requireAdminAuthentication';
import {
  buildPublicFileUrl,
  createMultipartSignedUrls,
  createMultipartStartUrl,
  createPresignedUploadUrl,
  MULTIPART_PART_SIZE_BYTES,
  PRESIGNED_UPLOAD_EXPIRY_SECONDS,
  REQUIRED_UPLOAD_HEADERS,
} from '../storage/objectStorageService';
import {
  createObjectKey,
  isAllowedContentType,
  isValidObjectKey,
  MAXIMUM_UPLOAD_SIZE_BYTES,
  type UploadKind,
} from '../storage/uploadPolicy';
import { verifyUploadedObject } from '../storage/uploadedObjectVerification';

const adminUploadRoutes = new Hono<AppEnvironment>();
adminUploadRoutes.use('*', requireAdminAuthentication);

// بدنه‌ی درخواست را به یک آبجکت امن تبدیل می‌کند (هر چیزی که کلاینت بفرستد)
function toSafeRecord(rawBody: unknown): Record<string, unknown> {
  return (typeof rawBody === 'object' && rawBody !== null ? rawBody : {}) as Record<
    string,
    unknown
  >;
}

function readUploadKind(rawKind: unknown): UploadKind | null {
  return rawKind === 'image' || rawKind === 'video' ? rawKind : null;
}

// درخواست لینک آپلود تکی؛ بدنه: { kind: 'image' | 'video', contentType: 'image/jpeg' }
adminUploadRoutes.post('/presign', async (context) => {
  const rawBody: unknown = await context.req.json().catch(() => null);
  const requestBody = toSafeRecord(rawBody);

  const uploadKind = readUploadKind(requestBody.kind);
  const contentType =
    typeof requestBody.contentType === 'string'
      ? requestBody.contentType.trim().toLowerCase()
      : '';

  if (!uploadKind || !isAllowedContentType(uploadKind, contentType)) {
    return context.json({ message: 'نوع فایل مجاز نیست.' }, 400);
  }

  const objectKey = createObjectKey(uploadKind, contentType);
  const uploadUrl = await createPresignedUploadUrl(context.env, objectKey);

  return context.json({
    uploadUrl,
    objectKey,
    publicUrl: buildPublicFileUrl(context.env, objectKey),
    // مرورگر باید هنگام PUT دقیقاً همین Content-Type و هدرهای requiredHeaders را بفرستد
    requiredContentType: contentType,
    requiredHeaders: REQUIRED_UPLOAD_HEADERS,
    maximumSizeBytes: MAXIMUM_UPLOAD_SIZE_BYTES[uploadKind],
    expiresInSeconds: PRESIGNED_UPLOAD_EXPIRY_SECONDS,
  });
});

// شروع آپلود قطعه‌قطعه؛ بدنه: { kind, contentType }
// مرورگر خودش به initiateUrl یک POST می‌زند و uploadId را از پاسخ آروان می‌گیرد
adminUploadRoutes.post('/multipart/start', async (context) => {
  const rawBody: unknown = await context.req.json().catch(() => null);
  const requestBody = toSafeRecord(rawBody);

  const uploadKind = readUploadKind(requestBody.kind);
  const contentType =
    typeof requestBody.contentType === 'string'
      ? requestBody.contentType.trim().toLowerCase()
      : '';

  if (!uploadKind || !isAllowedContentType(uploadKind, contentType)) {
    return context.json({ message: 'نوع فایل مجاز نیست.' }, 400);
  }

  const objectKey = createObjectKey(uploadKind, contentType);
  const initiateUrl = await createMultipartStartUrl(context.env, objectKey);

  return context.json({
    objectKey,
    initiateUrl,
    requiredContentType: contentType,
    requiredHeaders: REQUIRED_UPLOAD_HEADERS,
    partSizeBytes: MULTIPART_PART_SIZE_BYTES,
  });
});

// لینک‌های امضاشده‌ی قطعه‌ها، اتمام و لغو؛ بدنه: { kind, objectKey, uploadId, partCount }
adminUploadRoutes.post('/multipart/sign', async (context) => {
  const rawBody: unknown = await context.req.json().catch(() => null);
  const requestBody = toSafeRecord(rawBody);

  const uploadKind = readUploadKind(requestBody.kind);
  const objectKey =
    typeof requestBody.objectKey === 'string' ? requestBody.objectKey : '';
  const uploadId =
    typeof requestBody.uploadId === 'string' ? requestBody.uploadId : '';
  const partCount = requestBody.partCount;

  if (!uploadKind || !isValidObjectKey(uploadKind, objectKey)) {
    return context.json({ message: 'کلید فایل نامعتبر است.' }, 400);
  }
  if (uploadId.length === 0 || uploadId.length > 1024) {
    return context.json({ message: 'شناسه‌ی آپلود نامعتبر است.' }, 400);
  }

  // بیشترین تعداد قطعه‌ی ممکن برای سقف حجم این نوع فایل (به‌علاوه‌ی یک قطعه‌ی اطمینان)
  const maximumPartCount =
    Math.ceil(MAXIMUM_UPLOAD_SIZE_BYTES[uploadKind] / MULTIPART_PART_SIZE_BYTES) + 1;
  if (
    typeof partCount !== 'number' ||
    !Number.isInteger(partCount) ||
    partCount < 1 ||
    partCount > maximumPartCount
  ) {
    return context.json({ message: 'تعداد قطعه‌ها نامعتبر است.' }, 400);
  }

  const signedUrls = await createMultipartSignedUrls(
    context.env,
    objectKey,
    uploadId,
    partCount,
  );
  return context.json(signedUrls);
});

// بعد از اتمام آپلود صدا زده می‌شود؛ نوع، حجم و عمومی بودن فایل را بررسی می‌کند
// بدنه: { kind: 'image' | 'video', objectKey: 'uploads/images/....jpg' }
adminUploadRoutes.post('/finalize', async (context) => {
  const rawBody: unknown = await context.req.json().catch(() => null);
  const requestBody = toSafeRecord(rawBody);

  const uploadKind = readUploadKind(requestBody.kind);
  const objectKey =
    typeof requestBody.objectKey === 'string' ? requestBody.objectKey : '';

  if (!uploadKind || objectKey.length === 0) {
    return context.json({ message: 'اطلاعات فایل ناقص است.' }, 400);
  }

  const verificationError = await verifyUploadedObject(
    context.env,
    uploadKind,
    objectKey,
  );
  if (verificationError) {
    return context.json({ message: verificationError }, 400);
  }

  return context.json({
    objectKey,
    publicUrl: buildPublicFileUrl(context.env, objectKey),
  });
});

export default adminUploadRoutes;