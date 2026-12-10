#!/usr/bin/env node
"use strict";
/** "Build" de la app base (sin transpilación): comprueba sintaxis de todo el JS y que index.html referencie sus assets. */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const files = ["src", "public", "tests", "perf", "scripts"].flatMap((d) => walk(path.join(root, d))).filter((f) => f.endsWith(".js"));
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
}
let failed = 0;
for (const f of files) {
  if (f.includes(`${path.sep}perf${path.sep}`)) continue; // k6 usa ES modules; se valida al ejecutarse con k6
  try { execFileSync(process.execPath, ["--check", f], { stdio: "pipe" }); } catch (e) { failed++; console.error(`✗ sintaxis: ${path.relative(root, f)}\n${e.stderr}`); }
}
const html = fs.readFileSync(path.join(root, "public", "index.html"), "utf8");
for (const m of html.matchAll(/(?:src|href)="\/([^"]+)"/g)) {
  if (!fs.existsSync(path.join(root, "public", m[1]))) { failed++; console.error(`✗ asset inexistente: public/${m[1]}`); }
}
if (failed) { console.error(`Build FALLÓ (${failed} problema/s)`); process.exit(1); }
console.log(`Build OK: ${files.length} archivos JS verificados y assets de index.html presentes.`);
