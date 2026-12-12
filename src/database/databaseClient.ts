import { drizzle } from 'drizzle-orm/d1';
import * as databaseSchema from './databaseSchema';

// کلاینت Drizzle را از بایندینگ D1 می‌سازد
// برای انتقال به رانفلر فقط همین فایل عوض می‌شود
export function createDatabaseClient(d1Database: D1Database) {
  return drizzle(d1Database, { schema: databaseSchema });
}

export type DatabaseClient = ReturnType<typeof createDatabaseClient>;