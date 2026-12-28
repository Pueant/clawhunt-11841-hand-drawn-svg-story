// Write MANIFEST.sha256 for the whole package (sha256sum -c compatible): every file except npm / build caches
// and the manifest itself, sorted, with forward slashes.
//   node manifest.mjs            # from anywhere; run it last, after every other script
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT } from "../../03_reference/scripts/svg_tools.mjs";

const SKIP = new Set(["node_modules", ".vite", ".git", "MANIFEST.sha256"]);
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir).sort()) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else files.push(full);
  }
};
walk(ROOT);
const lines = files.map((f) => `${createHash("sha256").update(readFileSync(f)).digest("hex")} *${relative(ROOT, f).split("\\").join("/")}`);
writeFileSync(join(ROOT, "MANIFEST.sha256"), lines.join("\n") + "\n");
console.log(`${lines.length} files listed in MANIFEST.sha256`);
