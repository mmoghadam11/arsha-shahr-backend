import { eq } from 'drizzle-orm';
import type { DatabaseClient } from '../database/databaseClient';
import { loginAttemptsTable } from '../database/databaseSchema';

// بعد از این تعداد تلاش ناموفق در بازه‌ی زمانی، کلاینت قفل می‌شود
const MAXIMUM_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MILLISECONDS = 15 * 60 * 1000;
const LOCK_DURATION_MILLISECONDS = 15 * 60 * 1000;

// اگر کلاینت قفل باشد تعداد ثانیه‌ی باقی‌مانده را برمی‌گرداند، وگرنه صفر
export async function getRemainingLockSeconds(
  databaseClient: DatabaseClient,
  clientHash: string,
): Promise<number> {
  const attemptRecord = await databaseClient.query.loginAttemptsTable.findFirst({
    where: eq(loginAttemptsTable.clientHash, clientHash),
  });

  if (!attemptRecord?.lockedUntil) return 0;

  const remainingMilliseconds = attemptRecord.lockedUntil.getTime() - Date.now();
  return remainingMilliseconds > 0 ? Math.ceil(remainingMilliseconds / 1000) : 0;
}

// یک تلاش ناموفق را ثبت می‌کند و در صورت رسیدن به سقف، کلاینت را قفل می‌کند
export async function registerFailedLoginAttempt(
  databaseClient: DatabaseClient,
  clientHash: string,
): Promise<void> {
  const currentTime = new Date();
  const existingRecord = await databaseClient.query.loginAttemptsTable.findFirst({
    where: eq(loginAttemptsTable.clientHash, clientHash),
  });

  // اولین تلاش ناموفق این کلاینت
  if (!existingRecord) {
    await databaseClient.insert(loginAttemptsTable).values({
      clientHash,
      failedCount: 1,
      windowStartedAt: currentTime,
    });
    return;
  }

  const isWindowExpired =
    currentTime.getTime() - existingRecord.windowStartedAt.getTime() >
    ATTEMPT_WINDOW_MILLISECONDS;

  const nextFailedCount = isWindowExpired ? 1 : existingRecord.failedCount + 1;
  const shouldLockClient = nextFailedCount >= MAXIMUM_FAILED_ATTEMPTS;

  await databaseClient
    .update(loginAttemptsTable)
    .set({
      // بعد از قفل شدن شمارنده را صفر می‌کنیم تا بعد از پایان قفل از اول شروع شود
      failedCount: shouldLockClient ? 0 : nextFailedCount,
      windowStartedAt:
        isWindowExpired || shouldLockClient
          ? currentTime
          : existingRecord.windowStartedAt,
      lockedUntil: shouldLockClient
        ? new Date(currentTime.getTime() + LOCK_DURATION_MILLISECONDS)
        : null,
    })
    .where(eq(loginAttemptsTable.clientHash, clientHash));
}

// بعد از ورود موفق، سابقه‌ی تلاش‌های ناموفق پاک می‌شود
export async function clearFailedLoginAttempts(
  databaseClient: DatabaseClient,
  clientHash: string,
): Promise<void> {
  await databaseClient
    .delete(loginAttemptsTable)
    .where(eq(loginAttemptsTable.clientHash, clientHash));
}