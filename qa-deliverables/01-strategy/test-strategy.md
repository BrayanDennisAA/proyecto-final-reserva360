# Test Strategy – Reserva360
*Proyecto Final · QA Automation y Estrategias de Testing Modernas*

## Propósito y objetivos de calidad
Evaluar con evidencia automatizada si Reserva360 permite **consultar disponibilidad y reservar sin inconsistencias**, tolera fallos de su dependencia y mantiene tiempos de respuesta aceptables en un ambiente de laboratorio. Objetivos medibles: (1) ninguna doble reserva; (2) contrato Booking⇄Inventory estable y verificado en cada cambio; (3) flujos críticos de UI estables; (4) cumplir los thresholds k6 declarados; (5) el pipeline bloquea la entrega ante cualquier incumplimiento.

## Sistema, arquitectura y alcance
Tres procesos Node/Express con datos en memoria (ver `00-intake/assignment-analysis.md` §3):

```
Navegador ──► Gateway+UI :3000 ──► Inventory API :4001
                       └────────► Booking API  :4002 ──► Inventory API :4001
```
**Flujo crítico:** UI → `POST /bookings` → Booking valida → `GET availability` → `POST reserve` → registra reserva `CONFIRMED`.

| Dentro de alcance | Fuera de alcance |
|---|---|
| Validación de Booking; colaboración Booking⇄Inventory; contrato de las 2 operaciones consumidas; UI (carga, selección, reserva, validación, listado); latencia/errores bajo carga local; resiliencia ante caída/lentitud del proveedor; pipeline | Persistencia real, autenticación/autorización, pagos, cancelaciones (no existen); rendimiento productivo; seguridad ofensiva/pentest (sólo se reporta el XSS hallado); accesibilidad formal; navegadores distintos de Chromium; pruebas unitarias del código base (la app no expone módulos; se prueba por su frontera HTTP) |

## Riesgos priorizados
Prioridad = Probabilidad (1-3) × Impacto (1-3): **9 Crítica · 6 Alta · 3-4 Media · ≤2 Baja**.

| ID | Riesgo / modo de fallo | P | I | Prioridad | Mitigación | Verificación (casos) | Gate |
|---|---|:-:|:-:|---|---|---|---|
| R-01 | **Doble reserva / estado inconsistente** por concurrencia (Booking hace *check-then-act* en dos llamadas) | 2 | 3 | **Alta (6)** | `reserve` atómico en Inventory; Booking sólo registra si reserve = 200 | IT-01/02/06/07/08, C-05, SC-05, UI-02/03/05/06 | G-INT, G-CON, G-UI |
| R-02 | **Ruptura de contrato** Booking⇄Inventory (campo renombrado, status distinto, error sin `code`) | 2 | 3 | **Alta (6)** | Pact consumidor + verificación en proveedor; esquemas JSON; prueba negativa | C-01…C-06, SC-01…08, NEG-01 | G-CON |
| R-03 | **Caída o lentitud de Inventory** propaga fallos/cuelgues (sin timeout, G-01) | 2 | 3 | **Alta (6)** | Respuesta 503 controlada; pruebas de recuperación; brecha reportada | IT-05, RS-01…04, RS-G01, UI-07 | G-INT, G-RES |
| R-04 | **Validación insuficiente** (rangos, tipos, `roomId` vacío D-01, JSON malformado D-02) | 3 | 2 | **Alta (6)** | Matriz de valores límite/inválidos; verificar que no se invoca Inventory | IT-04 (12), IT-D01/D02, UI-04a-d | G-INT, G-UI |
| R-05 | **XSS almacenado** en listado de reservas (D-03) | 2 | 3 | **Alta (6)** | Prueba que falla mientras exista el defecto; recomendar `textContent` | UI-D01 | revisión (defecto abierto) |
| R-06 | **Degradación bajo carga / picos** | 2 | 2 | Media (4) | k6 smoke(gate)/load/stress/spike/soak con thresholds | k6 5 perfiles | G-PERF |
| R-07 | **Habitación retenida sin reserva** tras corte ambiguo (G-02, sin idempotencia) | 1 | 3 | Media (3) | Brecha documentada; recomendar idempotency key/compensación | RS-G02 | revisión (brecha abierta) |
| R-08 | **Pruebas UI frágiles/flaky** por estado compartido o selectores | 2 | 2 | Media (4) | Pila aislada por prueba, locators por rol/label, sin esperas fijas, `retries:0` | todas las UI | G-UI |
| R-09 | **Falsos verdes**: suites que no validan o se saltan | 2 | 3 | **Alta (6)** | Aserciones obligatorias; `test.failing/fail` para defectos; revisión final; junit publicado | revisión `FINAL-REVIEW.md` | G-QG |
| R-10 | **Entrega de código no verificado** (pipeline sin bloqueo o deploy sin gate) | 1 | 3 | Media (3) | Job `quality-gate` agregador; `deploy-demo` sólo tras gate y con environment protegido | `demo:gate-failure` | G-QG |
| R-11 | Pérdida de datos por memoria volátil | 3 | 1 | Media (3) – **riesgo aceptado** (diseño didáctico declarado) | Diseño didáctico declarado; se aísla restableciendo procesos | — | — |

