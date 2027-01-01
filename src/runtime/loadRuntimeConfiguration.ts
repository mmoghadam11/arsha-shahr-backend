import type { AppBindings } from '../appTypes';

const MINIMUM_JWT_SECRET_LENGTH = 32;

// مقدار متغیر محیطی را پاک‌سازی می‌کند: فاصله‌ی ابتدا و انتها و گیومه‌ی دور مقدار
// (هنگام کپی از wrangler.toml گاهی گیومه هم کپی می‌شود و مقدار را خراب می‌کند)
function cleanEnvironmentValue(rawValue: string | undefined): string {
  const trimmedValue = (rawValue ?? '').trim();
  if (trimmedValue.length < 2) return trimmedValue;

  const firstCharacter = trimmedValue.charAt(0);
  const lastCharacter = trimmedValue.charAt(trimmedValue.length - 1);
  const isWrappedInQuotes =
    (firstCharacter === '"' || firstCharacter === "'") && firstCharacter === lastCharacter;

  return isWrappedInQuotes ? trimmedValue.slice(1, -1).trim() : trimmedValue;
}

function readRequiredEnvironmentVariable(variableName: string): string {
  const variableValue = cleanEnvironmentValue(process.env[variableName]);
  if (!variableValue) {
    throw new Error(`متغیر محیطی ${variableName} تنظیم نشده است.`);
  }
  return variableValue;
}

// آدرس اجباری؛ فاصله‌ی و / انتهایی حذف می‌شود و اگر آدرس معتبر نباشد با پیام روشن متوقف می‌شود
function readRequiredUrlVariable(variableName: string): string {
  const variableValue = readRequiredEnvironmentVariable(variableName).replace(/\/+$/, '');
  try {
    new URL(variableValue);
  } catch {
    throw new Error(
      `متغیر محیطی ${variableName} یک آدرس معتبر نیست (مثلاً https://example.com، بدون گیومه).`,
    );
  }
  return variableValue;
}

// چند آدرس جداشده با کاما (مثل ALLOWED_ORIGIN)؛ هر آدرس جدا پاک‌سازی می‌شود
function readRequiredOriginList(variableName: string): string {
  const originList = readRequiredEnvironmentVariable(variableName)
    .split(',')
    .map((originText) => cleanEnvironmentValue(originText).replace(/\/+$/, ''))
    .filter((originText) => originText.length > 0);

  if (originList.length === 0) {
    throw new Error(`متغیر محیطی ${variableName} هیچ آدرسی ندارد.`);
  }
  return originList.join(',');
}

function readOptionalInteger(variableName: string, defaultValue: number): number {
  const rawValue = cleanEnvironmentValue(process.env[variableName]);
  if (!rawValue) return defaultValue;

  const parsedValue = Number.parseInt(rawValue, 10);
  if (Number.isNaN(parsedValue)) {
    throw new Error(`متغیر محیطی ${variableName} باید عدد باشد.`);
  }
  return parsedValue;
}

export type RuntimeConfiguration = {
  serverPort: number;
  databaseFilePath: string;
  migrationsFolderPath: string;
  // همه‌ی تنظیمات برنامه به‌جز اتصال دیتابیس و آدرس سوکت (که بعداً پر می‌شوند)
  baseBindings: Omit<AppBindings, 'DATABASE' | 'SOCKET_REMOTE_ADDRESS'>;
};

// همه‌ی تنظیمات را از متغیرهای محیطی می‌خواند؛ اگر چیزی کم باشد با پیام روشن متوقف می‌شود
export function loadRuntimeConfiguration(): RuntimeConfiguration {
  const jwtSecret = readRequiredEnvironmentVariable('JWT_SECRET');
  if (jwtSecret.length < MINIMUM_JWT_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET باید حداقل ${MINIMUM_JWT_SECRET_LENGTH} کاراکتر باشد.`);
  }

  return {
    serverPort: readOptionalInteger('PORT', 3000),
    databaseFilePath: cleanEnvironmentValue(process.env.DATABASE_FILE_PATH) || './data/arsha.sqlite',
    migrationsFolderPath:
      cleanEnvironmentValue(process.env.MIGRATIONS_FOLDER) || './drizzle/migrations',
    baseBindings: {
      STORAGE_ENDPOINT: readRequiredUrlVariable('STORAGE_ENDPOINT'),
      STORAGE_REGION: readRequiredEnvironmentVariable('STORAGE_REGION'),
      STORAGE_BUCKET_NAME: readRequiredEnvironmentVariable('STORAGE_BUCKET_NAME'),
      STORAGE_PUBLIC_BASE_URL: readRequiredUrlVariable('STORAGE_PUBLIC_BASE_URL'),
      STORAGE_ACCESS_KEY: readRequiredEnvironmentVariable('STORAGE_ACCESS_KEY'),
      STORAGE_SECRET_KEY: readRequiredEnvironmentVariable('STORAGE_SECRET_KEY'),
      JWT_SECRET: jwtSecret,
      ALLOWED_ORIGIN: readRequiredOriginList('ALLOWED_ORIGIN'),
      TRUSTED_PROXY_HOPS: readOptionalInteger('TRUSTED_PROXY_HOPS', 1),
      IS_RUNTIME_INFO_ENABLED: cleanEnvironmentValue(process.env.ENABLE_RUNTIME_INFO) === 'true',
    },
  };
}