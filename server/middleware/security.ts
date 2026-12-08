import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type Database from 'better-sqlite3';
import { verifyToken, type AuthClaims } from '../auth/authService.ts';
import type { UserRole } from '../db/database.ts';

declare global {
  namespace Express {
    interface Request {
      auth?: AuthClaims;
      requestStartMs?: number;
    }
  }
}

export function attachRequestTiming(req: Request, _res: Response, next: NextFunction): void {
  req.requestStartMs = performance.now();
  next();
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (token) {
    const claims = verifyToken(token);
    if (claims) {
      req.auth = claims;
    }
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Provide a Bearer token.' });
    return;
  }
  const claims = verifyToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
    return;
  }
  req.auth = claims;
  next();
}

export function requireRole(db: Database.Database, ...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      recordAuditLog(db, {
        tenantId: req.auth.tenantId,
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        action: 'RBAC_ACCESS_DENIED',
        resourceType: 'route',
        resourceId: req.originalUrl,
        ipAddress: req.ip || 'unknown',
        status: 'denied',
        latencyMs: req.requestStartMs ? performance.now() - req.requestStartMs : 0,
        metadata: { requiredRoles: allowedRoles },
      });
      res.status(403).json({
        error: 'Access denied. Commercial website sales and management controls are restricted strictly to internal management.',
      });
      return;
    }
    next();
  };
}

export function enforceTenantAccess(
  auth: AuthClaims,
  resourceTenantId: string
): boolean {
  if (auth.role === 'management_admin') return true;
  return auth.tenantId === resourceTenantId;
}

export function recordAuditLog(
  db: Database.Database,
  entry: {
    tenantId: string;
    actorId: string;
    actorRole: string;
    action: string;
    resourceType: string;
    resourceId: string;
    ipAddress: string;
    status: 'success' | 'denied' | 'queued' | 'error';
    latencyMs?: number;
    metadata?: Record<string, unknown>;
  }
): string {
  const id = `aud_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO audit_logs (
      id, tenant_id, actor_id, actor_role, action, resource_type, resource_id,
      ip_address, status, latency_ms, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    entry.tenantId,
    entry.actorId,
    entry.actorRole,
    entry.action,
    entry.resourceType,
    entry.resourceId,
    entry.ipAddress,
    entry.status,
    Number((entry.latencyMs ?? 0).toFixed(2)),
    JSON.stringify(entry.metadata ?? {}),
    now
  );
  return id;
}
