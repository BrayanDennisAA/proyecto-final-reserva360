# k6 – escenario `load` (TIME_SCALE=0.5) → PASS

Objetivo: `http://127.0.0.1:37397`

| Métrica | Valor |
|---|---|
| http_reqs (total) | 8683 |
| http_reqs (req/s) | 41.11 |
| http_req_failed | 0.00 % |
| http_req_duration avg / p95 / max (ms) | 2.72 / 6.29 / 60.85 |
| query_duration p95 (ms) | 5.53 |
| booking_duration p95 (ms) | 9.81 |
| checks (pass rate) | 100.00 % |
| business_checks (pass rate) | 100.00 % |
| bookings_confirmed (201) | 2 |
| bookings_rejected_409 | 850 |
| VUs máx. | 20 |
| duración de la prueba (s) | 211.2 |

| Threshold | Expresión | Resultado |
|---|---|---|
| `business_checks` | `rate>0.99` | PASS |
| `http_req_duration{kind:booking}` | `p(95)<1500` | PASS |
| `http_req_failed` | `rate<0.01` | PASS |
| `booking_duration` | `p(95)<1500` | PASS |
| `checks` | `rate>0.99` | PASS |
| `query_duration` | `p(95)<800` | PASS |
| `http_req_duration{kind:query}` | `p(95)<800` | PASS |
