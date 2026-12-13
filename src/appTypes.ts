// تایپ متغیرها و بایندینگ‌هایی که Cloudflare به ورکر می‌دهد
export type AppBindings = {
  DATABASE: D1Database;

  // تنظیمات صندوقچه‌ی آروان (از بخش vars در wrangler.toml)
  STORAGE_ENDPOINT: string;
  STORAGE_REGION: string;
  STORAGE_BUCKET_NAME: string;
  STORAGE_PUBLIC_BASE_URL: string;

  // کلیدهای محرمانه (از .dev.vars یا wrangler secret)
  STORAGE_ACCESS_KEY: string;
  STORAGE_SECRET_KEY: string;

  // راز امضای JWT ادمین (محرمانه)
  JWT_SECRET: string;

  // دامنه‌ی فرانت‌اند که اجازه‌ی ارسال درخواست همراه کوکی را دارد (از vars)
  ALLOWED_ORIGIN: string;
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