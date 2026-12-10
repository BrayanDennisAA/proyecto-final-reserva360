# Informe final de QA – Reserva360

## Resultados por nivel (observados)
| Nivel | Pruebas | Resultado | Tiempo | Evidencia |
|---|--:|---|--:|---|
| Build | — | OK (20 archivos) | <1 s | consola |
| Integración | 23 (9 escenarios + 12 variantes inválidas + 2 defectos) | 23 PASS | 6.8 s | `evidence/reports/junit-integration.xml` |
| Contrato | 18 (6 interacciones Pact, 11 de esquema/proveedor, 2 negativas) | 18 PASS | 5.2 s | junit contract-* + `pacts/` |
| UI | 11 (10 + 1 defecto) | 11 PASS | 22 s | `junit-ui.xml`, `evidence/ui/playwright-report` |
| Resiliencia | 6 (4 + 2 brechas) | 6 PASS | 4.8 s | `junit-resilience.xml` |
| k6 smoke (completo) | 152 req | PASS: 0 % error, p95 consultas 6 ms, reserva 25.7 ms | 61 s | `evidence/k6/smoke-summary.md` |
| k6 load / stress / spike / soak | escala reducida | PASS, 0 % error | ver informe | `05-performance/performance-report.md` |
| Gate que bloquea | 2 | k6 exit **99**; Pact falla | — | `evidence/gate-demo/` |

## Defectos y brechas (abiertos)
| ID | Sev. | Descripción | Reproducir | Prueba |
|---|---|---|---|---|
| D-03 | **Alta** | XSS almacenado: `public/app.js` inserta `customerName` con `innerHTML`; un nombre `<img src=x onerror=…>` inyecta un elemento (verificado: 1 `<img>` en el listado) | Reservar con ese nombre | UI-D01 |
| D-01 | Media | `roomId:""` → 503 "Inventory no disponible" (la ruta `/rooms//availability` devuelve HTML y Booking lo interpreta como caída); debería ser 400/404 | `POST /bookings {"roomId":""…}` | IT-D01 |
| D-02 | Baja | JSON malformado → 400 en HTML, rompe el envelope `{error:{code,message}}` | `POST /bookings` con `{bad` | IT-D02 |
| G-01 | Media | Sin timeout de Booking hacia Inventory: un proveedor lento cuelga la solicitud | stub con retardo 3 s | RS-G01 |
| G-02 | Media | Corte ambiguo en `reserve`: habitación retenida sin reserva (sin idempotencia ni compensación) | stub que reserva y corta el socket | RS-G02 |
Observación adicional (O-1): Booking propaga tal cual los errores JSON 5xx del proveedor (RS-02); sólo devuelve 503 ante fallo de red o cuerpo no JSON. Ver `00-intake/assignment-analysis.md`.

## Riesgos ↔ cobertura
Los 11 riesgos de `01-strategy/test-strategy.md` tienen casos asignados; los de prioridad Alta (R-01…R-05) están cubiertos por ≥ 1 prueba automatizada ejecutada; R-09 se cubre por revisión (`FINAL-REVIEW.md`) y R-10 por `demo:gate-failure`. Matriz completa: `00-intake/traceability-matrix.md`.
