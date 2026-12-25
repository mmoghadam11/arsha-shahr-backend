import type { AppBindings } from '../appTypes';
import { deleteStoredObject, getStoredObjectInfo } from './objectStorageService';
import {
  isAllowedContentType,
  isValidObjectKey,
  MAXIMUM_UPLOAD_SIZE_BYTES,
  type UploadKind,
} from './uploadPolicy';

// فایل آپلودشده را بررسی می‌کند؛ اگر مشکلی بود پیام خطا برمی‌گرداند، وگرنه null
// فایل نامعتبر از صندوقچه حذف می‌شود
export async function verifyUploadedObject(
  storageBindings: AppBindings,
  uploadKind: UploadKind,
  objectKey: string,
): Promise<string | null> {
  if (!isValidObjectKey(uploadKind, objectKey)) {
    return 'کلید فایل نامعتبر است.';
  }

  let storedObjectInfo;
  try {
    storedObjectInfo = await getStoredObjectInfo(storageBindings, objectKey);
  } catch (storageError) {
    // علت دقیق (کد وضعیت آروان یا خطای شبکه) هم در پیام و هم در لاگ ورکر می‌آید
    const failureReason =
      storageError instanceof Error ? storageError.message : 'خطای ناشناخته';
    console.error('Public read of uploaded object failed:', failureReason);
    return `بررسی فایل آپلودشده ممکن نشد (${failureReason}).`;
  }

  if (!storedObjectInfo) {
    return 'فایل در فضای ذخیره‌سازی پیدا نشد؛ آپلود کامل نشده است.';
  }

  // مثلاً "image/jpeg; charset=..." را به "image/jpeg" تبدیل می‌کنیم
  const baseContentType = (storedObjectInfo.contentType ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase();

  const isContentTypeValid = isAllowedContentType(uploadKind, baseContentType);
  const isSizeValid =
    storedObjectInfo.sizeBytes > 0 &&
    storedObjectInfo.sizeBytes <= MAXIMUM_UPLOAD_SIZE_BYTES[uploadKind];

  if (!isContentTypeValid || !isSizeValid) {
    await deleteStoredObject(storageBindings, objectKey).catch(() => undefined);
    return 'نوع یا حجم فایل مجاز نیست و فایل حذف شد.';
  }

  return null;
}