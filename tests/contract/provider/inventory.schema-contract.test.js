"use strict";
/**
 * CONTRATOS (capa JSON Schema) – la Inventory API REAL se valida contra esquemas versionados
 * (tests/contract/schemas/inventory.schemas.json): método, ruta, código HTTP, Content-Type,
 * campos obligatorios, tipos y ausencia de campos no contractuales.
 * Complementa a Pact: Pact = lo que el consumidor USA; Schema = forma COMPLETA publicada por el proveedor.
 * Esta suite NO es una prueba de integración: no ejecuta Booking, sólo observa al proveedor.
 */
const Ajv = require("ajv");
const addFormats = require("ajv-formats");
const schemas = require("../schemas/inventory.schemas.json");
const { startInventory, http } = require("../../helpers/stack");

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema(schemas, "inv");
const validator = (name) => ajv.getSchema(`inv#/definitions/${name}`);

function expectSchema(name, body) {
  const validate = validator(name);
  const ok = validate(body);
  if (!ok) throw new Error(`Violación de contrato ${name}: ${ajv.errorsText(validate.errors)} :: ${JSON.stringify(body)}`);
}

let inv;
beforeEach(async () => { inv = await startInventory(); });
afterEach(async () => { await inv.stop(); });

const JSON_CT = /^application\/json/;

describe("Contrato proveedor inventory-api (JSON Schema)", () => {
  test("SC-01 GET /rooms/:id/availability → 200 Availability (disponible)", async () => {
    const res = await http("GET", `${inv.url}/rooms/R101/availability`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(JSON_CT);
    expectSchema("Availability", res.json);
    expect(res.json).toMatchObject({ roomId: "R101", available: true });
  });

  test("SC-02 GET /rooms/:id/availability → 200 Availability (no disponible, R103)", async () => {
    const res = await http("GET", `${inv.url}/rooms/R103/availability`);
    expect(res.status).toBe(200);
    expectSchema("Availability", res.json);
    expect(res.json.available).toBe(false);
  });

  test("SC-03 GET /rooms/:id/availability → 404 ErrorEnvelope ROOM_NOT_FOUND", async () => {
    const res = await http("GET", `${inv.url}/rooms/R999/availability`);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toMatch(JSON_CT);
    expectSchema("ErrorEnvelope", res.json);
    expect(res.json.error.code).toBe("ROOM_NOT_FOUND");
  });

  test("SC-04 POST /rooms/:id/reserve → 200 ReserveResult (HELD) y deja la habitación no disponible", async () => {
    const res = await http("POST", `${inv.url}/rooms/R101/reserve`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(JSON_CT);
    expectSchema("ReserveResult", res.json);
    expect(res.json.roomId).toBe("R101");
    expect((await http("GET", `${inv.url}/rooms/R101/availability`)).json.available).toBe(false);
  });

  test("SC-05 POST /rooms/:id/reserve → 409 ErrorEnvelope ROOM_UNAVAILABLE (conflicto)", async () => {
    await http("POST", `${inv.url}/rooms/R102/reserve`);
    const res = await http("POST", `${inv.url}/rooms/R102/reserve`);
    expect(res.status).toBe(409);
    expectSchema("ErrorEnvelope", res.json);
    expect(res.json.error.code).toBe("ROOM_UNAVAILABLE");
  });

  test("SC-06 GET /rooms → 200 RoomList y GET /rooms/:id → 200 RoomDetail", async () => {
    const list = await http("GET", `${inv.url}/rooms`);
    expect(list.status).toBe(200);
    expectSchema("RoomList", list.json);
    expect(list.json.data.map((r) => r.id)).toEqual(["R101", "R102", "R103"]);
    const one = await http("GET", `${inv.url}/rooms/R101`);
    expect(one.status).toBe(200);
    expectSchema("RoomDetail", one.json);
  });

  describe("SC-07 estructura de error estable: TODOS los errores del proveedor usan {error:{code,message}}", () => {
    const errorCases = [
      ["GET", "/rooms/R999", 404, "ROOM_NOT_FOUND"],
      ["GET", "/rooms/R999/availability", 404, "ROOM_NOT_FOUND"],
      ["POST", "/rooms/R999/reserve", 404, "ROOM_NOT_FOUND"],
      ["POST", "/rooms/R103/reserve", 409, "ROOM_UNAVAILABLE"],
    ];
    test.each(errorCases)("%s %s → %i %s", async (method, route, status, code) => {
      const res = await http(method, `${inv.url}${route}`);
      expect(res.status).toBe(status);
      expect(res.headers.get("content-type")).toMatch(JSON_CT);
      expectSchema("ErrorEnvelope", res.json);
      expect(res.json.error.code).toBe(code);
    });
  });

  test("SC-08 comprobación del propio esquema: un cuerpo con campo renombrado NO valida (el esquema detecta rupturas)", () => {
    const broken = { roomId: "R101", isAvailable: true, checkedAt: new Date().toISOString() };
    expect(validator("Availability")(broken)).toBe(false);
    const brokenError = { error: "ROOM_NOT_FOUND" };
    expect(validator("ErrorEnvelope")(brokenError)).toBe(false);
  });
});
