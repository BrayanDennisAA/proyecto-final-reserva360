# Revisión final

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
