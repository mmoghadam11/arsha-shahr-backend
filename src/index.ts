import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { sql } from 'drizzle-orm';
import type { AppEnvironment } from './appTypes';
import { createDatabaseClient } from './database/databaseClient';
import adminAuthenticationRoutes from './routes/adminAuthenticationRoutes';
import adminProjectRoutes from './routes/adminProjectRoutes';
import adminUploadRoutes from './routes/adminUploadRoutes';
import publicProjectRoutes from './routes/publicProjectRoutes';

const application = new Hono<AppEnvironment>();

// CORS فقط برای آدرس‌های فرانت‌اند خودمان (لیست جداشده با کاما در ALLOWED_ORIGIN)
// چون دیگر کوکی نداریم، credentials لازم نیست و فقط هدر Authorization باید مجاز باشد
// چون مقدار از env می‌آید، میدلور را داخل هر درخواست می‌سازیم
application.use('/api/*', (context, next) => {
  const allowedOriginList = context.env.ALLOWED_ORIGIN.split(',')
    .map((allowedOrigin) => allowedOrigin.trim())
    .filter((allowedOrigin) => allowedOrigin.length > 0);

  const corsMiddleware = cors({
    // اگر origin درخواست در لیست بود همان را برمی‌گردانیم، وگرنه هدر CORS ست نمی‌شود
    origin: (requestOrigin) =>
      allowedOriginList.includes(requestOrigin) ? requestOrigin : '',
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  return corsMiddleware(context, next);
});

// مسیر ساده برای اطمینان از زنده بودن ورکر و دیتابیس
application.get('/api/health', async (context) => {
  try {
    const databaseClient = createDatabaseClient(context.env.DATABASE);
    await databaseClient.run(sql`select 1`);
    return context.json({ status: 'ok', database: 'ok' });
  } catch (error) {
    return context.json({ status: 'error', database: 'down' }, 500);
  }
});

// مسیرهای عمومی پروژه‌ها
application.route('/api/projects', publicProjectRoutes);

// مسیرهای ادمین
application.route('/api/admin/auth', adminAuthenticationRoutes);
application.route('/api/admin/projects', adminProjectRoutes);
application.route('/api/admin/uploads', adminUploadRoutes);

export default application;