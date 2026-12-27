import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts", "packages/**/src/**/*.test.ts", "apps/worker/src/**/*.test.ts"],
    environment: "node",
    globals: false,
  },
});
