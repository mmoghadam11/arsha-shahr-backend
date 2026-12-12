import { AwsClient } from 'aws4fetch';
import type { AppBindings } from '../appTypes';

// مدت اعتبار لینک آپلود به ثانیه (۱۵ دقیقه)
const PRESIGNED_UPLOAD_EXPIRY_SECONDS = 900;

// کلاینت امضا را از روی تنظیمات می‌سازد
function createStorageSigner(storageBindings: AppBindings) {
  return new AwsClient({
    accessKeyId: storageBindings.STORAGE_ACCESS_KEY,
    secretAccessKey: storageBindings.STORAGE_SECRET_KEY,
    service: 's3',
    region: storageBindings.STORAGE_REGION,
  });
}

// آدرس داخلی (path-style) یک فایل در باکت
function buildObjectUrl(storageBindings: AppBindings, objectKey: string) {
  return new URL(
    `${storageBindings.STORAGE_ENDPOINT}/${storageBindings.STORAGE_BUCKET_NAME}/${objectKey}`,
  );
}

// لینک امضاشده‌ی موقت برای آپلود مستقیم از مرورگر (متد PUT)
export async function createPresignedUploadUrl(
  storageBindings: AppBindings,
  objectKey: string,
): Promise<string> {
  const storageSigner = createStorageSigner(storageBindings);
  const uploadUrl = buildObjectUrl(storageBindings, objectKey);
  uploadUrl.searchParams.set(
    'X-Amz-Expires',
    String(PRESIGNED_UPLOAD_EXPIRY_SECONDS),
  );

  const signedRequest = await storageSigner.sign(
    new Request(uploadUrl, { method: 'PUT' }),
    { aws: { signQuery: true } },
  );
  return signedRequest.url;
}

// حذف یک فایل از باکت (برای وقتی که پروژه یا عکس حذف می‌شود)
export async function deleteStoredObject(
  storageBindings: AppBindings,
  objectKey: string,
): Promise<void> {
  const storageSigner = createStorageSigner(storageBindings);
  const deleteResponse = await storageSigner.fetch(
    buildObjectUrl(storageBindings, objectKey),
    { method: 'DELETE' },
  );
  // ۲۰۴ یعنی حذف شد، ۴۰۴ یعنی از قبل وجود نداشته؛ هر دو برای ما موفق‌اند
  if (!deleteResponse.ok && deleteResponse.status !== 404) {
    throw new Error(`Failed to delete object: ${deleteResponse.status}`);
  }
}

// آدرس عمومی فایل برای نمایش در سایت
export function buildPublicFileUrl(
  storageBindings: AppBindings,
  objectKey: string,
): string {
  return `${storageBindings.STORAGE_PUBLIC_BASE_URL}/${objectKey}`;
}