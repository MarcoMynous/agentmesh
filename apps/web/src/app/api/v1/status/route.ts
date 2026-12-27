import { NextResponse } from "next/server";
import { resolveAIProviderConfig } from "@agentmesh/ai";
import { isDatabaseConfigured } from "@agentmesh/database";

export const dynamic = "force-dynamic";

export async function GET() {
  const ai = resolveAIProviderConfig();
  return NextResponse.json({
    databaseConfigured: isDatabaseConfigured(),
    workerConfigured: Boolean(process.env.WORKER_URL && process.env.WORKER_INTERNAL_SECRET),
    ai: {
      available: ai.available,
      provider: ai.provider,
      model: ai.model,
      reason: ai.reason,
    },
    defaultExecutionMode: ai.available ? "live_ai" : "deterministic_fixture",
  });
}
