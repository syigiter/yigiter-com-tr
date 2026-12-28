/** Yalnızca kesin olarak Türkiye numarası olan girişi "+90 (5XX) XXX XX XX"
 *  biçimine getirir. Diğer her şeyi müşterinin yazdığı gibi bırakır: ihracat
 *  müşterisinin ülke kodunu +90'a çevirmek veya hane kesmek talebi
 *  ulaşılamaz hale getirir. */
export function formatPhone(value: string): string {
  const raw = value.trim();
  const digits = raw.replace(/\D/g, '');
  const pattern = raw.startsWith('+')
    ? /^900?([2-58]\d{9})$/
    : /^(?:(?:00)?90)?0?([2-58]\d{9})$/;
  const national = digits.match(pattern)?.[1];
  if (!national) return raw;
  return `+90 (${national.slice(0, 3)}) ${national.slice(3, 6)} ${national.slice(6, 8)} ${national.slice(8)}`;
}