## Enfoque por nivel
| Nivel | Qué valida | Qué NO valida | Herramienta | Por qué |
|---|---|---|---|---|
| **Integración** (`tests/integration`) | **Comportamiento** de Booking con Inventory **real** en procesos reales: secuencia de llamadas, efectos laterales (disponibilidad cambia), no-invocación con datos inválidos, caída, concurrencia | Forma exacta de payloads del proveedor (eso es contrato); UI | Jest + `fetch` nativo + proxy contador propio | La app no exporta `app` → supertest en proceso no es posible; procesos reales dan fidelidad máxima y cero mocks |
| **Contrato** (`tests/contract`) | **Compatibilidad** consumidor/proveedor: método, ruta, status, headers, campos obligatorios, estructura de error, y que un cambio incompatible rompe la verificación | Lógica de negocio ni flujos completos | **Pact v13** (consumer-driven) + **JSON Schema (Ajv)** | Pact registra lo que Booking *realmente usa* y lo verifica en el proveedor con estados; JSON Schema fija la forma completa publicada (incluye rutas del Gateway/UI no consumidas por Booking). No se usa OpenAPI porque no existe y generarlo del código sería circular |
| **UI/E2E** (`tests/ui`) | Recorridos de usuario con Gateway+Booking+Inventory reales, mensajes visibles, estado de la lista | Reglas ya cubiertas abajo (rangos exhaustivos) | **Playwright** | Auto-wait (sin sleeps), locators accesibles, traza/captura en fallo, aislamiento por fixture |
| **Rendimiento** (`perf/k6`) | Latencia p95, errores, throughput, checks de negocio; consultas vs reservas por separado | Capacidad productiva | **k6** | Scripting JS, thresholds → exit code 99 (gate nativo), métricas personalizadas |
| **Resiliencia** (`tests/resilience`) | Caída/recuperación, 5xx transitorio, respuesta no JSON, lentitud, brechas | Caos en producción | Jest + stubs etiquetados | Inyección de fallos acotada y reproducible |

## Criterios de entrada, salida, suspensión y reanudación
| | Criterio |
|---|---|
| **Entrada** | Código compila (`npm run build` OK); `npm ci` reproducible con lockfile; servicios responden `/health`; rama con PR a `main` |
| **Salida (por release)** | 100 % de suites obligatorias en verde; 0 defectos Críticos/Altos *nuevos* abiertos; contrato verificado; smoke k6 cumple thresholds; artifacts publicados; defectos conocidos documentados |
| **Suspensión** | Falla `build` o `npm ci`; servicio no arranca; ≥ 30 % de pruebas fallan por la misma causa de entorno; pila de pruebas contaminada (puertos ocupados) |
| **Reanudación** | Causa raíz corregida; reejecución limpia desde `build`; confirmar que el fallo no era flakiness (reproducir 2 veces) |

