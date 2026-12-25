# A-11 — Conector MCP para asistentes de IA (Claude / ChatGPT) · Decisiones D-55 y D-56

Estado: D-55 **ADOPTADA por el propietario (2026-12-19)**; fase 1 implementada y probada (`f7ee520`). D-56 (fase 2, remoto con OAuth) **implementada con valores por omisión PROPUESTOS** y desactivada por defecto; la exposición pública queda a decisión del propietario (abajo). `npm run validate` local pendiente para ambas — ver `docs/qa/EVIDENCIA_A11_MCP_ASISTENTES_IA_2026-12-19.md`. Ampliación posterior a la documentación
original: no sustituye ni amplía requisitos de las fuentes; no es una «IA decisora» (fuera del MVP, `docs/02`).

## Resultado esperado

Una persona con cuenta en Terra Link conecta su asistente de IA (Claude Desktop o Claude Code en su equipo) a la
plataforma mediante un servidor MCP (Model Context Protocol) y le pide, en lenguaje natural, **organizar y visualizar
qué información existe y qué falta**: pendientes de su trabajo, estado de lotes, brechas del expediente de debida
diligencia, simulación de preparación de un lote, preflight de embarques e indicadores. La IA ve **solo** lo que esa
persona puede ver en la web, y nunca modifica datos.

## Decisiones adoptadas (D-55, 2026-12-19)

| # | Decisión | Adoptado | Consecuencia |
| --- | --- | --- | --- |
| 1 | Clientes de la primera entrega | **Local**: Claude Desktop / Claude Code por `stdio` | Claude.ai y ChatGPT (servidor remoto HTTPS) quedan para la fase 2: hoy no hay despliegue público |
| 2 | Credencial | **Token personal de acceso** (`tlp_…`) con alcance, vencimiento y revocación | OAuth 2.1 (reutilizando el OIDC de P1-015) en la fase 2 |
| 3 | Alcance | **Solo lectura** | Escrituras con confirmación humana e idempotencia en la fase 3; nunca aprobar, concluir riesgo, adoptar perfiles, `READY` ni despachar |
| 4 | Datos personales hacia el proveedor de IA | **Minimizados por defecto** | Sin nombres, documentos, teléfonos, correos, direcciones ni geometrías/coordenadas exactas; se usan códigos. Datos completos solo con una decisión posterior de la organización |
| 5 | Rama base | `feat/archivos-prueba-parcelas` | Se trabaja en la rama de la sesión partiendo de ella |

## Diseño de la fase 1

### Token personal de acceso (API)
- Tabla `personal_access_tokens` (migración aditiva `0094`): titular, nombre, prefijo visible, **huella SHA-256** del
  secreto (el secreto se muestra una sola vez y no se guarda), alcance `mcp:read`, vencimiento obligatorio
  (1–90 días), revocación con autor y fecha, último uso.
- Gestión en `GET/POST /api/v1/me/access-tokens` y `POST /api/v1/me/access-tokens/{id}/revoke`, **solo con sesión
  interactiva** (un token no crea ni revoca tokens). Creación y revocación auditadas.
- Autenticación `Authorization: Bearer tlp_…`. El token:
  - vale solo si la cuenta está ACTIVA, no está revocado ni vencido; una desactivación o cambio de `token_version`
    lo corta al instante;
  - **no hereda el rol de plataforma** (SUPER_ADMIN) ni puede elevarse (no tiene sesión identificada);
  - solo alcanza rutas **GET marcadas explícitamente** con el alcance `mcp:read` (lista cerrada en el código). Cualquier
    otra ruta o método responde 403 `TOKEN_SCOPE_NOT_ALLOWED`, también descargas, exportaciones y geometrías.
- La autorización por organización, acción, recurso y alcance es **la misma** que en la web: el token no concede
  acceso adicional.

### Servidor MCP (`apps/mcp`)
- Cliente delgado de la API REST: no accede a la base. SDK oficial `@modelcontextprotocol/sdk`, transporte `stdio`.
- Configuración por variables: `TERRA_LINK_API_URL`, `TERRA_LINK_TOKEN`, `TERRA_LINK_WEB_URL` (para enlaces).
- Minimización (decisión 4) **antes** de entregar cualquier resultado al modelo: se eliminan claves de identidad
  personal y geometría, y se enmascaran correos y números de documento que aparezcan en texto libre. El contenido de
  documentos nunca se entrega.
