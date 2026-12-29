import type { DatabaseClient } from '../database/databaseClient';
import { adminsTable } from '../database/databaseSchema';
import { hashPasswordForStorage } from '../security/passwordHashing';

const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,32}$/;
const MINIMUM_PASSWORD_LENGTH = 10;

// اگر هیچ ادمینی در دیتابیس نباشد، با متغیرهای محیطی یکی می‌سازد.
// بعد از اولین اجرا این دو متغیر را از پنل پاک کن.
export async function seedInitialAdminIfNeeded(databaseClient: DatabaseClient): Promise<void> {
  const existingAdmin = await databaseClient.query.adminsTable.findFirst();
  if (existingAdmin) return;

  const initialUsername = process.env.INITIAL_ADMIN_USERNAME?.trim() ?? '';
  const initialPassword = process.env.INITIAL_ADMIN_PASSWORD ?? '';

  if (!initialUsername || !initialPassword) {
    console.warn(
      '[admin] هیچ ادمینی وجود ندارد. INITIAL_ADMIN_USERNAME و INITIAL_ADMIN_PASSWORD را تنظیم کن.',
    );
    return;
  }
  if (!USERNAME_PATTERN.test(initialUsername)) {
    throw new Error('INITIAL_ADMIN_USERNAME باید ۳ تا ۳۲ کاراکتر و فقط حروف انگلیسی، عدد و _ . - باشد.');
  }
  if (initialPassword.length < MINIMUM_PASSWORD_LENGTH) {
    throw new Error(`INITIAL_ADMIN_PASSWORD باید حداقل ${MINIMUM_PASSWORD_LENGTH} کاراکتر باشد.`);
  }

  const passwordHash = await hashPasswordForStorage(initialPassword);
  await databaseClient
    .insert(adminsTable)
    .values({ username: initialUsername, passwordHash });
  console.log(`[admin] ادمین اولیه "${initialUsername}" ساخته شد.`);
}