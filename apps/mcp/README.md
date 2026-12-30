# Terra Link MCP — conector de solo lectura para asistentes de IA

Ampliación **A-11 / decisiones D-55 (fase 1, local) y D-56 (fase 2, remoto)** (`docs/decisiones/A-11-MCP-ASISTENTES-IA.md`). Permite que un asistente de IA
compatible con MCP (Model Context Protocol) —**Claude Desktop** o **Claude Code** en tu equipo, o **Claude.ai** y **ChatGPT** en la web— consulte Terra Link
en lenguaje natural para organizar y visualizar **qué información hay y qué falta**.

- **Solo lectura.** No crea, corrige, aprueba ni descarga nada. La API rechaza cualquier otra operación con el token.
- **Mismo alcance que tu cuenta.** El asistente ve exactamente lo que tu cuenta ve en la web, nunca más.
- **Datos minimizados.** Lo que consultas sale hacia el proveedor de IA que uses; por eso llega sin nombres, documentos
  de identidad, contactos ni geometrías exactas (se usan códigos).
- **Revocable.** Revocar el token en la web corta el acceso al instante.

## Instalación rápida: extensión para Claude Desktop (`.mcpb`)

La forma recomendada, como las extensiones de Figma o Blender: **un archivo que se descarga y se instala con doble clic**.
Claude Desktop trae su propio Node, así que no hay que instalar nada más ni editar configuraciones.

1. Crea un token en Terra Link › Mi cuenta › Acceso para asistentes de IA.
2. En esa misma sección, **Descargar extensión (.mcpb)** (o el archivo que publique tu organización).
3. Doble clic al archivo (o arrástralo a Claude Desktop › Configuración › Extensiones) → **Instalar** → pega el token y
   revisa la dirección de Terra Link.

**Generar y publicar el archivo** (quien despliega Terra Link):

```bash
# Direcciones por omisión que verá la persona al instalar (puede cambiarlas); https salvo localhost.
TERRA_LINK_MCPB_API_URL=https://api.tu-dominio.ec TERRA_LINK_MCPB_WEB_URL=https://app.tu-dominio.ec \
  npm run pack:mcpb -w apps/mcp -- --web
```

- Genera `apps/mcp/paquete/terra-link-<versión>.mcpb` y su `.sha256`; con `--web` además los copia a
  `apps/web/public/descargas/`, y Mi cuenta muestra el botón de descarga (solo si el archivo existe). Ambos destinos
  están en `.gitignore`: el archivo se regenera en cada despliegue, no se versiona. Para la imagen Docker de la web,
  genéralo antes de `docker compose ... build web`.
- Para publicarlo en otra página (p. ej. el sitio institucional), sube el `.mcpb` y su `.sha256` tal cual.
- El script **comprueba antes de escribir**: manifiesto contra el esquema oficial v0.3 (`mcpb/`, licencia MIT), todas las
  herramientas de solo lectura, licencias permisivas de lo empaquetado (`THIRD_PARTY_NOTICES.txt`) y el servidor
  empaquetado arrancado como Claude Desktop contra una API simulada (consulta, token en la cabecera, correo minimizado).
- **Sin firmar**: Claude Desktop mostrará que el autor no está verificado. Firmarlo exige un certificado de firma de
  código de la organización (decisión pendiente del propietario).
- No se usa `@anthropic-ai/mcpb` como dependencia (arrastra paquetes con vulnerabilidades conocidas); el formato se
  comprobó una vez con esa herramienta fuera del proyecto (`mcpb validate`, `mcpb unpack`).

## Instalación manual (alternativa)

## 1. Crear el token

En Terra Link: **Mi cuenta › Acceso para asistentes de IA** → nombre y vigencia (7, 30 o 90 días) → **Crear token de
solo lectura**. El token (`tlp_…`) se muestra **una sola vez**: cópialo. La pantalla también muestra la configuración
para Claude Desktop.

## 2. Compilar el conector (una vez)

Desde la raíz del proyecto:

```bash
npm install
npm run build -w apps/mcp
```

## 3. Conectar el asistente

