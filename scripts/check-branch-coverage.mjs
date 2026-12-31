import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Per-file branch-coverage floor for every measured source file under src/
// and server/. The baseline records each file's current branch percentage.
// CI fails if any file drops below its recorded level; raise a file's entry
// when its coverage improves, never lower it to make a failing run pass.
const baselinePath = fileURLToPath(new URL("./branch-coverage-baseline.json", import.meta.url));
const summaryPath = resolve(process.env.COVERAGE_SUMMARY_PATH ?? "coverage/coverage-summary.json");
const root = process.cwd();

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
const baseline = readJson(baselinePath, "branch-coverage baseline");

const rows = Object.entries(summary)
  .filter(([file]) => file !== "total")
  .map(([file, data]) => ({
    file: relative(root, file).split("\\").join("/"),
    pct: Number(data.branches.pct),
    covered: Number(data.branches.covered),
    total: Number(data.branches.total),
  }))
  // Type-only modules and barrels have no branches to measure (0/0).
  .filter(({ file, total }) => (file.startsWith("src/") || file.startsWith("server/")) && total > 0)
  .sort((a, b) => a.file.localeCompare(b.file));

if (rows.length === 0) {
  console.error("No src/ or server/ files found in the coverage summary.");
  process.exit(1);
}

const failing = [];
const newFiles = [];
for (const row of rows) {
  const minimum = baseline[row.file];
  if (minimum === undefined) {
    newFiles.push(row);
    continue;
  }
  if (row.pct < minimum) failing.push({ ...row, minimum });
}

console.log(`Per-file branch-coverage baseline: ${Object.keys(baseline).length} files`);
if (newFiles.length > 0) {
  console.log(`New files without a baseline entry (add them when coverage is accepted): ${newFiles.length}`);
  for (const row of newFiles.slice(0, 10)) {
    console.log(`  ${row.pct.toFixed(2)}% (${row.covered}/${row.total}) ${row.file}`);
  }
}

if (failing.length > 0) {
  console.error(`\n${failing.length} file(s) dropped below their branch-coverage baseline:`);
  for (const row of failing) {
    console.error(`  ${row.file}: ${row.pct.toFixed(2)}% (${row.covered}/${row.total}), baseline ${row.minimum}%`);
  }
  process.exit(1);
}

console.log(`All ${rows.length - newFiles.length} baseline files meet or exceed their branch coverage.`);