- Herramientas de lectura (14, ver `apps/mcp/README.md`): organizaciones, mi trabajo, lotes y su ficha, expedientes de DD con su guía de resolución,
  simulación de preparación de un lote, riesgo por lote, embarques y su preflight, indicadores, parcelas y resumen de
  productores. Cada respuesta incluye datos estructurados y el enlace a la pantalla donde se resuelve.
- Un error de la API (401/403/404/409/5xx) se devuelve como error de herramienta con su código, sin detalles internos.

## Límites
- No acredita conformidad EUDR, ni producción, ni uso con Claude.ai/ChatGPT (fase 2).
- La IA apoya el análisis; las decisiones regulatorias siguen requiriendo evidencia, reglas vigentes y revisión
  autorizada. Lo desconocido sigue siendo desconocido en las respuestas.
- Los datos que la persona decide consultar con su asistente salen de Terra Link hacia el proveedor de IA que ella usa;
  por eso se minimizan y el token es revocable.

## Distribución: extensión de Claude Desktop (`.mcpb`, 2026-12-19)

Pedido del propietario: «empaqueta el conector de Terra Link para subirlo a la página web oficial». El conector local se
distribuye como **MCP Bundle** (`.mcpb`): descarga, doble clic, Claude Desktop pide el token (campo sensible) y la
dirección de Terra Link. Un solo archivo con el servidor empaquetado (esbuild), sin `node_modules` ni Node aparte.
Mi cuenta ofrece la descarga si el despliegue la publicó. Decisiones tomadas: (1) no depender de la herramienta
`@anthropic-ai/mcpb` (vulnerabilidades en sus dependencias): ZIP y validación propios contra el esquema oficial;
(2) archivo generado en cada despliegue, no versionado; (3) **sin firma** por ahora. **Pendiente del propietario:**
direcciones por omisión del archivo público (hoy `localhost`), firma con un certificado de la organización y en qué
página se publica. Comandos: `apps/mcp/README.md`.

## Fase 2 — conector remoto con OAuth 2.1 (D-56, 2026-12-19)

Pedido del propietario: «Continúa con la fase 2». Resultado: Claude.ai y ChatGPT (conectores personalizados en la web)
pueden conectarse a Terra Link sin copiar tokens: la persona inicia sesión en Terra Link y autoriza.

### Decisiones de diseño (D-56, propuestas e implementadas; el propietario puede cambiarlas)

| # | Decisión | Adoptado | Alternativa descartada y por qué |
| --- | --- | --- | --- |
| 1 | Servidor de autorización | **La propia API** (Nest), perfil mínimo de la especificación de autorización de MCP: RFC 8414, 7591, 7636 (S256), 8707, 9207, 7009 | Keycloak/IdP externo: añade un servicio y su operación; el OIDC de P1-015 es *login federado*, no emite credenciales de API para terceros |
| 2 | Consentimiento | **Página web `/autorizar` con la sesión de la persona**; muestra aplicación, dominio de retorno y alcance; una sola respuesta, vence en 10 min | Consentimiento implícito: inaceptable (la persona debe ver a quién da acceso) |
| 3 | Clientes | **Registro dinámico solo de clientes públicos**, con destinos de retorno cuyo origen esté en `OAUTH_ALLOWED_REDIRECT_ORIGINS` (por omisión `claude.ai`, `claude.com`, `chatgpt.com`); 20 registros/h por IP | Registro abierto a cualquier destino: permitiría a una web ajena obtener acceso con un consentimiento engañoso |
| 4 | Credenciales | **Opacas con huella SHA-256**: acceso `tlo_` 1 h; renovación `tlr_` 30 días **rotatoria con detección de reutilización** (revoca toda la autorización); código de 60 s de un solo uso (reutilizarlo revoca lo emitido) | JWT autocontenidos: no se pueden revocar al instante |
| 5 | Alcance | **Idéntico al token personal**: `mcp:read`, lista cerrada de 18 rutas GET (`@TokenScope`), sin rol de plataforma; audiencia = `MCP_RESOURCE_URL` | Alcances más amplios: siguen en fase 3 con confirmación humana |
| 6 | Conector remoto | **`apps/mcp` en modo HTTP sin estado** (Streamable HTTP), mismas herramientas y minimización; valida la credencial contra la API (caché 30 s por huella) y la API vuelve a aplicar audiencia y alcance en cada consulta; escucha en 127.0.0.1 por omisión, `Origin` permitido, cuerpo ≤ 1 MiB | Introspección con secreto compartido: un secreto más sin beneficio, al estar API y conector en el mismo dominio de confianza |
| 7 | Activación | **`OAUTH_ENABLED=false` por omisión**: rutas OAuth en 404 y ninguna credencial `tlo_` vale | — |

