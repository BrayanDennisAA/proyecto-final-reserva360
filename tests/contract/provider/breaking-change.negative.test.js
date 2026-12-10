"use strict";
/**
 * PRUEBA NEGATIVA DE CONTRATO – demuestra que la verificación DETECTA una ruptura de compatibilidad.
 * Se levanta un proveedor "roto" (stub explícitamente etiquetado) que introduce cambios incompatibles:
 *   - renombra `available` → `isAvailable`
 *   - cambia el código de conflicto 409 → 422 y el error pasa a ser un string
 * Esta suite PASA cuando la verificación Pact FALLA contra el proveedor roto.
 */
const path = require("node:path");
const express = require("express");
const { Verifier } = require("@pact-foundation/pact");

const PACT_FILE = path.resolve(__dirname, "..", "..", "..", "pacts", "booking-api-inventory-api.json");
const noopStates = new Proxy({}, { get: () => async () => undefined, has: () => true });

function startBrokenProvider() {
  const app = express();
  app.get("/rooms/:id/availability", (req, res) => {
    if (req.params.id === "R999") return res.status(404).json({ error: "ROOM_NOT_FOUND" }); // sin envelope
    res.json({ roomId: req.params.id, isAvailable: req.params.id !== "R103", checkedAt: new Date().toISOString() });
  });
  app.post("/rooms/:id/reserve", (req, res) => res.status(422).json({ error: "CONFLICT" }));
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => resolve(server));
  });
}

test("NEG-01 la verificación Pact FALLA contra un proveedor con cambios incompatibles", async () => {
  const server = await startBrokenProvider();
  try {
    const verifier = new Verifier({
      provider: "inventory-api",
      providerBaseUrl: `http://127.0.0.1:${server.address().port}`,
      pactUrls: [PACT_FILE],
      stateHandlers: noopStates,
      logLevel: "error",
    });
    await expect(verifier.verifyProvider()).rejects.toThrow();
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("NEG-02 el pact generado contiene al menos 5 contratos (interacciones) con estados de proveedor", () => {
  const pact = require(PACT_FILE);
  expect(pact.consumer.name).toBe("booking-api");
  expect(pact.provider.name).toBe("inventory-api");
  expect(pact.interactions.length).toBeGreaterThanOrEqual(5);
  const statuses = pact.interactions.map((i) => i.response.status);
  expect(statuses).toEqual(expect.arrayContaining([200, 404, 409]));
  pact.interactions.forEach((i) => expect(i.providerStates?.length).toBeGreaterThan(0));
});
