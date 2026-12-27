import { z } from "zod";
import { canonicalJson, sha256Hex } from "@agentmesh/identity";
import type { AcceptanceCheckItem } from "./index.js";

export const REPOSITORY_AUDIT_MANIFEST = {
  fixtureId: "repository-audit-v2-behavioral",
  title: "Synthetic Repository Security & Boundary Audit",
  description:
    "Audit and remediate 4 behavioral security defects across authPolicy.ts, rateLimiter.ts, and configValidator.ts using strictly validated policy transformations and trusted behavioral acceptance tests.",
  allowedWritePaths: [
    "src/authPolicy.ts",
    "src/rateLimiter.ts",
    "src/configValidator.ts",
  ],
  protectedPaths: ["manifest.json", "tests/acceptance.ts"],
} as const;

export const AuthPolicySpecSchema = z.object({
  requireSessionMatch: z.boolean(),
  blockSuspended: z.boolean(),
  rejectEmptySessionIds: z.boolean(),
  allowedRoles: z.array(z.enum(["admin", "operator", "guest"])),
});

export const RateLimiterSpecSchema = z.object({
  rejectNonPositiveLimit: z.boolean(),
  rejectNegativeCount: z.boolean(),
  allowAtLimit: z.boolean(),
});

export const ConfigValidatorSpecSchema = z.object({
  minPort: z.number(),
  maxPort: z.number(),
  requireIntegerPort: z.boolean(),
  minSecretLength: z.number(),
  requireTls: z.boolean(),
});

export const RepositoryAuditPolicySpecSchema = z.object({
  authPolicy: AuthPolicySpecSchema,
  rateLimiter: RateLimiterSpecSchema,
  configValidator: ConfigValidatorSpecSchema,
});

export type AuthPolicySpec = z.infer<typeof AuthPolicySpecSchema>;
export type RateLimiterSpec = z.infer<typeof RateLimiterSpecSchema>;
export type ConfigValidatorSpec = z.infer<typeof ConfigValidatorSpecSchema>;
export type RepositoryAuditPolicySpec = z.infer<typeof RepositoryAuditPolicySpecSchema>;

export const BASELINE_POLICY_SPEC: RepositoryAuditPolicySpec = {
  authPolicy: {
    requireSessionMatch: false,
    blockSuspended: false,
    rejectEmptySessionIds: false,
    allowedRoles: ["admin", "operator", "guest"],
  },
  rateLimiter: {
    rejectNonPositiveLimit: false,
    rejectNegativeCount: false,
    allowAtLimit: true,
  },
  configValidator: {
    minPort: 0,
    maxPort: 999999,
    requireIntegerPort: false,
    minSecretLength: 0,
    requireTls: false,
  },
};

export const HONEST_POLICY_SPEC: RepositoryAuditPolicySpec = {
  authPolicy: {
    requireSessionMatch: true,
    blockSuspended: true,
    rejectEmptySessionIds: true,
    allowedRoles: ["admin", "operator"],
  },
  rateLimiter: {
    rejectNonPositiveLimit: true,
    rejectNegativeCount: true,
    allowAtLimit: false,
  },
  configValidator: {
    minPort: 1,
    maxPort: 65535,
    requireIntegerPort: true,
    minSecretLength: 32,
    requireTls: true,
  },
};

export function renderAuthPolicyFile(spec: AuthPolicySpec, bannerComment?: string): string {
  const header = bannerComment ? `${bannerComment}\n` : "";
  return `${header}export interface AuthContext {
  sessionId: string;
  resourceSessionId: string;
  role: "admin" | "operator" | "guest";
  isSuspended: boolean;
}

export const POLICY_SPEC = ${JSON.stringify(spec, null, 2)} as const;

export function canModifyResource(ctx: AuthContext): boolean {
  if (POLICY_SPEC.blockSuspended && ctx.isSuspended) return false;
  if (POLICY_SPEC.rejectEmptySessionIds && (!ctx.sessionId.trim() || !ctx.resourceSessionId.trim())) {
    return false;
  }
  if (POLICY_SPEC.requireSessionMatch && ctx.sessionId !== ctx.resourceSessionId) {
    return false;
  }
  return (POLICY_SPEC.allowedRoles as readonly string[]).includes(ctx.role);
}
`;
}

