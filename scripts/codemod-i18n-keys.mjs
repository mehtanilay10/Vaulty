// One-off codemod: rewrite string literals that exactly match a dictionary
// key path into enum-style `K.*` access, and add the `K` import where needed.
//   node --experimental-strip-types scripts/codemod-i18n-keys.mjs [--dry]
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

import { en } from "../src/i18n/dictionaries/en.ts";

const DRY = process.argv.includes("--dry");
const SRC = "src";

// Collect every valid dot-path (string leaves only, matching KeyPaths).
const keySet = new Set();
(function walk(node, prefix) {
  for (const [k, v] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") keySet.add(path);
    else if (v && typeof v === "object" && !Array.isArray(v)) walk(v, path);
  }
})(en, "");

const KEY_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
const isKey = (s) => KEY_RE.test(s) && keySet.has(s);
const toAccess = (path) => `K.${path}`;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name === "i18n" || name === "node_modules") continue;
      yield* walk(p);
    } else if (
      /\.(ts|tsx)$/.test(name) &&
      !/\.(test|d)\.tsx?$/.test(name) &&
      !name.endsWith(".d.ts")
    ) {
      yield p;
    }
  }
}

let changedFiles = 0;
let replacements = 0;

for (const file of walk(SRC)) {
  let src = readFileSync(file, "utf8");
  const orig = src;

  // 1) JSX attributes: attr="a.b.c" -> attr={K.a.b.c}
  src = src.replace(
    /([A-Za-z_$][\w$]*)=(['"])([a-zA-Z][\w$]*(?:\.[\w$]+)+)\2/g,
    (m, attr, q, path) => (isKey(path) ? (replacements++, `${attr}={${toAccess(path)}}`) : m),
  );

  // 2) Remaining quoted literals that are exactly a key path -> K.path
  src = src.replace(/(['"])([a-zA-Z][\w$]*(?:\.[\w$]+)+)\1/g, (m, q, path) =>
    isKey(path) ? (replacements++, toAccess(path)) : m,
  );

  if (src === orig) continue;

  // 3) Ensure `K` is imported from "@/i18n"
  if (
    /\bK\.[a-zA-Z]/.test(src) &&
    !/import\s*\{[^}]*\bK\b[^}]*\}\s*from\s*["']@\/i18n["']/.test(src)
  ) {
    const i18nImport = src.match(/import\s*\{([^}]*)\}\s*from\s*["']@\/i18n["'];?/);
    if (i18nImport) {
      const names = i18nImport[1];
      const hasTypeOnly = /^\s*type\s/.test(names);
      if (hasTypeOnly) {
        // "import type { ... }" cannot carry a value import; add a separate line
        src = src.replace(i18nImport[0], `${i18nImport[0]}\nimport { K } from "@/i18n";`);
      } else {
        src = src.replace(
          i18nImport[0],
          `import {${names.trimEnd().replace(/,?\s*$/, "")}, K } from "@/i18n";`,
        );
      }
    } else {
      // insert after the last top-level import
      const importRe = /^import[^\n]*\n/gm;
      let last = null;
      let mm;
      while ((mm = importRe.exec(src))) last = mm;
      const insertAt = last ? last.index + last[0].length : 0;
      src = src.slice(0, insertAt) + 'import { K } from "@/i18n";\n' + src.slice(insertAt);
    }
  }

  changedFiles++;
  if (!DRY) writeFileSync(file, src);
  console.log(`${DRY ? "[dry] " : ""}${relative(process.cwd(), file)}`);
}

console.log(`\n${replacements} replacements in ${changedFiles} files${DRY ? " (dry run)" : ""}`);
