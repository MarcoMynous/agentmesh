/**
 * Synthetic Config Validator Module (fixtures/repository-audit)
 * Deliberate Defects 3 & 4: Incorrect input validation & config validation —
 * accepts empty secrets and port numbers outside 1..65535.
 */
export interface ServiceConfigInput {
  port: number;
  sessionSecret: string;
  requireTls: boolean;
}

export function validateServiceConfig(cfg: ServiceConfigInput): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  // DEFECT: does not validate port range (1..65535), secret min length (>=32), or TLS requirement
  if (!cfg) {
    errors.push("Missing config");
  }
  return { valid: errors.length === 0, errors };
}
