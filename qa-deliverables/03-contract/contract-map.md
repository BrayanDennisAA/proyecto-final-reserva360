# Mapa de contratos – Booking API (consumidor) → Inventory API (proveedor)
Versión del contrato: 1.0.0 · Evidencia: `pacts/booking-api-inventory-api.json`, `evidence/reports/junit-contract-*.xml`. Resultado observado: **18/18 PASS**.

## Selección de herramientas
- **Pact v13 (consumer-driven):** el consumidor es la Booking API *real*; su `INVENTORY_URL` apunta al mock de Pact, por lo que el contrato refleja exactamente lo que Booking envía/consume. El proveedor real lo verifica con *provider states*.
- **JSON Schema + Ajv:** fija la forma completa publicada por el proveedor, incluidas rutas que usa el Gateway y no Booking (`GET /rooms`, `/rooms/:id`).
- **No se usó OpenAPI:** la aplicación no tiene especificación; derivarla del código y validarla contra el mismo código sería circular.
- **Separación:** estos tests no ejecutan el flujo completo de negocio (eso es integración); verifican compatibilidad de interfaz.

## Operaciones y contratos
| Contrato | Req. | Operación (método ruta) | Estado del proveedor | Respuesta contratada | Artefacto |
|---|---|---|---|---|---|
| C-01 | CON-1 | `GET /rooms/R101/availability` | R101 disponible | 200, `Content-Type: application/json; charset=utf-8`, `{roomId:string, available:boolean, checkedAt:ISO-8601}` | Pact + SC-01 |
| C-02 | CON-2 | `GET /rooms/R999/availability` | R999 no existe | 404, `{error:{code:string, message:string}}` | Pact + SC-03 |
| C-03 | — | `GET /rooms/R103/availability` | R103 no disponible | 200, `available:false` | Pact + SC-02 |
| C-04 | CON-4 | `POST /rooms/R101/reserve` | R101 disponible | 200, `{roomId, reserved:boolean, status:"HELD"}` | Pact + SC-04 |
| C-05 | CON-3 | `POST /rooms/R102/reserve` | R102 reservada por otro cliente | 409, `{error:{code:string, message:string}}` | Pact + SC-05 |
| C-06 | — | `GET /rooms/R102/availability` | R102 disponible | 200 (precondición del conflicto) | Pact |
| SC-07 | CON-5 | 4 rutas de error del proveedor | — | **todas** usan `{error:{code ^[A-Z_]+$, message}}` sin campos extra | Schema |
| VP-01 | — | Verificación del pact contra Inventory real | 5 *provider states* | 6/6 interacciones cumplidas | `inventory.provider.test.js` |
| NEG-01 | — | Pact vs proveedor **roto** (`isAvailable`, 422, error string) | — | la verificación **debe fallar** (y falla) | `breaking-change.negative.test.js` |
| NEG-02 / SC-08 | — | Integridad del pact (≥ 5 interacciones, estados) y del esquema | — | PASS | idem |

Cobertura de los 5 contratos exigidos: disponibilidad 200 (C-01), 404 + error (C-02), 409 (C-05), reserva 200 (C-04), estructura de error estable (SC-07 + C-02/C-05) → **6 interacciones Pact + 11 verificaciones de esquema**.

## Compatibilidad y versionado
Reglas: añadir campos al proveedor es compatible para Pact (matchers de tipo) pero **rompe** SC (`additionalProperties:false`) → fuerza revisar y versionar el esquema (decisión consciente: estabilidad estricta de la API publicada). Renombrar/quitar campos, cambiar status o el envelope de error rompe ambos. Un cambio de contrato requiere actualizar el consumidor, regenerar el pact y subir la versión de `inventory.schemas.json`.

## Orden de ejecución (pipeline)
`npm run test:contract` = `test:contract:consumer` (genera pact) → `test:contract:verify` (proveedor + esquemas + negativas). Mismo job `contract`.
