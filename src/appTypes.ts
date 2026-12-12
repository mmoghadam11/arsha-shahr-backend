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
};

// تایپ کل اپلیکیشن Hono (بعداً متغیرهای میدلور مثل ادمین لاگین‌شده هم اضافه می‌شود)
export type AppEnvironment = {
  Bindings: AppBindings;
};