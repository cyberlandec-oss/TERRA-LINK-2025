# Evidencia A-11 / D-55 — conector MCP de solo lectura para asistentes de IA (2026-12-19)

**Estado: implementado y probado en un entorno de nube aislado; `npm run validate` NO aprobada.** No se declara
DONE_LOCAL: el criterio de cierre exige `npm run validate` aprobada sobre el SHA, y aquí no pudo completarse por una
limitación del entorno, no del código (abajo). Falta ejecutarla **una vez** en el equipo local del propietario.

## Candidato

- SHA validado: **`f7ee520f74f84f4a30e1b45f6e885d942e7ed0e6`** (rama `claude/kind-galileo-jrmmqw`, que parte de
  `feat/archivos-prueba-parcelas` @ `d575f07`). Árbol limpio antes y después de regenerar el OpenAPI.
- Candidato anterior `b87ec02` (descartado): 2 pruebas fallaron **por el cambio**: el nombre de la migración
  `0094_a11_tokens_personales_mcp` aparece en `/version` y en `/operations/alerts`, y RNF-10/RNF-13 prohíben la palabra
  «token» en respuestas públicas. Corregido en `f7ee520` renombrándola a `0094_a11_credenciales_asistentes_ia` (solo se
  había aplicado en bases de prueba de este entorno).

## Entorno

Contenedor Linux en la nube (no el equipo del propietario): Node 22.23, Docker 29.9 con `postgres` (PostGIS 16-3.4),
`redis`, `object-storage` y `scanner` (ClamAV) sanos. Bases `terra_link_test` y `terra_link_e2e` propias de este
contenedor; **ningún dato real ni del propietario intervino**. `.env` local con claves PII aleatorias, ignorado por git.

**Limitación:** la red del entorno no alcanza `deb.debian.org`, así que no se construyen las imágenes
`plot-import-reader`/`plot-import-gateway` (lector GDAL) ni `raster-analyzer` (`infra/*/Dockerfile`, `apt-get`). Por eso
el primer paso de `npm run validate` («servicios») falla
(`validation-results/2026-12-19T03-33-42-403Z/servicios.log`, conservado) y la validación se detiene. Los pasos
siguientes se ejecutaron uno a uno con los mismos comandos que usa `scripts/validate-local.mjs`.

## Resultados sobre `f7ee520`

| Paso | Comando | Resultado |
| --- | --- | --- |
| servicios | `docker compose up -d --build --wait …` | **NO EJECUTABLE aquí** (lector GDAL y analizador ráster sin imagen) |
| analizador-raster | `docker run … analyzer_test` | **NO EJECUTADO** (sin imagen) |
| typecheck | `npm run typecheck` (api, web, mcp) | APROBADO |
| lint | `npm run lint` (api, web, mcp) | APROBADO |
| build | `npm run build` (api, web, mcp) | APROBADO |
| openapi-validado | `npm run openapi -w apps/api` | APROBADO (337 rutas; sin cambios en el árbol) |
| unitarias + integración | `npm test` | API: 130 suites, **1355 aprobadas, 11 fallidas** (602 s); web 27/27; mcp 15/15 |
| e2e-navegador | `npx playwright test --trace off` (e2e) | **200 aprobadas, 51 fallidas**, 9 omitidas (4,1 min) |

**Las 62 fallas son todas de importación de parcelas** y tienen la misma causa: el lector GDAL no está en marcha y la
API responde 503 `PLOT_READER_UNAVAILABLE` (`apps/api/src/plot-imports/reader.ts`): `test/plot-file-imports.int-spec.ts`
(11) y en E2E `importar-archivos-coordenadas` (48), `importar-parcelas`, `importar-parcelas-productor` e
`importar-puntos-excel` (1 cada una). El diff de A-11 no toca `plot-imports` ni sus pantallas. **No se dan por
aprobadas**: quedan pendientes de la validación en el equipo local.

## Pruebas específicas de A-11 (todas aprobadas en la corrida completa sobre `f7ee520`)

- `apps/api/test/personal-access-tokens.int-spec.ts` (PostgreSQL real, 9): el secreto se muestra una vez y solo se
  guarda su huella; bitácora sin secreto; validación de vigencia; lectura con token = misma respuesta que con sesión;
  organización ajena = misma negativa que con sesión (control: su titular sí la ve); escritura, GET no marcado,
  auditoría, plataforma, elevación y gestión de tokens → 403 `TOKEN_SCOPE_NOT_ALLOWED` (controles con sesión);
  SUPER_ADMIN sin permisos de plataforma con token; revocación inmediata, idempotente y 404 para otra cuenta; vencido,
  cuenta inactiva, sesiones invalidadas o malformado → 401; límite de 10 activos con 13 creaciones simultáneas;
  **barrido de toda la superficie HTTP**: el token alcanza exactamente las 18 rutas GET de la lista cerrada.
- `apps/mcp` (vitest, 15): minimización (identidad, geometría, correos y números de documento/teléfono en texto libre,
  sin tocar UUID, fechas, decimales ni códigos); configuración (`https` fuera de localhost, sin credenciales en la URL);
  el token solo va a la API configurada, sin seguir redirecciones; errores sin detalles internos; protocolo MCP con
  cliente real en memoria: 14 herramientas anotadas como solo lectura, 2 prompts, validación de argumentos antes de
  llamar a la API, organización única por omisión, bloque sin permiso informado como no disponible, recorte de listas.
- `e2e/tests/asistente-ia-mcp.spec.ts` (4, navegador + stdio + API real): crear el token en «Mi cuenta» (botón
  deshabilitado sin nombre, secreto mostrado una vez y ausente tras recargar, configuración para Claude Desktop);
  conector compilado por stdio con 14 herramientas; parcelas sin ubicación por código **sin** nombre, cédula ni
  teléfono sintéticos del productor; Mi trabajo con «Parcelas sin ubicación» y enlace absoluto a la web; panorama;
  organización ajena negada y propia permitida; escritura directa con el token → 403; revocar en la web → el asistente
  recibe 401 en la siguiente consulta.
- Regresiones dirigidas: `barrido-rutas.int-spec.ts` y `sso.int-spec.ts` (29/29), `operations-alerts` y
  `observability` (tras la corrección).

## Lo que esto no acredita

- No es DONE_LOCAL (falta `npm run validate` aprobada en el equipo local), ni producción, ni conformidad EUDR.
- No se probó con Claude Desktop ni Claude Code reales: el protocolo se probó con el cliente oficial del SDK por stdio,
  el mismo transporte que usan.
- Claude.ai y ChatGPT (servidor remoto con OAuth) son la fase 2; escrituras con confirmación, la fase 3.
- La minimización no detecta con certeza un nombre propio escrito a mano en un texto libre.

## Para cerrar en el equipo local

1. `git fetch origin claude/kind-galileo-jrmmqw` y revisar el diff.
2. `npm install` y `npm run validate` **una vez** sobre ese SHA (aplica la migración aditiva `0094` solo en las bases de
   prueba; para la base de desarrollo, `npm run db:migrate` es aditivo y no toca datos existentes).
3. Si aprueba: crear un token en Mi cuenta y conectar Claude Desktop según `apps/mcp/README.md`.
