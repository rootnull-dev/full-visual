import { defineConfig } from "vitest/config";

// Only our own tests. `.vendor-review/` holds third-party repos cloned for read-only review — never execute them.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["**/node_modules/**", ".vendor-review/**", "cache/**", "archive/**"],
  },
});
