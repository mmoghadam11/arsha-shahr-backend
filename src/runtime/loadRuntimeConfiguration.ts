import type { AppBindings } from '../appTypes';

const MINIMUM_JWT_SECRET_LENGTH = 32;

function readRequiredEnvironmentVariable(variableName: string): string {
  const variableValue = process.env[variableName]?.trim();
  if (!variableValue) {
    throw new Error(`متغیر محیطی ${variableName} تنظیم نشده است.`);
  }
  return variableValue;
}

function readOptionalInteger(variableName: string, defaultValue: number): number {
  const rawValue = process.env[variableName]?.trim();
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
    databaseFilePath: process.env.DATABASE_FILE_PATH?.trim() || './data/arsha.sqlite',
    migrationsFolderPath: process.env.MIGRATIONS_FOLDER?.trim() || './drizzle/migrations',
    baseBindings: {
      STORAGE_ENDPOINT: readRequiredEnvironmentVariable('STORAGE_ENDPOINT'),
      STORAGE_REGION: readRequiredEnvironmentVariable('STORAGE_REGION'),
      STORAGE_BUCKET_NAME: readRequiredEnvironmentVariable('STORAGE_BUCKET_NAME'),
      STORAGE_PUBLIC_BASE_URL: readRequiredEnvironmentVariable('STORAGE_PUBLIC_BASE_URL'),
      STORAGE_ACCESS_KEY: readRequiredEnvironmentVariable('STORAGE_ACCESS_KEY'),
      STORAGE_SECRET_KEY: readRequiredEnvironmentVariable('STORAGE_SECRET_KEY'),
      JWT_SECRET: jwtSecret,
      ALLOWED_ORIGIN: readRequiredEnvironmentVariable('ALLOWED_ORIGIN'),
      TRUSTED_PROXY_HOPS: readOptionalInteger('TRUSTED_PROXY_HOPS', 1),
      IS_RUNTIME_INFO_ENABLED: process.env.ENABLE_RUNTIME_INFO === 'true',
    },
  };
}