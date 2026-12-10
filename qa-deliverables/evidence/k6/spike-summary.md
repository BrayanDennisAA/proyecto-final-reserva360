# k6 – escenario `spike` (TIME_SCALE=0.8) → PASS

Objetivo: `http://127.0.0.1:44099`

| Métrica | Valor |
|---|---|
| http_reqs (total) | 27947 |
| http_reqs (req/s) | 129.31 |
| http_req_failed | 0.00 % |
| http_req_duration avg / p95 / max (ms) | 3.53 / 11.60 / 88.90 |
| query_duration p95 (ms) | 11.26 |
| booking_duration p95 (ms) | 13.99 |
| checks (pass rate) | 100.00 % |
| business_checks (pass rate) | 100.00 % |
| bookings_confirmed (201) | 2 |
| bookings_rejected_409 | 2574 |
| VUs máx. | 40 |
| duración de la prueba (s) | 216.1 |

| Threshold | Expresión | Resultado |
|---|---|---|
| `http_req_duration{kind:booking}` | `p(95)<3000` | PASS |
| `http_req_duration{kind:query}` | `p(95)<2000` | PASS |
| `query_duration` | `p(95)<2000` | PASS |
| `checks` | `rate>0.95` | PASS |
| `business_checks` | `rate>0.95` | PASS |
| `booking_duration` | `p(95)<3000` | PASS |
| `http_req_failed` | `rate<0.05` | PASS |
