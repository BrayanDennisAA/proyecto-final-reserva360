# k6 – escenario `stress` (TIME_SCALE=0.4) → PASS

Objetivo: `http://127.0.0.1:39931`

| Métrica | Valor |
|---|---|
| http_reqs (total) | 104319 |
| http_reqs (req/s) | 434.65 |
| http_req_failed | 0.00 % |
| http_req_duration avg / p95 / max (ms) | 6.61 / 22.71 / 87.70 |
| query_duration p95 (ms) | 22.89 |
| booking_duration p95 (ms) | 22.91 |
| checks (pass rate) | 100.00 % |
| business_checks (pass rate) | 100.00 % |
| bookings_confirmed (201) | 2 |
| bookings_rejected_409 | 9848 |
| VUs máx. | 60 |
| duración de la prueba (s) | 240.0 |

| Threshold | Expresión | Resultado |
|---|---|---|
| `http_req_duration{kind:query}` | `p(95)<2000` | PASS |
| `booking_duration` | `p(95)<3000` | PASS |
| `query_duration` | `p(95)<2000` | PASS |
| `checks` | `rate>0.95` | PASS |
| `http_req_duration{kind:booking}` | `p(95)<3000` | PASS |
| `http_req_failed` | `rate<0.05` | PASS |
| `business_checks` | `rate>0.95` | PASS |
