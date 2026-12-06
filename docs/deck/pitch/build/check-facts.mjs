// Every number shown on a slide must already appear in FACTS.md (the claim-by-claim fact check) or in the
// sourced speaker notes (build/notes.mjs, carried over from the fact-checked deck). Catches an invented or
// mistyped figure in a redesign. Usage: node build/check-facts.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SLIDES } from "./deck-spec.mjs";
import { NOTES } from "./notes.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const norm = (t) => t.replace(/[⁠ ]/g, "").replace(/[–—]/g, "-");
// Numbers, minus version suffixes (Flash v2.5, gpt-5.4: identifiers, not claims); "$54k" reads as 54,000.
const nums = (t) => [...(norm(t).match(/\d{4}-\d{2}-\d{2}/g) ?? []), ...nums1(t)];
const nums1 = (t) =>
  [...norm(t).matchAll(/(?<![v\w-])(\$?)(\d[\d,.]*\d|\d)(k?)(?![\w-]*\d)/g)].map(([, cur, n, k]) =>
    k ? cur + (Number(n.replace(/,/g, "")) * 1000).toLocaleString("en-US") : cur + n.replace(/[.,]$/, ""));
const source = norm(readFileSync(join(ROOT, "FACTS.md"), "utf8") + "\n" + NOTES.join("\n"));
const allowed = new Set(nums(source));
// Ordinals used as labels (01-03, steps 1-5) are not claims.
const ORDINALS = new Set(["01", "02", "03", "1", "2", "3", "4", "5"]);
const bad = [];
let count = 0;
for (const s of SLIDES)
  for (const b of s.text)
    for (const p of b.paras)
      for (const r of typeof p === "string" ? [p] : p) {
        const t = typeof r === "string" ? r : r.t;
        for (const n of nums(t)) {
          count++;
          if (ORDINALS.has(n) || allowed.has(n) || allowed.has(n.replace(/^\$/, ""))) continue;
          bad.push(`slide ${s.n} ${b.id}: "${n}" not in FACTS.md or the sourced notes  (…${t.slice(0, 60)}…)`);
        }
      }
if (bad.length) {
  console.error(`facts: ${bad.length} unsourced number(s)\n  ` + bad.join("\n  "));
  process.exit(1);
}
console.log(`facts: OK (${count} numbers on slides, all in FACTS.md or the sourced notes)`);
