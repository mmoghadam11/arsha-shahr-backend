const PASSWORD_HASH_ALGORITHM_NAME = 'pbkdf2_sha256';
// Cloudflare Workers بیشتر از این تعداد تکرار را در PBKDF2 نمی‌پذیرد
const MAXIMUM_ALLOWED_ITERATIONS = 100000;

// هش ساختگی با فرمت درست؛ برای وقتی که یوزرنیم وجود ندارد
// تا زمان پاسخ در حالت «یوزرنیم نامعتبر» و «رمز نامعتبر» تقریباً یکی باشد
export const DUMMY_PASSWORD_HASH = `${PASSWORD_HASH_ALGORITHM_NAME}$${MAXIMUM_ALLOWED_ITERATIONS}$${'0'.repeat(32)}$${'0'.repeat(64)}`;

// تبدیل رشته‌ی hex به بایت‌ها؛ اگر hex معتبر نباشد null برمی‌گرداند
// نوع برگشتی صریحاً Uint8Array<ArrayBuffer> است، چون crypto.subtle فقط همین را به‌عنوان salt می‌پذیرد
function convertHexToBytes(hexText: string): Uint8Array<ArrayBuffer> | null {
  if (hexText.length === 0 || hexText.length % 2 !== 0) return null;
  if (!/^[0-9a-fA-F]+$/.test(hexText)) return null;

  const resultBytes = new Uint8Array(hexText.length / 2);
  for (let byteIndex = 0; byteIndex < resultBytes.length; byteIndex++) {
    resultBytes[byteIndex] = parseInt(
      hexText.slice(byteIndex * 2, byteIndex * 2 + 2),
      16,
    );
  }
  return resultBytes;
}

// مقایسه‌ی زمان‌ثابت دو آرایه‌ی بایت (برای جلوگیری از حمله‌ی زمانی)
function areBytesEqualInConstantTime(
  firstBytes: Uint8Array,
  secondBytes: Uint8Array,
): boolean {
  if (firstBytes.length !== secondBytes.length) return false;

  let differenceAccumulator = 0;
  for (let byteIndex = 0; byteIndex < firstBytes.length; byteIndex++) {
    differenceAccumulator |= firstBytes[byteIndex] ^ secondBytes[byteIndex];
  }
  return differenceAccumulator === 0;
}

// بررسی می‌کند رمز وارد‌شده با هش ذخیره‌شده می‌خواند یا نه
export async function verifyPasswordAgainstHash(
  plainPassword: string,
  storedPasswordHash: string,
): Promise<boolean> {
  const [algorithmName, iterationText, saltHex, expectedHashHex] =
    storedPasswordHash.split('$');

  if (
    algorithmName !== PASSWORD_HASH_ALGORITHM_NAME ||
    !iterationText ||
    !saltHex ||
    !expectedHashHex
  ) {
    return false;
  }

  const iterationCount = Number(iterationText);
  if (
    !Number.isInteger(iterationCount) ||
    iterationCount < 1 ||
    iterationCount > MAXIMUM_ALLOWED_ITERATIONS
  ) {
    return false;
  }

  const saltBytes = convertHexToBytes(saltHex);
  const expectedHashBytes = convertHexToBytes(expectedHashHex);
  if (!saltBytes || !expectedHashBytes) return false;

  const passwordKeyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(plainPassword),
    'PBKDF2',
    false,
    ['deriveBits'],
  );

  const derivedHashBuffer = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: saltBytes,
      iterations: iterationCount,
    },
    passwordKeyMaterial,
    expectedHashBytes.length * 8,
  );

  return areBytesEqualInConstantTime(
    new Uint8Array(derivedHashBuffer),
    expectedHashBytes,
  );
}