## Quality Gates y métricas
| Gate | Condición (bloquea si falla) | Job |
|---|---|---|
| G-BUILD | `npm run build` | `build` |
| G-INT | 100 % de `test:integration` | `integration` |
| G-CON | consumidor genera pact **y** proveedor lo verifica; 0 fallos de esquema | `contract` |
| G-UI | 100 % de `test:ui` (sin reintentos) | `ui` |
| G-RES | 100 % de `test:resilience` | `resilience` |
| G-PERF | smoke k6: `http_req_failed<1%`, p95 consultas<800 ms, p95 reserva<1500 ms, `checks>99%` | `perf-smoke` |
| G-PERF-MAIN | load k6 (sólo push a main) con los mismos thresholds | `perf-load` |
| G-QG | agregador: todas las anteriores en `success` | `quality-gate` |

**Métricas:** pass-rate por suite y por riesgo (cobertura de riesgos: 100 % de los 6 de prioridad Alta (R-01…R-05 y R-09) con ≥ 1 caso o verificación asociada (R-09 se cubre por revisión independiente)), tiempo de ejecución de suites (detección de degradación del propio pipeline), defectos abiertos por severidad, latencia p95/p99 y tasa de error k6, flakiness (reintentos = 0 ⇒ cualquier fallo intermitente es visible). **Severidad de defectos:** Crítica (pérdida de integridad/datos), Alta (funcionalidad clave errónea o seguridad), Media, Baja. **Regresión:** toda corrección de defecto añade/activa su prueba (los `test.failing` pasan a pruebas normales).

## Herramientas seleccionadas y justificación
| Necesidad | Herramienta (versión) | Justificación técnica | Alternativas descartadas |
|---|---|---|---|
| Runtime | Node.js ≥ 20 | Requisito de la app; `fetch` nativo evita dependencias HTTP | — |
| Integración, esquema, resiliencia | Jest 29 + `jest-junit` | Runner CommonJS (el repo es CJS), reportes JUnit para CI, `test.failing` para defectos conocidos | Vitest (ESM/CJS fricción), Mocha (más piezas), Supertest (la app no exporta `app`) |
| Contrato consumidor/proveedor | `@pact-foundation/pact` 13.2.0 | Contratos dirigidos por el consumidor, *provider states*, verificación real | Spring Cloud Contract (otro stack), Dredd/OpenAPI (no existe spec) |
| Esquema de proveedor | Ajv 8 + ajv-formats | Valida estructura completa y estabilidad del envelope de error | Joi (no es estándar JSON Schema) |
| UI/E2E | `@playwright/test` **1.63.0** (fijada exacta) | Auto-wait, locators por rol, trazas, aislamiento por fixture, paralelismo, Chromium incluido | Cypress (un origen/paralelismo de pago), Selenium (más frágil, más código) |
| Rendimiento | k6 0.55 | Scripting JS, thresholds con exit code 99 (gate nativo), métricas propias, bajo consumo | JMeter (XML/GUI), Artillery, Locust |
| Orquestación local | `scripts/with-stack.js`, `tests/helpers/stack.js` | Pila efímera en puertos libres; mismo mecanismo en local y CI | Docker Compose (requiere Docker; no aporta aislamiento adicional aquí) |
| CI/CD | GitHub Actions (+ `grafana/setup-k6-action`) | Exigido preferentemente; artifacts y summary nativos | — |
| Gráficas | Python + matplotlib (opcional) | Sólo para el informe, no es parte del gate | Grafana/InfluxDB (excesivo para el alcance) |
**Reproducibilidad:** `package-lock.json` versionado + `npm ci`; Playwright y Pact fijados; verificado en clon limpio.

