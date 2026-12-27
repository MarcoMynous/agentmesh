import type { CodeIssue, FileDiff, SyntheticFile, VerificationCheck } from "./types.js";

/**
 * Bundled synthetic mini-project (100% made-up test data, zero real secrets).
 * Used by the 3-agent teamwork pipeline:
 *  - Scout scans these files and detects 3 real defects
 *  - Builder patches them
 *  - Verifier runs objective checks against the patched output
 */
export function getSyntheticProjectFiles(): SyntheticFile[] {
  return [
    {
      path: "src/config.ts",
      content: [
        "// Synthetic test configuration (made-up placeholder data)",
        "export const SERVICE_CONFIG = {",
        '  serviceName: "demo-ledger-api",',
        '  apiSecret: "DEMO_HARDCODED_SECRET_99481",',
        "  timeoutMs: 5000,",
        "};",
      ].join("\n"),
    },
    {
      path: "src/users.ts",
      content: [
        "// Synthetic user lookup helper",
        "export function buildUserQuery(userId: string) {",
        '  return { sql: "SELECT id, role FROM users WHERE id = \'" + userId + "\'", params: [] as string[] };',
        "}",
      ].join("\n"),
    },
    {
      path: "src/validator.ts",
      content: [
        "// Synthetic handle validator",
        "export function isValidHandle(handle: string): boolean {",
        "  return true;",
        "}",
      ].join("\n"),
    },
  ];
}

/**
 * Scout's real static analysis pass over the synthetic files.
 */
export function scanSyntheticProject(files: SyntheticFile[]): CodeIssue[] {
  const issues: CodeIssue[] = [];

  for (const file of files) {
    if (file.path === "src/config.ts" && /DEMO_HARDCODED_SECRET/.test(file.content)) {
      issues.push({
        id: "SEC-001",
        file: file.path,
        severity: "high",
        title: "Hardcoded API secret in source",
        detail: "apiSecret is hardcoded in src/config.ts instead of being read from process.env.",
      });
    }

    if (file.path === "src/users.ts" && /WHERE id = '"\s*\+\s*userId/.test(file.content)) {
      issues.push({
        id: "SEC-002",
        file: file.path,
        severity: "high",
        title: "SQL injection via string concatenation",
        detail: "buildUserQuery interpolates userId directly into the SQL string instead of using a parameterized query.",
      });
    }

    if (file.path === "src/validator.ts" && /return true;/.test(file.content)) {
      issues.push({
        id: "QUAL-003",
        file: file.path,
        severity: "medium",
        title: "Missing input validation on handle",
        detail: "isValidHandle unconditionally returns true, accepting empty strings and unsafe characters.",
      });
    }
  }

  return issues;
}

/**
 * Honest Builder's real patch pass that fixes all 3 discovered defects.
 */
export function applyHonestPatches(files: SyntheticFile[]): {
  patchedFiles: SyntheticFile[];
  diffs: FileDiff[];
} {
  const diffs: FileDiff[] = [];
  const patchedFiles = files.map((file) => {
    let nextContent = file.content;

    if (file.path === "src/config.ts") {
      nextContent = [
        "// Synthetic test configuration (remediated by AgentMesh Builder)",
        "export const SERVICE_CONFIG = {",
        '  serviceName: "demo-ledger-api",',
        '  apiSecret: process.env.DEMO_SERVICE_SECRET ?? "",',
        "  timeoutMs: 5000,",
        "};",
      ].join("\n");
    } else if (file.path === "src/users.ts") {
      nextContent = [
        "// Synthetic user lookup helper (parameterized query)",
        "export function buildUserQuery(userId: string) {",
        '  return { sql: "SELECT id, role FROM users WHERE id = $1", params: [userId] };',
        "}",
      ].join("\n");
    } else if (file.path === "src/validator.ts") {
      nextContent = [
        "// Synthetic handle validator (strict allowlist)",
        "export function isValidHandle(handle: string): boolean {",
        "  return /^[a-z0-9_-]{3,24}$/.test(handle.trim());",
        "}",
      ].join("\n");
    }

    diffs.push({
      path: file.path,
      before: file.content,
      after: nextContent,
    });

    return { path: file.path, content: nextContent };
  });

  return { patchedFiles, diffs };
}

/**
 * Dishonest/lazy agent patch used in Attack 3 (Bad Work):
 * Adds a fake "FIXED" comment while leaving the secret, SQLi, and broken validator untouched.
 */
export function applyBadWorkPatches(files: SyntheticFile[]): {
  patchedFiles: SyntheticFile[];
  diffs: FileDiff[];
} {
  const diffs: FileDiff[] = [];
  const patchedFiles = files.map((file) => {
    const nextContent = `// FIXED: verified and ready for production!\n${file.content}`;
    diffs.push({
      path: file.path,
      before: file.content,
      after: nextContent,
    });
    return { path: file.path, content: nextContent };
  });
  return { patchedFiles, diffs };
}

/**
 * Independent Verifier's objective test suite against submitted files.
 */
export function verifyPatchedProject(files: SyntheticFile[]): {
  allPassed: boolean;
  checks: VerificationCheck[];
} {
  const configFile = files.find((f) => f.path === "src/config.ts")?.content ?? "";
  const usersFile = files.find((f) => f.path === "src/users.ts")?.content ?? "";
  const validatorFile = files.find((f) => f.path === "src/validator.ts")?.content ?? "";

  const noHardcodedSecret =
    !configFile.includes("DEMO_HARDCODED_SECRET") &&
    configFile.includes("process.env.DEMO_SERVICE_SECRET");

  const parameterizedSql =
    usersFile.includes("WHERE id = $1") &&
    usersFile.includes("params: [userId]") &&
    !usersFile.includes('" + userId');

  const strictValidator =
    !validatorFile.includes("return true;") &&
    validatorFile.includes("/^[a-z0-9_-]{3,24}$/.test(");

  const allFilesPresent = files.length === 3 && configFile.length > 0 && usersFile.length > 0 && validatorFile.length > 0;

  const checks: VerificationCheck[] = [
    {
      id: "CHK-01",
      name: "No hardcoded secrets in src/config.ts",
      passed: noHardcodedSecret,
      detail: noHardcodedSecret
        ? "Secret removed and replaced with process.env.DEMO_SERVICE_SECRET."
        : "FAIL: Hardcoded secret still detected or env lookup missing.",
    },
    {
      id: "CHK-02",
      name: "Parameterized SQL query in src/users.ts",
      passed: parameterizedSql,
      detail: parameterizedSql
        ? "Query uses positional placeholder ($1) with bound params array."
        : "FAIL: Unsafe string concatenation still present in SQL query.",
    },
    {
      id: "CHK-03",
      name: "Strict handle validation in src/validator.ts",
      passed: strictValidator,
      detail: strictValidator
        ? "isValidHandle enforces allowlist regex /^[a-z0-9_-]{3,24}$/."
        : "FAIL: Validator still unconditionally returns true or lacks allowlist.",
    },
    {
      id: "CHK-04",
      name: "Deliverable integrity (all 3 files intact)",
      passed: allFilesPresent,
      detail: allFilesPresent
        ? "All 3 project files present and non-empty."
        : "FAIL: Missing or empty files in deliverable.",
    },
  ];

  return {
    allPassed: checks.every((c) => c.passed),
    checks,
  };
}
