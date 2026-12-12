import { createHash, createHmac, timingSafeEqual } from 'crypto';

export type WebhookAuthResult =
  | { ok: true; via: 'hmac_env' | 'shared_env' | 'shared_stored' }
  | { ok: false; status: 401 | 503; message: string };

export function hashWebhookSecret(secret: string): string {
  return createHash('sha256').update(secret, 'utf8').digest('hex');
}

/** HMAC-SHA256 of the raw request body, prefixed `sha256=`. */
export function fleetSignature(rawBody: string, secret: string): string {
  const hex = createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  return `sha256=${hex}`;
}

function timingSafeStringEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function signatureMatches(rawBody: string, secret: string, header: string): boolean {
  const expected = fleetSignature(rawBody, secret).toLowerCase();
  const trimmed = header.trim().toLowerCase();
  const provided = trimmed.startsWith('sha256=') ? trimmed : `sha256=${trimmed}`;
  return timingSafeStringEqual(expected, provided);
}

/**
 * Accept an HMAC of the raw body against the env secret, a shared secret equal to
 * that env secret, or a shared secret whose SHA-256 matches the company hash.
 * When neither secret is configured the caller gets a clear not-configured result.
 */
export function verifyFleetWebhook(input: {
  rawBody: string;
  signatureHeader?: string | null;
  sharedSecret?: string | null;
  envSecret?: string | null;
  storedSecretHash?: string | null;
}): WebhookAuthResult {
  const envSecret = input.envSecret?.trim() ?? '';
  const storedSecretHash = input.storedSecretHash?.trim() ?? '';
  if (!envSecret && !storedSecretHash) {
    return {
      ok: false,
      status: 503,
      message:
        'Webhook secret is not configured yet. Set the provider webhook secret, or save a company webhook secret and pass it with companyId.',
    };
  }

  const signature = input.signatureHeader?.trim() ?? '';
  if (envSecret && signature && signatureMatches(input.rawBody, envSecret, signature)) {
    return { ok: true, via: 'hmac_env' };
  }

  const shared = input.sharedSecret?.trim() ?? '';
  if (shared && envSecret && timingSafeStringEqual(shared, envSecret)) {
    return { ok: true, via: 'shared_env' };
  }
  if (shared && storedSecretHash && timingSafeStringEqual(hashWebhookSecret(shared), storedSecretHash)) {
    return { ok: true, via: 'shared_stored' };
  }

  return { ok: false, status: 401, message: 'Invalid webhook signature or secret' };
}
