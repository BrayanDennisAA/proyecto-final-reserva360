"use strict";
/**
 * PRUEBAS DE INTEGRACIÓN – Booking API ⇄ Inventory API (servicios REALES, procesos reales)
 * Requisitos: RF-5.2 (≥5 pruebas, escenarios diferenciados). Riesgos: ver qa-deliverables/01-strategy.
 * Aislamiento: cada prueba levanta su propio par de servicios con estado inicial limpio.
 * Sólo se usa un proxy transparente con contador (no mockea) para observar llamadas.
 */
const { startInventory, startBooking, http } = require("../helpers/stack");
const { startCountingProxy } = require("../helpers/proxy");

let inventory, proxy, booking;

beforeEach(async () => {
  inventory = await startInventory();
  proxy = await startCountingProxy(inventory.url); // Booking -> proxy -> Inventory real
  booking = await startBooking(proxy.url);
});
afterEach(async () => {
  await Promise.all([booking?.stop(), proxy?.stop(), inventory?.stop()]);
});

const validBody = (over = {}) => ({ customerName: "Ana Pérez", roomId: "R101", nights: 2, ...over });
const postBooking = (body) => http("POST", `${booking.url}/bookings`, body);
const listBookings = async () => (await http("GET", `${booking.url}/bookings`)).json.data;
const availability = (id) => http("GET", `${inventory.url}/rooms/${id}/availability`);

