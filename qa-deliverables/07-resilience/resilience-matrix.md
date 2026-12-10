# Matriz de resiliencia (Booking → Inventory)
`npm run test:resilience` · **6/6 PASS** (4.8 s). Seguridad: sólo localhost, procesos efímeros, retardos ≤ 3 s, sin carga, sin tocar servicios compartidos. `[REAL]` = Inventory real; `[STUB]` = Inventory simulado para inyectar el fallo.

| ID | Hipótesis | Inyección (alcance) | Señal observable | Recuperación / reversión | Resultado |
|---|---|---|---|---|---|
| RS-01 [REAL] | Con Inventory caído Booking responde controlado y se recupera sin reiniciar | Se mata el proceso Inventory; luego se relanza en el mismo puerto | 503 `INVENTORY_SERVICE_UNAVAILABLE`; `/health` de Booking sigue UP (¡no refleja la dependencia!); tras recuperar: 201 y 1 reserva | El proceso se relanza; teardown mata todo | PASS |
| RS-02 [STUB] | Un 5xx transitorio no crea reservas | `availability` → 500 una vez | Booking propaga 500 + `INTERNAL_ERROR`; 0 reservas, 0 retenciones; después 201 | Se desactiva el fallo | PASS |
| RS-03 [STUB] | Respuesta no JSON (HTML de proxy) → 503 controlado | `availability` → 502 HTML | 503 `INVENTORY_SERVICE_UNAVAILABLE`; 0 reservas | — | PASS |
| RS-04 [STUB] | Con proveedor lento Booking espera (documenta ausencia de timeout) | `availability` +1.5 s | 201 tras ≥ 1.4 s | — | PASS |
| RS-G01 [STUB] | **Brecha G-01**: Booking *debería* responder 503 en ≤ 1.5 s si Inventory tarda 3 s | retardo 3 s | hoy el cliente aborta antes de recibir respuesta | — | PASS (brecha presente, `test.failing`) |
| RS-G02 [STUB] | **Brecha G-02**: tras un corte ambiguo en `reserve` no debería quedar habitación retenida sin reserva | Inventory aplica la retención y destruye el socket | hoy: 503, 0 reservas pero 1 habitación retenida | requeriría idempotency key / compensación | PASS (brecha presente, `test.failing`) |

Separación **fallo de prueba vs brecha de implementación**: las brechas G-01/G-02 son defectos de diseño del sistema, no de las pruebas. Conceptos: la app **no implementa** timeout, reintentos, backoff, circuit breaker ni bulkhead. Recomendación: no añadir reintentos ciegos al `POST reserve` (no idempotente) sin una clave de idempotencia o reconciliación. Esto es una simulación local; **no demuestra resiliencia de producción**.
