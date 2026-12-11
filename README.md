# Reserva360 – Estrategia integral de QA (Proyecto Final, Semana 8)

Aplicación base (Gateway+UI :3000, Inventory API :4001, Booking API :4002) + estrategia y automatización de calidad: integración, contrato, UI, rendimiento, resiliencia y CI/CD con Quality Gates. **La aplicación base no se modificó.**

## Link Video
[![Video](https://drive.google.com/file/d/1sH236DByQadXL4EhC5TiDRJO3AMz5DN7/view?usp=sharing)

## Requisitos
Node.js ≥ 20 · npm · [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) ≥ 0.55 (sólo rendimiento) · Python 3 + matplotlib (opcional, sólo gráficas).

```bash
npm ci
npx playwright install chromium     # una vez (en Linux CI: --with-deps)
```
Ejecutar la app a mano: `npm start` → http://localhost:3000 (los datos están en memoria y se reinician con el proceso).

## Ejecutar las pruebas
Cada suite levanta **su propia pila aislada** en puertos libres: no hace falta `npm start` ni los puertos 3000-4002.

| Comando | Qué ejecuta | Resultado de referencia |
|---|---|---|
| `npm run build` | Sintaxis de todo el JS + assets del HTML | OK |
| `npm run test:integration` | 23 pruebas Booking⇄Inventory reales | 23 PASS (~7 s) |
| `npm run test:contract` | Pact consumidor → verificación del proveedor + JSON Schema + prueba negativa | 18 PASS (~5 s) |
| `npm run test:ui` | 11 escenarios Playwright (Chromium) | 11 PASS (~22 s) |
| `npm run test:resilience` | caída/recuperación, 5xx, lentitud, brechas | 6 PASS (~5 s) |
| `npm run test:perf:smoke` | k6 smoke 1 VU/1 min con thresholds (exit 99 si falla) | PASS |
| `npm run test:perf:load\|stress\|spike\|soak` | resto de perfiles k6 (7 / 9 / 4.5 / 15 min) | ver informe |
| `npm run test:all` | build + integración + contrato + UI + resiliencia + smoke | |
| `npm run demo:gate-failure` | demuestra que los gates bloquean (k6 exit 99, Pact falla) | ambos bloquean |

Acortar k6: `node scripts/with-stack.js -- k6 run -e SCENARIO=load -e TIME_SCALE=0.5 perf/k6/reserva360.js`. Buscar el punto de degradación: `-e SCENARIO=stress -e STRESS_PEAK=400`.
Reportes: `artifacts/reports/*.xml` (JUnit), `artifacts/ui/playwright-report/index.html` (`npx playwright show-report artifacts/ui/playwright-report`), `artifacts/k6/*-summary.{md,json}`.

## Estructura
```
src/ public/                     aplicación base (sin cambios)
tests/helpers/                   pila aislada (stack.js) y proxy contador
tests/integration|contract|ui|resilience/
pacts/                           contrato generado por el consumidor (versionado)
perf/k6/reserva360.js            suite k6 (5 perfiles) · perf/analysis/plot_k6.py (gráficas)
scripts/                         validate-build, with-stack, demo-gate-failure
.github/workflows/               ci.yml (gates) · perf-extended.yml (programado/bajo demanda)
.github/skills/                  instrucciones de los especialistas QA (entrada de este trabajo)
qa-deliverables/                 documentos: 00-intake · 01-strategy · 02..07 · evidence · FINAL-REPORT · FINAL-REVIEW
```

## Defectos y brechas que las pruebas documentan
`test.failing`/`test.fail` mantienen el gate en verde **mientras el defecto exista** y lo ponen en rojo cuando se corrija (entonces hay que retirar la anotación):
D-01 `roomId:""`→503 · D-02 JSON malformado→HTML · D-03 XSS almacenado (`innerHTML`) · G-01 sin timeout · G-02 retención sin reserva tras corte ambiguo. Detalle en `qa-deliverables/FINAL-REPORT.md`.

## Pipeline
`build → {integration, contract, ui, resilience, perf-smoke, perf-load*} → quality-gate → deploy-demo (opcional)`. Ver `qa-deliverables/06-cicd/pipeline.md`. Para bloquear fusiones, marcar *Quality Gate (requisito para fusionar)* como *required status check* en `main`. El despliegue de demo está desactivado hasta definir `vars.ENABLE_DEMO_DEPLOY` y un destino (ver OPEN QUESTION Q-1).

## Trazabilidad
`qa-deliverables/00-intake/traceability-matrix.md` enlaza requisito → riesgo → prueba → evidencia → gate.
