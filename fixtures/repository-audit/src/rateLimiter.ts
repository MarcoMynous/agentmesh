// DEFECT: allows currentCount === maxRequests and does not reject invalid limits
export const POLICY_SPEC = {
  "rejectNonPositiveLimit": false,
  "rejectNegativeCount": false,
  "allowAtLimit": true
} as const;

export function isWithinRateLimit(currentCount: number, maxRequests: number): boolean {
  if (!Number.isFinite(currentCount) || !Number.isFinite(maxRequests)) return false;
  if (POLICY_SPEC.rejectNonPositiveLimit && maxRequests <= 0) return false;
  if (POLICY_SPEC.rejectNegativeCount && currentCount < 0) return false;
  return POLICY_SPEC.allowAtLimit ? currentCount <= maxRequests : currentCount < maxRequests;
}
