# Matriz de trazabilidad: requisito → riesgo → prueba → evidencia → gate

Estado: **PASS** = ejecutada y observada en este entorno (ver `qa-deliverables/evidence/`); **NOT RUN (remoto)** = depende de ejecutar GitHub Actions, no observado.

| Requisito | Riesgos | Nivel | Artefacto | Casos | Evidencia | Gate | Estado |
|---|---|---|---|---|---|---|---|
| REQ-STR-1…7 | todos | Estrategia | `01-strategy/test-strategy.md` | — | documento | revisión | PASS |
| REQ-INT-1 éxito | R-01 | Integración | `tests/integration/booking-inventory.integration.test.js` | IT-01 | `junit-integration.xml` | G-INT | PASS |
| REQ-INT-2 no disponible | R-01 | Integración | idem | IT-02 | idem | G-INT | PASS |
| REQ-INT-3 inexistente | R-02 | Integración | idem | IT-03 | idem | G-INT | PASS |
| REQ-INT-4 inválidos | R-04 | Integración | idem | IT-04 (12 variantes) | idem | G-INT | PASS |
| REQ-INT-5 Inventory caído | R-03 | Integración | idem | IT-05 | idem | G-INT | PASS |
| REQ-INT-6 concurrencia | R-01 | Integración | idem | IT-06, IT-07, IT-08 | idem | G-INT | PASS |
| (defectos) | R-04 | Integración | idem | IT-D01, IT-D02 (`test.failing`) | idem | G-INT | PASS (defecto presente) |
| REQ-CON-1 | R-02 | Contrato | `tests/contract/consumer/…consumer.test.js` | C-01 | `pacts/booking-api-inventory-api.json` | G-CON | PASS |
| REQ-CON-2 | R-02 | Contrato | idem | C-02 | idem | G-CON | PASS |
| REQ-CON-3 | R-01/R-02 | Contrato | idem | C-05 (+C-06) | idem | G-CON | PASS |
| REQ-CON-4 | R-02 | Contrato | idem | C-04 | idem | G-CON | PASS |
| REQ-CON-5 | R-02 | Contrato | `tests/contract/provider/inventory.schema-contract.test.js`, schemas | SC-07 + C-02/C-05 | `junit-contract-provider.xml` | G-CON | PASS |
| (verificación proveedor + ruptura) | R-02 | Contrato | `inventory.provider.test.js`, `breaking-change.negative.test.js` | VP-01, NEG-01/02 | idem | G-CON | PASS |
| REQ-UI-1 | R-09 | UI | `tests/ui/reserva360.spec.js` | UI-01 | `junit-ui.xml`, `playwright-report` | G-UI | PASS |
| REQ-UI-2 | R-01 | UI | idem | UI-02 | idem | G-UI | PASS |
| REQ-UI-3 | R-01 | UI | idem | UI-03 | idem | G-UI | PASS |
| REQ-UI-4 | R-04 | UI | idem | UI-04a-d | idem | G-UI | PASS |
| REQ-UI-5 | R-01 | UI | idem | UI-05 | idem | G-UI | PASS |
| (extra) | R-01, R-03, R-05 | UI | idem | UI-06, UI-07, UI-D01 (XSS, `test.fail`) | idem | G-UI | PASS (defecto presente) |
| REQ-PERF-1 | R-06 | Rendimiento | `perf/k6/reserva360.js` | smoke/load/stress/spike/soak | `evidence/k6/*-summary.*` | G-PERF | PASS (escala reducida salvo smoke) |
| REQ-PERF-2/3 | R-06 | Rendimiento | idem (thresholds + Trends) | — | idem | G-PERF | PASS |
| REQ-PERF-4 | R-06 | Rendimiento | `05-performance/performance-report.md`, `charts/` | — | gráficas | revisión | PASS |
| Resiliencia (extra) | R-03, R-07 | Resiliencia | `tests/resilience/` | RS-01…04, RS-G01/G02 | `junit-resilience.xml` | G-RES | PASS (brechas presentes) |
| REQ-CI-1…7 | R-10 | CI/CD | `.github/workflows/ci.yml` | — | YAML válido; **ejecución remota no observada** | todos | NOT RUN (remoto) |
| REQ-CI-6 (gate bloquea) | R-10 | CI/CD | `scripts/demo-gate-failure.js` | GATE-A/B | `evidence/gate-demo/` (exit 99 observado) | G-PERF/G-CON | PASS (local) |
| REQ-CI-8 | R-10 | CI/CD | job `deploy-demo` | — | desactivado por defecto | — | NOT RUN (Q-1) |
| REQ-DEL-6 | — | Docs | `README.md` | — | — | — | PASS |
| REQ-DEL-7 demostración | — | — | guion en `FINAL-REPORT.md` §7 | — | — | — | requiere humano |
