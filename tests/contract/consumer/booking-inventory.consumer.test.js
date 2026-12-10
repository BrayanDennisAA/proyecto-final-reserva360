"use strict";
/**
 * CONTRATOS (lado CONSUMIDOR) – Booking API (consumidor) → Inventory API (proveedor)
 * Herramienta: Pact (consumer-driven). El consumidor es la Booking API REAL: cada prueba
 * apunta su INVENTORY_URL al mock server de Pact, dispara POST /bookings y Pact registra
 * exactamente las llamadas que Booking realiza. Genera pacts/booking-api-inventory-api.json
 * que luego verifica el proveedor (tests/contract/provider).
 *
 * Contratos (cada `uponReceiving` es un contrato verificable):
 *  C-01 GET  /rooms/:id/availability  → 200 disponible
 *  C-02 GET  /rooms/:id/availability  → 404 + estructura de error
 *  C-03 GET  /rooms/:id/availability  → 200 NO disponible (available:false)
 *  C-04 POST /rooms/:id/reserve       → 200 reservada (HELD)
 *  C-05 POST /rooms/:id/reserve       → 409 conflicto + estructura de error
 *  C-06 GET  /rooms/:id/availability  → 200 (precondición del escenario de conflicto, otra habitación)
 */
const path = require("node:path");
const { PactV3, MatchersV3 } = require("@pact-foundation/pact");
const { startBooking, http } = require("../../helpers/stack");

const { like, regex, string } = MatchersV3;
const isoDateTime = (example) => regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, example);

const provider = new PactV3({
  consumer: "booking-api",
  provider: "inventory-api",
  dir: path.resolve(__dirname, "..", "..", "..", "pacts"),
  logLevel: "warn",
});

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };
const ERROR_BODY = (code, message) => ({
  error: { code: string(code), message: string(message) },
});
const validBody = (roomId) => ({ customerName: "Ana Pérez", roomId, nights: 2 });

async function withBooking(mockServer, fn) {
  const booking = await startBooking(mockServer.url);
  try { return await fn(booking); } finally { await booking.stop(); }
}

describe("Contrato consumidor: booking-api → inventory-api", () => {
  test("C-01 + C-04: disponibilidad 200 (available:true) y reserva 200 (HELD) → Booking confirma 201", async () => {
    provider
      .given("la habitación R101 está disponible")
      .uponReceiving("C-01 consulta de disponibilidad de una habitación disponible")
      .withRequest({ method: "GET", path: "/rooms/R101/availability" })
      .willRespondWith({
        status: 200,
        headers: JSON_HEADERS,
        body: {
          roomId: string("R101"),
          available: like(true),
          checkedAt: isoDateTime("2026-01-01T10:00:00.000Z"),
        },
      });
    provider
      .given("la habitación R101 está disponible")
      .uponReceiving("C-04 solicitud de reserva exitosa de una habitación disponible")
      .withRequest({ method: "POST", path: "/rooms/R101/reserve" })
      .willRespondWith({
        status: 200,
        headers: JSON_HEADERS,
        body: { roomId: string("R101"), reserved: like(true), status: regex(/^HELD$/, "HELD") },
      });

    await provider.executeTest(async (mockServer) => {
      await withBooking(mockServer, async (booking) => {
        const res = await http("POST", `${booking.url}/bookings`, validBody("R101"));
        expect(res.status).toBe(201);
        expect(res.json.data).toMatchObject({ roomId: "R101", status: "CONFIRMED" });
      });
    });
  });

  test("C-02: habitación inexistente → 404 con estructura de error estable → Booking propaga 404", async () => {
    provider
      .given("la habitación R999 no existe")
      .uponReceiving("C-02 consulta de disponibilidad de una habitación inexistente")
      .withRequest({ method: "GET", path: "/rooms/R999/availability" })
      .willRespondWith({
        status: 404,
        headers: JSON_HEADERS,
        body: ERROR_BODY("ROOM_NOT_FOUND", "Habitación no encontrada"),
      });

    await provider.executeTest(async (mockServer) => {
      await withBooking(mockServer, async (booking) => {
        const res = await http("POST", `${booking.url}/bookings`, validBody("R999"));
        expect(res.status).toBe(404);
        expect(res.json.error.code).toBe("ROOM_NOT_FOUND");
      });
    });
  });

  test("C-03: habitación NO disponible (200, available:false) → Booking rechaza 409 sin llamar a reserve", async () => {
    provider
      .given("la habitación R103 no está disponible")
      .uponReceiving("C-03 consulta de disponibilidad de una habitación no disponible")
      .withRequest({ method: "GET", path: "/rooms/R103/availability" })
      .willRespondWith({
        status: 200,
        headers: JSON_HEADERS,
        body: {
          roomId: string("R103"),
          available: like(false),
          checkedAt: isoDateTime("2026-01-01T10:00:00.000Z"),
        },
      });

    await provider.executeTest(async (mockServer) => {
      await withBooking(mockServer, async (booking) => {
        const res = await http("POST", `${booking.url}/bookings`, validBody("R103"));
        expect(res.status).toBe(409);
        expect(res.json.error.code).toBe("ROOM_UNAVAILABLE");
      });
    });
  });

  test("C-05 + C-06: conflicto al reservar (409 con estructura de error) → Booking propaga 409 y no registra reserva", async () => {
    provider
      .given("la habitación R102 está disponible")
      .uponReceiving("C-06 consulta de disponibilidad previa al conflicto")
      .withRequest({ method: "GET", path: "/rooms/R102/availability" })
      .willRespondWith({
        status: 200,
        headers: JSON_HEADERS,
        body: {
          roomId: string("R102"),
          available: like(true),
          checkedAt: isoDateTime("2026-01-01T10:00:00.000Z"),
        },
      });
    provider
      .given("la habitación R102 fue reservada por otro cliente después de la consulta")
      .uponReceiving("C-05 solicitud de reserva sobre una habitación ya reservada (conflicto)")
      .withRequest({ method: "POST", path: "/rooms/R102/reserve" })
      .willRespondWith({
        status: 409,
        headers: JSON_HEADERS,
        body: ERROR_BODY("ROOM_UNAVAILABLE", "La habitación no está disponible"),
      });

    await provider.executeTest(async (mockServer) => {
      await withBooking(mockServer, async (booking) => {
        const res = await http("POST", `${booking.url}/bookings`, validBody("R102"));
        expect(res.status).toBe(409);
        expect(res.json.error.code).toBe("ROOM_UNAVAILABLE");
        const list = await http("GET", `${booking.url}/bookings`);
        expect(list.json.data).toHaveLength(0);
      });
    });
  });
});