**Claude Desktop** — archivo `claude_desktop_config.json` (Configuración › Desarrollador › Editar configuración):

```json
{
  "mcpServers": {
    "terra-link": {
      "command": "node",
      "args": ["/RUTA/AL/PROYECTO/TERRA-LINK-2025/apps/mcp/dist/main.js"],
      "env": {
        "TERRA_LINK_API_URL": "http://localhost:4000",
        "TERRA_LINK_WEB_URL": "http://localhost:3000",
        "TERRA_LINK_TOKEN": "tlp_…"
      }
    }
  }
}
```

Sustituye la ruta por la de tu copia del proyecto (en Windows, p. ej. `C:\\Users\\…\\TERRA-LINK-2025\\apps\\mcp\\dist\\main.js`)
y reinicia Claude Desktop.

**Claude Code** — desde la raíz del proyecto:

```bash
claude mcp add terra-link \
  -e TERRA_LINK_API_URL=http://localhost:4000 \
  -e TERRA_LINK_WEB_URL=http://localhost:3000 \
  -e TERRA_LINK_TOKEN=tlp_… \
  -- node apps/mcp/dist/main.js
```

| Variable | Uso | Por omisión |
| --- | --- | --- |
| `TERRA_LINK_TOKEN` | Token personal `tlp_…` (obligatorio) | — |
| `TERRA_LINK_API_URL` | API de Terra Link. Fuera de `localhost`, solo `https` | `http://localhost:4000` |
| `TERRA_LINK_WEB_URL` | Web, para los enlaces «abrir en Terra Link» | `http://localhost:3000` |
| `TERRA_LINK_TIMEOUT_MS` | Tiempo máximo por consulta (1 000–120 000) | `20000` |

## 4. Qué puedes pedir

Herramientas (todas de solo lectura):

| Herramienta | Para qué |
| --- | --- |
| `panorama_organizacion` | Qué tenemos y qué falta: Mi trabajo, indicadores, expedientes y riesgo en una consulta |
| `mi_trabajo` | Pendientes reales de tu rol, con prioridad, causa y enlace |
| `listar_lotes`, `ficha_lote` | Lotes y su origen, saldo, evidencias y riesgo |
| `listar_expedientes`, `brechas_expediente` | Expedientes de debida diligencia y la guía de cada requisito pendiente |
| `simular_preparacion_lote` | Qué bloquea un lote y qué seguiría bloqueado si se resolviera algo (no guarda nada) |
| `riesgo_lotes` | Riesgo vigente por lote o su detalle explicable |
| `embarques` | Embarques y el preflight (comprobaciones que faltan antes de despachar) |
| `indicadores` | Indicadores con denominador y cobertura, por período |
| `parcelas` | Parcelas por código y si tienen ubicación (sin coordenadas) |
| `resumen_productores` | Totales de productores |
| `quien_soy`, `listar_organizaciones` | Tu cuenta, organizaciones y permisos |

Indicaciones (prompts) incluidas: `diagnostico_brechas` y `preparar_embarque`.

Ejemplos: «¿Qué nos falta para que el lote L-2026-0012 esté listo?», «Hazme una tabla de las parcelas sin ubicación por
productor y un gráfico del % de kg con origen identificado», «¿Qué bloquea el despacho del embarque EMB-2026-00001?».

## Límites

- `READY` es preparación interna, no presentación oficial de DDS; un riesgo bajo o un certificado no prueban
  cumplimiento legal. Lo desconocido se informa como desconocido.
- La minimización no puede detectar con certeza un nombre propio escrito a mano en un texto libre (p. ej. una
  observación).
- Claude.ai y ChatGPT usan el **modo remoto** (fase 2, abajo): exige publicar el conector y la API con HTTPS.

## Modo remoto para Claude.ai y ChatGPT (fase 2 / D-56)

En la web, el asistente no puede ejecutar un programa en tu equipo: se conecta por HTTPS a un **servidor MCP remoto** y
obtiene permiso con **OAuth 2.1**. Nadie copia un token: la persona inicia sesión en Terra Link y pulsa «Autorizar».

