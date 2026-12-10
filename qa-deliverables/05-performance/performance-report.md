# Informe de rendimiento – k6
Script: `perf/k6/reserva360.js` · Comandos: `npm run test:perf:smoke|load|stress|spike|soak` · Datos crudos y gráficas: `charts/` · Resúmenes: `evidence/k6/`.

## 1. Alcance, seguridad y entorno de medición
- Objetivo: **únicamente** pilas efímeras en `127.0.0.1` creadas por `scripts/with-stack.js` (nunca servicios compartidos o productivos).
- Entorno real de las mediciones: **1 vCPU** Xeon @2.3 GHz, 4 GB RAM, Linux, Node 22, k6 0.55 (`evidence/k6/environment.txt`). **k6, Gateway, Booking e Inventory compiten por esa única CPU**, por lo que las cifras absolutas son pesimistas respecto de un despliegue real y **no son capacidad productiva**.
- **Duraciones reducidas:** cada llamada del sandbox admite ≤ 300 s, por lo que sólo el smoke se ejecutó completo. El resto usó `TIME_SCALE` (ver tabla); la forma de la carga (escalones y VUs) se conserva, la duración no. Los perfiles completos del enunciado se ejecutan con `TIME_SCALE=1` (valor por defecto; es lo que ejecuta el pipeline para load).

## 2. Modelo de carga (supuestos)
Usuario virtual = huésped que: consulta habitaciones y disponibilidad de una habitación (siempre); intenta reservar (25 % de iteraciones, habitación al azar R101/R102/R103); envía una solicitud inválida (10 %); lista reservas (30 %); espera *think time* 1 s (smoke/load/soak), 0.3 s (spike) o 0.2 s (stress) con ±50 % de variación. Se mide **a través del Gateway** (ruta completa UI→Gateway→Booking→Inventory).

| Perfil | Forma (TIME_SCALE=1) | Propósito / justificación |
|---|---|---|
| smoke | 1 VU, 60 s | Verificar escenario y endpoints; **gate de PR** |
| load | 0→20 VUs (2 min), 20 VUs (4 min), →0 (1 min) = 7 min | Carga esperada de laboratorio (20 VUs del enunciado) |
| stress | 20→40→60 VUs en escalones con mesetas, 9 min (`STRESS_PEAK` reescala) | Buscar degradación |
| spike | 5 VUs, pico a 40 en 20 s, 60 s sostenido, recuperación; 4.5 min | Reacción a picos y recuperación |
| soak | 10 VUs, 15 min | Degradación acumulativa |

**Estado y datos:** sólo R101 y R102 pueden reservarse una vez; por eso cada ejecución confirma **exactamente 2 reservas (201)** y el resto de intentos devuelve el rechazo de negocio **409**, que se declara *respuesta esperada* (`responseCallback`) y se valida con checks de negocio. Así no hay estado ilimitado ni colisión entre VUs, pero la ruta 201 se ejercita sólo al inicio; el coste de la ruta "reserva" medida es mayoritariamente *consulta + rechazo 409*. Es una limitación de la aplicación (no hay cancelación) y debe tenerse en cuenta al interpretar `booking_duration`.

## 3. Thresholds
| Métrica | smoke / load / soak (objetivo de laboratorio del enunciado) | stress / spike (tolerancia, se busca degradación) |
|---|---|---|
| `http_req_failed` | < 1 % | < 5 % |
| `http_req_duration{kind:query}` y `query_duration` p95 | < 800 ms | < 2000 ms |
| `http_req_duration{kind:booking}` y `booking_duration` p95 | < 1500 ms | < 3000 ms |
| `checks`, `business_checks` | > 99 % | > 95 % |

Métricas pedidas: `http_req_duration`, `http_req_failed`, `http_reqs`, `checks` + `query_duration`, `booking_duration`, `bookings_confirmed`, `bookings_rejected_409`, `business_checks`.

## 4. Resultados observados
| Escenario | Perfil ejecutado | VUs máx | Duración real | Requests | req/s | `http_req_failed` | p95 consultas | p95 reserva | p95 global | máx | `checks` | 201 / 409 | Thresholds |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|---|
| smoke | completo (TIME_SCALE=1) | 1 | 61 s | 152 | 2.5 | 0.00 % | 6.0 ms | 25.7 ms | 8.9 ms | 63 ms | 100.0 % | 2 / 8 | PASS |
| load | TIME_SCALE=0.5 | 20 | 211 s | 8683 | 41.1 | 0.00 % | 5.5 ms | 9.8 ms | 6.3 ms | 61 ms | 100.0 % | 2 / 850 | PASS |
| stress | TIME_SCALE=0.4, pico 60 VUs | 60 | 240 s | 104319 | 434.6 | 0.00 % | 22.9 ms | 22.9 ms | 22.7 ms | 88 ms | 100.0 % | 2 / 9848 | PASS |
| spike | TIME_SCALE=0.8 | 40 | 216 s | 27947 | 129.3 | 0.00 % | 11.3 ms | 14.0 ms | 11.6 ms | 89 ms | 100.0 % | 2 / 2574 | PASS |
| soak | TIME_SCALE=0.25 | 10 | 226 s | 5917 | 26.2 | 0.00 % | 5.4 ms | 9.3 ms | 6.3 ms | 127 ms | 100.0 % | 2 / 547 | PASS |
| stress-extended | TIME_SCALE=0.3, pico 400 VUs (exploratorio) | 400 | 180 s | 173369 | 962.5 | 0.00 % | 406.9 ms | 336.2 ms | 400.6 ms | 826 ms | 100.0 % | 2 / 16319 | PASS |

