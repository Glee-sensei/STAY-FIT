/**
 * Safari/WebKit-safe unique ID generator.
 * Falls back cleanly on iOS Safari < 15.4 or non-secure HTTP contexts
 * where crypto.randomUUID is unavailable.
 */
export function safeRandomId(prefix = ''): string {
  try {
    if (
      typeof crypto !== 'undefined' &&
      typeof crypto.randomUUID === 'function'
    ) {
      return prefix + crypto.randomUUID();
    }
  } catch {
    // Fall through to getRandomValues / Math.random fallback.
  }

  try {
    if (
      typeof crypto !== 'undefined' &&
      typeof crypto.getRandomValues === 'function'
    ) {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
      return (
        prefix +
        `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(
          16,
          20
        )}-${hex.slice(20)}`
      );
    }
  } catch {
    // Fall through to timestamp + Math.random fallback.
  }

  const rand = () => Math.random().toString(16).slice(2, 10);
  return `${prefix}${Date.now().toString(16)}-${rand()}-${rand()}`;
}
