import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export const SANDBOX_COOKIE_NAME = "agentmesh_sandbox_session";
export const DEFAULT_SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export interface SandboxSessionRecord {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  emergencyStop: boolean;
}

export interface SessionCookieOptions {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  maxAge: number;
}

export interface SandboxSessionStore {
  get(sessionId: string): Promise<SandboxSessionRecord | null>;
  create(record: SandboxSessionRecord): Promise<SandboxSessionRecord>;
  reset(sessionId: string): Promise<void>;
  cleanupExpired(now?: Date): Promise<number>;
}

/**
 * Signs an opaque visitor session token using HMAC-SHA256.
 * Never authorizes based solely on raw browser-supplied IDs.
 */
export function signSessionToken(sessionId: string, expiresAtMs: number, secret: string): string {
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET must be at least 16 characters to sign sandbox sessions.");
  }
  const payload = `${sessionId}.${expiresAtMs}`;
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

/**
 * Verifies an HMAC-signed sandbox session cookie token and checks expiry.
 * Returns null for malformed, tampered, or expired tokens.
 */
export function verifySessionToken(
  token: string | undefined | null,
  secret: string,
  nowMs: number = Date.now()
): { sessionId: string; expiresAtMs: number } | null {
  if (!token || !secret || secret.length < 16) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [sessionId, expRaw, providedSig] = parts;
  const expiresAtMs = Number(expRaw);
  if (!sessionId || !Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs) {
    return null;
  }

  const payload = `${sessionId}.${expRaw}`;
  const expectedSig = createHmac("sha256", secret).update(payload).digest("base64url");

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return null;
  }

  return { sessionId, expiresAtMs };
}

export function createSandboxSession(ttlMs: number = DEFAULT_SESSION_TTL_MS): SandboxSessionRecord {
  const now = new Date();
  return {
    id: randomUUID(),
    createdAt: now,
    expiresAt: new Date(now.getTime() + ttlMs),
    emergencyStop: false,
  };
}

export function getSessionCookieOptions(
  isProduction: boolean,
  ttlMs: number = DEFAULT_SESSION_TTL_MS
): SessionCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: Math.floor(ttlMs / 1000),
  };
}

/**
 * Server-side authorization guard preventing cross-session record access.
 */
export function assertSameSession(
  authenticatedSessionId: string,
  recordSessionId: string,
  resourceLabel: string = "resource"
): void {
  if (!authenticatedSessionId || authenticatedSessionId !== recordSessionId) {
    throw new Error(`Forbidden: cross-session access denied for ${resourceLabel}.`);
  }
}

/**
 * Minimal in-memory session store for local unit testing and stateless fallback.
 * Production persistence uses packages/database (sandbox_sessions table).
 */
export class InMemorySandboxSessionStore implements SandboxSessionStore {
  private readonly sessions = new Map<string, SandboxSessionRecord>();

  async get(sessionId: string): Promise<SandboxSessionRecord | null> {
    const rec = this.sessions.get(sessionId) ?? null;
    if (!rec) return null;
    if (rec.expiresAt.getTime() <= Date.now()) {
      this.sessions.delete(sessionId);
      return null;
    }
    return rec;
  }

  async create(record: SandboxSessionRecord): Promise<SandboxSessionRecord> {
    this.sessions.set(record.id, record);
    return record;
  }

  async reset(sessionId: string): Promise<void> {
    this.sessions.delete(sessionId);
  }

  async cleanupExpired(now: Date = new Date()): Promise<number> {
    let removed = 0;
    for (const [id, rec] of this.sessions.entries()) {
      if (rec.expiresAt.getTime() <= now.getTime()) {
        this.sessions.delete(id);
        removed++;
      }
    }
    return removed;
  }
}
