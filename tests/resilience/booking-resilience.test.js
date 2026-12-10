"use strict";
/**
 * PRUEBAS DE RESILIENCIA – Booking API frente a fallos de Inventory API.
 * Seguras y acotadas: sólo localhost, procesos efímeros, retardos ≤ 3 s, sin carga.
 * - RS-01/RS-05 usan la Inventory API REAL (parada/arranque del proceso).
 * - RS-02..RS-04/RS-G* usan un STUB de Inventory (etiquetado) para inyectar fallos que la real no produce.
 * `test.failing` = BRECHA DE IMPLEMENTACIÓN conocida (no es un fallo de la prueba): pasa mientras la brecha exista.
 */
const http_ = require("node:http");
const express = require("express");
const { getFreePort, startProcess, stopProcess, waitForHealth, startInventory, startBooking, http } = require("../helpers/stack");

const validBody = { customerName: "Ana Pérez", roomId: "R101", nights: 2 };

/** STUB de Inventory con comportamiento programable. */
function startInventoryStub(behavior) {
  const state = { held: new Set(), calls: [] };
  const app = express();
  app.get("/health", (_q, r) => r.json({ status: "UP" }));
  app.get("/rooms/:id/availability", (req, res) => behavior.availability(req, res, state));
  app.post("/rooms/:id/reserve", (req, res) => behavior.reserve(req, res, state));
  return new Promise((resolve) => {
    const server = http_.createServer(app).listen(0, "127.0.0.1", () =>
      resolve({
        url: `http://127.0.0.1:${server.address().port}`, state,
        stop: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }),
      }));
  });
}
const ok = (req, res) => res.json({ roomId: req.params.id, available: true, checkedAt: new Date().toISOString() });
const held = (req, res, st) => { st.held.add(req.params.id); res.json({ roomId: req.params.id, reserved: true, status: "HELD" }); };

let toStop = [];
afterEach(async () => { await Promise.all(toStop.map((s) => s())); toStop = []; });
const track = (svc) => { toStop.push(svc.stop); return svc; };

describe("Resiliencia Booking → Inventory", () => {
  test("RS-01 [REAL] Inventory caído → 503 controlado; al recuperarse, Booking vuelve a operar SIN reiniciarse", async () => {
    const port = await getFreePort();
    let inv = startProcess("inventory.js", { INVENTORY_PORT: String(port) });
    await waitForHealth(`http://127.0.0.1:${port}/health`);
    const booking = track(await startBooking(`http://127.0.0.1:${port}`));

    await stopProcess(inv); // inyección: el proveedor desaparece
    const during = await http("POST", `${booking.url}/bookings`, validBody);
    expect(during.status).toBe(503);
    expect(during.json.error.code).toBe("INVENTORY_SERVICE_UNAVAILABLE");
    // /health de Booking NO refleja la dependencia caída (no prueba que el camino de negocio esté sano)
    expect((await http("GET", `${booking.url}/health`)).json.status).toBe("UP");

    inv = startProcess("inventory.js", { INVENTORY_PORT: String(port) }); // recuperación
    toStop.push(() => stopProcess(inv));
    await waitForHealth(`http://127.0.0.1:${port}/health`);
    const after = await http("POST", `${booking.url}/bookings`, validBody);
    expect(after.status).toBe(201);
    expect((await http("GET", `${booking.url}/bookings`)).json.data).toHaveLength(1);
  });

  test("RS-02 [STUB] 5xx transitorio en disponibilidad → no se crea reserva; tras recuperarse se confirma (sin reintento automático)", async () => {
    let failNext = true;
    const stub = track(await startInventoryStub({
      availability: (req, res) => failNext
        ? res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "fallo transitorio" } })
        : ok(req, res),
      reserve: held,
    }));
    const booking = track(await startBooking(stub.url));

    const first = await http("POST", `${booking.url}/bookings`, validBody);
    expect(first.status).toBe(500); // Booking propaga el status del proveedor
    expect(first.json.error.code).toBe("INTERNAL_ERROR");
    expect((await http("GET", `${booking.url}/bookings`)).json.data).toHaveLength(0);
    expect(stub.state.held.size).toBe(0);

    failNext = false; // recuperación
    const second = await http("POST", `${booking.url}/bookings`, validBody);
    expect(second.status).toBe(201);
  });

  test("RS-03 [STUB] respuesta no JSON del proveedor (p. ej. HTML de un proxy 502) → 503 controlado", async () => {
    const stub = track(await startInventoryStub({
      availability: (_q, res) => res.status(502).type("html").send("<html>Bad Gateway</html>"),
      reserve: held,
    }));
    const booking = track(await startBooking(stub.url));

    const res = await http("POST", `${booking.url}/bookings`, validBody);
    expect(res.status).toBe(503);
    expect(res.json.error.code).toBe("INVENTORY_SERVICE_UNAVAILABLE");
    expect((await http("GET", `${booking.url}/bookings`)).json.data).toHaveLength(0);
  });

  test("RS-04 [STUB] proveedor lento (1.5 s): Booking espera y completa (comportamiento actual: sin timeout propio)", async () => {
    const stub = track(await startInventoryStub({
      availability: (req, res) => setTimeout(() => ok(req, res), 1500),
      reserve: held,
    }));
    const booking = track(await startBooking(stub.url));

    const t0 = Date.now();
    const res = await http("POST", `${booking.url}/bookings`, validBody);
    expect(res.status).toBe(201);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(1400);
  });

  // ---------------------- BRECHAS DE IMPLEMENTACIÓN (reportadas aparte de los fallos de prueba) ----------------------
  test.failing("RS-G01 [BRECHA G-01] Booking debería aplicar un timeout a Inventory (responder 503 en ≤ 1.5 s si el proveedor tarda 3 s)", async () => {
    const stub = track(await startInventoryStub({
      availability: (req, res) => setTimeout(() => ok(req, res), 3000),
      reserve: held,
    }));
    const booking = track(await startBooking(stub.url));

    const res = await fetch(`${booking.url}/bookings`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(validBody), signal: AbortSignal.timeout(1500),
    }); // hoy: aborta el cliente por timeout → lanza → el test "falla" (esperado)
    expect(res.status).toBe(503);
  });

  test.failing("RS-G02 [BRECHA G-02] tras un corte AMBIGUO en reserve (el proveedor reservó pero la respuesta se perdió) no debería quedar una habitación retenida sin reserva", async () => {
    const stub = track(await startInventoryStub({
      availability: ok,
      reserve: (req, res, st) => { st.held.add(req.params.id); req.socket.destroy(); }, // efecto aplicado, respuesta perdida
    }));
    const booking = track(await startBooking(stub.url));

    const res = await http("POST", `${booking.url}/bookings`, validBody);
    expect(res.status).toBe(503);
    const bookings = (await http("GET", `${booking.url}/bookings`)).json.data;
    // Invariante deseada: habitación retenida ⇒ existe reserva (o se compensa/libera). Hoy: retenida y 0 reservas.
    expect(stub.state.held.size === 0 || bookings.length === stub.state.held.size).toBe(true);
  });
});
