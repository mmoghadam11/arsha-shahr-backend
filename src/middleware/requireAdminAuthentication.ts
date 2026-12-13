import { createMiddleware } from 'hono/factory';
import type { AppEnvironment } from '../appTypes';
import { readAdminSessionToken } from '../auth/adminSessionToken';

const BEARER_PREFIX = 'Bearer ';

// از این به بعد هر مسیری که ادمین‌محور است، از این میدلور رد می‌شود
// توکن از هدر Authorization خوانده می‌شود (نه کوکی)، پس نیازی به بررسی Origin برای CSRF نیست:
// مرورگر این هدر را خودش به‌صورت خودکار نمی‌فرستد و فقط کد فرانت ما آن را اضافه می‌کند
export const requireAdminAuthentication = createMiddleware<AppEnvironment>(
  async (context, next) => {
    const authorizationHeader = context.req.header('Authorization');
    if (!authorizationHeader || !authorizationHeader.startsWith(BEARER_PREFIX)) {
      return context.json({ message: 'ابتدا وارد شوید.' }, 401);
    }

    const sessionToken = authorizationHeader.slice(BEARER_PREFIX.length).trim();
    if (!sessionToken) {
      return context.json({ message: 'ابتدا وارد شوید.' }, 401);
    }

    const sessionData = await readAdminSessionToken(
      context.env.JWT_SECRET,
      sessionToken,
    );
    if (!sessionData) {
      return context.json({ message: 'نشست شما نامعتبر یا منقضی شده است.' }, 401);
    }

    // اطلاعات ادمین را برای هندلرهای بعدی روی context می‌گذاریم
    context.set('adminId', sessionData.adminId);
    context.set('adminUsername', sessionData.adminUsername);

    await next();
  },
);