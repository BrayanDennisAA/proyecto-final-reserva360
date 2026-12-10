# Plan de pruebas de integración – Booking API ⇄ Inventory API
Archivo: `tests/integration/booking-inventory.integration.test.js` · Comando: `npm run test:integration` · Resultado observado: **23/23 PASS** (6.8 s, `evidence/reports/junit-integration.xml`).

**Setup común:** por prueba se levanta Inventory real (puerto libre, estado inicial) → proxy contador transparente → Booking real. Teardown: se detienen los 3 procesos. No hay mocks; el proxy sólo observa.

| ID | Req. | Riesgo | Escenario / pasos | Resultado esperado (aserciones) | Real |
|---|---|---|---|---|---|
| IT-01 | INT-1 | R-01 | POST /bookings R101, 2 noches | 201; `status=CONFIRMED`; id `B\d{4}`; `createdAt` ISO; availability R101 pasa a `false`; 1 reserva listada; llamadas a Inventory = `[GET availability, POST reserve]` en ese orden | PASS |
| IT-02 | INT-2 | R-01 | POST R103 (no disponible) | 409 `ROOM_UNAVAILABLE` con mensaje exacto; 0 reservas; **no** se llama a `reserve` | PASS |
| IT-03 | INT-3 | R-02 | POST R999 | 404 `ROOM_NOT_FOUND` propagado; 0 reservas | PASS |
| IT-04 (×12) | INT-4 | R-04 | nombre vacío/espacios/no string; roomId ausente/no string; noches 0, −1, 31, 1.5, "2", ausentes; cuerpo vacío | 400 `VALIDATION_ERROR`; **0 llamadas** a Inventory; 0 reservas. Límites 1 y 30 se aceptan | PASS |
| IT-05 | INT-5 | R-03 | Se detiene Inventory real y se reserva | 503 `INVENTORY_SERVICE_UNAVAILABLE`; 0 reservas; Booking sigue `UP` | PASS |
| IT-06 | INT-6 | R-01 | 8 POST simultáneos sobre R101 | exactamente 1×201 y 7×409; 1 reserva persistida con el id del 201; R101 ocupada | PASS |
| IT-07 | INT-6 | R-01 | Dos reservas secuenciales | 201 y luego 409; sólo se guarda "Primero" | PASS |
| IT-08 | — | R-01 | R101 y R102 | ambas 201, ids distintos; R103 intacta | PASS |
| IT-09 | — | R-04 | Nombre con espacios | se guarda con `trim()` | PASS |
| IT-D01 | — | R-04 | `roomId:""` | **Defecto D-01**: hoy 503; se esperaría 400/404. `test.failing` | PASS (defecto presente) |
| IT-D02 | — | R-04 | JSON malformado | **Defecto D-02**: hoy `text/html`; se esperaría JSON de error. `test.failing` | PASS (defecto presente) |

Diferenciación: los 5 comportamientos pedidos son escenarios distintos (éxito, rechazo de negocio, propagación 404, validación sin invocar proveedor, fallo de dependencia) + concurrencia valorada.