```
Claude.ai / ChatGPT ──HTTPS──▶ conector MCP (apps/mcp, modo HTTP) ──▶ API de Terra Link (servidor de autorización)
          │                                                              ▲
          └──── la persona inicia sesión y autoriza en Terra Link (/autorizar) ┘
```

Cómo funciona:

1. El asistente llama al conector sin credencial → `401` con `WWW-Authenticate: Bearer resource_metadata=…` (RFC 9728).
2. Lee los metadatos y descubre el servidor de autorización (la API, RFC 8414), se registra solo (RFC 7591; solo si su
   destino de retorno está en `OAUTH_ALLOWED_REDIRECT_ORIGINS`) y abre Terra Link en `/autorizar`.
3. La persona inicia sesión, ve **qué aplicación** pide acceso, **a qué dominio volverá** y qué podrá hacer, y autoriza o
   rechaza. El código es de un solo uso, ligado a PKCE S256 y a la audiencia (el URL del conector).
4. El asistente recibe una credencial de acceso `tlo_…` de 1 h y una de renovación que **rota** en cada uso (si alguien
   reutiliza una vieja, se revoca toda la autorización). El acceso es el mismo **solo lectura** que un token personal.
5. La persona ve y revoca cada aplicación en **Mi cuenta › Aplicaciones conectadas**.

Puesta en marcha (local, para probar):

```bash
# .env de la API
OAUTH_ENABLED=true
OAUTH_ISSUER=http://localhost:4000
MCP_RESOURCE_URL=http://localhost:4300/mcp
# conector HTTP
npm run build -w apps/mcp
MCP_RESOURCE_URL=http://localhost:4300/mcp TERRA_LINK_AUTH_SERVER=http://localhost:4000 npm run start:http -w apps/mcp
```

Para Claude.ai o ChatGPT, la API y el conector deben ser **alcanzables desde internet por HTTPS** (proxy inverso con
TLS delante de `MCP_HTTP_HOST:MCP_HTTP_PORT`, que por omisión escucha solo en `127.0.0.1`), con `OAUTH_ISSUER` y
`MCP_RESOURCE_URL` apuntando a esas direcciones públicas. Luego, en el asistente: *Añadir conector personalizado* → URL
`MCP_RESOURCE_URL`. **Publicar Terra Link en internet es una decisión del propietario** (ver D-56).

| Variable (conector HTTP) | Obligatoria | Por omisión | Uso |
|---|---|---|---|
| `MCP_RESOURCE_URL` | sí | — | URL pública del punto MCP (audiencia de las credenciales) |
| `TERRA_LINK_AUTH_SERVER` | sí | — | Origen público de la API (igual a `OAUTH_ISSUER`) |
| `TERRA_LINK_API_URL` | no | `http://localhost:4000` | API a la que consulta (puede ser interna) |
| `TERRA_LINK_WEB_URL` | no | `http://localhost:3000` | Base de los enlaces «abrir en Terra Link» |
| `MCP_HTTP_HOST` / `MCP_HTTP_PORT` | no | `127.0.0.1` / `4300` | Dónde escucha |
| `MCP_ALLOWED_ORIGINS` | no | claude.ai, claude.com, chatgpt.com | Cabeceras `Origin` aceptadas (protección contra *DNS rebinding*) |

El conector remoto **no decide permisos**: valida la credencial contra la API y la API aplica en cada consulta la
audiencia, el alcance cerrado de solo lectura y la autorización de la cuenta. No acepta tokens personales `tlp_`.

## Desarrollo

```bash
npm run typecheck -w apps/mcp && npm run lint -w apps/mcp && npm test -w apps/mcp
```

La prueba contra la API real y el navegador está en `e2e/tests/asistente-ia-mcp.spec.ts` (local) y
`e2e/tests/asistente-ia-mcp-remoto.spec.ts` (remoto con OAuth); las reglas en la API, en
`apps/api/test/personal-access-tokens.int-spec.ts` y `apps/api/test/oauth-aplicaciones-conectadas.int-spec.ts`.
