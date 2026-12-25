import { isValidObjectKey, type UploadKind } from '../storage/uploadPolicy';

export const PROJECT_STATUS_VALUES = [
  'planned',
  'in_progress',
  'completed',
] as const;
export type ProjectStatus = (typeof PROJECT_STATUS_VALUES)[number];

export type ProjectInput = {
  slug: string;
  title: string;
  summary: string;
  description: string;
  location: string | null;
  status: ProjectStatus;
  isPublished: boolean;
  sortOrder: number;
  // مشخصات اختیاری
  unitCount: number | null;
  areaSquareMeters: number | null;
  startDate: string | null;
  endDate: string | null;
  virtualTourUrl: string | null;
  coverImageKey: string | null;
  videoKey: string | null;
};

export type ProjectInputValidationResult =
  | { isValid: true; value: ProjectInput }
  | { isValid: false; errorMessage: string };

// حروف کوچک انگلیسی، عدد و خط تیره؛ مثل borj-afagh
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const MAXIMUM_UNIT_COUNT = 100000;
const MAXIMUM_AREA_SQUARE_METERS = 100000000;
// بازه‌ی منطقی سال برای تاریخ پروژه (میلادی)
const MINIMUM_PROJECT_YEAR = 1900;
const MAXIMUM_PROJECT_YEAR = 2200;

// تور مجازی داخل iframe نمایش داده می‌شود؛ فقط از این میزبان‌ها پذیرفته می‌شود
// (پسوند نام دامنه). اگر تورها را روی دامنه‌ی دیگری گذاشتی، اینجا اضافه کن
const ALLOWED_VIRTUAL_TOUR_HOST_SUFFIXES = ['.arvanstorage.ir'];
const MAXIMUM_VIRTUAL_TOUR_URL_LENGTH = 500;

function invalidResult(errorMessage: string): ProjectInputValidationResult {
  return { isValid: false, errorMessage };
}

// متن اجباری با سقف طول؛ اگر خالی یا بلند بود null
function readRequiredText(rawValue: unknown, maximumLength: number): string | null {
  if (typeof rawValue !== 'string') return null;
  const trimmedText = rawValue.trim();
  if (trimmedText.length === 0 || trimmedText.length > maximumLength) return null;
  return trimmedText;
}

// کلید فایل اختیاری؛ خالی یعنی «فایلی ندارد»
function readOptionalObjectKey(
  rawValue: unknown,
  uploadKind: UploadKind,
): { isValid: boolean; objectKey: string | null } {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { isValid: true, objectKey: null };
  }
  if (typeof rawValue !== 'string' || !isValidObjectKey(uploadKind, rawValue)) {
    return { isValid: false, objectKey: null };
  }
  return { isValid: true, objectKey: rawValue };
}

// عدد صحیح مثبت اختیاری؛ خالی یعنی «مشخص نشده»
function readOptionalPositiveInteger(
  rawValue: unknown,
  maximumValue: number,
): { isValid: boolean; value: number | null } {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { isValid: true, value: null };
  }
  if (
    typeof rawValue !== 'number' ||
    !Number.isInteger(rawValue) ||
    rawValue < 1 ||
    rawValue > maximumValue
  ) {
    return { isValid: false, value: null };
  }
  return { isValid: true, value: rawValue };
}

// آیا متن YYYY-MM-DD یک تاریخ واقعی تقویم است؟ (مثلاً 2026-02-30 نامعتبر است)
function isRealIsoDate(dateText: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return false;

  const [yearText, monthText, dayText] = dateText.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (year < MINIMUM_PROJECT_YEAR || year > MAXIMUM_PROJECT_YEAR) return false;

  const parsedDate = new Date(Date.UTC(year, month - 1, day));
  return (
    parsedDate.getUTCFullYear() === year &&
    parsedDate.getUTCMonth() === month - 1 &&
    parsedDate.getUTCDate() === day
  );
}

// تاریخ اختیاری؛ خالی یعنی «مشخص نشده»
function readOptionalIsoDate(rawValue: unknown): { isValid: boolean; dateText: string | null } {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { isValid: true, dateText: null };
  }
  if (typeof rawValue !== 'string' || !isRealIsoDate(rawValue)) {
    return { isValid: false, dateText: null };
  }
  return { isValid: true, dateText: rawValue };
}

type OptionalVirtualTourUrlResult =
  | { isValid: true; tourUrl: string | null }
  | { isValid: false; errorMessage: string };

