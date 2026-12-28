import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createDatabaseClient } from "@agentmesh/database";
import { AttackScenarioTypeSchema } from "@agentmesh/protocol";
import { ATTACK_SCENARIO_CATALOG, AttackLaboratoryService } from "@agentmesh/verification";
import { parseBoundedJson, requireSandboxSession } from "@/lib/identityApi";

export const dynamic = "force-dynamic";

const RunAttackBodySchema = z.union([
  z.object({ runAll: z.literal(true) }),
  z.object({ scenario: AttackScenarioTypeSchema }),
]);

export async function GET(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const db = createDatabaseClient();
  const lab = new AttackLaboratoryService(db);
  const runs = await lab.listRuns(auth.sessionId);

  return NextResponse.json({
    sessionId: auth.sessionId,
    scenarios: ATTACK_SCENARIO_CATALOG,
    runs,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireSandboxSession(req);
  if (!auth.ok) return auth.response;

  const body = await parseBoundedJson(req);
  if (!body.ok) return body.response;
  const parsed = RunAttackBodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid attack request payload.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const db = createDatabaseClient();
  const lab = new AttackLaboratoryService(db);

  try {
    if ("runAll" in parsed.data) {
      const reports = await lab.runAllScenarios(auth.sessionId);
      return NextResponse.json({ sessionId: auth.sessionId, reports }, { status: 201 });
    }
    const report = await lab.runScenario(auth.sessionId, parsed.data.scenario);
    return NextResponse.json({ sessionId: auth.sessionId, report }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Attack experiment execution failed.";
    if (msg.startsWith("DUPLICATE_IN_PROGRESS:")) {
      return NextResponse.json({ error: msg }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
