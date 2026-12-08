// Bundle the web deck (web/src/main.jsx + React + three + shadergradient + the vendored glass and metal
// code) into one self-contained script, web/deck.js. No CDN at runtime.
// Usage: node build/bundle-web.mjs
import { build } from "esbuild";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const r = await build({
  entryPoints: [join(ROOT, "web", "src", "main.jsx")],
  outfile: join(ROOT, "web", "deck.js"),
  bundle: true,
  format: "iife",
  minify: true,
  target: ["chrome120", "safari17", "firefox120"],
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "eof",
  logLevel: "warning",
  metafile: true,
});
const bytes = Object.values(r.metafile.outputs)[0].bytes;
console.log(`web/deck.js ${(bytes / 1024).toFixed(0)} KiB`);
