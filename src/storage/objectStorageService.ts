import { AwsClient } from 'aws4fetch';
import type { AppBindings } from '../appTypes';

// مدت اعتبار لینک آپلود تکی (۱۵ دقیقه)
export const PRESIGNED_UPLOAD_EXPIRY_SECONDS = 900;
// مدت اعتبار لینک‌های آپلود قطعه‌قطعه (۳ ساعت)؛ با اینترنت ضعیف فیلم زمان زیادی می‌برد
const MULTIPART_URL_EXPIRY_SECONDS = 3 * 60 * 60;
// اندازه‌ی هر قطعه (حداقل مجاز S3 برای قطعه‌های غیر آخر، پنج مگابایت است)
export const MULTIPART_PART_SIZE_BYTES = 5 * 1024 * 1024;

// هدرهایی که مرورگر هنگام PUT باید دقیقاً بفرستد؛ در امضای لینک هم گنجانده می‌شوند
// فایل با این هدر از همان لحظه‌ی آپلود عمومی (خواندنی برای همه) ثبت می‌شود
export const REQUIRED_UPLOAD_HEADERS: Record<string, string> = {
  'x-amz-acl': 'public-read',
};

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

// آدرس عمومی فایل برای نمایش در سایت
export function buildPublicFileUrl(
  storageBindings: AppBindings,
  objectKey: string,
): string {
  return `${storageBindings.STORAGE_PUBLIC_BASE_URL}/${objectKey}`;
}

// یک لینک امضاشده (امضا در Query) برای متد و پارامترهای دلخواه می‌سازد
async function createSignedUrl(
  storageBindings: AppBindings,
  objectKey: string,
  httpMethod: 'PUT' | 'POST' | 'DELETE',
  queryParameters: Record<string, string>,
  signedHeaders: Record<string, string>,
  expirySeconds: number,
): Promise<string> {
  const storageSigner = createStorageSigner(storageBindings);
  const signedUrl = buildObjectUrl(storageBindings, objectKey);
  for (const [parameterName, parameterValue] of Object.entries(queryParameters)) {
    signedUrl.searchParams.set(parameterName, parameterValue);
  }
  signedUrl.searchParams.set('X-Amz-Expires', String(expirySeconds));

  const signedRequest = await storageSigner.sign(
    new Request(signedUrl, { method: httpMethod, headers: signedHeaders }),
    { aws: { signQuery: true } },
  );
  return signedRequest.url;
}

// لینک امضاشده‌ی موقت برای آپلود مستقیم و تکی از مرورگر (متد PUT)
export function createPresignedUploadUrl(
  storageBindings: AppBindings,
  objectKey: string,
): Promise<string> {
  return createSignedUrl(
    storageBindings,
    objectKey,
    'PUT',
    {},
    REQUIRED_UPLOAD_HEADERS,
    PRESIGNED_UPLOAD_EXPIRY_SECONDS,
  );
}

// لینک شروع آپلود قطعه‌قطعه (POST ?uploads)؛ هدر ACL در امضای آن است
export function createMultipartStartUrl(
  storageBindings: AppBindings,
  objectKey: string,
): Promise<string> {
  return createSignedUrl(
    storageBindings,
    objectKey,
    'POST',
    { uploads: '' },
    REQUIRED_UPLOAD_HEADERS,
    MULTIPART_URL_EXPIRY_SECONDS,
  );
}

export type MultipartSignedUrls = {
  partUrls: string[];
  completeUrl: string;
  abortUrl: string;
};

// بعد از شروع آپلود (و داشتن uploadId): لینک هر قطعه، لینک اتمام و لینک لغو
export async function createMultipartSignedUrls(
  storageBindings: AppBindings,
  objectKey: string,
  uploadId: string,
  partCount: number,
): Promise<MultipartSignedUrls> {
  const partUrls = await Promise.all(
    Array.from({ length: partCount }, (unusedValue, partIndex) =>
      createSignedUrl(
        storageBindings,
        objectKey,
        'PUT',
        { partNumber: String(partIndex + 1), uploadId },
        {},
        MULTIPART_URL_EXPIRY_SECONDS,
      ),
    ),
  );

  const completeUrl = await createSignedUrl(
    storageBindings,
    objectKey,
    'POST',
    { uploadId },
    {},
    MULTIPART_URL_EXPIRY_SECONDS,
  );
  const abortUrl = await createSignedUrl(
    storageBindings,
    objectKey,
    'DELETE',
    { uploadId },
    {},
    MULTIPART_URL_EXPIRY_SECONDS,
  );

  return { partUrls, completeUrl, abortUrl };
}

export type StoredObjectInfo = {
  contentType: string | null;
  sizeBytes: number;
};

// اطلاعات یک فایل (نوع و حجم) از طریق آدرس عمومی و بدون امضا؛ اگر وجود نداشت null
// فقط یک بایت می‌خوانیم (Range) و حجم کل را از Content-Range برمی‌داریم
export async function getStoredObjectInfo(
  storageBindings: AppBindings,
  objectKey: string,
): Promise<StoredObjectInfo | null> {
  const probeResponse = await fetch(buildPublicFileUrl(storageBindings, objectKey), {
    method: 'GET',
    headers: { Range: 'bytes=0-0' },
  });

  if (probeResponse.status === 404) {
    await probeResponse.body?.cancel();
    return null;
  }

  if (!probeResponse.ok) {
    // کد خطای S3 (مثل AccessDenied) را از بدنه‌ی XML بیرون می‌کشیم
    const errorBodyText = await probeResponse.text().catch(() => '');
    const storageErrorCode = errorBodyText.match(/<Code>([^<]+)<\/Code>/)?.[1];
    const errorDetails =
      storageErrorCode ?? errorBodyText.slice(0, 120).replace(/\s+/g, ' ');
    const publicAccessHint =
      probeResponse.status === 403
        ? ' (فایل عمومی نیست یا دسترسی ورکر به صندوقچه مسدود است)'
        : '';
    throw new Error(
      `Public read failed: ${probeResponse.status} ${errorDetails}${publicAccessHint}`,
    );
  }

  // حجم کل فایل از Content-Range می‌آید، مثل "bytes 0-0/348221"
  const contentRangeHeader = probeResponse.headers.get('Content-Range');
  const totalSizeText = contentRangeHeader?.split('/')[1];
  const sizeBytes =
    totalSizeText && totalSizeText !== '*'
      ? Number(totalSizeText)
      : Number(probeResponse.headers.get('Content-Length') ?? 0);

  const contentType = probeResponse.headers.get('Content-Type');
  // بدنه‌ی یک‌بایتی را نمی‌خوانیم
  await probeResponse.body?.cancel();

  return { contentType, sizeBytes };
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