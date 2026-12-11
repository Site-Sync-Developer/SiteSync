import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../db';
import type { UserRole } from '@prisma/client';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

export interface AuthPayload {
  sub: string;
}

export interface AuthedRequest extends Request {
  userId?: string;
  userRole?: UserRole;
  /** Role in the active company (from CompanyMembership). Undefined for superadmin. */
  membershipRole?: UserRole;
  companyId?: string;
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): AuthPayload {
  return jwt.verify(token, JWT_SECRET) as AuthPayload;
}

type CachedAuthUser = {
  id: string;
  role: UserRole;
  companyId: string | null;
  isActive: boolean;
  memberships: { companyId: string; role: UserRole }[];
};

const AUTH_CACHE_TTL_MS = 10_000;
const AUTH_CACHE_MAX = 500;
const authCache = new Map<string, { exp: number; user: CachedAuthUser }>();

/** Drop a cached auth row after role, company, or active-state changes. */
export function invalidateAuthCache(userId: string): void {
  authCache.delete(userId);
}

function rememberAuthUser(user: CachedAuthUser): CachedAuthUser {
  if (authCache.size >= AUTH_CACHE_MAX) {
    const oldest = authCache.keys().next().value;
    if (oldest) authCache.delete(oldest);
  }
  authCache.set(user.id, { exp: Date.now() + AUTH_CACHE_TTL_MS, user });
  return user;
}

async function loadAuthUser(id: string): Promise<CachedAuthUser | null> {
  const hit = authCache.get(id);
  if (hit && hit.exp > Date.now()) {
    authCache.delete(id);
    authCache.set(id, hit);
    return hit.user;
  }
  if (hit) authCache.delete(id);
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      role: true,
      companyId: true,
      isActive: true,
      memberships: { select: { companyId: true, role: true } },
    },
  });
  if (!user) return null;
  return rememberAuthUser(user);
}

/** Role for company-scoped authorization. Superadmin is always global; others use membership when set. */
export function effectiveRole(req: AuthedRequest): UserRole {
  if (req.userRole === 'superadmin') return 'superadmin';
  return req.membershipRole ?? req.userRole!;
}

export async function authMiddleware(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid authorization' });
  }
  const token = header.slice(7);
  try {
    const { sub } = verifyToken(token);
    const user = await loadAuthUser(sub);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid user' });
    }
    req.userId = user.id;
    req.userRole = user.role;
    req.membershipRole = undefined;

    if (user.role === 'superadmin') {
      const headerCo = (req.headers['x-company-id'] as string | undefined)?.trim();
      if (headerCo) {
        const c = await prisma.company.findUnique({
          where: { id: headerCo },
          select: { id: true },
        });
        if (!c) return res.status(403).json({ error: 'Invalid company' });
        req.companyId = headerCo;
      }
      next();
      return;
    }

    if (!user.companyId) {
      return res.status(403).json({ error: 'User must have a company assigned' });
    }

    const headerCo = (req.headers['x-company-id'] as string | undefined)?.trim();
    const requested = headerCo || user.companyId;

    const membership = user.memberships.find((m) => m.companyId === requested);
    if (!membership) {
      return res.status(403).json({ error: 'No access to this company' });
    }
    req.companyId = membership.companyId;
    req.membershipRole = membership.role;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const r = effectiveRole(req);
    if (!r || !roles.includes(r)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  };
}
