# Matriz de recorridos UI (Playwright)
Archivos: `tests/ui/reserva360.spec.js`, `fixtures.js`, `pages/ReservaPage.js` · Comando: `npm run test:ui` · **11/11 PASS** en 22 s (1 es defecto conocido con `test.fail`). Reporte HTML: `evidence/ui/playwright-report/`.

| ID | Req. | Recorrido | Aserciones clave (visibles al usuario) | Estado |
|---|---|---|---|---|
| UI-01 | UI-1 | Carga | H1 "Habitaciones disponibles"; 3 tarjetas; R101/R102 "Disponible", R103 "No disponible"; "Todavía no hay reservas." | PASS |
| UI-02 | UI-2 | R103 no seleccionable | opciones = [placeholder, R101, R102]; 0 opciones R103; `selectOption("R103")` rechaza | PASS |
| UI-03 | UI-3 | Reserva válida | mensaje exacto "Reserva B0001 confirmada correctamente."; formulario reiniciado (nombre vacío, noches=2) | PASS |
| UI-04a-d | UI-4 | Validación | vacío: `validity.valueMissing`, `validationMessage≠""`, 0 POST; noches 0/31: `rangeUnderflow/Overflow`, 0 POST; sin habitación: `valueMissing`; nombre "   ": la API responde y la UI muestra "customerName, roomId y nights (1-30) son obligatorios" sin reserva | PASS |
| UI-05 | UI-5 | Estado tras reservar | tarjeta R101 "No disponible"; opción R101 eliminada y R102 presente; listado "B0001 · Ana Pérez · R101 · 2 noches · CONFIRMED" (1 fila) | PASS |
| UI-06 | — | Conflicto (otro cliente reserva antes) | mensaje "La habitación no está disponible"; sin "confirmada"; tras recargar sólo la reserva ajena | PASS |
| UI-07 | — | Inventory caído | "Servicio no disponible", mensaje "Servicio temporalmente no disponible", 0 tarjetas | PASS |
| UI-D01 | — | **Defecto D-03 (XSS)** | nombre `<img onerror>` debe verse como texto; hoy se inyecta 1 `<img>` ⇒ falla (esperado) | PASS (defecto presente) |

Decisiones: locators por rol/label/texto (sin XPath); único selector por id `#booking-list` (la app no ofrece rol/test-id; no se modificó); sin `waitForTimeout`; `retries:0`; pila aislada por prueba (fixture `stack`); POM justificado por 11 usos de formulario/tarjetas.
