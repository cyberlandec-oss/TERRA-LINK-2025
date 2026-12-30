// Traducción de INTERFAZ al inglés del acceso para asistentes de IA (A-11 / D-55). Español = fuente.
// No es una traducción jurídica certificada. Se fusiona con `i18n-en.ts`.

export const EN_ASISTENTE_IA: Record<string, string> = {
  'Acceso para asistentes de IA': 'Access for AI assistants',
  'Qué permite y qué no': 'What it allows and what it does not',
  'Un token personal conecta tu asistente de IA (Claude Desktop o Claude Code en tu equipo) con Terra Link mediante MCP. Es de solo lectura: el asistente consulta lo mismo que tu cuenta ve aquí, sin modificar datos ni descargar archivos.':
    'A personal token connects your AI assistant (Claude Desktop or Claude Code on your computer) to Terra Link through MCP. It is read-only: the assistant queries the same things your account sees here, without changing data or downloading files.',
  'Lo que consultes sale hacia el proveedor de IA que uses. Por eso los datos llegan minimizados: códigos en lugar de nombres, sin documentos de identidad, contactos ni geometrías exactas. Revoca el token cuando ya no lo uses.':
    'What you query is sent to the AI provider you use. That is why the data arrives minimized: codes instead of names, without identity documents, contact details or exact geometries. Revoke the token when you no longer use it.',
  'Token creado: cópialo ahora': 'Token created: copy it now',
  'No se volverá a mostrar. Trátalo como una contraseña.': 'It will not be shown again. Treat it like a password.',
  'Token de acceso': 'Access token',
  'Configuración para Claude Desktop': 'Configuration for Claude Desktop',
  'Compila el conector una vez (npm run build -w apps/mcp), sustituye la ruta de ejemplo por la de tu copia del proyecto, pega esto en claude_desktop_config.json y reinicia Claude Desktop.':
    'Build the connector once (npm run build -w apps/mcp), replace the example path with the one of your copy of the project, paste this into claude_desktop_config.json and restart Claude Desktop.',
  'Ya lo copié': 'I have copied it',
  'Crear token de acceso': 'Create access token',
  'Nombre del token': 'Token name',
  'p. ej. Claude Desktop – portátil': 'e.g. Claude Desktop – laptop',
  '{n} días': '{n} days',
  'Crear token de solo lectura': 'Create read-only token',
  'Tienes 10 tokens activos: revoca alguno para crear otro.': 'You have 10 active tokens: revoke one to create another.',
  'No tienes tokens de acceso.': 'You have no access tokens.',
  'Tokens de acceso': 'Access tokens',
  'Prefijo': 'Prefix',
  'Último uso': 'Last used',
  'Vencido': 'Expired',
  'Revocar {nombre}': 'Revoke {nombre}',
  // A-11 fase 2 / D-56: aplicaciones conectadas por OAuth
  'Aplicaciones conectadas': 'Connected applications',
  'Asistentes de IA en la web (Claude.ai, ChatGPT) que autorizaste para consultar Terra Link en tu nombre, con el mismo acceso de solo lectura. Revoca una aplicación para cortar su acceso al instante.':
    'AI assistants on the web (Claude.ai, ChatGPT) that you authorized to query Terra Link on your behalf, with the same read-only access. Revoke an application to cut its access immediately.',
  'Conexión remota no habilitada': 'Remote connection not enabled',
  'Este Terra Link no tiene habilitada la conexión de asistentes por la web. Puedes usar un token personal con Claude Desktop.':
    'This Terra Link does not have web assistant connections enabled. You can use a personal token with Claude Desktop.',
  'No has conectado ninguna aplicación.': 'You have not connected any application.',
  'Aplicación': 'Application',
  'Destino': 'Destination',
  'Autorizada': 'Authorized',
  'Activa': 'Active',
  'Revocada': 'Revoked',
  'Revocada por ti': 'Revoked by you',
  'Desconectada desde la aplicación': 'Disconnected from the application',
  'Revocada por seguridad (credencial reutilizada)': 'Revoked for security (credential reused)',
  // Extensión .mcpb
  'Extensión para Claude Desktop': 'Claude Desktop extension',
  'Descarga la extensión y dale doble clic (o arrástrala a Claude Desktop › Configuración › Extensiones).': 'Download the extension and double-click it (or drag it into Claude Desktop › Settings › Extensions).',
  'Pulsa «Instalar» y pega tu token de acceso cuando Claude Desktop lo pida.': 'Click “Install” and paste your access token when Claude Desktop asks for it.',
  'Pregunta, por ejemplo: «¿Qué nos falta para que este lote esté listo?».': 'Ask, for example: “What is missing for this lot to be ready?”.',
  'Descargar extensión (.mcpb)': 'Download extension (.mcpb)',
  'Huella SHA-256': 'SHA-256 fingerprint',
  'Pega este token cuando la extensión de Claude Desktop lo pida. Si prefieres configurarlo a mano, usa el bloque siguiente.': 'Paste this token when the Claude Desktop extension asks for it. If you prefer to configure it by hand, use the block below.',
};
