# Revisión final independiente (checklist `qa-deliverables-review`)
Revisor: pasada de verificación posterior a la construcción. Método: ejecución en **clon limpio**, conteo de JUnit, lectura de YAML, búsqueda de secretos/sleeps/TODO, contraste de afirmaciones con evidencia.

## Veredicto: **ACEPTABLE CON RESERVAS** (no hay bloqueantes de contenido; hay 1 evidencia obligatoria pendiente)

| Criterio rúbrica | Peso | Estado | Comentario |
|---|--:|---|---|
| Test Strategy y riesgos | 15 % | Cumple | 11 riesgos con P×I, mitigación, casos y gates; criterios entrada/salida/suspensión/reanudación; justificación de herramientas |
| Integración (≥5) | 15 % | Cumple | 9 escenarios distintos + concurrencia; aserciones de efecto lateral y de llamadas observadas; sin mocks |
| Contrato (≥5) | 15 % | Cumple | 6 interacciones Pact verificadas en el proveedor real + 11 de esquema + prueba negativa de ruptura; en pipeline |
| UI (≥5) | 15 % | Cumple | 8 recorridos + defecto; sin sleeps ni XPath; aislamiento por prueba |
| k6 (4 escenarios) | 20 % | Cumple con reservas | 5 perfiles, thresholds, métricas separadas, informe y gráficas; **duraciones reducidas** salvo smoke |
| CI/CD y gates | 15 % | Cumple con reservas | Diseño y gate agregador correctos; **sin run remoto observado** |
| Documentación | 5 % | Cumple | README, trazabilidad, informe |

## Hallazgos
| # | Sev. | Hallazgo | Acción |
|---|---|---|---|
| F-1 | **Alta (evidencia)** | El enunciado exige evidencia de ejecuciones exitosas **y fallidas** del workflow; sólo existe equivalente local (`demo:gate-failure`) | Subir a GitHub, abrir PR verde y PR roto, adjuntar capturas. No puede resolverse en este entorno |
| F-2 | Media | Perfiles load/stress/spike/soak ejecutados con `TIME_SCALE<1`; el soak no es concluyente | Ejecutar con `TIME_SCALE=1` (workflow `perf-extended`) |
| F-3 | Media | Gate verde con defectos abiertos (por diseño: `test.failing`) puede normalizar defectos | Documentado en estrategia y README; añadir lista de defectos abiertos al PR/release |
| F-4 | Media | `deploy-demo` sin destino real | OPEN QUESTION Q-1 |
| F-5 | Baja | `demo:gate-failure` GATE-B se valida por texto `FAILED` en el log de Pact (frágil ante cambios de formato) | Mejorar parseando el resultado programáticamente |
| F-6 | Baja | Handle abierto en resiliencia (aviso de Jest) | Cerrar agentes keep-alive de los stubs; investigar con `--detectOpenHandles` |
| F-7 | Baja | Thresholds del enunciado muy holgados (>100× sobre lo medido) | Reajustar a línea base real (ver informe §7) |
| F-8 | Baja | Acciones fijadas por tag, no por SHA; Playwright sólo Chromium | Fijar SHA si la política lo exige |
| F-9 | Info | Contrato: añadir campos al proveedor rompe SC (`additionalProperties:false`) aunque Pact lo acepta | Decisión consciente documentada |

## Verificaciones realizadas
- Reproducibilidad: `npm ci` + `npm run test:all` en copia limpia → verde.
- Todos los `npm run` usados en workflows existen en `package.json`; ambos YAML parseados.
- Sin secretos ni valores sensibles; sin `waitForTimeout`; sin XPath.
- Cada defecto codificado falla por la causa correcta (D-03 verificado: 1 `<img>` inyectado, no por timeout).
- Las afirmaciones de rendimiento se contrastaron con los JSON de resumen y las gráficas (se corrigió una frase sobre el spike que era imprecisa).
- Cifras del informe generadas desde los JSON de k6, no escritas a mano.

## Preguntas abiertas pendientes
Q-1 destino del despliegue · Q-2 ¿corregir los defectos en la app base o sólo reportar? · Q-3 aprobación de umbrales/escalones.
