# Retorno a la rama de archivos y verificación de importación

## Resultado

Solicitud del propietario: volver el proyecto a `feat/archivos-prueba-parcelas` y comprobar todos los formatos antes de continuar con otras funcionalidades. Rama activa en `a99013f10593f184a9eb09af8c914c861a046a8f`, publicada previamente. Cambios locales posteriores preservados, sin pérdida, en stash `a400071483bc88e8aa0a0e8c657aea171521f44c` con mensaje `resguardo-campo-offline-antes-de-volver-a-archivos-prueba-2026-11-30`. No se hizo reset, force-push, merge ni commit. API/web no tienen diff respecto al código de esa rama; únicamente se agregan pruebas y documentación.

## Verificación real

| Formato | Archivos | PRODUCER web 390 px | ORG_ADMIN web 1280 px |
| --- | ---: | ---: | ---: |
| GeoJSON | 3 | 3 aprobados | 3 aprobados |
| JSON geográfico | 3 | 3 aprobados | 3 aprobados |
| GeoPackage | 3 | 3 aprobados | 3 aprobados |
| Shapefile ZIP | 3 | 3 aprobados | 3 aprobados |
| KML | 3 | 3 aprobados | 3 aprobados |
| KMZ | 3 | 3 aprobados | 3 aprobados |
| CSV | 3 | 3 aprobados | 3 aprobados |
| XLSX | 3 | 3 aprobados | 3 aprobados |

Los 48 casos usan los archivos originales de `pruebas-importacion-parcelas/`, con API/web reales, PostgreSQL/PostGIS y lector GDAL del servicio local. Por cada archivo:

1. Identificación desde la pantalla; selección de capa/columnas/CRS según inventario, sin adivinar productor.
2. Conversión y vista previa con mapa y cero errores; aún no existe parcela en base.
3. Coordenadas normalizadas equivalentes al patrón sintético conocido, incluso GPKG UTM 17S reproyectado.
4. Confirmación, acceso a ficha y recarga; productor correcto, área calculada positiva, geometría y coordenadas persistidas.
5. Dos partes conservadas para lote 2 y hueco interior conservado para lote 3; una sola versión geométrica.
6. Descarga original con SHA-256 idéntico al archivo leído.
7. Reimportación por API real como UNCHANGED y reintento con el mismo operation_id; misma parcela y una sola versión.

Test añadido: `e2e/tests/importar-archivos-coordenadas.spec.ts`. Comando ejecutado: `npm.cmd run test -w e2e -- tests/importar-archivos-coordenadas.spec.ts tests/importar-parcelas.spec.ts tests/importar-parcelas-productor.spec.ts`. Resultado final **50/50 aprobados, 3,7 minutos**. Los dos casos previos incluyen punto→perímetro en la misma parcela, historial y rechazo de código ajeno. Capturas por geometría con hueco y los casos previos en `e2e/test-results/` (ignoradas por Git). Solo se recreó la base `terra_link_e2e`; datos y ubicación son sintéticos, no fincas reales ni mediciones GPS.

Integración: `npm.cmd test -w apps/api -- --runInBand test/plot-file-imports.int-spec.ts`: **10/10 aprobados**, lector real, PostGIS, alcance propio, otro tenant, original exacto, reintentos, versiones, transacción atómica y conflictos. Base exclusiva `*_test`.

Lector: comando Docker con `--network none` y montaje readonly de la carpeta, ejecutando `generar.py` existente: **24/24 aprobados**. No se regeneraron ni sobrescribieron los ejemplos.

Typecheck, lint y build API aprobados. Los E2E compilaron la web real. Primera comprobación de tipos encontró referencias `.next` generadas por la rama PWA anterior; el build regeneró artefactos y la repetición aprobó. Primer intento del arnés nuevo apuntó erróneamente a `/organizations`; se interrumpió y corrigió a `/organizaciones`. Se conserva este fallo como preparación del arnés, no como defecto ni aprobación del producto.

## Datos y configuración local preservados

El código solicitado conoce hasta 0080; la base original `terra_link` tenía 0081. Para no borrar datos ni alterar su historial se detuvieron API/worker, se tomó una instantánea consistente y se restauró en la nueva base `terra_link_importacion_20261130`. Se comprobaron recuentos de las **165 tablas** antes de adaptar la copia.

Solo en la copia se movieron las tres tablas posteriores y su función al esquema `field_offline_resguardo`. El registro 0081 se conserva en `field_offline_resguardo.migration_record`; el historial público queda en 0080. Nuevamente se comprobaron todos los recuentos (el registro movido se cuenta en su nuevo destino). **No se borró ninguna tabla ni registro operativo.** La base original sigue en 0081, sin modificaciones. Snapshot temporal dentro de postgres: `/tmp/terra_link_retorno_2026-11-30T12-49-06-235Z.dump`.

La ejecución local apunta a la copia mediante `docker-compose.override.yml` (solo API/migrate/worker) y DATABASE_URL del .env. Se conservó una copia privada de .env antes de cambiarlo. Override, copia de secretos y las imágenes locales `infra/maps/prepared/` están ignorados; no se publican. No cambiar esa configuración a la base original 0081 mientras se ejecute código 0080. Los archivos de S3 se conservan; los registros copiados siguen referenciando los mismos originales.

## Despliegue comprobado

`node scripts/desplegar.mjs` aprobado. `/version` informa **`a99013f+sucio`**, porque pruebas/documentación siguen sin commit; no se presenta como SHA limpio. Esquema público conocido/aplicado: **0080_plot_file_imports**. `/health/ready` devuelve `ok`; API/web y dependencias levantadas. OpenAPI conserva `/api/v1/organizations/{orgId}/plot-imports` y contiene **cero endpoints field-offline**. `/campo-offline` devuelve **404** por HTTP directo. Se retiraron del código activo las incorporaciones posteriores de esa rama, sin tocar los borradores locales cifrados de navegadores.

## Límites

Esto acredita los ocho formatos y los 24 ejemplos en el entorno local descrito, con dos roles. No garantiza cualquier archivo malformado, otro navegador o un despliegue externo. Se verificaron permisos y errores en los casos de integración indicados. No se ejecutó una nueva validación integral sobre un commit limpio ni se hizo commit/push: no se asigna un nuevo DONE_LOCAL del producto a estos cambios. La evidencia anterior del producto conserva su propio alcance y SHA.
