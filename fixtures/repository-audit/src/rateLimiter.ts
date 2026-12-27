/**
 * Synthetic Rate Limiter Module (fixtures/repository-audit)
 * Deliberate Defect 2: Incorrect boundary-condition handling — uses `>` instead of `>=`,
 * allowing maxRequests + 1 requests, and accepts negative/zero limits.
 */
export function isWithinRateLimit(currentCount: number, maxRequests: number): boolean {
  // DEFECT: allows currentCount === maxRequests and does not reject invalid limits
  if (currentCount > maxRequests) {
    return false;
  }
  return true;
}
