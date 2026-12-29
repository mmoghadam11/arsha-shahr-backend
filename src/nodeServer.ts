import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { serve } from '@hono/node-server';
import { createClient } from '@libsql/client';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { Hono } from 'hono';
import type { AppBindings, AppEnvironment } from './appTypes';
import { createDatabaseClient } from './database/databaseClient';
import application from './index';
import { loadRuntimeConfiguration } from './runtime/loadRuntimeConfiguration';
import { seedInitialAdminIfNeeded } from './runtime/seedInitialAdmin';
import { readClientIpAddress } from './security/clientIpAddress';

const BYTES_PER_MEGABYTE = 1024 * 1024;
const FORCED_SHUTDOWN_TIMEOUT_MILLISECONDS = 10000;

async function startServer() {
  const runtimeConfiguration = loadRuntimeConfiguration();

  // ---------- دیتابیس ----------
  const absoluteDatabasePath = resolve(runtimeConfiguration.databaseFilePath);
  mkdirSync(dirname(absoluteDatabasePath), { recursive: true });

  // اگر بعد از هر ری‌استارت پیام «جدید» را می‌بینی، دیسک پایدار نیست و داده‌ها پاک می‌شوند
  if (existsSync(absoluteDatabasePath)) {
    const databaseFileSize = statSync(absoluteDatabasePath).size;
    console.log(`[database] فایل قبلی باز شد: ${absoluteDatabasePath} (${databaseFileSize} بایت)`);
  } else {
    console.log(`[database] فایل جدید و خالی ساخته می‌شود: ${absoluteDatabasePath}`);
  }

  const libsqlClient = createClient({ url: `file:${absoluteDatabasePath}` });
  const databaseClient = createDatabaseClient(libsqlClient);

  await libsqlClient.execute('PRAGMA busy_timeout = 5000');
  await migrate(databaseClient, {
    migrationsFolder: resolve(runtimeConfiguration.migrationsFolderPath),
  });
  console.log('[database] مایگریشن‌ها اعمال شدند.');

  // حذف زنجیره‌ای (cascade) فقط وقتی کار می‌کند که کلید خارجی روشن باشد
  await libsqlClient.execute('PRAGMA foreign_keys = ON');
  const foreignKeysResult = await libsqlClient.execute('PRAGMA foreign_keys');
  if (Number(foreignKeysResult.rows[0]?.foreign_keys) !== 1) {
    console.warn('[database] هشدار: کلید خارجی (foreign keys) روشن نشد؛ حذف زنجیره‌ای کار نمی‌کند.');
  }

  await seedInitialAdminIfNeeded(databaseClient);

  // ---------- برنامه ----------
  const baseBindings: Omit<AppBindings, 'SOCKET_REMOTE_ADDRESS'> = {
    ...runtimeConfiguration.baseBindings,
    DATABASE: libsqlClient,
  };

  const nodeApplication = new Hono<AppEnvironment>();

  // مسیر عیب‌یابی: فقط با ENABLE_RUNTIME_INFO=true فعال است؛ بعد از تنظیم، خاموشش کن
  nodeApplication.get('/api/runtime-info', (context) => {
    if (!context.env.IS_RUNTIME_INFO_ENABLED) {
      return context.json({ message: 'پیدا نشد.' }, 404);
    }
    return context.json({
      runtime: 'node',
      nodeVersion: process.version,
      forwardedFor: context.req.header('X-Forwarded-For') ?? null,
      socketAddress: context.env.SOCKET_REMOTE_ADDRESS,
      resolvedClientAddress: readClientIpAddress(
        context.req.raw.headers,
        context.env.TRUSTED_PROXY_HOPS,
        context.env.SOCKET_REMOTE_ADDRESS,
      ),
      memoryUsedMegabytes: Math.round(process.memoryUsage().rss / BYTES_PER_MEGABYTE),
    });
  });

  nodeApplication.onError((requestError, context) => {
    console.error('[error]', context.req.method, context.req.path, requestError);
    return context.json({ message: 'خطای داخلی سرور.' }, 500);
  });

  nodeApplication.route('/', application);

  const httpServer = serve(
    {
      fetch: (request, serverEnvironment) =>
        nodeApplication.fetch(request, {
          ...baseBindings,
          SOCKET_REMOTE_ADDRESS: serverEnvironment.incoming.socket?.remoteAddress ?? '',
        }),
      port: runtimeConfiguration.serverPort,
      hostname: '0.0.0.0',
    },
    (serverInfo) => {
      console.log(
        `[server] روی پورت ${serverInfo.port} آماده است (حافظه‌ی فعلی ${Math.round(process.memoryUsage().rss / BYTES_PER_MEGABYTE)} مگابایت)`,
      );
    },
  );

  // ---------- خاموش شدن تمیز (پلتفرم هنگام دپلوی SIGTERM می‌فرستد) ----------
  function shutDownGracefully(signalName: string) {
    console.log(`[server] ${signalName} دریافت شد؛ در حال خاموش شدن…`);
    httpServer.close(() => {
      libsqlClient.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), FORCED_SHUTDOWN_TIMEOUT_MILLISECONDS).unref();
  }
  process.on('SIGTERM', () => shutDownGracefully('SIGTERM'));
  process.on('SIGINT', () => shutDownGracefully('SIGINT'));
}

startServer().catch((startupError) => {
  console.error('[server] راه‌اندازی ناموفق بود:', startupError);
  process.exit(1);
});