## Ambientes y configuración
| Ambiente | Uso | Puertos | Despliegue |
|---|---|---|---|
| **Local (dev/QA)** | Desarrollo y ejecución de suites | efímeros (tests) o 3000/4001/4002 (`npm start`) | Procesos Node locales |
| **CI (GitHub Actions `ubuntu-latest`)** | Gates por PR/push | efímeros | Pila creada por cada job |
| **Rendimiento programado** | load/stress/spike/soak | efímeros | Pila efímera en el runner (**nunca** servicios compartidos) |
| **Demo (opcional)** | Mostrar la versión aprobada | — | **No definido** (OPEN QUESTION Q-1) |
| Producción | — | — | **Prohibido** como destino de pruebas |

| Variable | Servicio | Defecto | Uso en pruebas |
|---|---|---|---|
| `PORT` | Gateway | 3000 | puerto libre asignado |
| `INVENTORY_PORT` / `BOOKING_PORT` | Inventory / Booking | 4001 / 4002 | puerto libre asignado |
| `INVENTORY_URL` | Booking, Gateway | `http://localhost:4001` | apunta a real, proxy, stub, mock Pact o puerto muerto según la prueba |
| `BOOKING_URL` | Gateway | `http://localhost:4002` | pila aislada |
| `BASE_URL`, `SCENARIO`, `TIME_SCALE`, `STRESS_PEAK`, `THINK_MS`, `SUMMARY_DIR` | k6 | ver script | parametrizan carga y salida |
| `CI`, `REPORT_NAME`, `REPORT_DIR` | Jest/Playwright | — | reportes y modo CI |
No se requieren secretos.

## Datos de prueba y restablecimiento
| Dato | Valor | Origen | Uso |
|---|---|---|---|
| R101 Suite Andina | disponible, 120 | semilla de Inventory | éxito, concurrencia, UI |
| R102 Habitación Ejecutiva | disponible | semilla | segunda reserva, conflicto |
| R103 Habitación Familiar | **no disponible** | semilla | rechazo 409 |
| R999 | inexistente | convención de prueba | 404 |
| Clientes | "Ana Pérez", "Luis Rojas", "Cliente k6 VU-ITER" | sintéticos | sin datos personales |
| Entradas inválidas | nombre vacío/espacios, noches 0/−1/1.5/31/"2", roomId ausente/""/numérico | matriz de valores límite | validación |
**Restablecimiento:** el estado es volátil y sin endpoint de reset ⇒ **reiniciar el proceso** (≈250 ms). Integración/UI/resiliencia: pila nueva por prueba; contrato: *provider states* que reinician Inventory; k6: pila nueva por ejecución. Las pruebas no dependen del orden ni comparten estado.

## Métricas de calidad y objetivos
| Métrica | Objetivo | Fuente |
|---|---|---|
| Pass-rate de suites obligatorias | 100 % | JUnit |
| Reintentos / flakiness | 0 (sin `retries`) | config Playwright/Jest |
| Contratos verificados | 100 % de interacciones del pact; ≥ 5 | verificador Pact |
| Riesgos Altos con ≥ 1 verificación | 100 % | matriz de trazabilidad |
| `http_req_failed` (smoke/load) | < 1 % | k6 |
| p95 consultas / p95 reserva (smoke/load) | < 800 ms / < 1500 ms | k6 |
| `checks` y `business_checks` | > 99 % | k6 |
| Defectos Críticos/Altos nuevos abiertos al liberar | 0 | informe de defectos |
| Tiempo de pipeline PR | < 10 min (referencia) | Actions |
| Defectos abiertos conocidos | listados y con prueba asociada | FINAL-REPORT |

## Trazabilidad
Cadena: **requisito → riesgo → caso → resultado/evidencia → gate**, mantenida en `00-intake/traceability-matrix.md`. Convención de IDs: `IT-` integración, `C-`/`SC-`/`NEG-` contrato, `UI-`, `RS-`, `D-`/`G-` defectos y brechas. Los nombres de los tests contienen su ID, por lo que el reporte JUnit enlaza directamente con la matriz.
