import { NextRequest, NextResponse } from "next/server";
import { createDatabaseClient, isDatabaseConfigured } from "@agentmesh/database";
import { IdentityService } from "@agentmesh/identity";
import {
  DEFAULT_SESSION_TTL_MS,
  getSessionCookieOptions,
  SANDBOX_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
} from "@agentmesh/sandbox";

const MAX_BODY_BYTES = 32 * 1024; // 32 KB request body limit
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 120;

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function getSessionSecret(): string | null {
  const s = process.env.SESSION_SECRET?.trim();
  return s && s.length >= 16 ? s : null;
}

export function getIdentityService(): IdentityService | null {
  if (!isDatabaseConfigured()) return null;
  const db = createDatabaseClient();
  return new IdentityService(db);
}

export function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  bucket.count++;
  return true;
}

export async function parseBoundedJson(
  req: NextRequest
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > MAX_BODY_BYTES) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Request body exceeds 32 KB limit." }, { status: 413 }),
    };
  }
  try {
    const raw = await req.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Request body exceeds 32 KB limit." }, { status: 413 }),
      };
    }
    return { ok: true, data: raw ? JSON.parse(raw) : {} };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Malformed JSON payload." }, { status: 400 }),
    };
  }
}

/**
 * Resolves and verifies the server-signed visitor sandbox session cookie.
 * Never trusts client-supplied session or agent IDs without HMAC + DB verification.
 */
export async function requireSandboxSession(req: NextRequest): Promise<
  | { ok: true; sessionId: string; service: IdentityService }
  | { ok: false; response: NextResponse }
> {
  const service = getIdentityService();
  const secret = getSessionSecret();
  if (!service || !secret) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Database-backed identity service is not configured in this environment." },
        { status: 503 }
      ),
    };
  }

  const cookieVal = req.cookies.get(SANDBOX_COOKIE_NAME)?.value;
  const verified = verifySessionToken(cookieVal, secret);
  if (!verified) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Valid sandbox session cookie required. Call POST /api/v1/sessions first." },
        { status: 401 }
      ),
    };
  }

  if (!checkRateLimit(verified.sessionId)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 }),
    };
  }

  const activeSession = await service.getActiveSession(verified.sessionId);
  if (!activeSession) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sandbox session expired or not found." },
        { status: 401 }
      ),
    };
  }

  return { ok: true, sessionId: activeSession.id, service };
}

export function attachSessionCookie(res: NextResponse, sessionId: string, expiresAtMs: number): void {
  const secret = getSessionSecret();
  if (!secret) return;
  const token = signSessionToken(sessionId, expiresAtMs, secret);
  const opts = getSessionCookieOptions(process.env.NODE_ENV === "production", DEFAULT_SESSION_TTL_MS);
  res.cookies.set(SANDBOX_COOKIE_NAME, token, opts);
}