// آدرس تور مجازی اختیاری؛ فقط https، میزبان مجاز و فایل .htm یا .html
function readOptionalVirtualTourUrl(rawValue: unknown): OptionalVirtualTourUrlResult {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { isValid: true, tourUrl: null };
  }
  if (typeof rawValue !== 'string') {
    return { isValid: false, errorMessage: 'آدرس تور مجازی نامعتبر است.' };
  }

  const trimmedUrlText = rawValue.trim();
  if (trimmedUrlText.length === 0) return { isValid: true, tourUrl: null };
  if (trimmedUrlText.length > MAXIMUM_VIRTUAL_TOUR_URL_LENGTH) {
    return { isValid: false, errorMessage: 'آدرس تور مجازی خیلی بلند است.' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmedUrlText);
  } catch {
    return { isValid: false, errorMessage: 'آدرس تور مجازی یک لینک معتبر نیست.' };
  }

  if (parsedUrl.protocol !== 'https:') {
    return { isValid: false, errorMessage: 'آدرس تور مجازی باید با https شروع شود.' };
  }
  if (parsedUrl.username !== '' || parsedUrl.password !== '' || parsedUrl.port !== '') {
    return { isValid: false, errorMessage: 'آدرس تور مجازی نباید نام کاربری یا پورت داشته باشد.' };
  }

  const hostName = parsedUrl.hostname.toLowerCase();
  const isHostAllowed = ALLOWED_VIRTUAL_TOUR_HOST_SUFFIXES.some((hostSuffix) =>
    hostName.endsWith(hostSuffix),
  );
  if (!isHostAllowed) {
    return {
      isValid: false,
      errorMessage: 'آدرس تور مجازی باید روی صندوقچه‌ی آروان (دامنه‌ی مجاز) باشد.',
    };
  }

  if (!/\.html?$/i.test(parsedUrl.pathname)) {
    return {
      isValid: false,
      errorMessage: 'آدرس تور مجازی باید به فایل index.htm یا index.html ختم شود.',
    };
  }

  return { isValid: true, tourUrl: parsedUrl.toString() };
}

export function validateProjectInput(rawBody: unknown): ProjectInputValidationResult {
  if (typeof rawBody !== 'object' || rawBody === null) {
    return invalidResult('بدنه‌ی درخواست نامعتبر است.');
  }
  const body = rawBody as Record<string, unknown>;

  const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
  if (slug.length < 3 || slug.length > 80 || !SLUG_PATTERN.test(slug)) {
    return invalidResult(
      'آدرس (slug) باید ۳ تا ۸۰ کاراکتر و فقط حروف انگلیسی کوچک، عدد و خط تیره باشد.',
    );
  }

  const title = readRequiredText(body.title, 120);
  if (!title) return invalidResult('عنوان پروژه الزامی است (حداکثر ۱۲۰ کاراکتر).');

  const summary = readRequiredText(body.summary, 300);
  if (!summary) return invalidResult('توضیح کوتاه الزامی است (حداکثر ۳۰۰ کاراکتر).');

  const description = readRequiredText(body.description, 10000);
  if (!description) return invalidResult('توضیحات کامل الزامی است.');

  const locationText = typeof body.location === 'string' ? body.location.trim() : '';
  if (locationText.length > 120) {
    return invalidResult('محل پروژه حداکثر ۱۲۰ کاراکتر باشد.');
  }

  const status = PROJECT_STATUS_VALUES.find(
    (allowedStatus) => allowedStatus === body.status,
  );
  if (!status) return invalidResult('وضعیت پروژه نامعتبر است.');

  const isPublished = typeof body.isPublished === 'boolean' ? body.isPublished : true;

  const sortOrder = body.sortOrder === undefined ? 0 : body.sortOrder;
  if (
    typeof sortOrder !== 'number' ||
    !Number.isInteger(sortOrder) ||
    Math.abs(sortOrder) > 100000
  ) {
    return invalidResult('ترتیب نمایش باید یک عدد صحیح باشد.');
  }

  const unitCountResult = readOptionalPositiveInteger(body.unitCount, MAXIMUM_UNIT_COUNT);
  if (!unitCountResult.isValid) {
    return invalidResult('تعداد واحد باید یک عدد صحیح مثبت باشد.');
  }

  const areaResult = readOptionalPositiveInteger(
    body.areaSquareMeters,
    MAXIMUM_AREA_SQUARE_METERS,
  );
  if (!areaResult.isValid) {
    return invalidResult('مساحت باید یک عدد صحیح مثبت (متر مربع) باشد.');
  }

  const startDateResult = readOptionalIsoDate(body.startDate);
  if (!startDateResult.isValid) {
    return invalidResult('تاریخ شروع نامعتبر است (فرمت درست: YYYY-MM-DD).');
  }

  const endDateResult = readOptionalIsoDate(body.endDate);
  if (!endDateResult.isValid) {
    return invalidResult('تاریخ پایان نامعتبر است (فرمت درست: YYYY-MM-DD).');
  }

  // متن ISO را می‌شود مستقیم با < مقایسه کرد
  if (
    startDateResult.dateText !== null &&
    endDateResult.dateText !== null &&
    endDateResult.dateText < startDateResult.dateText
  ) {
    return invalidResult('تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.');
  }

  const virtualTourResult = readOptionalVirtualTourUrl(body.virtualTourUrl);
  if (!virtualTourResult.isValid) {
    return invalidResult(virtualTourResult.errorMessage);
  }

  const coverImageResult = readOptionalObjectKey(body.coverImageKey, 'image');
  if (!coverImageResult.isValid) return invalidResult('کلید تصویر شاخص نامعتبر است.');

  const videoResult = readOptionalObjectKey(body.videoKey, 'video');
  if (!videoResult.isValid) return invalidResult('کلید فیلم نامعتبر است.');

  return {
    isValid: true,
    value: {
      slug,
      title,
      summary,
      description,
      location: locationText.length > 0 ? locationText : null,
      status,
      isPublished,
      sortOrder,
      unitCount: unitCountResult.value,
      areaSquareMeters: areaResult.value,
      startDate: startDateResult.dateText,
      endDate: endDateResult.dateText,
      virtualTourUrl: virtualTourResult.tourUrl,
      coverImageKey: coverImageResult.objectKey,
      videoKey: videoResult.objectKey,
    },
  };
}