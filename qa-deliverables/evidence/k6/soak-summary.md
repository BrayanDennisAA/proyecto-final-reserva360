# k6 – escenario `soak` (TIME_SCALE=0.25) → PASS

Objetivo: `http://127.0.0.1:40467`

| Métrica | Valor |
|---|---|
| http_reqs (total) | 5917 |
| http_reqs (req/s) | 26.19 |
| http_req_failed | 0.00 % |
| http_req_duration avg / p95 / max (ms) | 3.09 / 6.30 / 126.73 |
| query_duration p95 (ms) | 5.41 |
| booking_duration p95 (ms) | 9.32 |
| checks (pass rate) | 100.00 % |
| business_checks (pass rate) | 100.00 % |
| bookings_confirmed (201) | 2 |
| bookings_rejected_409 | 547 |
| VUs máx. | 10 |
| duración de la prueba (s) | 226.0 |

| Threshold | Expresión | Resultado |
|---|---|---|
| `http_req_duration{kind:booking}` | `p(95)<1500` | PASS |
| `http_req_duration{kind:query}` | `p(95)<800` | PASS |
| `booking_duration` | `p(95)<1500` | PASS |
| `business_checks` | `rate>0.99` | PASS |
| `checks` | `rate>0.99` | PASS |
| `http_req_failed` | `rate<0.01` | PASS |
| `query_duration` | `p(95)<800` | PASS |
