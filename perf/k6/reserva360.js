/**
 * Reserva360 – Suite de rendimiento k6 (un script, 5 perfiles seleccionables con SCENARIO).
 *
 *   k6 run -e SCENARIO=smoke  perf/k6/reserva360.js      # 1 VU, 1 min            (gate en PR)
 *   k6 run -e SCENARIO=load   perf/k6/reserva360.js      # rampa a 20 VUs, 7 min  (main / programado)
 *   k6 run -e SCENARIO=stress perf/k6/reserva360.js      # rampa a 60 VUs, 9 min  (bajo demanda)
 *   k6 run -e SCENARIO=spike  perf/k6/reserva360.js      # pico a 40 VUs, 4.5 min (bajo demanda)
 *   k6 run -e SCENARIO=soak   perf/k6/reserva360.js      # 10 VUs, 15 min         (bajo demanda)
 *
 * STRESS_PEAK (def. 60): VUs del último escalón de stress; los demás escalones se escalan proporcionalmente
 * (útil para buscar el punto de degradación en una máquina potente: p. ej. -e STRESS_PEAK=300).
 *
 * Variables: BASE_URL (gateway, def. http://localhost:3000) · TIME_SCALE (def. 1; p. ej. 0.25 acorta las
 * duraciones) · THINK_MS (def. según escenario) · SUMMARY_DIR (def. artifacts/k6).
 * ¡Sólo contra localhost o un ambiente de pruebas dedicado y autorizado!
 *
 * Nota de datos: Inventory sólo tiene 2 habitaciones reservables (R101, R102) y no se liberan. El flujo de
 * reserva por tanto confirma como máximo 2 reservas por arranque de la aplicación; el resto de intentos es
 * rechazado por negocio (409). Eso evita estado sin límite, pero significa que la ruta "201" se ejercita
 * sólo al inicio. 201 y 409 son respuestas ESPERADAS (no cuentan en http_req_failed); 5xx/4xx inesperados sí.
 */
import http from "k6/http";
import { check, sleep, group } from "k6";
import { Trend, Counter, Rate } from "k6/metrics";

const BASE_URL = (__ENV.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const SCENARIO = __ENV.SCENARIO || "smoke";
const SCALE = Number(__ENV.TIME_SCALE || 1);
const SUMMARY_DIR = __ENV.SUMMARY_DIR || "artifacts/k6";

// ---------- Métricas de negocio ----------
const queryDuration = new Trend("query_duration", true);        // consultas (GET)
const bookingDuration = new Trend("booking_duration", true);    // creación de reserva (POST /bookings)
const bookingsConfirmed = new Counter("bookings_confirmed");    // 201
const bookingsRejected = new Counter("bookings_rejected_409");  // 409 (negocio)
const businessChecks = new Rate("business_checks");             // aserciones de contenido

// ---------- Perfiles de carga ----------
const PEAK = Number(__ENV.STRESS_PEAK || 60);
const vus = (n) => Math.max(1, Math.round((n * PEAK) / 60));
const s = (sec) => `${Math.max(1, Math.round(sec * SCALE))}s`;
const PROFILES = {
  smoke: { think: 1000, scenario: { executor: "constant-vus", vus: 1, duration: s(60) } },
  load: {
    think: 1000,
    scenario: {
      executor: "ramping-vus", startVUs: 0, gracefulRampDown: "15s",
      stages: [
        { duration: s(120), target: 20 }, // ramp-up
        { duration: s(240), target: 20 }, // meseta (carga esperada)
        { duration: s(60), target: 0 },   // ramp-down
      ],
    },
  },
  stress: {
    think: 200,
    scenario: {
      executor: "ramping-vus", startVUs: 0, gracefulRampDown: "15s",
      stages: [
        { duration: s(60), target: vus(20) },
        { duration: s(120), target: vus(20) },
        { duration: s(60), target: vus(40) },
        { duration: s(120), target: vus(40) },
        { duration: s(60), target: vus(60) },
        { duration: s(120), target: vus(60) },
        { duration: s(60), target: 0 },
      ],
    },
  },
  spike: {
    think: 300,
    scenario: {
      executor: "ramping-vus", startVUs: 5, gracefulRampDown: "15s",
      stages: [
        { duration: s(60), target: 5 },   // línea base
        { duration: s(20), target: 40 },  // pico súbito
        { duration: s(60), target: 40 },  // sostenido en el pico
        { duration: s(20), target: 5 },   // caída
        { duration: s(90), target: 5 },   // recuperación
        { duration: s(20), target: 0 },
      ],
    },
  },
  soak: { think: 1000, scenario: { executor: "constant-vus", vus: 10, duration: s(900) } },
};
if (!PROFILES[SCENARIO]) throw new Error(`SCENARIO inválido: ${SCENARIO}. Use ${Object.keys(PROFILES).join("|")}`);
const THINK_MS = Number(__ENV.THINK_MS || PROFILES[SCENARIO].think);

// ---------- Thresholds ----------
// smoke/load/soak: objetivos de laboratorio del enunciado (§5.5). stress/spike: umbrales de tolerancia
// (se busca el punto de degradación, no garantizar SLO); se declaran explícitos y se discuten en el informe.
const STRICT = {
  http_req_failed: ["rate<0.01"],
  "http_req_duration{kind:query}": ["p(95)<800"],
  "http_req_duration{kind:booking}": ["p(95)<1500"],
  query_duration: ["p(95)<800"],
  booking_duration: ["p(95)<1500"],
  checks: ["rate>0.99"],
  business_checks: ["rate>0.99"],
};
const RELAXED = {
  http_req_failed: ["rate<0.05"],
  "http_req_duration{kind:query}": ["p(95)<2000"],
  "http_req_duration{kind:booking}": ["p(95)<3000"],
  query_duration: ["p(95)<2000"],
  booking_duration: ["p(95)<3000"],
  checks: ["rate>0.95"],
  business_checks: ["rate>0.95"],
};
const thresholds = ["stress", "spike"].includes(SCENARIO) ? RELAXED : STRICT;

export const options = {
  scenarios: { [SCENARIO]: PROFILES[SCENARIO].scenario },
  thresholds,
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "max"],
  tags: { suite: "reserva360", scenario: SCENARIO },
};

