import type { Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import * as databaseSchema from './databaseSchema';

function buildDatabaseClient(libsqlClient: Client) {
  return drizzle({ client: libsqlClient, schema: databaseSchema });
}

export type DatabaseClient = ReturnType<typeof buildDatabaseClient>;

// برای هر اتصال libsql فقط یک‌بار شیء drizzle ساخته می‌شود
const databaseClientCache = new WeakMap<Client, DatabaseClient>();

// همان نام و شکل صدا زدن قبلی؛ ورودی حالا اتصال libsql است (به‌جای D1)
export function createDatabaseClient(libsqlClient: Client): DatabaseClient {
  const cachedClient = databaseClientCache.get(libsqlClient);
  if (cachedClient) return cachedClient;

  const newClient = buildDatabaseClient(libsqlClient);
  databaseClientCache.set(libsqlClient, newClient);
  return newClient;
}