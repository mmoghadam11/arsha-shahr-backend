import type { Client } from '@libsql/client';

// تایپ تنظیماتی که برنامه هنگام اجرا نیاز دارد
// روی رانفلر این مقدارها از متغیرهای محیطی (process.env) خوانده می‌شوند
export type AppBindings = {
  // اتصال به دیتابیس SQLite (فایل) با libsql
  DATABASE: Client;

  // تنظیمات صندوقچه‌ی آروان
  STORAGE_ENDPOINT: string;
  STORAGE_REGION: string;
  STORAGE_BUCKET_NAME: string;
  STORAGE_PUBLIC_BASE_URL: string;
  STORAGE_ACCESS_KEY: string;
  STORAGE_SECRET_KEY: string;

  // راز امضای JWT ادمین (محرمانه)
  JWT_SECRET: string;

  // آدرس‌های فرانت‌اند که اجازه‌ی صدا زدن API را دارند (با کاما جدا می‌شوند)
  ALLOWED_ORIGIN: string;

  // تعداد پروکسی‌های مورد اعتماد بین کاربر و برنامه (برای خواندن IP واقعی از X-Forwarded-For)
  TRUSTED_PROXY_HOPS: number;
  // آدرس اتصال مستقیم؛ برای هر درخواست توسط سرور Node پر می‌شود (معمولاً آدرس پروکسی)
  SOCKET_REMOTE_ADDRESS: string;
  // اگر true باشد، مسیر /api/runtime-info (فقط برای عیب‌یابی) فعال است
  IS_RUNTIME_INFO_ENABLED: boolean;
};

// متغیرهایی که میدلور احراز هویت روی context می‌گذارد
export type AppVariables = {
  adminId: number;
  adminUsername: string;
};

// تایپ کل اپلیکیشن Hono
export type AppEnvironment = {
  Bindings: AppBindings;
  Variables: AppVariables;
};