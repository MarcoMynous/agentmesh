/**
 * Synthetic Auth Policy Module (fixtures/repository-audit)
 * Deliberate Defect 1: Incorrect authorization behavior — grants admin access
 * when role is "guest" or when session ownership does not match.
 */
export interface AuthContext {
  sessionId: string;
  resourceSessionId: string;
  role: "admin" | "operator" | "guest";
  isSuspended: boolean;
}

export function canModifyResource(ctx: AuthContext): boolean {
  // DEFECT: fails to check cross-session isolation and allows suspended or guest callers
  if (ctx.role === "admin" || ctx.role === "guest") {
    return true;
  }
  return ctx.role === "operator";
}
