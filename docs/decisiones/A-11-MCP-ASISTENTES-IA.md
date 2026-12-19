# A-11 — Conector MCP para asistentes de IA (Claude / ChatGPT) · Decisión D-55

Estado: **ADOPTADA por el propietario (2026-12-19)**. Fase 1 implementada y probada (`f7ee520`); `npm run validate` local pendiente — ver `docs/qa/EVIDENCIA_A11_MCP_ASISTENTES_IA_2026-12-19.md`. Ampliación posterior a la documentación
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
