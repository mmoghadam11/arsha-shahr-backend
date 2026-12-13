import { sign, verify } from 'hono/jwt';

// مدت اعتبار نشست ادمین: ۲۴ ساعت
// چون توکن در مرورگر نگه‌داری می‌شود، عمداً کوتاه‌تر از حالت کوکی گرفته شده
export const ADMIN_SESSION_LIFETIME_SECONDS = 60 * 60 * 24;

export type AdminSessionData = {
  adminId: number;
  adminUsername: string;
};

// ساخت توکن JWT امضاشده برای ادمین
export async function createAdminSessionToken(
  jwtSecret: string,
  sessionData: AdminSessionData,
): Promise<string> {
  const issuedAtSeconds = Math.floor(Date.now() / 1000);

  return sign(
    {
      sub: String(sessionData.adminId),
      username: sessionData.adminUsername,
      iat: issuedAtSeconds,
      exp: issuedAtSeconds + ADMIN_SESSION_LIFETIME_SECONDS,
    },
    jwtSecret,
    'HS256',
  );
}

// خواندن و اعتبارسنجی توکن؛ اگر نامعتبر یا منقضی باشد null برمی‌گرداند
export async function readAdminSessionToken(
  jwtSecret: string,
  sessionToken: string,
): Promise<AdminSessionData | null> {
  try {
    const tokenPayload = await verify(sessionToken, jwtSecret, 'HS256');
    const adminId = Number(tokenPayload.sub);

    if (!Number.isInteger(adminId) || typeof tokenPayload.username !== 'string') {
      return null;
    }
    return { adminId, adminUsername: tokenPayload.username };
  } catch {
    return null;
  }
}