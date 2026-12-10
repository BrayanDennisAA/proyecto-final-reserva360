# k6 – escenario `smoke` (TIME_SCALE=1) → PASS

Objetivo: `http://127.0.0.1:42409`

| Métrica | Valor |
|---|---|
| http_reqs (total) | 152 |
| http_reqs (req/s) | 2.50 |
| http_req_failed | 0.00 % |
| http_req_duration avg / p95 / max (ms) | 4.36 / 8.94 / 62.66 |
| query_duration p95 (ms) | 6.01 |
| booking_duration p95 (ms) | 25.74 |
| checks (pass rate) | 100.00 % |
| business_checks (pass rate) | 100.00 % |
| bookings_confirmed (201) | 2 |
| bookings_rejected_409 | 8 |
| VUs máx. | 1 |
| duración de la prueba (s) | 60.8 |

| Threshold | Expresión | Resultado |
|---|---|---|
| `checks` | `rate>0.99` | PASS |
| `booking_duration` | `p(95)<1500` | PASS |
| `business_checks` | `rate>0.99` | PASS |
| `http_req_duration{kind:query}` | `p(95)<800` | PASS |
| `http_req_failed` | `rate<0.01` | PASS |
| `query_duration` | `p(95)<800` | PASS |
| `http_req_duration{kind:booking}` | `p(95)<1500` | PASS |
