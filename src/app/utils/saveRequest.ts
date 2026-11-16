// Stable identity and content fingerprint for retry-safe browser writes.
// The fingerprint is not a security signature; it only prevents acknowledging
// a different edit that happens to reuse the same submission ID.
function stableStringify(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`).join(',')}}`;
}

export function fingerprintSaveRequest(value: unknown): string {
  const text = stableStringify(value);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${text.length.toString(36)}:${(hash >>> 0).toString(36)}`;
}

export function createSaveRequestId(scope: 'sale' | 'sale-edit'): string {
  return `${scope}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
