/**
 * Trusted Immutable Behavioral Acceptance Checks for fixtures/repository-audit.
 * Protected from modification by executing agents (hash-bound in verification_runs).
 *
 * SECURITY NOTE:
 * Evaluates actual runtime behavior by extracting and strictly schema-validating each file's
 * declarative POLICY_SPEC block (via JSON.parse only — zero eval, zero Function, zero node:vm)
 * and executing 26 behavioral test vectors covering valid inputs, invalid inputs, boundaries,
 * and regression cases. Comments and decoy keywords cannot bypass verification.
 */
export {
  evaluateRepositoryAuditFixture,
  REPOSITORY_AUDIT_MANIFEST,
  TRUSTED_TEST_MANIFEST_HASH,
} from "../../packages/verification/src/fixture.js";
