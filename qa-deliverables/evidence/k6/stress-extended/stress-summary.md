# k6 – escenario `stress` (TIME_SCALE=0.3) → PASS

Objetivo: `http://127.0.0.1:36611`

| Métrica | Valor |
|---|---|
| http_reqs (total) | 173369 |
| http_reqs (req/s) | 962.51 |
| http_req_failed | 0.00 % |
| http_req_duration avg / p95 / max (ms) | 171.89 / 400.60 / 826.48 |
| query_duration p95 (ms) | 406.89 |
| booking_duration p95 (ms) | 336.20 |
| checks (pass rate) | 100.00 % |
| business_checks (pass rate) | 100.00 % |
| bookings_confirmed (201) | 2 |
| bookings_rejected_409 | 16319 |
| VUs máx. | 400 |
| duración de la prueba (s) | 180.1 |

| Threshold | Expresión | Resultado |
|---|---|---|
| `query_duration` | `p(95)<2000` | PASS |
| `http_req_failed` | `rate<0.05` | PASS |
| `http_req_duration{kind:booking}` | `p(95)<3000` | PASS |
| `business_checks` | `rate>0.95` | PASS |
| `http_req_duration{kind:query}` | `p(95)<2000` | PASS |
| `booking_duration` | `p(95)<3000` | PASS |
| `checks` | `rate>0.95` | PASS |
