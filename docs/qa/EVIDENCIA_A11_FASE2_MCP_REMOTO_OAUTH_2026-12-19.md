# Evidencia A-11 fase 2 / D-56 — conector MCP remoto con OAuth 2.1 (2026-12-19)

**Estado: implementado y probado en un entorno de nube aislado; `npm run validate` NO aprobada.** No se declara
DONE_LOCAL: falta ejecutarla **una vez** en el equipo local del propietario (misma limitación de entorno que la fase 1,
`EVIDENCIA_A11_MCP_ASISTENTES_IA_2026-12-19.md`). Tampoco acredita uso real con Claude.ai ni ChatGPT: exige publicar
la API, la web y el conector por HTTPS, que es decisión del propietario (D-56).

## Candidato

- SHA: **`34cbeca92c0b9bf6ac45883b932ce8efab109f46`** (rama `claude/kind-galileo-jrmmqw`, sobre la fase 1 `205b753`). Código congelado; el OpenAPI
  regenerado no cambia el árbol (346 rutas).
- Pedido del propietario: «Continúa con la fase 2». Diseño y decisiones: `docs/decisiones/A-11-MCP-ASISTENTES-IA.md` § Fase 2.

## Entorno

Contenedor Linux en la nube: Node 22, Docker con `postgres` (PostGIS), `redis`, `object-storage` y `scanner`
sanos; bases `terra_link_test` y `terra_link_e2e` propias del contenedor. **Ningún dato real ni del propietario
intervino.** Sin acceso a `deb.debian.org`: no se construyen el lector GDAL ni el analizador ráster.

## Resultados sobre el candidato

| Paso | Comando | Resultado |
| --- | --- | --- |
| validate | `npm run validate` | **FALLIDA en «servicios»** (8 s): imágenes con `apt-get` sin red (`validation-results/2026-12-19T04-43-14-240Z/servicios.log`, conservado). Los pasos siguientes se ejecutaron a mano con los mismos comandos |
| typecheck | `npm run typecheck` (api, web, mcp) | APROBADO |
| lint | `npm run lint` (api, web, mcp) | APROBADO |
| build | `npm run build` | APROBADO |
| openapi-validado | `npm run openapi -w apps/api` | APROBADO (346 rutas; sin cambios en el árbol) |
| unitarias + integración | `npm test` | API: 131 suites, **1369 aprobadas, 11 fallidas**; web 27/27; mcp 20/20 |
| e2e-navegador | `npx playwright test --trace off` | **206 aprobadas, 51 fallidas**, 9 omitidas (4,2 min) |

**Las 62 fallas son las mismas que en la fase 1** y tienen la misma causa (lector GDAL no disponible → 503 en la
importación de parcelas): `plot-file-imports.int-spec.ts` (11) y E2E `importar-archivos-coordenadas` (48),
`importar-parcelas`, `importar-parcelas-productor` e `importar-puntos-excel` (1 cada una). El diff no toca la
importación. **No se dan por aprobadas.** Registros locales (ignorados por git): `validation-results/manual-34cbeca/`.

## Pruebas específicas de la fase 2 (todas aprobadas en las corridas completas)

- `apps/api/test/oauth-aplicaciones-conectadas.int-spec.ts` (PostgreSQL real, 14): desactivado → rutas 404 y
  credencial emitida inválida (control: reactivado vuelve a valer); metadatos RFC 8414; registro solo con orígenes
  permitidos (rechaza otro dominio, http, subdominio engañoso, fragmento) y siempre cliente público; authorize sin
  redirigir si cliente/destino no valen, y con error por el destino si falta PKCE S256, `response_type` o la audiencia
  no es la del conector; consentimiento solo con sesión interactiva (token personal y credencial OAuth → 403), una sola
  respuesta, vencimiento, rechazo con `access_denied`; canje con PKCE, cliente y destino ligados; reutilizar el código
  revoca lo emitido; solo huellas en la base; la credencial tiene **el mismo alcance cerrado** (propia sí, ajena no,
  escritura y rutas fuera de lista → 403, con controles con sesión); audiencia distinta → 401; renovación rotatoria y
  reutilización → revoca toda la autorización (en la bitácora, sin secretos); revocación RFC 7009; invalidar sesiones
  corta la aplicación; «Aplicaciones conectadas» por cuenta (la ajena 404, revocar idempotente y auditado); CORS solo
  para orígenes permitidos en rutas OAuth; límite de registros por IP (429).
- `apps/mcp/src/http.test.ts` (5): metadatos RFC 9728; 401 con `WWW-Authenticate` sin credencial, con credencial
  inválida o con token personal (ninguno llega a la API salvo la validación); cliente MCP oficial por Streamable HTTP
  lista y consulta, la credencial solo va a la API configurada y se valida una vez; Origin ajeno 403, GET 405, ruta
  ajena 404, cuerpo grande 413, API caída 503; configuración (https, escucha local por omisión).
- `e2e/tests/asistente-ia-mcp-remoto.spec.ts` (6, navegador real + conector HTTP compilado + API real): descubrimiento
  401 → metadatos → servidor de autorización → registro (destino ajeno rechazado); rechazar en Terra Link → `access_denied`
  sin código; pestaña sin sesión: iniciar sesión en `/autorizar`, ver aplicación, dominio de retorno y alcance, autorizar,
  canje con PKCE (verificador erróneo rechazado); consultas por el conector remoto sin nombre ni cédula sintéticos,
  organización ajena negada y propia permitida, escritura directa → 403; revocar en «Aplicaciones conectadas» → la
  siguiente consulta recibe 401 y la renovación `invalid_grant`.
- Regresiones dirigidas: `personal-access-tokens`, `barrido-rutas` (rutas OAuth declaradas públicas con su motivo),
  `operations-alerts` y `observability` (61/61); E2E de la fase 1 `asistente-ia-mcp` (4/4).

## Lo que esto no acredita

- No es DONE_LOCAL, ni producción, ni conformidad EUDR.
- No se probó con Claude.ai ni ChatGPT reales: un cliente OAuth simulado y el cliente MCP oficial del SDK recorren el
  mismo protocolo. La interoperabilidad con cada proveedor se comprueba al publicar por HTTPS.
- `/autorizar` ofrece solo correo y contraseña (sin SSO todavía).

## Para cerrar en el equipo local

1. `git fetch origin claude/kind-galileo-jrmmqw`, revisar el diff y, si se acepta, `npm run validate` una vez.
2. La migración `0095` es aditiva (cuatro tablas nuevas); no toca datos existentes. Con `OAUTH_ENABLED=false` no
   cambia ningún comportamiento visible salvo la sección informativa «Aplicaciones conectadas» en Mi cuenta.
3. Para un ensayo con Claude.ai/ChatGPT: decidir la publicación HTTPS (opciones en D-56), configurar `OAUTH_*`,
   `MCP_RESOURCE_URL` y arrancar `npm run start:http -w apps/mcp` detrás del proxy.
