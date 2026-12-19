# Terra Link MCP — conector de solo lectura para asistentes de IA

Ampliación **A-11 / decisión D-55** (`docs/decisiones/A-11-MCP-ASISTENTES-IA.md`), fase 1. Permite que un asistente de IA
compatible con MCP (Model Context Protocol) —hoy **Claude Desktop** o **Claude Code** en tu equipo— consulte Terra Link
en lenguaje natural para organizar y visualizar **qué información hay y qué falta**.

- **Solo lectura.** No crea, corrige, aprueba ni descarga nada. La API rechaza cualquier otra operación con el token.
- **Mismo alcance que tu cuenta.** El asistente ve exactamente lo que tu cuenta ve en la web, nunca más.
- **Datos minimizados.** Lo que consultas sale hacia el proveedor de IA que uses; por eso llega sin nombres, documentos
  de identidad, contactos ni geometrías exactas (se usan códigos).
- **Revocable.** Revocar el token en la web corta el acceso al instante.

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
- Claude.ai y ChatGPT requieren un servidor remoto con HTTPS y OAuth: es la **fase 2** (no incluida).

## Desarrollo

```bash
npm run typecheck -w apps/mcp && npm run lint -w apps/mcp && npm test -w apps/mcp
```

La prueba contra la API real y el navegador está en `e2e/tests/asistente-ia-mcp.spec.ts`; las reglas del token en la
API, en `apps/api/test/personal-access-tokens.int-spec.ts`.
