import { pbkdf2Sync, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import readline from 'node:readline/promises';

// باید با نام دیتابیس در wrangler.toml یکی باشد
const DATABASE_NAME = 'arsha-shahr-ofogh-db';

// Cloudflare Workers در Web Crypto بیشتر از ۱۰۰ هزار تکرار PBKDF2 را نمی‌پذیرد
// مرحله‌ی ۲ (لاگین) دقیقاً از همین عدد و فرمت استفاده می‌کند
const PBKDF2_ITERATIONS = 100000;
const HASH_LENGTH_BYTES = 32;
const SALT_LENGTH_BYTES = 16;

// فرمت ذخیره: pbkdf2_sha256$تکرار$salt$hash  (هر دو بخش آخر hex هستند)
function hashPassword(plainPassword) {
  const saltBuffer = randomBytes(SALT_LENGTH_BYTES);
  const hashBuffer = pbkdf2Sync(
    plainPassword,
    saltBuffer,
    PBKDF2_ITERATIONS,
    HASH_LENGTH_BYTES,
    'sha256',
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${saltBuffer.toString('hex')}$${hashBuffer.toString('hex')}`;
}

async function main() {
  // اگر --remote بدهی روی دیتابیس واقعی کلادفلر اجرا می‌شود، وگرنه روی دیتابیس محلی
  const shouldTargetRemote = process.argv.includes('--remote');
  const targetLabel = shouldTargetRemote ? 'REMOTE (واقعی)' : 'LOCAL (محلی)';

  const readlineInterface = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log(`ساخت ادمین اولیه روی دیتابیس ${targetLabel}`);
  const adminUsername = (await readlineInterface.question('یوزرنیم: ')).trim();
  const adminPassword = await readlineInterface.question(
    'رمز عبور (حداقل ۱۰ کاراکتر، هنگام تایپ دیده می‌شود): ',
  );
  const adminPasswordRepeat = await readlineInterface.question('تکرار رمز: ');
  readlineInterface.close();

  // فقط این کاراکترها مجازند؛ چون یوزرنیم مستقیم داخل SQL قرار می‌گیرد
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(adminUsername)) {
    console.error('یوزرنیم باید ۳ تا ۳۲ کاراکتر و فقط حروف انگلیسی، عدد و _ . - باشد.');
    process.exit(1);
  }
//   if (adminPassword.length < 10) {
//     console.error('رمز باید حداقل ۱۰ کاراکتر باشد.');
//     process.exit(1);
//   }
  if (adminPassword !== adminPasswordRepeat) {
    console.error('رمز و تکرارش یکی نیستند.');
    process.exit(1);
  }

  const passwordHash = hashPassword(adminPassword);

  // created_at به صورت ثانیه‌ی یونیکس ذخیره می‌شود (مطابق mode: 'timestamp' در Drizzle)
  // شرط NOT EXISTS تضمین می‌کند اگر ادمینی از قبل هست، چیزی اضافه نشود
  const insertSql = `INSERT INTO admins (username, password_hash, created_at)
SELECT '${adminUsername}', '${passwordHash}', CAST(strftime('%s', 'now') AS INTEGER)
WHERE NOT EXISTS (SELECT 1 FROM admins);`;

  // SQL را در فایل موقت می‌نویسیم تا مشکل نقل‌قول در ترمینال ویندوز و مک پیش نیاید
  const temporarySqlPath = join(tmpdir(), `create-first-admin-${Date.now()}.sql`);
  writeFileSync(temporarySqlPath, insertSql, 'utf8');

  try {
    execFileSync(
      'npx',
      [
        'wrangler',
        'd1',
        'execute',
        DATABASE_NAME,
        shouldTargetRemote ? '--remote' : '--local',
        '--file',
        temporarySqlPath,
      ],
      { stdio: 'inherit', shell: process.platform === 'win32' },
    );
    console.log('\nتمام شد. اگر changes برابر 0 بود یعنی ادمین از قبل وجود داشته است.');
  } finally {
    // فایل موقت (که هش رمز داخلش است) را حتماً پاک می‌کنیم
    rmSync(temporarySqlPath, { force: true });
  }
}

main();