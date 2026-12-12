// تایپ متغیرها و بایندینگ‌هایی که Cloudflare به ورکر می‌دهد
export type AppBindings = {
  DATABASE: D1Database;
};

// تایپ کل اپلیکیشن Hono (بعداً متغیرهای میدلور مثل ادمین لاگین‌شده هم اضافه می‌شود)
export type AppEnvironment = {
  Bindings: AppBindings;
};