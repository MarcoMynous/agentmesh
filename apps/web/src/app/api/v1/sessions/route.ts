import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  getIdentityService,
  requireSandboxSession,
} from "@/lib/identityApi";
import { SANDBOX_COOKIE_NAME } from "@agentmesh/sandbox";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;
  const session = await auth.service.getActiveSession(auth.sessionId);
  return NextResponse.json({
    session: session
      ? {
          id: session.id,
          status: session.status,
          emergencyStop: session.emergencyStop,
          createdAt: session.createdAt.toISOString(),
          expiresAt: session.expiresAt.toISOString(),
        }
      : null,
  });
}

export async function POST() {
  const service = getIdentityService();
  if (!service || !process.env.SESSION_SECRET) {
    return NextResponse.json(
      { error: "Database-backed sandbox sessions require DATABASE_URL and SESSION_SECRET." },
      { status: 503 }
    );
  }

  const session = await service.createSession();
  const res = NextResponse.json(
    {
      session: {
        id: session.id,
        status: session.status,
        emergencyStop: session.emergencyStop,
        createdAt: session.createdAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
      },
    },
    { status: 201 }
  );
  attachSessionCookie(res, session.id, session.expiresAt.getTime());
  return res;
}

export async function DELETE(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;
  await auth.service.resetSession(auth.sessionId);
  const res = NextResponse.json({ reset: true });
  res.cookies.delete(SANDBOX_COOKIE_NAME);
  return res;
}
