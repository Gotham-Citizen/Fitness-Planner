import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Per-file coverage guard. Every file listed in file-coverage-minimums.json
// must stay at or above its minimum percentage (100% by default). This blocks
// a new change from leaving a measured file below the 100% bar.
const minimumsPath = fileURLToPath(new URL("./file-coverage-minimums.json", import.meta.url));
const summaryPath = resolve(process.env.COVERAGE_SUMMARY_PATH ?? "coverage/coverage-summary.json");
const DEFAULT_MINIMUM = 100;

const readJson = (path, label) => {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    console.error(`Cannot read ${label} at ${path}.${label === "coverage summary" ? ' Run "npm run test:coverage" first.' : ""}`);
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
};

const summary = readJson(summaryPath, "coverage summary");
const minimums = readJson(minimumsPath, "file coverage minimums");

const byFile = new Map(
  Object.entries(summary)
    .filter(([file]) => file !== "total")
    .map(([file, data]) => [relative(process.cwd(), file).split("\\").join("/"), data]),
);

const failing = [];
const missing = [];
for (const [file, configured] of Object.entries(minimums)) {
  const minimum = typeof configured === "number" ? configured : DEFAULT_MINIMUM;
  const data = byFile.get(file);
  if (!data) {
    missing.push(file);
    continue;
  }
  const rows = {
    branches: Number(data.branches.pct),
    functions: Number(data.functions.pct),
    lines: Number(data.lines.pct),
    statements: Number(data.statements.pct),
  };
  for (const [metric, pct] of Object.entries(rows)) {
    if (pct < minimum) failing.push({ file, metric, pct, minimum });
  }
}

console.log(`File coverage guard: ${Object.keys(minimums).length} guarded files`);
if (missing.length > 0) {
  console.error(`\n${missing.length} guarded file(s) are missing from the coverage summary:`);
  for (const file of missing) console.error(`  ${file}`);
}
if (failing.length > 0) {
  console.error(`\n${failing.length} measurement(s) below the per-file minimum:`);
  for (const row of failing) {
    console.error(`  ${row.file}: ${row.metric} ${row.pct.toFixed(2)}% < ${row.minimum}%`);
  }
}
if (failing.length > 0 || missing.length > 0) process.exit(1);

console.log("All guarded files meet their minimum coverage.");
