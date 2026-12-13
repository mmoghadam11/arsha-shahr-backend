// از ترکیب «راز سمت سرور + هدف + مقدار» یک هش SHA-256 (به‌صورت hex) می‌سازد
// هدف (purpose) باعث می‌شود هش ورود با هش بازدید از یک IP یکی نباشد
export async function createClientHash(
  secretPepper: string,
  hashPurpose: string,
  clientValue: string,
): Promise<string> {
  const inputBytes = new TextEncoder().encode(
    `${secretPepper}:${hashPurpose}:${clientValue}`,
  );
  const digestBuffer = await crypto.subtle.digest('SHA-256', inputBytes);

  return Array.from(new Uint8Array(digestBuffer))
    .map((byteValue) => byteValue.toString(16).padStart(2, '0'))
    .join('');
}