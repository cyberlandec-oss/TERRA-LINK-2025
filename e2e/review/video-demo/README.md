# Video de la demostración guiada (30-12-2026)

Video completo (≈25 min 37 s, 14 capítulos) para quien solicita la demostración guiada desde la landing
`/demo-terra-link`; se muestra en `/demostracion-en-video` (repositorio CRM, `apps/landings`).

Grabado sobre **DEMO Cooperativa Río Verde** con datos y documentos **ficticios** («EJEMPLO — DOCUMENTO FICTICIO»),
añadidos sin borrar ni restablecer nada: productora DEMO-RV-011, parcela DEMO-PAR-011, entrega ENT-2026-00016,
lotes LOT-2026-00010…00012, expediente nuevo (BLOQUEADO 8/16, honesto) y el lote A ya aprobado (16/16).

## Piezas
- `comun.mjs`: grabador Playwright (inicia sesión con `cuentaDemo`, que lee `CREDENCIALES.csv` —ignorado por git— sin
  imprimir contraseñas). Tomas `t01…t12-*.mjs`, una por rol; `legal-completar.mjs` y `mcp-consulta.mjs` (token
  temporal de solo lectura, se revoca al terminar y no se imprime).
- `fondos.mjs`: fondos 1920×1080 de cada escena con el diseño aprobado del video corto.
- `largo/guion.py` (70 escenas → `guion.json`), `largo/voces.py` (voz Kokoro `ef_dora`), `largo/componer.py`
  (ffmpeg: toma en su marco + voz, y concatenación). `largo/capitulos-youtube.txt`: capítulos para la descripción.
- Las rutas de trabajo (tomas, voces, segmentos, MP4) viven en el directorio temporal de la sesión: el MP4 **no** se
  versiona; se publica como «no listado» y su URL va en `NEXT_PUBLIC_VIDEO_DEMO_URL` de las landings.

## Límites declarados en el propio video
Terra Link prepara evidencia y expediente; no certifica conformidad EUDR ni presenta la DDS. El análisis satelital es
dato del proveedor (Whisp devolvió «more_info_needed» para DEMO-PAR-011 y el lote quedó bloqueado). GPS y modo sin
señal se muestran emulados en el navegador. El dominio de los QR se configurará al pasar a servidores reales.
