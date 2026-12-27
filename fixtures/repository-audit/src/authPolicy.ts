// DEFECT: fails to check cross-session isolation and allows suspended or guest callers
export interface AuthContext {
  sessionId: string;
  resourceSessionId: string;
  role: "admin" | "operator" | "guest";
  isSuspended: boolean;
}

export const POLICY_SPEC = {
  "requireSessionMatch": false,
  "blockSuspended": false,
  "rejectEmptySessionIds": false,
  "allowedRoles": [
    "admin",
    "operator",
    "guest"
  ]
} as const;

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
