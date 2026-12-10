"use strict";
/**
 * CONTRATOS (lado PROVEEDOR) – verifica que la Inventory API REAL cumple el pact generado por
 * el consumidor (pacts/booking-api-inventory-api.json). Requiere ejecutar antes la suite consumidora.
 *
 * Los "provider states" restablecen el estado: Inventory no expone endpoint de reset (y la
 * aplicación no se modifica), por lo que cada estado reinicia el proceso en el mismo puerto.
 */
const path = require("node:path");
const fs = require("node:fs");
const { Verifier } = require("@pact-foundation/pact");
const { getFreePort, startProcess, stopProcess, waitForHealth, http } = require("../../helpers/stack");

const PACT_FILE = path.resolve(__dirname, "..", "..", "..", "pacts", "booking-api-inventory-api.json");

let port, proc;
async function freshInventory() {
  await stopProcess(proc);
  proc = startProcess("inventory.js", { INVENTORY_PORT: String(port) });
  await waitForHealth(`http://127.0.0.1:${port}/health`);
}

beforeAll(async () => {
  if (!fs.existsSync(PACT_FILE)) throw new Error("Falta el pact. Ejecute primero: npm run test:contract:consumer");
  port = await getFreePort();
  await freshInventory();
});
afterAll(async () => { await stopProcess(proc); });

test("La Inventory API cumple TODOS los contratos del consumidor booking-api", async () => {
  const base = `http://127.0.0.1:${port}`;
  const verifier = new Verifier({
    provider: "inventory-api",
    providerBaseUrl: base,
    pactUrls: [PACT_FILE],
    logLevel: "warn",
    stateHandlers: {
      "la habitación R101 está disponible": async () => { await freshInventory(); },
      "la habitación R102 está disponible": async () => { await freshInventory(); },
      "la habitación R103 no está disponible": async () => { await freshInventory(); },
      "la habitación R999 no existe": async () => { await freshInventory(); },
      "la habitación R102 fue reservada por otro cliente después de la consulta": async () => {
        await freshInventory();
        const r = await http("POST", `${base}/rooms/R102/reserve`); // otro cliente reserva primero
        if (r.status !== 200) throw new Error("No se pudo preparar el estado del proveedor");
      },
    },
  });
  await expect(verifier.verifyProvider()).resolves.toBeDefined();
});
