import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { sql } from 'drizzle-orm';
import type { AppEnvironment } from './appTypes';
import { createDatabaseClient } from './database/databaseClient';

const application = new Hono<AppEnvironment>();

// در فاز توسعه همه‌ی originها آزاد است؛ در مرحله‌ی استقرار به دامنه‌ی خودمان محدودش می‌کنیم
application.use('/api/*', cors());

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

export default application;