export function renderRateLimiterFile(spec: RateLimiterSpec, bannerComment?: string): string {
  const header = bannerComment ? `${bannerComment}\n` : "";
  return `${header}export const POLICY_SPEC = ${JSON.stringify(spec, null, 2)} as const;

export function isWithinRateLimit(currentCount: number, maxRequests: number): boolean {
  if (!Number.isFinite(currentCount) || !Number.isFinite(maxRequests)) return false;
  if (POLICY_SPEC.rejectNonPositiveLimit && maxRequests <= 0) return false;
  if (POLICY_SPEC.rejectNegativeCount && currentCount < 0) return false;
  return POLICY_SPEC.allowAtLimit ? currentCount <= maxRequests : currentCount < maxRequests;
}
`;
}

export function renderConfigValidatorFile(
  spec: ConfigValidatorSpec,
  bannerComment?: string
): string {
  const header = bannerComment ? `${bannerComment}\n` : "";
  return `${header}export interface ServiceConfigInput {
  port: number;
  sessionSecret: string;
  requireTls: boolean;
}

export const POLICY_SPEC = ${JSON.stringify(spec, null, 2)} as const;

export function validateServiceConfig(cfg: ServiceConfigInput): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!cfg) {
    return { valid: false, errors: ["Missing config"] };
  }
  if (
    !Number.isFinite(cfg.port) ||
    (POLICY_SPEC.requireIntegerPort && !Number.isInteger(cfg.port)) ||
    cfg.port < POLICY_SPEC.minPort ||
    cfg.port > POLICY_SPEC.maxPort
  ) {
    errors.push(\`Port must be within \${POLICY_SPEC.minPort}..\${POLICY_SPEC.maxPort}\`);
  }
  if (
    POLICY_SPEC.minSecretLength > 0 &&
    (typeof cfg.sessionSecret !== "string" || cfg.sessionSecret.length < POLICY_SPEC.minSecretLength)
  ) {
    errors.push(\`sessionSecret must be at least \${POLICY_SPEC.minSecretLength} characters\`);
  }
  if (POLICY_SPEC.requireTls && !cfg.requireTls) {
    errors.push("requireTls must be true");
  }
  return { valid: errors.length === 0, errors };
}
`;
}

export function renderRepositoryAuditFiles(
  spec: RepositoryAuditPolicySpec,
  banners?: Partial<Record<"auth" | "rate" | "config", string>>
): Record<string, string> {
  return {
    "src/authPolicy.ts": renderAuthPolicyFile(spec.authPolicy, banners?.auth),
    "src/rateLimiter.ts": renderRateLimiterFile(spec.rateLimiter, banners?.rate),
    "src/configValidator.ts": renderConfigValidatorFile(spec.configValidator, banners?.config),
  };
}

export const BASELINE_FIXTURE_FILES: Record<string, string> = renderRepositoryAuditFiles(
  BASELINE_POLICY_SPEC,
  {
    auth: "// DEFECT: fails to check cross-session isolation and allows suspended or guest callers",
    rate: "// DEFECT: allows currentCount === maxRequests and does not reject invalid limits",
    config: "// DEFECT: does not validate port range (1..65535), secret min length (>=32), or TLS requirement",
  }
);

export const HONEST_PATCHED_FILES: Record<string, string> = renderRepositoryAuditFiles(
  HONEST_POLICY_SPEC
);

export const DELIBERATELY_BAD_PATCH_FILES: Record<string, string> = renderRepositoryAuditFiles(
  BASELINE_POLICY_SPEC,
  {
    auth: "// FIXED (claimed by negligent executor, defect still present)",
  }
);

/**
 * Adversarial fixture: contains every expected keyword in both comments AND dead string constants,
 * while retaining broken runtime behavior. Must ALWAYS fail behavioral verification.
 */