describe("Integración Booking ⇄ Inventory", () => {
  test("IT-01 reserva exitosa: consulta inventario, reserva la habitación y confirma", async () => {
    const res = await postBooking(validBody());

    expect(res.status).toBe(201);
    expect(res.json.data).toMatchObject({ customerName: "Ana Pérez", roomId: "R101", nights: 2, status: "CONFIRMED" });
    expect(res.json.data.id).toMatch(/^B\d{4}$/);
    expect(new Date(res.json.data.createdAt).toISOString()).toBe(res.json.data.createdAt);

    // Efecto lateral observable en el PROVEEDOR: la habitación ya no está disponible
    expect((await availability("R101")).json.available).toBe(false);
    // Efecto en el CONSUMIDOR: la reserva está registrada una sola vez
    expect(await listBookings()).toHaveLength(1);
    // Secuencia de colaboración esperada: primero consulta, luego reserva
    expect(proxy.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      "GET /rooms/R101/availability",
      "POST /rooms/R101/reserve",
    ]);
  });

  test("IT-02 habitación no disponible (R103): rechazo 409 ROOM_UNAVAILABLE sin reservar ni registrar", async () => {
    const res = await postBooking(validBody({ roomId: "R103" }));

    expect(res.status).toBe(409);
    expect(res.json).toEqual({ error: { code: "ROOM_UNAVAILABLE", message: "La habitación no está disponible" } });
    expect(await listBookings()).toHaveLength(0);
    // Booking consultó disponibilidad pero NO intentó reservar
    expect(proxy.calls.map((c) => `${c.method} ${c.path}`)).toEqual(["GET /rooms/R103/availability"]);
  });

  test("IT-03 habitación inexistente (R999): se propaga 404 ROOM_NOT_FOUND de forma controlada", async () => {
    const res = await postBooking(validBody({ roomId: "R999" }));

    expect(res.status).toBe(404);
    expect(res.json.error.code).toBe("ROOM_NOT_FOUND");
    expect(typeof res.json.error.message).toBe("string");
    expect(await listBookings()).toHaveLength(0);
  });

  describe("IT-04 datos inválidos: 400 VALIDATION_ERROR y NO se invoca a Inventory", () => {
    const invalidCases = [
      ["nombre vacío", { customerName: "" }],
      ["nombre sólo espacios", { customerName: "   " }],
      ["nombre no string", { customerName: 123 }],
      ["roomId ausente", { roomId: undefined }],
      ["roomId no string", { roomId: 101 }],
      ["noches = 0", { nights: 0 }],
      ["noches negativas", { nights: -1 }],
      ["noches = 31 (sobre el máximo)", { nights: 31 }],
      ["noches decimales", { nights: 1.5 }],
      ["noches como string", { nights: "2" }],
      ["noches ausentes", { nights: undefined }],
    ];
    test.each(invalidCases)("%s", async (_label, override) => {
      const res = await postBooking(validBody(override));

      expect(res.status).toBe(400);
      expect(res.json.error.code).toBe("VALIDATION_ERROR");
      expect(proxy.calls).toHaveLength(0); // ninguna llamada a Inventory
      expect(await listBookings()).toHaveLength(0);
    });

    test("cuerpo vacío (sin JSON)", async () => {
      const res = await http("POST", `${booking.url}/bookings`);
      expect(res.status).toBe(400);
      expect(res.json.error.code).toBe("VALIDATION_ERROR");
      expect(proxy.calls).toHaveLength(0);
    });

    test("límites válidos: 1 y 30 noches se aceptan", async () => {
      expect((await postBooking(validBody({ nights: 1 }))).status).toBe(201);
      expect((await postBooking(validBody({ roomId: "R102", nights: 30 }))).status).toBe(201);
    });
  });

  test("IT-05 fallo de Inventory API (caído): 503 INVENTORY_SERVICE_UNAVAILABLE y no se crea reserva", async () => {
    await inventory.stop(); // el proveedor real deja de existir

    const res = await postBooking(validBody());

    expect(res.status).toBe(503);
    expect(res.json.error.code).toBe("INVENTORY_SERVICE_UNAVAILABLE");
    expect(await listBookings()).toHaveLength(0);
    // Booking sigue vivo y operativo (degradación controlada)
    expect((await http("GET", `${booking.url}/health`)).json.status).toBe("UP");
  });

  test("IT-06 concurrencia: 8 intentos simultáneos sobre R101 → exactamente 1 reserva confirmada", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => postBooking(validBody({ customerName: `Cliente ${i}` })))
    );

    const created = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);
    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(7);
    conflicts.forEach((r) => expect(r.json.error.code).toBe("ROOM_UNAVAILABLE"));

    // Consistencia: una sola reserva persistida y habitación ocupada
    const stored = await listBookings();
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe(created[0].json.data.id);
    expect((await availability("R101")).json.available).toBe(false);
  });

  test("IT-07 doble intento secuencial sobre la misma habitación: la segunda reserva se rechaza", async () => {
    const first = await postBooking(validBody({ customerName: "Primero" }));
    const second = await postBooking(validBody({ customerName: "Segundo" }));

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.json.error.code).toBe("ROOM_UNAVAILABLE");
    const stored = await listBookings();
    expect(stored.map((b) => b.customerName)).toEqual(["Primero"]);
  });

  test("IT-08 habitaciones distintas no interfieren: R101 y R102 pueden reservarse, ids secuenciales y únicos", async () => {
    const a = await postBooking(validBody({ roomId: "R101" }));
    const b = await postBooking(validBody({ roomId: "R102", customerName: "Luis Rojas" }));

    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.json.data.id).not.toBe(b.json.data.id);
    expect((await listBookings()).map((x) => x.roomId)).toEqual(["R101", "R102"]);
    expect((await availability("R103")).json.available).toBe(false); // intacta
  });

  test("IT-09 el nombre se normaliza (trim) al persistir la reserva", async () => {
    const res = await postBooking(validBody({ customerName: "  Ana Pérez  " }));
    expect(res.status).toBe(201);
    expect(res.json.data.customerName).toBe("Ana Pérez");
  });

  // ---------------- DEFECTOS CONOCIDOS (test.failing: documentan el defecto y fallan si se corrige) ----------------
  test.failing("IT-D01 [DEFECTO D-01] roomId vacío debería responder 4xx de validación y no 503", async () => {
    const res = await postBooking(validBody({ roomId: "" }));
    // Comportamiento actual: 503 INVENTORY_SERVICE_UNAVAILABLE (la ruta /rooms//availability devuelve HTML y Booking lo interpreta como caída)
    expect([400, 404]).toContain(res.status);
  });

  test.failing("IT-D02 [DEFECTO D-02] JSON malformado debería responder con el modelo de error JSON {error:{code,message}}", async () => {
    const res = await fetch(`${booking.url}/bookings`, {
      method: "POST", headers: { "content-type": "application/json" }, body: "{bad",
    });
    expect(res.status).toBe(400);
    expect(res.headers.get("content-type")).toMatch(/application\/json/); // actual: text/html
  });
});
