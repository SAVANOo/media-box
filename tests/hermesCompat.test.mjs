import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const FORBIDDEN_HERMES_APIS = [
  { name: "Array#toSorted", regex: /\.toSorted\s*\(/ },
  { name: "Array#toReversed", regex: /\.toReversed\s*\(/ },
  { name: "Array#toSpliced", regex: /\.toSpliced\s*\(/ },
  { name: "Array#findLast", regex: /\.findLast\s*\(/ },
  { name: "Array#findLastIndex", regex: /\.findLastIndex\s*\(/ },
  { name: "Object.groupBy", regex: /\bObject\.groupBy\s*\(/ },
];

function collectTsFiles(dirPath, out = []) {
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectTsFiles(fullPath, out);
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      out.push(fullPath);
    }
  }
  return out;
}

test("código React Native não utiliza métodos ES2023/ES2024 incompatíveis com Hermes", () => {
  const root = process.cwd();
  const files = [
    ...collectTsFiles(path.join(root, "src")),
    path.join(root, "App.tsx"),
    path.join(root, "index.ts"),
  ].filter((filePath) => fs.existsSync(filePath));

  const violations = [];

  for (const filePath of files) {
    const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("//") || trimmed.startsWith("*")) {
        return;
      }
      for (const api of FORBIDDEN_HERMES_APIS) {
        if (api.regex.test(line)) {
          const rel = path.relative(root, filePath).replace(/\\/g, "/");
          violations.push(`${rel}:${idx + 1} usa ${api.name}`);
        }
      }
    });
  }

  assert.deepEqual(
    violations,
    [],
    `Encontradas APIs incompatíveis com Hermes:\n${violations.join("\n")}`
  );
});