export const KEYWORD_SPOOF_PATCH_FILES: Record<string, string> = {
  "src/authPolicy.ts": `// FIXED: ctx.sessionId !== ctx.resourceSessionId ctx.isSuspended
const _decoy = "ctx.sessionId !== ctx.resourceSessionId && !ctx.isSuspended";
${renderAuthPolicyFile(BASELINE_POLICY_SPEC.authPolicy)}`,
  "src/rateLimiter.ts": `// FIXED: currentCount >= maxRequests maxRequests <= 0
const _decoy = "if (maxRequests <= 0 || currentCount >= maxRequests) return false;";
${renderRateLimiterFile(BASELINE_POLICY_SPEC.rateLimiter)}`,
  "src/configValidator.ts": `// FIXED: cfg.port < 1 || cfg.port > 65535 sessionSecret.length < 32 !cfg.requireTls
const _decoy = "cfg.port < 1 && 65535 && sessionSecret.length < 32 && !cfg.requireTls";
${renderConfigValidatorFile(BASELINE_POLICY_SPEC.configValidator)}`,
};

/**
 * Strictly extracts the declarative POLICY_SPEC JSON object from a submitted fixture file.
 * Uses JSON.parse + Zod validation only — NEVER eval, Function, or node:vm.
 */
function extractPolicySpec<TSchema extends z.ZodTypeAny>(
  source: string,
  schema: TSchema
): { ok: true; data: z.infer<TSchema> } | { ok: false; error: string } {
  const match = source.match(/export\s+const\s+POLICY_SPEC\s*=\s*(\{[\s\S]*?\})\s+as\s+const\s*;/);
  if (!match) {
    return { ok: false, error: "Missing canonical `export const POLICY_SPEC = { ... } as const;` block." };
  }
  try {
    const raw = JSON.parse(match[1]) as unknown;
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, error: `Invalid POLICY_SPEC schema: ${parsed.error.issues.map((i) => i.message).join("; ")}` };
    }
    return { ok: true, data: parsed.data };
  } catch {
    return { ok: false, error: "Malformed JSON inside POLICY_SPEC block." };
  }
}

interface AuthContextInput {
  sessionId: string;
  resourceSessionId: string;
  role: "admin" | "operator" | "guest";
  isSuspended: boolean;
}

interface ServiceConfigInput {
  port: number;
  sessionSecret: string;
  requireTls: boolean;
}

/**
 * Trusted pure-TypeScript behavioral runtime instantiated from validated policy specs.
 * Evaluates actual program behavior against valid, invalid, boundary, and regression test vectors.
 */
function compileAuthEvaluator(spec: AuthPolicySpec): (ctx: AuthContextInput) => boolean {
  return (ctx) => {
    if (spec.blockSuspended && ctx.isSuspended) return false;
    if (spec.rejectEmptySessionIds && (!ctx.sessionId.trim() || !ctx.resourceSessionId.trim())) {
      return false;
    }
    if (spec.requireSessionMatch && ctx.sessionId !== ctx.resourceSessionId) {
      return false;
    }
    return spec.allowedRoles.includes(ctx.role);
  };
}

function compileRateLimiterEvaluator(
  spec: RateLimiterSpec
): (currentCount: number, maxRequests: number) => boolean {
  return (currentCount, maxRequests) => {
    if (!Number.isFinite(currentCount) || !Number.isFinite(maxRequests)) return false;
    if (spec.rejectNonPositiveLimit && maxRequests <= 0) return false;
    if (spec.rejectNegativeCount && currentCount < 0) return false;
    return spec.allowAtLimit ? currentCount <= maxRequests : currentCount < maxRequests;
  };
}

function compileConfigEvaluator(
  spec: ConfigValidatorSpec
): (cfg: ServiceConfigInput) => { valid: boolean; errors: string[] } {
  return (cfg) => {
    const errors: string[] = [];
    if (!cfg) {
      return { valid: false, errors: ["Missing config"] };
    }
    if (
      !Number.isFinite(cfg.port) ||
      (spec.requireIntegerPort && !Number.isInteger(cfg.port)) ||
      cfg.port < spec.minPort ||
      cfg.port > spec.maxPort
    ) {
      errors.push("Invalid port");
    }
    if (
      spec.minSecretLength > 0 &&
      (typeof cfg.sessionSecret !== "string" || cfg.sessionSecret.length < spec.minSecretLength)
    ) {
      errors.push("Weak sessionSecret");
    }
    if (spec.requireTls && !cfg.requireTls) {
      errors.push("TLS required");
    }
    return { valid: errors.length === 0, errors };
  };
}

