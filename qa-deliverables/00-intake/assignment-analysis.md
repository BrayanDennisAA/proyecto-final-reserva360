# Análisis del enunciado y línea base del repositorio

## 1. Resumen
Proyecto Final (Semana 8) – *Estrategia integral de aseguramiento de calidad para Reserva360*. Se debe **diseñar, automatizar y ejecutar** una estrategia de QA sobre una aplicación distribuida ya funcional (no se piden nuevas funcionalidades de negocio): Test Strategy, integración, contrato, UI, rendimiento con k6 y pipeline CI/CD con Quality Gates.

## 2. Requisitos (IDs usados en toda la trazabilidad)
| ID | Requisito (criterio exacto del enunciado) | § |
|---|---|---|
| REQ-STR-1 | Descripción del sistema, arquitectura, alcance y fuera de alcance | 5.1 |
| REQ-STR-2 | ≥ 5 riesgos priorizados con probabilidad, impacto, mitigación y prioridad | 5.1 |
| REQ-STR-3 | Enfoque por nivel (integración, contrato, UI, rendimiento) justificado | 5.1 |
| REQ-STR-4 | Herramientas y justificación técnica | 5.1 |
| REQ-STR-5 | Ambientes, configuración, datos y estrategia de aislamiento/restablecimiento | 5.1 |
| REQ-STR-6 | Criterios de entrada, salida, suspensión y reanudación | 5.1 |
| REQ-STR-7 | Quality Gates propuestos y métricas | 5.1 |
| REQ-INT-1…5 | ≥ 5 pruebas de integración Booking⇄Inventory: éxito; no disponible; inexistente; datos inválidos sin invocar inventario; fallo de Inventory sin reserva confirmada | 5.2 |
| REQ-INT-6 (valorado) | Concurrencia / doble intento sin reservas inconsistentes | 5.2 |
| REQ-CON-1…5 | ≥ 5 contratos Booking(consumidor)→Inventory(proveedor): disponibilidad 200; 404 + estructura de error; 409 conflicto; reserva 200; estructura de error estable. Verifican método, ruta, parámetros, request/response, HTTP y campos obligatorios; se ejecutan en el pipeline | 5.3 |
| REQ-UI-1…5 | ≥ 5 escenarios UI: carga con habitaciones; no disponible no seleccionable; reserva válida con confirmación; validación comprensible; tras reservar deja de estar disponible y aparece en el listado. Aserciones verificables, selectores mantenibles, datos controlados, sin esperas fijas | 5.4 |
| REQ-PERF-1 | Suite k6 con ≥ 4 escenarios diferenciados (smoke, load, stress, spike/soak) | 5.5 |
| REQ-PERF-2 | Thresholds explícitos (referencia: `http_req_failed<1%`, p95 GET<800 ms, p95 reserva<1500 ms en load) | 5.5 |
| REQ-PERF-3 | Métricas: `http_req_duration`, `http_req_failed`, `http_reqs`, `checks`; consultas y reservas por separado | 5.5 |
| REQ-PERF-4 | Resultados, resumen/gráficas, análisis de cuellos de botella, diferenciar error funcional / saturación / entorno; no cargar servicios compartidos | 5.5 |
| REQ-CI-1…8 | GitHub Actions en PR→main y push a main: checkout+Node; instalación reproducible y build; integración; contratos; UI; Quality Gates (fallar si una suite o el threshold del smoke falla); artifacts; despliegue demo opcional tras controles | 5.6 |
| REQ-DEL-1…7 | Repo, Test Strategy, suites, k6+informe, workflows+evidencia de ejecuciones exitosas y fallidas, README, demostración | 6 |
| REQ-RULE | Trazabilidad riesgos↔casos↔resultados↔gates; aserciones reales; reproducible | 7 |

## 3. Mapa de la aplicación (verificado en el código)
| Componente | Archivo | Puerto (def.) | Observación |
|---|---|---|---|
| Frontend + Gateway | `src/gateway.js`, `public/` | 3000 | Sirve la UI y hace proxy `/api/inventory/*`→4001, `/api/bookings/*`→4002 |
| Inventory API | `src/inventory.js` | 4001 | Estado en memoria; `POST /rooms/:id/reserve` es atómico (comprueba y marca en un único tick) |
| Booking API | `src/booking.js` | 4002 | Valida; `GET /rooms/:id/availability` → `POST /rooms/:id/reserve` sobre Inventory; sin timeout, sin reintentos |

Relación consumidor/proveedor real (única): **Booking → Inventory** (2 operaciones). Variables: `INVENTORY_PORT`, `BOOKING_PORT`, `INVENTORY_URL`, `BOOKING_URL`, `PORT`. Sin autenticación. Sin OpenAPI. Sin lockfile ni pruebas en la base (se generó `package-lock.json`).

## 4. Discrepancias y observaciones (código = fuente de verdad)
| # | Observación |
|---|---|
| O-1 | El README documenta 400/404/409/503, pero Booking **propaga el status y cuerpo de Inventory** ante errores JSON (p. ej. un 500), y sólo devuelve 503 ante fallo de red o cuerpo no JSON. |
| O-2 | El enunciado pide "no invocar innecesariamente Inventory" con datos inválidos: se cumple (verificado con proxy contador, IT-04). |
| O-3 | Defectos reales hallados: **D-01** `roomId:""` → 503; **D-02** JSON malformado → HTML 400; **D-03** XSS almacenado vía `innerHTML`. Brechas: **G-01** sin timeout; **G-02** sin idempotencia/compensación ante corte ambiguo. |
| O-4 | Las habitaciones sólo se pueden reservar una vez (no hay cancelación/liberación): el flujo de reserva "exitoso" sólo puede ocurrir 2 veces por arranque (relevante para k6). |
| O-5 | Los umbrales de k6 del enunciado son "objetivos de laboratorio", no SLO productivos. |

## 5. Supuestos y OPEN QUESTIONS
- Supuesto: equipo de hasta 3 personas; Node ≥ 20; ejecución local o en runners de GitHub.
- **OPEN QUESTION Q-1:** destino del despliegue de demostración (no definido) → el job `deploy-demo` está desactivado por defecto (`vars.ENABLE_DEMO_DEPLOY`).
- **OPEN QUESTION Q-2:** ¿los defectos D-01..D-03 deben corregirse o sólo reportarse? Se **reportaron** sin modificar la aplicación base.
- **OPEN QUESTION Q-3:** aprobación docente de los thresholds de stress/spike (relajados deliberadamente) y de los escalones de VUs.

## 6. Línea base de comandos
`npm ci` · `npm run build` · `npm run test:integration` · `npm run test:contract` · `npm run test:ui` · `npm run test:resilience` · `npm run test:perf:smoke|load|stress|spike|soak` · `npm run demo:gate-failure`.
