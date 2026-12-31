import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Tests run in jsdom and skip the CSP / env checks in vite.config.ts.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "cloudflare:workers": fileURLToPath(new URL("./src/test/cloudflare-workers.ts", import.meta.url)),
      "cloudflare:node": fileURLToPath(new URL("./src/test/cloudflare-node.ts", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/test/setup.ts",
    include: ["src/**/*.{test,spec}.{ts,tsx}", "server/**/*.test.ts"],
    coverage: {
      provider: "v8",
      // Count every source file, not only the ones a test imports, so files
      // with no tests show up as 0% in the report.
      include: ["src/**/*.{ts,tsx}", "server/**/*.ts"],
      exclude: [
        "src/**/*.{test,spec}.{ts,tsx}",
        "src/test/**",
        "src/**/*.d.ts",
        "src/utils/locales/**",
        "server/**/*.test.ts",
        "server/**/__tests__/**",
        "server/.wrangler/**",
        "server/sql/**",
      ],
      reporter: ["text", "html", "json-summary"],
      reportsDirectory: "./coverage",
      thresholds: {
        // Project-wide floor. All four metrics must stay at 100%, so CI
        // (ci.yml -> npm run test:coverage) blocks any drop.
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
        // Keep each area's branch coverage at 100%.
        "src/app/**/*.{ts,tsx}": {
          branches: 100,
          functions: 100,
        },
        "src/components/**/*.{ts,tsx}": {
          branches: 100,
        },
        "src/hooks/**/*.{ts,tsx}": {
          branches: 100,
        },
        "src/lib/**/*.{ts,tsx}": {
          branches: 100,
        },
        "src/utils/**/*.{ts,tsx}": {
          branches: 100,
        },
        // Server branch floors must stay at 100%.
        "server/**/*.ts": {
          branches: 100,
        },
        "server/db.ts": {
          branches: 100,
        },
        "server/email.ts": {
          branches: 100,
        },
        "server/realtime.ts": {
          branches: 100,
        },
        "server/ssrf.ts": {
          branches: 100,
        },
        "server/authMiddleware.ts": {
          branches: 100,
        },
      },
    },
  },
});
