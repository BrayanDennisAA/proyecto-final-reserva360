# Informe final de QA – Reserva360
Fecha: 2026-12-10 · Entorno de ejecución: Linux 1 vCPU, Node 22, k6 0.55, Playwright 1.63 (Chromium 158) · Verificado también en **clon limpio** (`npm ci` + `npm run test:all`).

## 1. Resumen ejecutivo
Se diseñó e implementó una estrategia de calidad multinivel sin modificar la aplicación. **Las 5 suites locales pasan** (62 pruebas Jest/Playwright + k6 smoke) y los Quality Gates están codificados en GitHub Actions. Las pruebas encontraron **3 defectos y 2 brechas de diseño** reales, documentadas como pruebas que se mantienen verdes mientras existan y se ponen rojas al corregirse. **No se observó ninguna ejecución remota de GitHub Actions** y varios perfiles k6 se ejecutaron con duración reducida: ver §6.

## 2. Resultados por nivel (observados)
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

## 3. Defectos y brechas (abiertos)
| ID | Sev. | Descripción | Reproducir | Prueba |
|---|---|---|---|---|
| D-03 | **Alta** | XSS almacenado: `public/app.js` inserta `customerName` con `innerHTML`; un nombre `<img src=x onerror=…>` inyecta un elemento (verificado: 1 `<img>` en el listado) | Reservar con ese nombre | UI-D01 |
| D-01 | Media | `roomId:""` → 503 "Inventory no disponible" (la ruta `/rooms//availability` devuelve HTML y Booking lo interpreta como caída); debería ser 400/404 | `POST /bookings {"roomId":""…}` | IT-D01 |
| D-02 | Baja | JSON malformado → 400 en HTML, rompe el envelope `{error:{code,message}}` | `POST /bookings` con `{bad` | IT-D02 |
| G-01 | Media | Sin timeout de Booking hacia Inventory: un proveedor lento cuelga la solicitud | stub con retardo 3 s | RS-G01 |
| G-02 | Media | Corte ambiguo en `reserve`: habitación retenida sin reserva (sin idempotencia ni compensación) | stub que reserva y corta el socket | RS-G02 |
Observación adicional (O-1): Booking propaga tal cual los errores JSON 5xx del proveedor (RS-02); sólo devuelve 503 ante fallo de red o cuerpo no JSON. Ver `00-intake/assignment-analysis.md`.

## 4. Riesgos ↔ cobertura
Los 11 riesgos de `01-strategy/test-strategy.md` tienen casos asignados; los de prioridad Alta (R-01…R-05) están cubiertos por ≥ 1 prueba automatizada ejecutada; R-09 se cubre por revisión (`FINAL-REVIEW.md`) y R-10 por `demo:gate-failure`. Matriz completa: `00-intake/traceability-matrix.md`.

## 5. Rendimiento (resumen)
Con 1 vCPU compartida entre generador y servicios: p95 5.5 ms (consultas) / 9.8 ms (reservas) a 20 VUs; 0 errores en todo el rango. **No hay degradación dentro de 60 VUs**; en el barrido exploratorio (hasta 400 VUs) el throughput se aplana en ~1100 req/s y el p95 de consultas sube de 162 a 520 ms: saturación gradual sin errores. Cuello de botella = hipótesis (CPU única), no medida con profiler. Detalle y límites en `05-performance/performance-report.md`.

## 6. Limitaciones y no ejecutado (declaración explícita)
1. **GitHub Actions no ejecutado**: YAML válido y scripts coherentes, pero sin evidencia de run remoto verde/rojo. Hay que obtenerla (ver `06-cicd/pipeline.md`).
2. **k6 load/stress/spike/soak con `TIME_SCALE` 0.25–0.5** (límite de 300 s por llamada del entorno). El soak no permite concluir sobre fugas.
3. **Despliegue demo no implementado** (destino indefinido, Q-1).
4. Sólo Chromium; sin pruebas de accesibilidad/seguridad más allá del XSS hallado.
5. Aviso menor: Jest informa "did not exit one second after the test run" en resiliencia (handle abierto de un stub/keep-alive); no afecta al resultado; no se usó `--forceExit` para no ocultar fugas.
6. No hubo medición de CPU/RSS por proceso.

## 7. Guion sugerido de demostración (10 min)
1. Arquitectura y riesgos (2 min, `test-strategy.md` §3). 2. `npm run test:integration` y mostrar IT-06 (concurrencia) e IT-04 (proxy contador). 3. `npm run test:contract`; abrir `pacts/…json`; mostrar NEG-01 (proveedor roto detectado). 4. `npm run test:ui` + Playwright report; mostrar UI-D01 (XSS). 5. `npm run test:perf:smoke` y gráfica `stress-extended.png`; explicar saturación vs entorno. 6. `npm run demo:gate-failure` y el workflow `ci.yml` (job `quality-gate`). 7. Defectos y recomendaciones.

## 8. Recomendaciones
Corregir D-03 (`textContent`/escape) y D-01 antes de cualquier release; añadir timeout y clave de idempotencia (G-01/G-02); exponer reset/cancelación en entornos de prueba; ejecutar load/soak completos en `perf-extended.yml`; activar *required status check* en `main`.
