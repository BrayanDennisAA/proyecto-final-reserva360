# Test Strategy – Reserva360
*Proyecto Final · QA Automation y Estrategias de Testing Modernas · versión 1.0*

## 1. Propósito y objetivos de calidad
Evaluar con evidencia automatizada si Reserva360 permite **consultar disponibilidad y reservar sin inconsistencias**, tolera fallos de su dependencia y mantiene tiempos de respuesta aceptables en un ambiente de laboratorio. Objetivos medibles: (1) ninguna doble reserva; (2) contrato Booking⇄Inventory estable y verificado en cada cambio; (3) flujos críticos de UI estables; (4) cumplir los thresholds k6 declarados; (5) el pipeline bloquea la entrega ante cualquier incumplimiento.

## 2. Sistema, arquitectura y alcance
Tres procesos Node/Express con datos en memoria (ver `00-intake/assignment-analysis.md` §3):

```
Navegador ──► Gateway+UI :3000 ──► Inventory API :4001
                       └────────► Booking API  :4002 ──► Inventory API :4001
```
**Flujo crítico:** UI → `POST /bookings` → Booking valida → `GET availability` → `POST reserve` → registra reserva `CONFIRMED`.

| Dentro de alcance | Fuera de alcance |
|---|---|
| Validación de Booking; colaboración Booking⇄Inventory; contrato de las 2 operaciones consumidas; UI (carga, selección, reserva, validación, listado); latencia/errores bajo carga local; resiliencia ante caída/lentitud del proveedor; pipeline | Persistencia real, autenticación/autorización, pagos, cancelaciones (no existen); rendimiento productivo; seguridad ofensiva/pentest (sólo se reporta el XSS hallado); accesibilidad formal; navegadores distintos de Chromium; pruebas unitarias del código base (la app no expone módulos; se prueba por su frontera HTTP) |

## 3. Riesgos priorizados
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
| R-11 | Pérdida de datos por memoria volátil | 3 | 1 | Baja (3→aceptado) | Diseño didáctico declarado; se aísla restableciendo procesos | — | — |

## 4. Enfoque por nivel (qué y por qué)
| Nivel | Qué valida | Qué NO valida | Herramienta | Por qué |
|---|---|---|---|---|
| **Integración** (`tests/integration`) | **Comportamiento** de Booking con Inventory **real** en procesos reales: secuencia de llamadas, efectos laterales (disponibilidad cambia), no-invocación con datos inválidos, caída, concurrencia | Forma exacta de payloads del proveedor (eso es contrato); UI | Jest + `fetch` nativo + proxy contador propio | La app no exporta `app` → supertest en proceso no es posible; procesos reales dan fidelidad máxima y cero mocks |
| **Contrato** (`tests/contract`) | **Compatibilidad** consumidor/proveedor: método, ruta, status, headers, campos obligatorios, estructura de error, y que un cambio incompatible rompe la verificación | Lógica de negocio ni flujos completos | **Pact v13** (consumer-driven) + **JSON Schema (Ajv)** | Pact registra lo que Booking *realmente usa* y lo verifica en el proveedor con estados; JSON Schema fija la forma completa publicada (incluye rutas del Gateway/UI no consumidas por Booking). No se usa OpenAPI porque no existe y generarlo del código sería circular |
| **UI/E2E** (`tests/ui`) | Recorridos de usuario con Gateway+Booking+Inventory reales, mensajes visibles, estado de la lista | Reglas ya cubiertas abajo (rangos exhaustivos) | **Playwright** | Auto-wait (sin sleeps), locators accesibles, traza/captura en fallo, aislamiento por fixture |
| **Rendimiento** (`perf/k6`) | Latencia p95, errores, throughput, checks de negocio; consultas vs reservas por separado | Capacidad productiva | **k6** | Scripting JS, thresholds → exit code 99 (gate nativo), métricas personalizadas |
| **Resiliencia** (`tests/resilience`) | Caída/recuperación, 5xx transitorio, respuesta no JSON, lentitud, brechas | Chaos en producción | Jest + stubs etiquetados | Inyección de fallos acotada y reproducible |

Pirámide: la lógica vive en la frontera HTTP (no hay unidades expuestas), por eso el peso está en integración/contrato (rápidas, deterministas, ~7 s y ~5 s) y la UI se limita a recorridos críticos (~22 s).

## 5. Ambientes, configuración, datos y aislamiento
- **Local/CI:** Node 20 (CI) / 22 (laboratorio), Linux. Sin dependencias externas ni secretos.
- **Aislamiento:** `tests/helpers/stack.js` levanta Inventory, Booking y Gateway en **puertos libres** con estado inicial limpio **por prueba** (integración, UI, resiliencia) o por suite (k6, vía `scripts/with-stack.js`). Al no existir endpoint de reset, "restablecer" = reiniciar proceso (≈250 ms). El verificador Pact usa *provider states* que reinician Inventory en el mismo puerto.
- **Datos:** sintéticos y deterministas: R101/R102 disponibles, R103 no, R999 inexistente; nombres ficticios. Ningún dato personal real.
- **Dobles de prueba:** sólo (a) un proxy transparente que cuenta llamadas y (b) stubs de Inventory para inyectar fallos imposibles con el real; todos etiquetados `[STUB]` en el nombre.
- **Defectos conocidos:** se codifican con `test.failing` (Jest) / `test.fail` (Playwright): el gate está verde mientras el defecto exista y se **vuelve rojo cuando se corrija** (obliga a retirar la anotación).

## 6. Criterios de entrada, salida, suspensión y reanudación
| | Criterio |
|---|---|
| **Entrada** | Código compila (`npm run build` OK); `npm ci` reproducible con lockfile; servicios responden `/health`; rama con PR a `main` |
| **Salida (por release)** | 100 % de suites obligatorias en verde; 0 defectos Críticos/Altos *nuevos* abiertos; contrato verificado; smoke k6 cumple thresholds; artifacts publicados; defectos conocidos documentados |
| **Suspensión** | Falla `build` o `npm ci`; servicio no arranca; ≥ 30 % de pruebas fallan por la misma causa de entorno; pila de pruebas contaminada (puertos ocupados) |
| **Reanudación** | Causa raíz corregida; reejecución limpia desde `build`; confirmar que el fallo no era flakiness (reproducir 2 veces) |

## 7. Quality Gates y métricas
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

**Métricas:** pass-rate por suite y por riesgo (cobertura de riesgos 100 % de los 5 de prioridad Alta+ con ≥ 1 caso), tiempo de ejecución de suites (detección de degradación del propio pipeline), defectos abiertos por severidad, latencia p95/p99 y tasa de error k6, flakiness (reintentos = 0 ⇒ cualquier fallo intermitente es visible). **Severidad de defectos:** Crítica (pérdida de integridad/datos), Alta (funcionalidad clave errónea o seguridad), Media, Baja. **Regresión:** toda corrección de defecto añade/activa su prueba (los `test.failing` pasan a pruebas normales).

## 8. Umbrales: justificación
Los valores (1 %, 800 ms, 1500 ms) son **objetivos de laboratorio del enunciado**, no SLO productivos. Stress/spike usan umbrales relajados (5 %, 2 s/3 s) porque su objetivo es observar degradación, no garantizar SLO.

## 9. Supuestos y preguntas abiertas
Ver `00-intake/assignment-analysis.md` §5 (Q-1 despliegue, Q-2 corregir vs reportar defectos, Q-3 aprobación docente de umbrales).
