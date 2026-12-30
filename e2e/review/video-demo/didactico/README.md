# Video didáctico de la demostración guiada (45+ min)

Recorrido paso a paso, rol por rol, con acercamientos de pantalla y tarjetas que explican **qué se llena, qué archivo se sube,
dónde se consigue y quién lo sube/revisa**. Todos los datos que se crean son ADITIVOS y FICTICIOS («(ejemplo)»,
«EJEMPLO — DOCUMENTO FICTICIO»); no se tocan cuentas ni datos existentes. Las instituciones mencionadas son orientativas.

Flujo (los archivos generados quedan fuera del repositorio, en el directorio de trabajo `DIR_D` de `comun-d.mjs`):

1. `python3 guion.py <DIR_D>` → `guion.json` (tarjetas y pasos; cada paso indica su toma y su rol).
2. `python3 voces.py <DIR_D>` → `voz/*.wav` y `duraciones.json` (regenera solo los textos cambiados). No ejecutar mientras se graba.
3. Ensayo sin cambiar datos: `EXPLORAR=1 ENSAYO=1 node e2e/review/video-demo/didactico/dNN-….mjs`; grabación: sin esas variables.
   Cada `t.paso(id)` dura lo que dura su narración (velocidad 1×) y marca su inicio en `marcas-<toma>.json`.
4. `node fondos-d.mjs` → tarjetas e insignias de rol; `python3 componer.py` → `entregables/terra-link-video-didactico.mp4`
   y `capitulos.txt` con las marcas de tiempo de cada capítulo.

Orden de tomas: d01 → d02 → d02b → d03 → d03b → d04 → d05 → d06 → d07 → d07b → d07c → d08-entrega → d08-recepcion →
d08-calidad → d09 → d10 → d11 → d12 → d12b → d13-web (sitio en :3001) → d13-token → d14.
Las tomas d08–d10 encadenan datos mediante `entrega-gloria.json` y `lote-gloria.json` en `DIR_D`.
