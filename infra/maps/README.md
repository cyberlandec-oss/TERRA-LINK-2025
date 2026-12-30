# Cartografía local de Terra Link (A-01)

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
- Antes (D-59 §5) el mismo servicio preparaba paquetes de imagen para la pantalla aparte `/campo-offline`. Eso se retiró el
  2026-12-29: ahora solo genera las teselas del mapa.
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
