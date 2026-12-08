import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import type { UserRole } from '../db/database.ts';

export interface AuthClaims {
  userId: string;
  tenantId: string;
  email: string;
  name: string;
  role: UserRole;
  exp: number;
}

interface OAuthAuthCodeRecord {
  code: string;
  clientId: string;
  redirectUri: string;
  userId: string;
  tenantId: string;
  email: string;
  name: string;
  role: UserRole;
  codeChallenge?: string;
  expiresAt: number;
}

const RUNTIME_SIGNING_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function signToken(payload: Omit<AuthClaims, 'exp'>, ttlSeconds = 86_400): string {
  const fullPayload: AuthClaims = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const bodyB64 = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', RUNTIME_SIGNING_SECRET)
    .update(`${headerB64}.${bodyB64}`)
    .digest('base64url');
  return `${headerB64}.${bodyB64}.${sig}`;
}

export function verifyToken(token: string): AuthClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, bodyB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', RUNTIME_SIGNING_SECRET)
    .update(`${headerB64}.${bodyB64}`)
    .digest();
  const actualSig = Buffer.from(sigB64, 'base64url');
  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  try {
    const claims = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8')) as AuthClaims;
    if (!claims.exp || claims.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

export class AuthService {
  private db: Database.Database;
  private oauthCodes = new Map<string, OAuthAuthCodeRecord>();

  constructor(db: Database.Database) {
    this.db = db;
  }

  getManagementSetupStatus(): { envConfigured: boolean; claimed: boolean; claimedByEmail: string | null } {
    const envPasscode = process.env.MANAGEMENT_ADMIN_PASSCODE?.trim();
    const row = this.db
      .prepare('SELECT claimed_by_email FROM admin_credentials LIMIT 1')
      .get() as { claimed_by_email: string } | undefined;
    return {
      envConfigured: Boolean(envPasscode && envPasscode.length > 0),
      claimed: Boolean(row),
      claimedByEmail: row?.claimed_by_email ?? null,
    };
  }

  claimFirstRunManagementAdmin(email: string, name: string, passcode: string): { token: string; user: AuthClaims } {
    const envPasscode = process.env.MANAGEMENT_ADMIN_PASSCODE?.trim();
    if (envPasscode && envPasscode.length > 0) {
      throw new Error('Management passcode is already configured via server environment.');
    }

    const existing = this.db.prepare('SELECT id FROM admin_credentials LIMIT 1').get();
    if (existing) {
      throw new Error('Management admin credentials have already been claimed.');
    }

    const now = new Date().toISOString();
    const passcodeHash = hashPassword(passcode);
    const userId = `usr_mgmt_${crypto.randomUUID().slice(0, 8)}`;

    const txn = this.db.transaction(() => {
      this.db
        .prepare('INSERT INTO admin_credentials (id, passcode_hash, claimed_by_email, created_at) VALUES (?, ?, ?, ?)')
        .run('admin_primary', passcodeHash, email.toLowerCase(), now);

      this.db
        .prepare(`
          INSERT INTO users (id, tenant_id, email, name, role, password_hash, oauth_provider, created_at)
          VALUES (?, 'tenant_siteworks_hq', ?, ?, 'management_admin', ?, 'local_admin', ?)
          ON CONFLICT(email) DO UPDATE SET role='management_admin', password_hash=excluded.password_hash
        `)
        .run(userId, email.toLowerCase(), name, passcodeHash, now);
    });
    txn();

    const claimsPayload = {
      userId,
      tenantId: 'tenant_siteworks_hq',
      email: email.toLowerCase(),
      name,
      role: 'management_admin' as UserRole,
    };
    const token = signToken(claimsPayload);
    return {
      token,
      user: { ...claimsPayload, exp: Math.floor(Date.now() / 1000) + 86_400 },
    };
  }

  loginManagementAdmin(email: string, passcode: string): { token: string; user: AuthClaims } {
    const envPasscode = process.env.MANAGEMENT_ADMIN_PASSCODE?.trim();
    let valid = false;

    if (envPasscode && envPasscode.length > 0) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else {
      const cred = this.db
        .prepare('SELECT passcode_hash FROM admin_credentials LIMIT 1')
        .get() as { passcode_hash: string } | undefined;
      if (!cred) {
        throw new Error('ADMIN_NOT_CLAIMED');
      }
      valid = verifyPassword(passcode, cred.passcode_hash);
    }

    if (!valid) {
      throw new Error('Invalid management credentials.');
    }

    const normalizedEmail = email.toLowerCase();
    let userRow = this.db
      .prepare('SELECT id, tenant_id, email, name, role FROM users WHERE email = ?')
      .get(normalizedEmail) as
      | { id: string; tenant_id: string; email: string; name: string; role: UserRole }
      | undefined;

    if (!userRow) {
      const now = new Date().toISOString();
      const newId = `usr_mgmt_${crypto.randomUUID().slice(0, 8)}`;
      this.db
        .prepare(
          'INSERT INTO users (id, tenant_id, email, name, role, oauth_provider, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .run(newId, 'tenant_siteworks_hq', normalizedEmail, 'Siteworks Management', 'management_admin', 'local_admin', now);
      userRow = {
        id: newId,
        tenant_id: 'tenant_siteworks_hq',
        email: normalizedEmail,
        name: 'Siteworks Management',
        role: 'management_admin',
      };
    }

    const claimsPayload = {
      userId: userRow.id,
      tenantId: 'tenant_siteworks_hq',
      email: userRow.email,
      name: userRow.name,
      role: 'management_admin' as UserRole,
    };
    const token = signToken(claimsPayload);
    return {
      token,
      user: { ...claimsPayload, exp: Math.floor(Date.now() / 1000) + 86_400 },
    };
  }

  registerBusinessOwner(input: {
    email: string;
    name: string;
    companyName: string;
    password: string;
  }): { token: string; user: AuthClaims; tenantId: string } {
    const normalizedEmail = input.email.toLowerCase();
    const existing = this.db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      throw new Error('An account with this email already exists.');
    }

    const now = new Date().toISOString();
    const tenantId = `tenant_${crypto.randomUUID().slice(0, 10)}`;
    const slug = `${input.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${crypto.randomBytes(2).toString('hex')}`;
    const userId = `usr_${crypto.randomUUID().slice(0, 10)}`;
    const passwordHash = hashPassword(input.password);

    const txn = this.db.transaction(() => {
      this.db
        .prepare('INSERT INTO tenants (id, slug, name, plan, status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(tenantId, slug, input.companyName, 'business_growth', 'active', now);

      this.db
        .prepare(
          'INSERT INTO users (id, tenant_id, email, name, role, password_hash, oauth_provider, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run(userId, tenantId, normalizedEmail, input.name, 'business_owner', passwordHash, 'password', now);
    });
    txn();

    const claimsPayload = {
      userId,
      tenantId,
      email: normalizedEmail,
      name: input.name,
      role: 'business_owner' as UserRole,
    };
    return {
      token: signToken(claimsPayload),
      user: { ...claimsPayload, exp: Math.floor(Date.now() / 1000) + 86_400 },
      tenantId,
    };
  }

  loginBusinessOwner(email: string, password: string): { token: string; user: AuthClaims } {
    const row = this.db
      .prepare('SELECT id, tenant_id, email, name, role, password_hash FROM users WHERE email = ?')
      .get(email.toLowerCase()) as
      | { id: string; tenant_id: string; email: string; name: string; role: UserRole; password_hash: string | null }
      | undefined;

    if (!row || !row.password_hash || !verifyPassword(password, row.password_hash)) {
      throw new Error('Invalid email or password.');
    }
    if (row.role === 'management_admin') {
      throw new Error('Use the Management Console sign-in for administrator accounts.');
    }

    const claimsPayload = {
      userId: row.id,
      tenantId: row.tenant_id,
      email: row.email,
      name: row.name,
      role: row.role,
    };
    return {
      token: signToken(claimsPayload),
      user: { ...claimsPayload, exp: Math.floor(Date.now() / 1000) + 86_400 },
    };
  }

  createOAuthAuthorizationCode(params: {
    clientId: string;
    redirectUri: string;
    email: string;
    name: string;
    companyName?: string;
    codeChallenge?: string;
  }): string {
    const normalizedEmail = params.email.toLowerCase();
    let user = this.db
      .prepare('SELECT id, tenant_id, email, name, role FROM users WHERE email = ?')
      .get(normalizedEmail) as
      | { id: string; tenant_id: string; email: string; name: string; role: UserRole }
      | undefined;

    if (!user) {
      const now = new Date().toISOString();
      const tenantId = `tenant_${crypto.randomUUID().slice(0, 10)}`;
      const company = params.companyName?.trim() || `${params.name} Workspace`;
      const slug = `${company.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${crypto.randomBytes(2).toString('hex')}`;
      const userId = `usr_oauth_${crypto.randomUUID().slice(0, 8)}`;

      this.db
        .prepare('INSERT INTO tenants (id, slug, name, plan, status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(tenantId, slug, company, 'oauth_business', 'active', now);

      this.db
        .prepare(
          'INSERT INTO users (id, tenant_id, email, name, role, oauth_provider, oauth_sub, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run(userId, tenantId, normalizedEmail, params.name, 'business_owner', 'siteworks_oauth2', `sub_${userId}`, now);

      user = {
        id: userId,
        tenant_id: tenantId,
        email: normalizedEmail,
        name: params.name,
        role: 'business_owner',
      };
    } else if (user.role === 'management_admin') {
      throw new Error('Management admin accounts require direct passcode verification.');
    }

    const code = `sw_code_${crypto.randomBytes(18).toString('base64url')}`;
    this.oauthCodes.set(code, {
      code,
      clientId: params.clientId,
      redirectUri: params.redirectUri,
      userId: user.id,
      tenantId: user.tenant_id,
      email: user.email,
      name: user.name,
      role: user.role,
      codeChallenge: params.codeChallenge,
      expiresAt: Date.now() + 300_000,
    });
    return code;
  }

  exchangeOAuthCode(params: {
    code: string;
    clientId: string;
    codeVerifier?: string;
  }): { access_token: string; token_type: 'Bearer'; expires_in: number; user: AuthClaims } {
    const record = this.oauthCodes.get(params.code);
    if (!record || Date.now() > record.expiresAt) {
      throw new Error('OAuth authorization code is invalid or expired.');
    }
    if (record.clientId !== params.clientId) {
      throw new Error('OAuth client_id mismatch.');
    }
    if (record.codeChallenge) {
      if (!params.codeVerifier) {
        throw new Error('Missing PKCE code_verifier.');
      }
      const computed = crypto.createHash('sha256').update(params.codeVerifier).digest('base64url');
      if (computed !== record.codeChallenge) {
        throw new Error('PKCE code_verifier validation failed.');
      }
    }

    this.oauthCodes.delete(params.code);
    const claimsPayload = {
      userId: record.userId,
      tenantId: record.tenantId,
      email: record.email,
      name: record.name,
      role: record.role,
    };
    const token = signToken(claimsPayload);
    return {
      access_token: token,
      token_type: 'Bearer',
      expires_in: 86_400,
      user: { ...claimsPayload, exp: Math.floor(Date.now() / 1000) + 86_400 },
    };
  }

  getGoogleClientId(): string | null {
    const raw = process.env.GOOGLE_CLIENT_ID?.trim() || process.env.OAUTH_CLIENT_ID?.trim();
    if (!raw || raw === 'MY_GOOGLE_CLIENT_ID' || raw === 'MY_OAUTH_CLIENT_ID') {
      return null;
    }
    return raw.length > 0 ? raw : null;
  }

  verifyAndProvisionGoogleUser(payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    email?: string;
    email_verified?: string | boolean;
    name?: string;
    exp?: string | number;
  }): { token: string; user: AuthClaims } {
    const expectedClientId = this.getGoogleClientId();
    if (!expectedClientId) {
      throw new Error('GOOGLE_CLIENT_ID_NOT_CONFIGURED');
    }
    if (payload.aud !== expectedClientId) {
      throw new Error('Google token audience does not match configured Client ID.');
    }
    if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
      throw new Error('Invalid Google token issuer.');
    }
    if (payload.email_verified !== 'true' && payload.email_verified !== true) {
      throw new Error('Google account email is not verified.');
    }
    const expNum = Number(payload.exp || 0);
    if (!expNum || expNum <= Math.floor(Date.now() / 1000)) {
      throw new Error('Google ID token has expired.');
    }
    if (!payload.email || !payload.sub) {
      throw new Error('Google token is missing required email or subject claims.');
    }

    const normalizedEmail = payload.email.toLowerCase();
    const displayName = (payload.name || normalizedEmail.split('@')[0]).slice(0, 80);

    let user = this.db
      .prepare('SELECT id, tenant_id, email, name, role FROM users WHERE email = ?')
      .get(normalizedEmail) as
      | { id: string; tenant_id: string; email: string; name: string; role: UserRole }
      | undefined;

    if (!user) {
      const now = new Date().toISOString();
      const tenantId = `tenant_${crypto.randomUUID().slice(0, 10)}`;
      const slug = `${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${crypto.randomBytes(2).toString('hex')}`;
      const userId = `usr_google_${crypto.randomUUID().slice(0, 8)}`;

      const txn = this.db.transaction(() => {
        this.db
          .prepare('INSERT INTO tenants (id, slug, name, plan, status, created_at) VALUES (?, ?, ?, ?, ?, ?)')
          .run(tenantId, slug, `${displayName} Workspace`, 'google_signin', 'active', now);

        this.db
          .prepare(
            'INSERT INTO users (id, tenant_id, email, name, role, oauth_provider, oauth_sub, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .run(userId, tenantId, normalizedEmail, displayName, 'business_owner', 'google', payload.sub, now);
      });
      txn();

      user = {
        id: userId,
        tenant_id: tenantId,
        email: normalizedEmail,
        name: displayName,
        role: 'business_owner',
      };
    } else if (user.role === 'management_admin') {
      throw new Error('Management admin accounts require direct passcode verification in the Management tab.');
    }

    const claimsPayload = {
      userId: user.id,
      tenantId: user.tenant_id,
      email: user.email,
      name: user.name,
      role: user.role,
    };
    return {
      token: signToken(claimsPayload),
      user: { ...claimsPayload, exp: Math.floor(Date.now() / 1000) + 86_400 },
    };
  }

  async signInWithGoogleCredential(idToken: string): Promise<{ token: string; user: AuthClaims }> {
    const clientId = this.getGoogleClientId();
    if (!clientId) {
      throw new Error('GOOGLE_CLIENT_ID_NOT_CONFIGURED');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    let response: Response;
    try {
      response = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
        { signal: controller.signal }
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new Error('Invalid or expired Google Sign-In credential.');
    }

    const payload = (await response.json()) as {
      aud?: string;
      iss?: string;
      sub?: string;
      email?: string;
      email_verified?: string | boolean;
      name?: string;
      exp?: string | number;
    };

    return this.verifyAndProvisionGoogleUser(payload);
  }
}
