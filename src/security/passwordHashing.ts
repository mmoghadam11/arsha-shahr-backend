const PASSWORD_HASH_ALGORITHM_NAME = 'pbkdf2_sha256';
// باید با passwordVerification.ts یکی باشد
const PASSWORD_HASH_ITERATIONS = 100000;
const SALT_LENGTH_BYTES = 16;
const HASH_LENGTH_BYTES = 32;

function convertBytesToHex(sourceBytes: Uint8Array): string {
  return Array.from(sourceBytes)
    .map((byteValue) => byteValue.toString(16).padStart(2, '0'))
    .join('');
}

// رمز عبور را برای ذخیره در دیتابیس هش می‌کند
export async function hashPasswordForStorage(plainPassword: string): Promise<string> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(SALT_LENGTH_BYTES));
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
      iterations: PASSWORD_HASH_ITERATIONS,
    },
    passwordKeyMaterial,
    HASH_LENGTH_BYTES * 8,
  );

  return `${PASSWORD_HASH_ALGORITHM_NAME}$${PASSWORD_HASH_ITERATIONS}$${convertBytesToHex(saltBytes)}$${convertBytesToHex(new Uint8Array(derivedHashBuffer))}`;
}