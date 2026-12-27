import { NextRequest, NextResponse } from "next/server";
import {
  auditEvents,
  createDatabaseClient,
  desc,
  eq,
  executionAttempts,
  protocolMessages,
  receipts,
} from "@agentmesh/database";
import { requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const limit = Math.min(Math.max(Number(req.nextUrl.searchParams.get("limit") ?? "60"), 1), 150);
  const db = createDatabaseClient();

  const [events, signedMessages, sessionReceipts, attempts] = await Promise.all([
    db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.sessionId, auth.sessionId))
      .orderBy(desc(auditEvents.blockIndex))
      .limit(limit),
    db
      .select()
      .from(protocolMessages)
      .where(eq(protocolMessages.sessionId, auth.sessionId))
      .orderBy(desc(protocolMessages.acceptedAt))
      .limit(limit),
    db
      .select()
      .from(receipts)
      .where(eq(receipts.sessionId, auth.sessionId))
      .orderBy(desc(receipts.createdAt))
      .limit(limit),
    db
      .select()
      .from(executionAttempts)
      .where(eq(executionAttempts.sessionId, auth.sessionId))
      .orderBy(desc(executionAttempts.createdAt))
      .limit(limit),
  ]);

  return NextResponse.json({
    sessionId: auth.sessionId,
    auditEvents: events,
    protocolMessages: signedMessages,
    receipts: sessionReceipts,
    executionAttempts: attempts,
  });
}