const JSON_HEADERS = { "Content-Type": "application/json" };
const ROOMS = ["R101", "R102", "R103"];
const QUERY_OK = http.expectedStatuses(200);
const BOOKING_OK = http.expectedStatuses(201, 409); // 409 = rechazo de negocio esperado (habitación ocupada)

function bad(res) { try { return res.json(); } catch (_) { return undefined; } }

export function setup() {
  // Verificación previa: el sistema debe estar sano antes de cargar (falla rápido si no).
  const res = http.get(`${BASE_URL}/api/health`);
  if (res.status !== 200) throw new Error(`Sistema no disponible en ${BASE_URL} (status ${res.status})`);
  return { startedAt: new Date().toISOString() };
}

export default function () {
  group("consulta de habitaciones", () => {
    const rooms = http.get(`${BASE_URL}/api/inventory/rooms`, {
      tags: { kind: "query", endpoint: "rooms" }, responseCallback: QUERY_OK,
    });
    queryDuration.add(rooms.timings.duration, { endpoint: "rooms" });
    const body = bad(rooms);
    businessChecks.add(check(rooms, {
      "GET /rooms → 200": (r) => r.status === 200,
      "GET /rooms → 3 habitaciones con campos obligatorios": () =>
        body && Array.isArray(body.data) && body.data.length === 3 &&
        body.data.every((r) => r.id && typeof r.available === "boolean" && typeof r.pricePerNight === "number"),
    }));

    const id = ROOMS[Math.floor(Math.random() * ROOMS.length)];
    const av = http.get(`${BASE_URL}/api/inventory/rooms/${id}/availability`, {
      tags: { kind: "query", endpoint: "availability" }, responseCallback: QUERY_OK,
    });
    queryDuration.add(av.timings.duration, { endpoint: "availability" });
    const avBody = bad(av);
    businessChecks.add(check(av, {
      "GET availability → 200": (r) => r.status === 200,
      "availability → roomId coincide y available booleano": () =>
        avBody && avBody.roomId === id && typeof avBody.available === "boolean",
    }));
  });

  // ~25 % de las iteraciones intenta reservar (flujo consulta+reserva a través de Booking → Inventory)
  if (Math.random() < 0.25) {
    group("reserva", () => {
      const roomId = ROOMS[Math.floor(Math.random() * ROOMS.length)];
      const payload = JSON.stringify({
        customerName: `Cliente k6 ${__VU}-${__ITER}`, roomId, nights: 1 + (__ITER % 5),
      });
      const res = http.post(`${BASE_URL}/api/bookings/bookings`, payload, {
        headers: JSON_HEADERS, tags: { kind: "booking", endpoint: "create_booking" }, responseCallback: BOOKING_OK,
      });
      bookingDuration.add(res.timings.duration);
      const body = bad(res);
      if (res.status === 201) bookingsConfirmed.add(1);
      if (res.status === 409) bookingsRejected.add(1);
      businessChecks.add(check(res, {
        "POST /bookings → 201 o 409 esperado": (r) => r.status === 201 || r.status === 409,
        "201 ⇒ reserva CONFIRMED con id; 409 ⇒ ROOM_UNAVAILABLE": () =>
          (res.status === 201 && body && body.data && body.data.status === "CONFIRMED" && /^B\d{4}$/.test(body.data.id)) ||
          (res.status === 409 && body && body.error && body.error.code === "ROOM_UNAVAILABLE"),
      }));
    });
  }

  // ~10 %: validación (400) – camino barato que no toca Inventory
  if (Math.random() < 0.10) {
    group("validación", () => {
      const res = http.post(`${BASE_URL}/api/bookings/bookings`, JSON.stringify({ customerName: "", roomId: "R101", nights: 0 }), {
        headers: JSON_HEADERS, tags: { kind: "booking", endpoint: "create_booking_invalid" },
        responseCallback: http.expectedStatuses(400),
      });
      businessChecks.add(check(res, {
        "POST inválido → 400 VALIDATION_ERROR": (r) => r.status === 400 && bad(r) && bad(r).error.code === "VALIDATION_ERROR",
      }));
    });
  }

  // listado de reservas (lectura)
  if (Math.random() < 0.30) {
    const list = http.get(`${BASE_URL}/api/bookings/bookings`, {
      tags: { kind: "query", endpoint: "list_bookings" }, responseCallback: QUERY_OK,
    });
    queryDuration.add(list.timings.duration, { endpoint: "list_bookings" });
    businessChecks.add(check(list, { "GET /bookings → 200 con data[]": (r) => r.status === 200 && Array.isArray(bad(r).data) }));
  }

  sleep((THINK_MS * (0.5 + Math.random())) / 1000);
}

