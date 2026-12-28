# Cartografía local de Terra Link (A-01)

## Paquetes satelitales de campo PWA

Además del mapa vectorial, `maps` sirve únicamente `/offline/manifest.json` y `/offline/<id>.png` preparados localmente. La PWA descarga la zona completa, verifica tamaño y SHA-256 y cifra la imagen en IndexedDB. El campo no consulta al proveedor. No se cambia el mapa vectorial de otras pantallas.

Fuente inicial abierta: [Sentinel-2 L2A COG / AWS Open Data](https://registry.opendata.aws/sentinel-2-l2a-cogs/), catálogo [Earth Search de Element 84](https://earth-search.aws.element84.com/v1/). Sentinel-2/Copernicus, resolución nativa 10 m: no sirve como levantamiento catastral ni prueba EUDR. No es imagen en tiempo real; la fecha se conserva. Se consultan solo un rectángulo de zona y capas públicas, no identidades ni geometrías de productores. La preparación evalúa máscara SCL local y rechaza zonas con >15 % nubes/sombras/nodata; no garantiza ausencia total de nubes.

Preparar fuera de campo: ejecutar `preparar-imagen-campo.py --bbox=W,S,E,N --id=<zona> --until=AAAA-MM-DD` en la imagen GDAL existente `terra-link-plot-reader:local`, montando este directorio como `/scripts` de solo lectura y un directorio nuevo como `/salida`. Límite 0,1 grados por eje. No sobrescribe una salida existente. Publicar con `node infra/maps/publicar-imagen-campo.mjs infra/maps/prepared/<salida>` y recargar nginx si se acaba de actualizar su configuración. Los comandos exactos ejecutados y el paquete de ejemplo se documentan en el reporte de QA de campo. Las imágenes generadas se excluyen de Git, no contienen datos reales de productores; conservar y respaldar el volumen derivado cuando corresponda.

**Desde la web (D-59 §5, recomendado).**
1. La administración usa «Zonas satelitales de campo».
2. El worker llama al servicio `field-imagery` (`docker compose --profile app up -d field-imagery maps`). La PWA ve las zonas listas de su organización.
3. Sin Docker Compose para la API (API y worker por npm), el servicio se levanta así:
```
docker build -t terra-link-field-imagery:local infra/field-imagery
docker run -d --name tl-field-imagery -p 127.0.0.1:8093:8093 -v terra-link_map-data:/data --read-only --tmpfs /tmp --cap-drop ALL \
  [--network host -e HTTPS_PROXY -e https_proxy="$HTTPS_PROXY" -e GDAL_HTTP_PROXY="${HTTPS_PROXY#http://}" -e SSL_CERT_FILE=/ca.crt -e CURL_CA_BUNDLE=/ca.crt -v <certificado-del-proxy>:/ca.crt:ro] \
  terra-link-field-imagery:local
```
El worker lo encuentra en `FIELD_IMAGERY_URL`, que por omisión es `http://127.0.0.1:8093`. Lo que va entre corchetes solo hace falta detrás de un proxy con certificado propio.

**Por comando (paquete global en el manifiesto público, receta comprobada el 2026-12-28).**
```
mkdir -p infra/maps/prepared/<zona> && chmod 0777 infra/maps/prepared/<zona>
docker run --rm [opciones de proxy de arriba] -v $PWD/infra/maps/prepared/<zona>:/salida terra-link-field-imagery:local --bbox=W,S,E,N --id=<zona> --until=AAAA-MM-DD
TL_PUBLICAR_IMAGEN=node:22-alpine node infra/maps/publicar-imagen-campo.mjs infra/maps/prepared/<zona>
```
- Hosts que se usan: `earth-search.aws.element84.com` (catálogo) y `sentinel-cogs.s3.us-west-2.amazonaws.com` (imágenes).
- `TL_PUBLICAR_IMAGEN` solo hace falta si no existe la imagen `terra-link-api:local`.
- `infra/maps/prepared/` está excluido de git.

Primera entrega: catálogo de zonas preparado por el administrador, no descarga arbitraria desde el navegador. Para otra finca hay que preparar su zona antes de salir. No hay Google Maps, credenciales GEE, WhispMap incrustado ni llamadas automáticas WHISP.

Mapa base **real** para dibujar parcelas desde la web, servido **desde este mismo despliegue**. Nada de Terra Link (parcelas, coordenadas,
fotografías, identidades) sale hacia el mapa: el navegador solo pide teselas, estilo y tipografías al servicio local `maps`.

| Pieza | Qué es |
| --- | --- |
| Datos | OpenStreetMap, extracto de **Ecuador** de Geofabrik (`ecuador-<AAMMDD>.osm.pbf`), MD5 publicado verificado |
| Teselas | **Planetiler 0.10.2** → un solo archivo **PMTiles** (esquema OpenMapTiles), `tiles/ecuador.pmtiles` |
| Estilo y tipografías | `estilo.json` (este directorio) y `openmaptiles/fonts v2.0` (Noto Sans) copiados al volumen |
| Servicio | `maps` (nginx 1.27, solo lectura, lista de permitidos), puerto `${MAPS_HOST_PORT:-8090}` |
| Cliente | MapLibre GL JS + `pmtiles` en `apps/web/lib/map-capture.tsx`; cualquier URL que no sea del servicio local se **bloquea** |
| Almacenamiento | Volumen Docker `terra-link_map-data` (derivado y regenerable; **no** forma parte del respaldo de la base, pero cada respaldo guarda su `metadata.json`) |

## Mapa base satelital Sentinel-2 de toda la plataforma (D-60, 2026-12-28)

Por decisión del propietario, el mapa de las parcelas (captura de campo, importación y vistas con mapa) usa como fondo la
imagen **Copernicus Sentinel-2 L2A de 10 m** en lugar del mapa de calles a color.

- Desde zoom 10 el estilo (`estilo.json`) muestra solo la capa `satelite`. Las capas de OpenStreetMap quedan para zooms
  menores, y solo si este despliegue preparó `ecuador.pmtiles`. Sin esos datos el mapa funciona igual, solo con el satélite.
- `maps` sirve `/satelite/{z}/{x}/{y}.png`. La tesela ya hecha sale del volumen (`/satelite/...`). Si falta, `maps` la pide
  por la red interna al servicio `field-imagery` (`GET /tiles/z/x/y.png`), que la genera y la guarda.
- Cada tesela es un **compuesto por píxel**: la mediana de las observaciones despejadas de las escenas recientes, según la
  clasificación de escena (SCL), con la máscara de nubes ampliada. Donde ninguna está despejada se usa el cuartil más oscuro.
  Así la costa, casi siempre nublada, se ve limpia. Pueden verse bloques pequeños donde todas las escenas tenían nubes.
- Solo se generan teselas de Ecuador (continente y Galápagos) entre los zooms 10 y 14. Zoom 14 equivale a unos 9,5 m por
  píxel, la resolución del satélite; más cerca, el navegador amplía esa tesela.
- La primera vez que se ve una zona tarda unos 10 a 15 s por tesela; después sale del disco al instante.
- Solo viajan al catálogo público las coordenadas de la tesela (z/x/y). No viajan parcelas, nombres ni productores.
- Es una **referencia visual**: no prueba titularidad, límites ni ausencia de deforestación.
- En esta instalación local, `field-imagery` corre con red del host (por el proxy). Un puente `socat`
  (`tl-imagery-puente`, alias `field-imagery` en `imagery-internal`) lo conecta con `maps`. Con el perfil `app` no hace falta.

## Preparar o actualizar

```
node infra/maps/preparar-mapa.mjs [--fecha AAMMDD]     # descarga, verifica, genera teselas, copia el estilo y escribe metadata.json
docker compose --profile app up -d maps                 # sirve el volumen
```

Es reproducible: el mismo comando con la misma `--fecha` regenera el mismo extracto. Descarga datos públicos (Geofabrik, GitHub,
Natural Earth y polígonos de agua de OSM que Planetiler trae por su cuenta); no envía nada. Sin datos, `maps` responde 404 y la web
muestra «La cartografía local no está disponible»: la tabla de coordenadas y el croquis sin mapa base siguen funcionando.

## Licencia, atribución y límites

- Datos © **OpenStreetMap contributors**, licencia **ODbL 1.0**; esquema © **OpenMapTiles** (CC-BY 4.0); Planetiler Apache-2.0;
  MapLibre y pmtiles BSD-3-Clause. La atribución se muestra en el propio mapa.
- **Cobertura**: Ecuador continental e insular. **Detalle**: el que tenga OSM; en zonas rurales puede haber pocas vías, edificios
  o cobertura de suelo; el nivel máximo de teselas es 14 (más cerca se amplía sin añadir detalle).
- Es una **referencia visual**: no acredita límites de propiedad, precisión GPS, deforestación ni conformidad. **No** se ajusta
  ningún vértice a elementos del mapa. No es una integración satelital; las llamadas satelitales externas siguen deshabilitadas.
