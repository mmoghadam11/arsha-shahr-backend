export type UploadKind = 'image' | 'video';

// نوع‌های مجاز هر دسته و پسوندی که برای کلید فایل استفاده می‌شود
const CONTENT_TYPE_EXTENSIONS: Record<UploadKind, Record<string, string>> = {
  image: {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  },
  video: {
    'video/mp4': 'mp4',
    'video/webm': 'webm',
  },
};

// سقف حجم هر دسته به بایت
export const MAXIMUM_UPLOAD_SIZE_BYTES: Record<UploadKind, number> = {
  image: 10 * 1024 * 1024,
  video: 150 * 1024 * 1024,
};

// الگوی کلید معتبر؛ فقط کلیدهایی که خود سرور ساخته پذیرفته می‌شوند
const OBJECT_KEY_PATTERNS: Record<UploadKind, RegExp> = {
  image: /^uploads\/images\/[0-9a-f-]{36}\.(jpg|png|webp)$/,
  video: /^uploads\/videos\/[0-9a-f-]{36}\.(mp4|webm)$/,
};

export function isAllowedContentType(
  uploadKind: UploadKind,
  contentType: string,
): boolean {
  return Object.hasOwn(CONTENT_TYPE_EXTENSIONS[uploadKind], contentType);
}

// ساخت کلید یکتا برای یک فایل جدید
export function createObjectKey(
  uploadKind: UploadKind,
  contentType: string,
): string {
  const fileExtension = CONTENT_TYPE_EXTENSIONS[uploadKind][contentType];
  return `uploads/${uploadKind}s/${crypto.randomUUID()}.${fileExtension}`;
}

export function isValidObjectKey(
  uploadKind: UploadKind,
  objectKey: string,
): boolean {
  return OBJECT_KEY_PATTERNS[uploadKind].test(objectKey);
}