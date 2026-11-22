import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: { include: ["tests/**/*.test.ts"], environment: "node", fileParallelism: false },
  resolve: { alias: { "@": new URL(".", import.meta.url).pathname } },
});
