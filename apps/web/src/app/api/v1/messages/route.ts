import { NextRequest, NextResponse } from "next/server";
import { parseBoundedJson, requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const body = await parseBoundedJson(req);
  if (!body.ok) return body.response;

  const result = await auth.service.submitSignedMessage(auth.sessionId, body.data);
  if (!result.accepted) {
    const status =
      result.reasonCode === "INVALID_SCHEMA"
        ? 400
        : result.reasonCode === "REPLAYED_NONCE" || result.reasonCode === "DUPLICATE_MESSAGE_ID"
          ? 409
          : result.reasonCode === "CROSS_SESSION_MISMATCH" ||
              result.reasonCode === "SENDER_INACTIVE" ||
              result.reasonCode === "KEY_REVOKED"
            ? 403
            : 401;
    return NextResponse.json(result, { status });
  }

  return NextResponse.json(result, { status: 201 });
}
