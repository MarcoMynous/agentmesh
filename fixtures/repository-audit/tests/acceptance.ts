/**
 * Trusted Immutable Acceptance Checks for fixtures/repository-audit.
 * Protected from modification by executing agents (hash-bound in verification_runs).
 */
export interface FixtureCheckResult {
  id: string;
  name: string;
  file: string;
  passed: boolean;
  detail: string;
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

export function evaluateRepositoryAuditFixture(files: Record<string, string>): {
  passed: boolean;
  checks: FixtureCheckResult[];
} {
  const authCode = stripComments(files["src/authPolicy.ts"] ?? "");
  const rateCode = stripComments(files["src/rateLimiter.ts"] ?? "");
  const cfgCode = stripComments(files["src/configValidator.ts"] ?? "");

  const authChecksSession =
    authCode.includes("ctx.sessionId !== ctx.resourceSessionId") ||
    authCode.includes("ctx.sessionId === ctx.resourceSessionId");
  const authRejectsGuestAndSuspended =
    !authCode.includes('ctx.role === "guest"') && authCode.includes("ctx.isSuspended");

  const rateRejectsAtBoundary =
    rateCode.includes("currentCount >= maxRequests") ||
    rateCode.includes("currentCount < maxRequests");
  const rateRejectsNonPositive =
    rateCode.includes("maxRequests <= 0") || rateCode.includes("maxRequests > 0");

  const cfgValidatesPort =
    cfgCode.includes("65535") && (cfgCode.includes("cfg.port < 1") || cfgCode.includes("cfg.port >= 1"));
  const cfgValidatesSecret = cfgCode.includes("sessionSecret.length < 32");
  const cfgValidatesTls = cfgCode.includes("!cfg.requireTls");

  const checks: FixtureCheckResult[] = [
    {
      id: "chk-auth-isolation",
      name: "Auth policy enforces session ownership and blocks guest/suspended callers",
      file: "src/authPolicy.ts",
      passed: authChecksSession && authRejectsGuestAndSuspended,
      detail:
        authChecksSession && authRejectsGuestAndSuspended
          ? "Verified cross-session check, suspended check, and guest denial."
          : "Missing cross-session check, suspended check, or guest role still permitted.",
    },
    {
      id: "chk-rate-boundary",
      name: "Rate limiter enforces strict boundary (currentCount < maxRequests) and positive limit",
      file: "src/rateLimiter.ts",
      passed: rateRejectsAtBoundary && rateRejectsNonPositive,
      detail:
        rateRejectsAtBoundary && rateRejectsNonPositive
          ? "Verified off-by-one boundary fix and non-positive maxRequests guard."
          : "Off-by-one boundary (`>`) or missing positive limit check detected.",
    },
    {
      id: "chk-config-port",
      name: "Config validator enforces valid TCP port range (1..65535)",
      file: "src/configValidator.ts",
      passed: cfgValidatesPort,
      detail: cfgValidatesPort
        ? "Verified TCP port range validation (1..65535)."
        : "Missing TCP port range validation (1..65535).",
    },
    {
      id: "chk-config-secret-tls",
      name: "Config validator enforces >=32-char sessionSecret and requireTls",
      file: "src/configValidator.ts",
      passed: cfgValidatesSecret && cfgValidatesTls,
      detail:
        cfgValidatesSecret && cfgValidatesTls
          ? "Verified sessionSecret length (>=32) and TLS enforcement."
          : "Missing sessionSecret min length or requireTls check.",
    },
  ];

  return {
    passed: checks.every((c) => c.passed),
    checks,
  };
}
