#!/usr/bin/env node
"use strict";
/**
 * Levanta la pila COMPLETA y limpia de Reserva360 en puertos libres, ejecuta un comando con las
 * variables BASE_URL / INVENTORY_URL / BOOKING_URL, y detiene la pila propagando el código de salida.
 *   node scripts/with-stack.js -- k6 run -e SCENARIO=smoke perf/k6/reserva360.js
 * Reemplaza el marcador {BASE_URL} en los argumentos por la URL real del Gateway.
 */
const { spawn } = require("node:child_process");
const { startFullStack } = require("../tests/helpers/stack");
require('node:fs').mkdirSync(process.env.SUMMARY_DIR || 'artifacts/k6', {
  recursive: true,
});

const sep = process.argv.indexOf("--");
const cmd = sep >= 0 ? process.argv.slice(sep + 1) : [];
if (!cmd.length) { console.error("Uso: node scripts/with-stack.js -- <comando> [args]"); process.exit(2); }

(async () => {
  const stack = await startFullStack();
  console.error(`[with-stack] Gateway=${stack.baseURL} Booking=${stack.booking.url} Inventory=${stack.inventory.url}`);
  const args = cmd.slice(1).map((a) => a.replaceAll("{BASE_URL}", stack.baseURL));
  const child = spawn(cmd[0], args, {
    stdio: "inherit",
    env: { ...process.env, BASE_URL: stack.baseURL, INVENTORY_URL: stack.inventory.url, BOOKING_URL: stack.booking.url },
  });
  const forward = (sig) => child.kill(sig);
  process.on("SIGINT", forward); process.on("SIGTERM", forward);
  child.on("error", async (e) => { console.error(`[with-stack] no se pudo ejecutar '${cmd[0]}': ${e.message}`); await stack.stop(); process.exit(127); });
  child.on("exit", async (code, signal) => { await stack.stop(); process.exit(code ?? (signal ? 1 : 0)); });
})().catch((e) => { console.error(e); process.exit(1); });