Todos los thresholds se cumplieron; **0 errores HTTP y 0 fallos de checks** en todas las corridas. Gráficas: `charts/smoke.png`, `load.png`, `stress.png`, `spike.png`, `soak.png`, `stress-extended.png` (VUs, req/s, p95 en ventanas de 5 s).

### Degradación observada al subir la carga (stress)
Perfil oficial (≤ 60 VUs, `charts/stress-por-vus.md`):

| VUs (≈) | req/s medio | p95 consultas (ms) | p95 reserva (ms) |
|---:|---:|---:|---:|
| 10 | 96 | 8.2 | 13.4 |
| 20 | 247 | 8.2 | 11.8 |
| 30 | 358 | 11.2 | 13.9 |
| 40 | 486 | 16.0 | 17.0 |
| 50 | 554 | 28.3 | 26.7 |
| 60 | 691 | 29.5 | 26.5 |

Perfil exploratorio (hasta 400 VUs, `charts/stress-extended-por-vus.md`):

| VUs (≈) | req/s medio | p95 consultas (ms) | p95 reserva (ms) |
|---:|---:|---:|---:|
| 130 | 823 | 162.2 | 135.7 |
| 210 | 948 | 233.8 | 179.2 |
| 270 | 1056 | 336.2 | 291.8 |
| 400 | 1116 | 520.0 | 437.8 |

## 5. Interpretación técnica
1. **Carga esperada (20 VUs): amplio margen.** p95 de consultas 5.5 ms (objetivo 800 ms) y de reservas 9.8 ms (objetivo 1500 ms). Los objetivos del enunciado quedan más de 100× por encima de lo medido en este entorno; son holgados y poco sensibles a regresiones moderadas (recomendación: en un entorno real, fijar thresholds relativos a una línea base medida).
2. **Dentro del perfil de 60 VUs no hay degradación apreciable:** p95 ≈ 23-30 ms con ~690 req/s en el escalón de 60 VUs. **No se encontró el punto de degradación dentro de la referencia académica.**
3. **Punto de saturación (exploratorio):** al subir a 130–400 VUs el *throughput* se aplana (823 → 1116 req/s, +36 %) mientras el p95 de consultas crece de 162 → 520 ms (×3.2). Es el patrón clásico de **saturación**: más concurrencia sólo añade cola. El "codo" se sitúa entre los 60 y los ~130 VUs (≈ 700–800 req/s en esta máquina). Aun así ningún threshold relajado se incumplió y no hubo errores; el sistema degrada de forma **gradual y sin fallos** en lugar de colapsar.
4. **Cuello de botella (hipótesis, no medida con profiler):** CPU única compartida entre el generador de carga y 3 procesos Node de un solo hilo; cada petición de reserva atraviesa Gateway → Booking → Inventory (2 saltos HTTP en serie hacia Inventory + re-serialización JSON en el Gateway). Para confirmarlo hay que medir CPU por proceso (p. ej. `pidstat`/`--cpu-prof`) y repetir en una máquina con ≥ 4 vCPU con el generador separado.
5. **Spike:** al pasar de 5 a 40 VUs en 20 s, p95 global 11.6 ms y 0 errores. En ventanas de 5 s el p95 sube de ~5 ms (línea base) a ~15–20 ms durante el pico y vuelve a ~5 ms al descender; no hay cola residual (ver `charts/spike.png`). La primera ventana (~48 ms) es calentamiento del proceso.
6. **Soak (225 s, escala 0.25):** latencia estable (p95 5.4 ms; máx 127 ms por un valor aislado). **Esta corrida es demasiado corta para concluir nada sobre fugas de memoria o degradación acumulativa**; con `TIME_SCALE=1` (15 min) y monitoreo de RSS de los procesos sería concluyente. La memoria es potencialmente creciente porque `bookings[]` nunca se purga, pero está acotada a 2 elementos por el límite de habitaciones.
7. **Clasificación de causas:** *errores funcionales* = 0 (los 409 son rechazos esperados de negocio, no fallos); *saturación* = observada sólo en el barrido exploratorio ≥ 130 VUs; *limitaciones del entorno* = 1 vCPU compartida, duraciones reducidas, sin separación del generador de carga, sin observabilidad de recursos.

## 6. Observabilidad y correlación
La aplicación no expone métricas ni request-id ni trazas distribuidas; **no se afirma trazabilidad distribuida**. La correlación se limitó a los timestamps de k6 y a `/health`.

## 7. Recomendaciones
1. Ejecutar load/soak completos (`TIME_SCALE=1`) en el workflow programado `perf-extended.yml` y archivar los resúmenes para tendencias.
2. Añadir timeouts a Booking→Inventory (brecha G-01) antes de cualquier prueba de saturación con proveedor lento.
3. Exponer un endpoint de reinicio/cancelación en entornos de prueba para ejercitar repetidamente el camino 201.
4. Instrumentar CPU/RSS por proceso durante k6 para convertir la hipótesis del cuello de botella en dato.
5. Reajustar los thresholds a la línea base real del entorno de CI (p. ej. p95 ≤ 3× la línea base) para que detecten regresiones.

## 8. Cómo reproducir
```bash
k6 version                       # >= 0.55
npm ci
npm run test:perf:smoke          # 1 min, falla (exit 99) si se incumple un threshold
npm run test:perf:load           # 7 min
node scripts/with-stack.js -- k6 run -e SCENARIO=stress -e STRESS_PEAK=400 -e TIME_SCALE=0.3 --out json=artifacts/k6/stress-extended.json.gz perf/k6/reserva360.js
python3 perf/analysis/plot_k6.py artifacts/k6/stress-extended.json.gz qa-deliverables/05-performance/charts 5   # requiere matplotlib
```
