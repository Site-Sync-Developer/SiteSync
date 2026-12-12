const SECRET_KEY = /secret|password|token|api[_-]?key|credential/i;

export function rejectSecretMetadata(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) return 'metadata must be an object';
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_KEY.test(key)) {
      return 'metadata cannot contain secrets. Set API keys as environment variables.';
    }
    if (entry != null && typeof entry === 'object') {
      return 'metadata values must be plain text, numbers, or booleans';
    }
  }
  return null;
}

export function publicMetadata(
  value: unknown
): Record<string, string | number | boolean | null> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_KEY.test(key) || entry === undefined) continue;
    if (entry === null || typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean') {
      out[key] = entry;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

export function parseApiBaseUrl(value: unknown): string | null | undefined | 'invalid' {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const text = String(value).trim();
  if (!text || text.length > 300) return 'invalid';
  try {
    const url = new URL(text);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'invalid';
    url.search = '';
    url.username = '';
    url.password = '';
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return 'invalid';
  }
}
