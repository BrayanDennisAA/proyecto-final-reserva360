# Pipeline CI/CD y Quality Gates
Workflows: `.github/workflows/ci.yml` (PR→main y push a main) · `.github/workflows/perf-extended.yml` (programado/bajo demanda).

```
                    ┌─► integration ─┐
 PR/push ─► build ──┼─► contract ────┤
                    ├─► ui ──────────┼─► quality-gate ─► [deploy-demo*]
                    ├─► resilience ──┤        ▲
                    ├─► perf-smoke ──┤        │ falla si algún job ≠ success
                    └─► perf-load ───┘        │ (perf-load sólo en push a main)
                       (* opcional, protegido por environment + variable)
```
| Requisito | Implementación |
|---|---|
| Checkout + Node | `actions/checkout@v4`, `actions/setup-node@v4` (Node 20, caché npm) |
| Instalación reproducible + build | `npm ci` (lockfile versionado) y `npm run build` |
| Integración / Contrato / UI | `npm run test:integration`, `test:contract` (consumidor → verificación), `test:ui` (+ `playwright install --with-deps chromium`) |
| Quality Gates | Cada suite es un job; `quality-gate` (`if: always()`) evalúa `needs` y hace `exit 1` si algo ≠ success; k6 devuelve 99 si un threshold falla → job rojo |
| Artifacts | junit, pacts, Playwright report/traces, resúmenes k6 (`upload-artifact@v4`, `if: always()`), y resumen k6 en `$GITHUB_STEP_SUMMARY` |
| Despliegue opcional | `deploy-demo`: `needs: quality-gate`, sólo `push` a main, sólo si `vars.ENABLE_DEMO_DEPLOY == 'true'`, bajo `environment: demo` (revisores). Paso de despliegue **no implementado** (OPEN QUESTION Q-1) |
| Estrategia de rendimiento | smoke en PR (gate), load en push a main, stress/spike/soak bajo demanda en `perf-extended.yml` |

Seguridad: `permissions: contents: read`; sin secretos en YAML (sólo se nombra `DEMO_DEPLOY_TOKEN` como ejemplo en un mensaje); concurrencia con cancelación de ejecuciones obsoletas; acciones fijadas a tags mayores estables (para máxima rigurosidad fijar a SHA).
**Variables/secretos requeridos (nombres):** variable `ENABLE_DEMO_DEPLOY`; environment `demo`; (futuro) secreto de despliegue. **Configurar en GitHub:** marcar `Quality Gate (requisito para fusionar)` como *required status check* en la protección de `main`.

## Evidencia
- **Ejecución local equivalente (observada):** `npm run build`, `test:integration`, `test:contract`, `test:ui`, `test:resilience` y `test:perf:smoke` en verde (ver `evidence/reports`, `evidence/k6`).
- **Gate que bloquea (observado, local):** `npm run demo:gate-failure` → k6 smoke con Inventory caído termina con **exit 99** (`http_req_failed` 82.14 %, `checks` y `business_checks` bajo 99 %), y la verificación Pact contra un proveedor incompatible **falla**. Logs: `evidence/gate-demo/`.
- **Ejecuciones remotas en GitHub: NOT RUN.** No se observó ninguna ejecución real del workflow (no hay repositorio remoto en este entorno). El enunciado pide evidencia de una ejecución exitosa y una fallida: tras subir el repo, abrir un PR verde y otro que rompa a propósito (p. ej. cambiar `available` por `isAvailable` en `src/inventory.js`) y adjuntar capturas.
- Validación estática: YAML parseado correctamente (PyYAML); `actionlint` no disponible aquí.
