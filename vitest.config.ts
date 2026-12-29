import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    pool: "forks",
    execArgv: ["--disable-warning=ExperimentalWarning"],
    testTimeout: 20_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      // The programs themselves run in processes of their own, which are not counted.
      reporter: ["text"],
      thresholds: { lines: 88, branches: 78 },
    },
  },
});
