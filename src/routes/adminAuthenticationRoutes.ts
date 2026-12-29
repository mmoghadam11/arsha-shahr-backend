import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import type { AppEnvironment } from '../appTypes';
import { createDatabaseClient } from '../database/databaseClient';
import { adminsTable } from '../database/databaseSchema';
import {
    ADMIN_SESSION_LIFETIME_SECONDS,
    createAdminSessionToken,
} from '../auth/adminSessionToken';
import { requireAdminAuthentication } from '../middleware/requireAdminAuthentication';
import {
    DUMMY_PASSWORD_HASH,
    verifyPasswordAgainstHash,
} from '../security/passwordVerification';
import { createClientHash } from '../security/clientHashing';
import {
    clearFailedLoginAttempts,
    getRemainingLockSeconds,
    registerFailedLoginAttempt,
} from '../security/loginRateLimiter';
import { readClientIpAddress } from '../security/clientIpAddress';

const MAXIMUM_USERNAME_LENGTH = 64;
// سقف طول رمز، تا کسی با رمزهای بسیار طولانی ورکر را درگیر نکند
const MAXIMUM_PASSWORD_LENGTH = 200;
// شکل بدنه‌ی درخواست ورود؛ مقدارها را unknown می‌گیریم چون کلاینت هر چیزی می‌تواند بفرستد
// و خودمان پایین‌تر با typeof بررسی‌شان می‌کنیم
type AdminLoginRequestBody = {
    username?: unknown;
    password?: unknown;
};

const adminAuthenticationRoutes = new Hono<AppEnvironment>();

// ورود ادمین
adminAuthenticationRoutes.post('/login', async (context) => {
    const requestBody: AdminLoginRequestBody | null = await context.req
        .json<AdminLoginRequestBody>()
        .catch(() => null);
    const submittedUsername =
        typeof requestBody?.username === 'string' ? requestBody.username.trim() : '';
    const submittedPassword =
        typeof requestBody?.password === 'string' ? requestBody.password : '';

    if (
        !submittedUsername ||
        !submittedPassword ||
        submittedUsername.length > MAXIMUM_USERNAME_LENGTH ||
        submittedPassword.length > MAXIMUM_PASSWORD_LENGTH
    ) {
        return context.json({ message: 'یوزرنیم و رمز عبور را درست وارد کنید.' }, 400);
    }

    const databaseClient = createDatabaseClient(context.env.DATABASE);

    // کلاینت را با هش IP شناسایی می‌کنیم (در توسعه‌ی محلی ممکن است هدر IP نباشد)
    const clientIpAddress = readClientIpAddress(
        context.req.raw.headers,
        context.env.TRUSTED_PROXY_HOPS,
        context.env.SOCKET_REMOTE_ADDRESS,
    );
    const clientHash = await createClientHash(
        context.env.JWT_SECRET,
        'admin-login',
        clientIpAddress,
    );

    // اگر کلاینت قفل است، اصلاً رمز را بررسی نمی‌کنیم
    const remainingLockSeconds = await getRemainingLockSeconds(
        databaseClient,
        clientHash,
    );
    if (remainingLockSeconds > 0) {
        context.header('Retry-After', String(remainingLockSeconds));
        return context.json(
            {
                message: 'تلاش‌های ناموفق زیاد بود. کمی بعد دوباره امتحان کنید.',
                retryAfterSeconds: remainingLockSeconds,
            },
            429,
        );
    }

    const foundAdmin = await databaseClient.query.adminsTable.findFirst({
        where: eq(adminsTable.username, submittedUsername),
    });

    // اگر یوزرنیم وجود نداشت هم یک بررسی ساختگی انجام می‌دهیم تا زمان پاسخ لو ندهد
    const isPasswordCorrect = await verifyPasswordAgainstHash(
        submittedPassword,
        foundAdmin ? foundAdmin.passwordHash : DUMMY_PASSWORD_HASH,
    );

    if (!foundAdmin || !isPasswordCorrect) {
        await registerFailedLoginAttempt(databaseClient, clientHash);
        // پیام عمداً یکسان است تا معلوم نشود یوزرنیم درست بوده یا نه
        return context.json({ message: 'یوزرنیم یا رمز عبور اشتباه است.' }, 401);
    }

    await clearFailedLoginAttempts(databaseClient, clientHash);

    const sessionToken = await createAdminSessionToken(context.env.JWT_SECRET, {
        adminId: foundAdmin.id,
        adminUsername: foundAdmin.username,
    });

    // توکن در بدنه‌ی پاسخ برمی‌گردد؛ فرانت آن را نگه می‌دارد و در هدر Authorization می‌فرستد
    return context.json({
        token: sessionToken,
        expiresInSeconds: ADMIN_SESSION_LIFETIME_SECONDS,
        admin: { id: foundAdmin.id, username: foundAdmin.username },
    });
});

// اطلاعات ادمین فعلی؛ فرانت با این مسیر می‌فهمد توکنش هنوز معتبر است یا نه
// (مسیر خروج در سرور لازم نیست؛ فرانت فقط توکن را از مرورگر پاک می‌کند)
adminAuthenticationRoutes.get('/me', requireAdminAuthentication, (context) => {
    return context.json({
        admin: {
            id: context.get('adminId'),
            username: context.get('adminUsername'),
        },
    });
});

export default adminAuthenticationRoutes;