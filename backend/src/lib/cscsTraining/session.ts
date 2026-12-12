import { createHmac, timingSafeEqual } from 'crypto';

export type MockSession = {
  v: 1;
  userId: string;
  companyId: string;
  questionIds: string[];
  startedAt: number;
};

export function trainingSecret(): string {
  return process.env.JWT_SECRET || 'dev-secret-change-me';
}

function signBody(body: Buffer, secret: string): Buffer {
  return createHmac('sha256', secret).update(body).digest();
}

export function signMockSession(session: MockSession, secret = trainingSecret()): string {
  const body = Buffer.from(JSON.stringify(session));
  return `${body.toString('base64url')}.${signBody(body, secret).toString('base64url')}`;
}

export function verifyMockSession(token: string, secret = trainingSecret()): MockSession | null {
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  let body: Buffer;
  let sig: Buffer;
  try {
    body = Buffer.from(parts[0], 'base64url');
    sig = Buffer.from(parts[1], 'base64url');
  } catch {
    return null;
  }
  const expected = signBody(body, secret);
  if (sig.length !== expected.length || !timingSafeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(body.toString('utf8')) as Partial<MockSession>;
    if (parsed.v !== 1) return null;
    if (typeof parsed.userId !== 'string' || !parsed.userId) return null;
    if (typeof parsed.companyId !== 'string' || !parsed.companyId) return null;
    if (!Array.isArray(parsed.questionIds) || parsed.questionIds.some((id) => typeof id !== 'string')) return null;
    if (typeof parsed.startedAt !== 'number' || !Number.isFinite(parsed.startedAt)) return null;
    return {
      v: 1,
      userId: parsed.userId,
      companyId: parsed.companyId,
      questionIds: parsed.questionIds,
      startedAt: parsed.startedAt,
    };
  } catch {
    return null;
  }
}