// ---------- Resumen: JSON + Markdown + consola (sin dependencias remotas) ----------
const fmt = (v, d = 2) => (v === undefined || v === null || Number.isNaN(v) ? "n/d" : Number(v).toFixed(d));
export function handleSummary(data) {
  const m = data.metrics;
  const val = (name, key) => (m[name] && m[name].values ? m[name].values[key] : undefined);
  const rows = [
    ["http_reqs (total)", fmt(val("http_reqs", "count"), 0)],
    ["http_reqs (req/s)", fmt(val("http_reqs", "rate"))],
    ["http_req_failed", `${fmt((val("http_req_failed", "rate") || 0) * 100)} %`],
    ["http_req_duration avg / p95 / max (ms)", `${fmt(val("http_req_duration", "avg"))} / ${fmt(val("http_req_duration", "p(95)"))} / ${fmt(val("http_req_duration", "max"))}`],
    ["query_duration p95 (ms)", fmt(val("query_duration", "p(95)"))],
    ["booking_duration p95 (ms)", fmt(val("booking_duration", "p(95)"))],
    ["checks (pass rate)", `${fmt((val("checks", "rate") || 0) * 100)} %`],
    ["business_checks (pass rate)", `${fmt((val("business_checks", "rate") || 0) * 100)} %`],
    ["bookings_confirmed (201)", fmt(val("bookings_confirmed", "count") || 0, 0)],
    ["bookings_rejected_409", fmt(val("bookings_rejected_409", "count") || 0, 0)],
    ["VUs máx.", fmt(val("vus_max", "max"), 0)],
    ["duración de la prueba (s)", fmt(data.state.testRunDurationMs / 1000, 1)],
  ];
  const thr = [];
  for (const [name, metric] of Object.entries(m)) {
    for (const [expr, res] of Object.entries(metric.thresholds || {})) thr.push([name, expr, res.ok ? "PASS" : "FAIL"]);
  }
  const allOk = thr.every((t) => t[2] === "PASS");
  const md = [
    `# k6 – escenario \`${SCENARIO}\` (TIME_SCALE=${SCALE}) → ${allOk ? "PASS" : "FAIL"}`,
    ``, `Objetivo: \`${BASE_URL}\``, ``, `| Métrica | Valor |`, `|---|---|`,
    ...rows.map((r) => `| ${r[0]} | ${r[1]} |`), ``, `| Threshold | Expresión | Resultado |`, `|---|---|---|`,
    ...thr.map((t) => `| \`${t[0]}\` | \`${t[1]}\` | ${t[2]} |`), ``,
  ].join("\n");
  const text = [`\n=== k6 ${SCENARIO} (TIME_SCALE=${SCALE}) → ${allOk ? "PASS" : "FAIL"} ===`,
    ...rows.map((r) => `  ${r[0].padEnd(42)} ${r[1]}`), "  Thresholds:",
    ...thr.map((t) => `   [${t[2]}] ${t[0]}  ${t[1]}`), ""].join("\n");
  return {
    stdout: text,
    [`${SUMMARY_DIR}/${SCENARIO}-summary.json`]: JSON.stringify(data, null, 2),
    [`${SUMMARY_DIR}/${SCENARIO}-summary.md`]: md,
  };
}
