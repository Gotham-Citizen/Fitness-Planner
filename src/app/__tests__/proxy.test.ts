// @ts-expect-error node:fs is available in Vitest's Node runtime (tsconfig app excludes node types).
import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const listSourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry: { name: string; isDirectory: () => boolean }) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return listSourceFiles(path);
    return /\.(jsx|tsx)$/.test(entry.name) ? [path] : [];
  });

const jsxStyleAttributes = (filePath: string, source: string): string[] => {
  // A JSX style attribute must contain this substring; skip parsing the rest.
  if (!source.includes("style")) return [];
  const kind = filePath.endsWith(".jsx") ? ts.ScriptKind.JSX : ts.ScriptKind.TSX;
  const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, kind);
  const hits: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxAttribute(node) && node.name.getText(sourceFile) === "style") {
      const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
      hits.push(`${filePath}:${line + 1}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return hits;
};

describe("strict style CSP", () => {
  it("has no JSX style attributes in source files", () => {
    const violations = listSourceFiles("src").flatMap((filePath) =>
      jsxStyleAttributes(filePath, readFileSync(filePath, "utf8")),
    );
    expect(violations).toEqual([]);
  }, 30_000);

  it("does not allow unsafe-inline in the style-src directive", () => {
    const proxySource = readFileSync("proxy.ts", "utf8");
    const styleSrcLines = proxySource.split(/\r?\n/).filter((line: string) => line.includes("style-src"));
    expect(styleSrcLines.length).toBeGreaterThan(0);
    expect(styleSrcLines.filter((line: string) => line.includes("unsafe-inline"))).toEqual([]);
  });
});
