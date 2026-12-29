# GeoJSON del lote para el importador (D-58 §4) — 2026-12-29

**Qué se entrega.**
- En cada paquete de diligencia final (`DD_PACKAGE`) del expediente hay un botón «Descargar GeoJSON para el importador».
- Ruta de la API: `GET /api/v1/organizations/:orgId/dd-exports/:id/geojson`. Código en `apps/api/src/dd/geojson-ue.ts` y `dd.ts`.

**Cómo es el archivo.**
- `FeatureCollection` RFC 7946 sin miembros propios de Terra Link, para que pueda cargarse tal cual.
- Una `Feature` por parcela de origen del lote, en [longitud, latitud] WGS84 con 6 decimales.
- Propiedades: `ProductionPlace` es el código de parcela. `ProducerCountry` va solo si la parcela tiene país de producción declarado. `Area` (ha, como número) va solo en puntos que la declaran.
- `ProducerName` no va: es dato personal.
- Misma convención que la exportación por productor de P0-009 / D-05.A.

**Controles.**
- Solo se genera de un `DD_PACKAGE` exportado, nunca de un borrador interno (`GEOJSON_REQUIRES_PACKAGE`).
- Sale de la misma instantánea inmutable del paquete, así que el mismo paquete da siempre el mismo archivo y el mismo hash.
- Los permisos son los de la descarga del paquete, más el permiso de coordenadas.
- Otra organización recibe 404.
- Se audita como `dd.download_geojson` y el hash SHA-256 viaja en `X-Content-SHA256`.
- Si alguna parcela de origen no tiene geometría, no se genera un archivo parcial (`GEOLOCATION_INCOMPLETE`).

**Pruebas.**
- Unitarias: `geojson-ue.spec.ts` (3).
- Integración: `cadena-tecnica-completa.int-spec.ts` con un paquete final real de la cadena. Comprueba contenido, cabeceras, hash repetible, borrador rechazado, otra organización, otra persona y auditoría.
- E2E: `productos` comprueba que un borrador interno no ofrece el botón.

**Validación.**
- `npm run validate` **APROBADA** sobre `f678cbe`: API 1399/1399, web 33, mcp 20, E2E 274.
- Registro: `validation-results/2026-12-29T04-51-25-719Z`.

**Despliegue local y demostración.**
- API, worker y web recompilados y reiniciados.
- Con `admin.cooperativa`, en el expediente DEMO DD-2026-00002 (paquete final de la instantánea 3, ya existente; no se crearon datos):
  - el botón aparece y descarga `DD-2026-00002-instantanea-3-geolocalizacion.geojson`;
  - el archivo tiene las claves `type,features` y 1 polígono, con `{"ProductionPlace":"CAD-1228171304","ProducerCountry":"EC"}` y la primera posición `[-80.255483,-0.86]`.
- Con `tecnico1.cooperativa` (no exporta paquetes) el botón no aparece.
- La descarga añadió su registro de auditoría. No cambió ningún dato DEMO.

**Límites.**
- No se ha probado contra el sistema de la UE (TRACES / EUDR-IS): no hay acceso. Lo confirma un importador (tarea B3).
- Descargar o cargar el archivo no es presentar una DDS. La presenta el operador de la UE.
- El periodo de producción no viaja en el archivo; está en las entregas del paquete.
- El texto del paquete «los campos del perfil destino no están definidos» se revisará en el ajuste de textos a D-58 (A3).
