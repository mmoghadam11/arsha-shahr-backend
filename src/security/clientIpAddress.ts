// IP واقعی کاربر را از هدر X-Forwarded-For می‌خواند.
// پروکسی‌های خودمان IP طرف مقابل را به انتهای این هدر اضافه می‌کنند، پس IP واقعی کاربر
// «trustedProxyHops» عنصر از آخر است. عنصرهای ابتدای هدر را کاربر می‌تواند جعل کند.
// اگر trustedProxyHops صفر باشد، پروکسی در کار نیست و آدرس اتصال مستقیم برمی‌گردد.
export function readClientIpAddress(
  requestHeaders: Headers,
  trustedProxyHops: number,
  socketRemoteAddress: string,
): string {
  const fallbackAddress = socketRemoteAddress.length > 0 ? socketRemoteAddress : 'unknown-client';
  if (trustedProxyHops <= 0) return fallbackAddress;

  const forwardedForHeader = requestHeaders.get('X-Forwarded-For');
  if (!forwardedForHeader) return fallbackAddress;

  const forwardedAddresses = forwardedForHeader
    .split(',')
    .map((forwardedAddress) => forwardedAddress.trim())
    .filter((forwardedAddress) => forwardedAddress.length > 0);

  const clientAddressIndex = forwardedAddresses.length - trustedProxyHops;
  return clientAddressIndex >= 0 ? forwardedAddresses[clientAddressIndex] : fallbackAddress;
}