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
      // test/processes.test.ts runs these in processes of their own, where v8 does
      // not count: they would show as 0% although they are tested.
      exclude: ["src/server.ts", "src/**/*-cli.ts"],
      reporter: ["text"],
      thresholds: { lines: 95, branches: 85 },
    },
  },
});
