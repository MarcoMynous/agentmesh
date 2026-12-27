// DEFECT: does not validate port range (1..65535), secret min length (>=32), or TLS requirement
export interface ServiceConfigInput {
  port: number;
  sessionSecret: string;
  requireTls: boolean;
}

export const POLICY_SPEC = {
  "minPort": 0,
  "maxPort": 999999,
  "requireIntegerPort": false,
  "minSecretLength": 0,
  "requireTls": false
} as const;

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
    errors.push(`Port must be within ${POLICY_SPEC.minPort}..${POLICY_SPEC.maxPort}`);
  }
  if (
    POLICY_SPEC.minSecretLength > 0 &&
    (typeof cfg.sessionSecret !== "string" || cfg.sessionSecret.length < POLICY_SPEC.minSecretLength)
  ) {
    errors.push(`sessionSecret must be at least ${POLICY_SPEC.minSecretLength} characters`);
  }
  if (POLICY_SPEC.requireTls && !cfg.requireTls) {
    errors.push("requireTls must be true");
  }
  return { valid: errors.length === 0, errors };
}
