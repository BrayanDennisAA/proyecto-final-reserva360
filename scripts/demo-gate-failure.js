#!/usr/bin/env node
"use strict";
/**
 * Demuestra LOCALMENTE que los Quality Gates bloquean (código de salida ≠ 0) cuando algo se degrada:
 *  GATE-A  k6 smoke con Inventory caído      → thresholds incumplidos → k6 sale con código 99
 *  GATE-B  verificación de contrato contra un proveedor con cambios incompatibles → Pact falla
 * Sale con 0 sólo si AMBOS gates bloquearon como se espera. Guarda logs en artifacts/gate-demo/.
 */
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const { startFullStack } = require("../tests/helpers/stack");

fs.mkdirSync("artifacts/gate-demo", { recursive: true });
(async () => {
  const results = [];

  // GATE-A
  const stack = await startFullStack();
  await stack.inventory.stop(); // fallo inyectado: el proveedor desaparece
  const a = spawnSync("k6", ["run", "-e", "SCENARIO=smoke", "-e", "TIME_SCALE=0.2", "-e", "SUMMARY_DIR=artifacts/gate-demo", "--quiet", "perf/k6/reserva360.js"],
    { env: { ...process.env, BASE_URL: stack.baseURL }, encoding: "utf8" });
  await stack.stop();
  fs.writeFileSync("artifacts/gate-demo/gate-a-k6-smoke.log", (a.stdout || "") + (a.stderr || ""));
  results.push(["GATE-A k6 smoke con Inventory caído", a.status, a.status === 99]);

  // GATE-B
  const b = spawnSync("npx", ["jest", "--selectProjects", "contract", "--runInBand", "--testPathPattern", "breaking-change"], { encoding: "utf8" });
  // La prueba NEG-01 pasa PORQUE Pact falla contra el proveedor roto; aquí lo mostramos explícitamente:
  fs.writeFileSync("artifacts/gate-demo/gate-b-contract-breaking.log", (b.stdout || "") + (b.stderr || ""));
  const pactFailed = /FAILED/.test((b.stdout || "") + (b.stderr || ""));
  results.push(["GATE-B Pact detecta proveedor incompatible", b.status, pactFailed && b.status === 0]);

  console.log("\nResultado de la demostración de gates:");
  for (const [name, code, ok] of results) console.log(`  ${ok ? "✔ BLOQUEÓ como se esperaba" : "✘ NO bloqueó"}  ${name} (exit=${code})`);
  process.exit(results.every((r) => r[2]) ? 0 : 1);
})();