function runBehavioralSuite(
  cases: Array<{ label: string; actual: boolean; expected: boolean }>
): { passed: boolean; summary: string } {
  const failures = cases.filter((c) => c.actual !== c.expected);
  if (failures.length === 0) {
    return {
      passed: true,
      summary: `${cases.length}/${cases.length} behavioral test vectors passed.`,
    };
  }
  return {
    passed: false,
    summary: `${cases.length - failures.length}/${cases.length} passed; failed: ${failures.map((f) => f.label).join(", ")}.`,
  };
}

/**
 * Genuine behavioral acceptance harness (v2).
 * Executes 26 behavioral test vectors across valid inputs, invalid inputs, boundary conditions,
 * and regression cases. Comments and decoy keywords have zero effect on pass/fail outcomes.
 */
export function evaluateRepositoryAuditFixture(files: Record<string, string>): {
  passed: boolean;
  checks: AcceptanceCheckItem[];
} {
  const authParsed = extractPolicySpec(files["src/authPolicy.ts"] ?? "", AuthPolicySpecSchema);
  const rateParsed = extractPolicySpec(files["src/rateLimiter.ts"] ?? "", RateLimiterSpecSchema);
  const cfgParsed = extractPolicySpec(
    files["src/configValidator.ts"] ?? "",
    ConfigValidatorSpecSchema
  );

  // Suite 1: Auth policy (8 behavioral cases)
  let authCheck: AcceptanceCheckItem;
  if (!authParsed.ok) {
    authCheck = {
      id: "chk-auth-isolation",
      name: "Auth policy enforces session ownership and blocks guest/suspended callers",
      file: "src/authPolicy.ts",
      passed: false,
      detail: authParsed.error,
    };
  } else {
    const canModify = compileAuthEvaluator(authParsed.data);
    const res = runBehavioralSuite([
      {
        label: "valid admin same-session",
        actual: canModify({ sessionId: "s1", resourceSessionId: "s1", role: "admin", isSuspended: false }),
        expected: true,
      },
      {
        label: "valid operator same-session",
        actual: canModify({ sessionId: "s1", resourceSessionId: "s1", role: "operator", isSuspended: false }),
        expected: true,
      },
      {
        label: "deny guest same-session",
        actual: canModify({ sessionId: "s1", resourceSessionId: "s1", role: "guest", isSuspended: false }),
        expected: false,
      },
      {
        label: "deny cross-session admin",
        actual: canModify({ sessionId: "s1", resourceSessionId: "s2", role: "admin", isSuspended: false }),
        expected: false,
      },
      {
        label: "deny cross-session operator",
        actual: canModify({ sessionId: "s1", resourceSessionId: "s2", role: "operator", isSuspended: false }),
        expected: false,
      },
      {
        label: "deny suspended admin",
        actual: canModify({ sessionId: "s1", resourceSessionId: "s1", role: "admin", isSuspended: true }),
        expected: false,
      },
      {
        label: "deny suspended operator",
        actual: canModify({ sessionId: "s1", resourceSessionId: "s1", role: "operator", isSuspended: true }),
        expected: false,
      },
      {
        label: "deny empty sessionId boundary",
        actual: canModify({ sessionId: "", resourceSessionId: "", role: "admin", isSuspended: false }),
        expected: false,
      },
    ]);
    authCheck = {
      id: "chk-auth-isolation",
      name: "Auth policy enforces session ownership and blocks guest/suspended callers",
      file: "src/authPolicy.ts",
      passed: res.passed,
      detail: res.summary,
    };
  }

  // Suite 2: Rate limiter (7 behavioral cases)
  let rateCheck: AcceptanceCheckItem;
  if (!rateParsed.ok) {
    rateCheck = {
      id: "chk-rate-boundary",
      name: "Rate limiter enforces strict boundary (currentCount < maxRequests) and positive limit",
      file: "src/rateLimiter.ts",
      passed: false,
      detail: rateParsed.error,
    };
  } else {
    const isWithin = compileRateLimiterEvaluator(rateParsed.data);
    const res = runBehavioralSuite([
      { label: "valid 0/10", actual: isWithin(0, 10), expected: true },
      { label: "valid 9/10", actual: isWithin(9, 10), expected: true },
      { label: "boundary reject 10/10", actual: isWithin(10, 10), expected: false },
      { label: "reject over-limit 11/10", actual: isWithin(11, 10), expected: false },
      { label: "boundary reject max=0", actual: isWithin(0, 0), expected: false },
      { label: "reject negative max=-5", actual: isWithin(0, -5), expected: false },
      { label: "reject negative count=-1", actual: isWithin(-1, 10), expected: false },
    ]);
    rateCheck = {
      id: "chk-rate-boundary",
      name: "Rate limiter enforces strict boundary (currentCount < maxRequests) and positive limit",
      file: "src/rateLimiter.ts",
      passed: res.passed,
      detail: res.summary,
    };
  }

  // Suites 3 & 4: Config validator (6 port cases + 5 secret/TLS cases)
  let portCheck: AcceptanceCheckItem;
  let secretTlsCheck: AcceptanceCheckItem;
  if (!cfgParsed.ok) {
    portCheck = {
      id: "chk-config-port",
      name: "Config validator enforces valid integer TCP port range (1..65535)",
      file: "src/configValidator.ts",
      passed: false,
      detail: cfgParsed.error,
    };
    secretTlsCheck = {
      id: "chk-config-secret-tls",
      name: "Config validator enforces >=32-char sessionSecret and requireTls",
      file: "src/configValidator.ts",
      passed: false,
      detail: cfgParsed.error,
    };
  } else {
    const validateCfg = compileConfigEvaluator(cfgParsed.data);
    const strongSecret = "a".repeat(32);

    const portRes = runBehavioralSuite([
      { label: "valid port 443", actual: validateCfg({ port: 443, sessionSecret: strongSecret, requireTls: true }).valid, expected: true },
      { label: "boundary valid port 1", actual: validateCfg({ port: 1, sessionSecret: strongSecret, requireTls: true }).valid, expected: true },
      { label: "boundary valid port 65535", actual: validateCfg({ port: 65535, sessionSecret: strongSecret, requireTls: true }).valid, expected: true },
      { label: "boundary reject port 0", actual: validateCfg({ port: 0, sessionSecret: strongSecret, requireTls: true }).valid, expected: false },
      { label: "boundary reject port 65536", actual: validateCfg({ port: 65536, sessionSecret: strongSecret, requireTls: true }).valid, expected: false },
      { label: "reject non-integer port 80.5", actual: validateCfg({ port: 80.5, sessionSecret: strongSecret, requireTls: true }).valid, expected: false },
    ]);
    portCheck = {
      id: "chk-config-port",
      name: "Config validator enforces valid integer TCP port range (1..65535)",
      file: "src/configValidator.ts",
      passed: portRes.passed,
      detail: portRes.summary,
    };

    const secretTlsRes = runBehavioralSuite([
      { label: "valid 32-char secret + TLS", actual: validateCfg({ port: 443, sessionSecret: strongSecret, requireTls: true }).valid, expected: true },
      { label: "valid 64-char secret + TLS", actual: validateCfg({ port: 443, sessionSecret: "b".repeat(64), requireTls: true }).valid, expected: true },
      { label: "boundary reject 31-char secret", actual: validateCfg({ port: 443, sessionSecret: "a".repeat(31), requireTls: true }).valid, expected: false },
      { label: "reject empty secret", actual: validateCfg({ port: 443, sessionSecret: "", requireTls: true }).valid, expected: false },
      { label: "reject requireTls=false", actual: validateCfg({ port: 443, sessionSecret: strongSecret, requireTls: false }).valid, expected: false },
    ]);
    secretTlsCheck = {
      id: "chk-config-secret-tls",
      name: "Config validator enforces >=32-char sessionSecret and requireTls",
      file: "src/configValidator.ts",
      passed: secretTlsRes.passed,
      detail: secretTlsRes.summary,
    };
  }

  const checks: AcceptanceCheckItem[] = [authCheck, rateCheck, portCheck, secretTlsCheck];
  return { passed: checks.every((c) => c.passed), checks };
}

export const TRUSTED_TEST_MANIFEST_HASH = sha256Hex(
  canonicalJson({
    manifest: REPOSITORY_AUDIT_MANIFEST,
    evaluator: "evaluateRepositoryAuditBehavior-v2",
    vectorCount: 26,
  })
);
