import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(currentDirectory, "."),
      "server-only": path.resolve(currentDirectory, "tests/server-only-test-shim.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts", "app/**/*.test.ts", "tests/**/*.test.ts"],
    clearMocks: true,
    // CI and local Colima can saturate on concurrent Next.js imports.
    // Serialize test files so mocked module/env state stays deterministic.
    fileParallelism: false,
    maxWorkers: 2,
  },
  cacheDir: "./node_modules/.vitest",
});
