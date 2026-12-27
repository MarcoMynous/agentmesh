/**
 * Shared ESLint configuration baseline for AgentMesh workspace packages.
 * Uses flat config compatible with ESLint 9+.
 */
export default [
  {
    ignores: ["**/dist/**", "**/.next/**", "**/node_modules/**", "**/.turbo/**"],
  },
  {
    rules: {
      "no-console": "off",
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    },
  },
];