Sobre el reenvío de la credencial: la especificación de MCP desaconseja que un servidor MCP reenvíe a otra API el token
que recibió («token passthrough»). Aquí la API **es** el servidor de autorización y el backend del recurso: la credencial
se emite con audiencia `MCP_RESOURCE_URL` y la API solo la acepta si esa audiencia coincide con la suya configurada y
para la lista cerrada de lectura. Es el mismo dominio de confianza, no un tercero. Si el conector se separase a otro
dominio de confianza, habría que emitir credenciales distintas para la API (intercambio de credenciales).

### Implementación

- Migración aditiva `0095_a11_aplicaciones_conectadas`: `oauth_clients`, `oauth_authorization_requests`, `oauth_grants`,
  `oauth_grant_credentials` (solo huellas; nada se borra: revocar/rotar/consumir son marcas con fecha).
- API: `auth/oauth-core.ts` (autenticación `tlo_`), `auth/oauth.ts` (metadatos, registro, authorize, token, revoke;
  consentimiento `api/v1/oauth/requests/:id`; `api/v1/me/connected-apps`). CORS de las rutas OAuth públicas solo para
  los orígenes de retorno permitidos. Bitácora: `connected_app.authorize`, `connected_app.deny`, `connected_app.revoke`.
- Web: `/autorizar` (inicio de sesión en la propia pestaña + consentimiento) y «Aplicaciones conectadas» en Mi cuenta.
- Conector: `apps/mcp/src/http.ts` (`npm run start:http -w apps/mcp`), metadatos RFC 9728 y `401` con
  `WWW-Authenticate: Bearer resource_metadata=…`.

### Decisiones que quedan al propietario (no bloquean el código; sí el uso real con Claude.ai/ChatGPT)

| Decisión | Opciones | Recomendación | Consecuencia |
| --- | --- | --- | --- |
| Publicar API, web y conector por HTTPS | (a) dominio propio + proxy con TLS en un servidor; (b) túnel temporal (p. ej. Cloudflare Tunnel) solo para un ensayo; (c) no publicar todavía | (b) para un ensayo acotado con una cuenta de prueba, luego (a) | Sin publicación, Claude.ai/ChatGPT no pueden conectarse (siguen valiendo Claude Desktop/Code) |
| Orígenes de retorno permitidos | por omisión claude.ai, claude.com, chatgpt.com; ampliar o reducir | Mantener los tres; añadir otros solo con nombre y motivo | Un origen permitido puede obtener acceso **si la persona lo autoriza** |
| Inicio de sesión corporativo (SSO) en `/autorizar` | hoy solo correo y contraseña en la pestaña de consentimiento | Añadirlo cuando una organización use SSO de verdad | Quien solo tenga SSO no puede autorizar desde la web todavía |

### Límites de la fase 2

- No acredita producción ni uso real con Claude.ai/ChatGPT: se probó con un **cliente OAuth simulado** y el cliente MCP
  oficial del SDK contra la API real (E2E). La interoperabilidad con cada proveedor se comprueba al publicar.
- El límite de registros es por IP: detrás de un proxy exige `TRUST_PROXY=true` para ver la IP real.
- Clientes registrados sin uso no se purgan todavía (no contienen secretos).
