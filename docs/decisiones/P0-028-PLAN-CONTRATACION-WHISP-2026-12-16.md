# D-09 parte B — plan para pasar de Whisp «en desarrollo» a un primer uso real (2026-12-16)

**PLAN. NO EJECUTADO. NO AUTORIZADO.** No se ha contratado nada, registrado clave ni enviado coordenada alguna. Consolida
`P0-028-SATELITE.md`, `P0-028-WHISP-CONTRATO-2.3.1.md` y `P0-028-ENSAYO-EXTERNO-PROPUESTA.md`; no los sustituye.

## Qué cambia en el expediente si se logra
Hoy `DEFORESTATION_ANALYSIS` está **PENDIENTE** («análisis recibido, criterio NO satisfecho: no hay proveedor satelital
seleccionado»). Pasar a `SELECTED` y analizar una parcela **real** permite que ese requisito se evalúe. No lo hace
«cumplido» por sí solo ni habilita la conclusión regulatoria: `SATELLITE_COVERAGE_UNKNOWN` sigue dependiendo de D-07 y el
vínculo como evidencia de D-42. El resultado de un proveedor no es verdad legal.

## Qué datos saldrían del equipo
Solo la **geometría** de la parcela (`properties` vacío: sin nombre, código ni identificador), hacia el servicio alojado
de Whisp (FAO/Open Foris) y, según sus términos, Earth Engine. Una parcela real georreferenciada sigue siendo dato del
productor (`plot:read_geometry`).

## Pasos, en orden, con quién decide
| # | Paso | Quién | Evidencia que deja |
| --- | --- | --- | --- |
| 1 | Autorizar que geometrías de productores salgan a un tercero y definir la base del tratamiento (D-14) | Responsable de datos / legal | Decisión escrita |
| 2 | Leer y aceptar los **términos vigentes** del servicio alojado (no el resumen de este repo) | Quien pueda obligar a la organización | Referencia en `decision_reference` |
| 3 | Crear la cuenta en `https://whisp.openforis.org` (inicio de sesión FAO), obtener la clave (365 días, una activa) y decidir **titularidad**: por organización o de plataforma | Producto / seguridad | Clave cifrada por organización, nunca devuelta por la API |
| 4 | Elegir **qué parcela** se usa primero y con qué consentimiento del productor. Recomendado: primero la geometría **sintética** ya autorizada (`ENSAYO-WHISP-ART-A`) para validar el adaptador sin tocar datos de nadie | Producto / operación | Parcela y consentimiento anotados |
| 5 | Marcar `WHISP` como `SELECTED` con responsable y referencia de la decisión | Tech lead / producto | Restricción de esquema: no admite `SELECTED` sin responsable |
| 6 | Encender `SATELLITE_LIVE_CALLS=enabled` **solo durante el ensayo** | Operación | Sin él, `LIVE_CALLS_DISABLED` |

## Qué hago yo cuando los pasos 1–4 estén decididos
- Registrar la clave como credencial de la organización (`PUT /api/v1/organizations/{org}/satellite/credentials/WHISP` o
  `e2e/review/whisp-registrar-credencial.mjs`), sin imprimirla ni guardarla en el repositorio.
- Ejecutar el primer análisis, comprobar que la respuesta corresponde a **su** geometría y guardar el resultado con su
  procedencia; volver a evaluar el riesgo y capturar una instantánea nueva del expediente.
- Apagar `SATELLITE_LIVE_CALLS` al terminar y dejar el estado documentado.

## Lo que no haré sin tu decisión
Crear la cuenta, aceptar términos, pedir o guardar la clave, enviar una geometría real, marcar `SELECTED` o encender
`SATELLITE_LIVE_CALLS`. Son actos del propietario; esta lista no los autoriza.
