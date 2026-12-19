#!/usr/bin/env node
// Empaqueta el conector MCP de Terra Link como EXTENSIÓN DE CLAUDE DESKTOP (`.mcpb`, MCP Bundle) — A-11.
//
// La persona descarga el archivo, le da doble clic, Claude Desktop le pide su token de solo lectura (y la dirección de
// Terra Link) y queda instalado: sin editar configuraciones ni rutas, sin instalar Node (Claude Desktop trae el suyo).
//
// El `.mcpb` es un ZIP con `manifest.json` (esquema oficial v0.3, copiado en `mcpb/` con su licencia MIT) y el servidor
// en UN archivo (`server/index.mjs`, generado con esbuild a partir del mismo código compilado de `dist/`). No se usa la
// herramienta `@anthropic-ai/mcpb` como dependencia: arrastra paquetes con vulnerabilidades conocidas (zod 3, tmp).
//
// Uso:  npm run pack:mcpb -w apps/mcp                 → apps/mcp/paquete/terra-link-<versión>.mcpb (+ .sha256)
//       npm run pack:mcpb -w apps/mcp -- --web        → además lo copia a apps/web/public/descargas/terra-link.mcpb
// Direcciones por omisión que verá la persona al instalar (puede cambiarlas): TERRA_LINK_MCPB_API_URL y
// TERRA_LINK_MCPB_WEB_URL (por omisión http://localhost:4000 y http://localhost:3000).
//
// Antes de escribir el paquete se COMPRUEBA: el manifiesto contra el esquema, y el servidor empaquetado arrancado como lo
// haría Claude Desktop (stdio) contra una API simulada: herramientas de solo lectura, consulta y token en la cabecera.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';
import Ajv from 'ajv';
import { build } from 'esbuild';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TMP = join(RAIZ, 'paquete', '.contenido');
const fallar = (msg) => { process.stderr.write(`✗ ${msg}\n`); process.exit(1); };
const urlValida = (nombre, v) => {
  let u; try { u = new URL(v); } catch { fallar(`${nombre} no es una URL válida`); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) fallar(`${nombre} debe usar https (http solo en localhost)`);
  return u.origin;
};
const API_POR_OMISION = urlValida('TERRA_LINK_MCPB_API_URL', process.env.TERRA_LINK_MCPB_API_URL ?? 'http://localhost:4000');
const WEB_POR_OMISION = urlValida('TERRA_LINK_MCPB_WEB_URL', process.env.TERRA_LINK_MCPB_WEB_URL ?? 'http://localhost:3000');

const { crearServidor, VERSION } = await import(join(RAIZ, 'dist', 'server.js')).catch(() => fallar('Falta compilar: npm run build -w apps/mcp'));

// 1) Servidor en un solo archivo, sin node_modules. Banner: los paquetes CommonJS empaquetados usan `require`.
rmSync(TMP, { recursive: true, force: true });
mkdirSync(join(TMP, 'server'), { recursive: true });
const salida = await build({
  entryPoints: [join(RAIZ, 'dist', 'main.js')], bundle: true, platform: 'node', format: 'esm', target: 'node18',
  outfile: join(TMP, 'server', 'index.mjs'), legalComments: 'eof', metafile: true, logLevel: 'warning',
  banner: { js: "import { createRequire as __tlCreateRequire } from 'node:module'; const require = __tlCreateRequire(import.meta.url);" },
});

// Avisos de terceros: cada paquete incluido en el archivo, con su licencia declarada.
const paquetes = new Map();
for (const entrada of Object.keys(salida.metafile.inputs)) {
  const ruta = entrada.replaceAll('\\', '/');
  // El paquete es el del ÚLTIMO node_modules de la ruta (los anidados también cuentan).
  const m = [...ruta.matchAll(/node_modules\/((?:@[^/]+\/)?[^/]+)\//g)].at(-1);
  if (!m) continue;
  const base = ruta.slice(0, m.index) + `node_modules/${m[1]}`;
  if (paquetes.has(base)) continue;
  const pj = JSON.parse(readFileSync(resolve(RAIZ, base, 'package.json'), 'utf8'));
  paquetes.set(base, `${pj.name}@${pj.version} — ${pj.license ?? 'licencia no declarada'}`);
}
const sinLicenciaPermisiva = [...paquetes.values()].filter((l) => !/(MIT|ISC|BSD|Apache-2\.0)/.test(l));
if (sinLicenciaPermisiva.length) fallar(`Paquetes sin licencia permisiva reconocida: ${sinLicenciaPermisiva.join('; ')}`);
writeFileSync(join(TMP, 'THIRD_PARTY_NOTICES.txt'),
  `Terra Link MCP ${VERSION} incluye estos paquetes de terceros (texto de sus licencias al final de server/index.mjs cuando lo declaran):\n\n${[...new Set(paquetes.values())].sort().join('\n')}\n`);

// 2) Herramientas declaradas en el manifiesto = las que expone el servidor (no una lista escrita a mano).
const [a, b] = InMemoryTransport.createLinkedPair();
const cliente = new Client({ name: 'empaquetar', version: '1' });
await Promise.all([crearServidor({ apiUrl: new URL('http://localhost:1'), webUrl: new URL('http://localhost:1'), token: `tlp_${'x'.repeat(43)}`, timeoutMs: 1000 }).connect(a), cliente.connect(b)]);
const { tools } = await cliente.listTools();
await cliente.close();
if (!tools.length || tools.some((t) => t.annotations?.readOnlyHint !== true)) fallar('Toda herramienta debe declararse de solo lectura');

const manifiesto = {
  manifest_version: '0.3',
  name: 'terra-link',
  display_name: 'Terra Link (solo lectura)',
  version: VERSION,
  description: 'Consulta Terra Link —trazabilidad y debida diligencia del cacao de Ecuador— desde Claude, en solo lectura.',
  long_description: [
    'Conecta Claude Desktop con tu cuenta de Terra Link para organizar y visualizar qué información tienes y qué falta:',
    'pendientes, lotes, expedientes de debida diligencia, riesgo, embarques e indicadores.',
    '',
    '- **Solo lectura**: no crea, corrige, aprueba ni descarga nada.',
    '- **Mismo alcance que tu cuenta**: ves exactamente lo que tu cuenta ve en la web.',
    '- **Datos minimizados**: lo que consultas sale hacia el proveedor de IA; llega sin nombres, documentos, contactos ni geometrías exactas.',
    '- **Revocable**: revoca el token en Terra Link › Mi cuenta y el acceso se corta al instante.',
    '',
    'Necesitas un token personal: créalo en Terra Link › Mi cuenta › Acceso para asistentes de IA.',
    'READY es preparación interna, no presentación oficial de DDS; un riesgo bajo o un certificado no prueban cumplimiento legal.',
  ].join('\n'),
  author: { name: 'AG TECH EC — Terra Link' },
  keywords: ['terra-link', 'trazabilidad', 'cacao', 'eudr', 'debida-diligencia'],
  server: {
    type: 'node',
    entry_point: 'server/index.mjs',
    mcp_config: {
      command: 'node',
      args: ['${__dirname}/server/index.mjs'],
      env: { TERRA_LINK_TOKEN: '${user_config.token}', TERRA_LINK_API_URL: '${user_config.api_url}', TERRA_LINK_WEB_URL: '${user_config.web_url}' },
    },
  },
  tools: tools.map((t) => ({ name: t.name, description: (t.description ?? '').split('\n')[0] })),
  compatibility: { platforms: ['darwin', 'win32', 'linux'], runtimes: { node: '>=18.0.0' } },
  user_config: {
    token: {
      type: 'string', title: 'Token de acceso de Terra Link', sensitive: true, required: true,
      description: 'Token personal de solo lectura (empieza con tlp_). Créalo en Terra Link › Mi cuenta › Acceso para asistentes de IA.',
    },
    api_url: {
      type: 'string', title: 'Dirección de la API de Terra Link', required: true, default: API_POR_OMISION,
      description: 'Dirección del servidor de Terra Link. Debe usar https, salvo que Terra Link corra en tu propio equipo (localhost).',
    },
    web_url: {
      type: 'string', title: 'Dirección de la web de Terra Link', required: false, default: WEB_POR_OMISION,
      description: 'Para que Claude te dé enlaces directos a cada pantalla.',
    },
  },
};
const esquema = JSON.parse(readFileSync(join(RAIZ, 'mcpb', 'mcpb-manifest-v0.3.schema.json'), 'utf8'));
const validar = new Ajv({ strict: false, validateFormats: false, allErrors: true }).compile(esquema);
if (!validar(manifiesto)) fallar(`Manifiesto inválido: ${JSON.stringify(validar.errors)}`);
writeFileSync(join(TMP, 'manifest.json'), `${JSON.stringify(manifiesto, null, 2)}\n`);
writeFileSync(join(TMP, 'README.md'), readFileSync(join(RAIZ, 'mcpb', 'LEEME.md'), 'utf8'));

// 3) Comprobación del servidor EMPAQUETADO, arrancado como Claude Desktop (node + stdio + variables del manifiesto).
const TOKEN = `tlp_${'k'.repeat(43)}`;
const vistas = [];
const api = createServer((req, res) => {
  vistas.push(`${req.url} ${req.headers.authorization === `Bearer ${TOKEN}` ? 'con-token' : 'SIN-TOKEN'}`);
  res.setHeader('content-type', 'application/json');
  const cuerpos = { '/api/v1/me': { id: 'cuenta-de-prueba-1', email: 'prueba@terra-link.local' }, '/api/v1/me/permissions': { organizations: [] } };
  res.statusCode = cuerpos[req.url] ? 200 : 404;
  res.end(JSON.stringify(cuerpos[req.url] ?? { error: { code: 'NOT_FOUND', message: 'x' } }));
});
await new Promise((r) => api.listen(0, '127.0.0.1', r));
const env = Object.fromEntries(Object.entries(manifiesto.server.mcp_config.env).map(([k, v]) => [k, v
  .replace('${user_config.token}', TOKEN).replace('${user_config.api_url}', `http://127.0.0.1:${api.address().port}`).replace('${user_config.web_url}', WEB_POR_OMISION)]));
const prueba = new Client({ name: 'comprobacion-mcpb', version: '1' });
try {
  await prueba.connect(new StdioClientTransport({
    command: process.execPath, args: manifiesto.server.mcp_config.args.map((x) => x.replace('${__dirname}', TMP)),
    env: { PATH: process.env.PATH ?? '', ...env }, stderr: 'ignore',
  }));
  const lista = await prueba.listTools();
  if (lista.tools.length !== tools.length) fallar('El servidor empaquetado no expone las mismas herramientas');
  const r = await prueba.callTool({ name: 'quien_soy', arguments: {} });
  const texto = JSON.stringify(r);
  if (r.isError || !texto.includes('cuenta-de-prueba-1')) fallar(`El servidor empaquetado no consultó la API: ${texto.slice(0, 300)}`);
  if (texto.includes('prueba@terra-link.local')) fallar('El servidor empaquetado no minimizó el correo');
  if (!vistas.every((v) => v.endsWith('con-token'))) fallar('El token no viajó en la cabecera');
} finally { await prueba.close().catch(() => undefined); api.close(); }

// 4) ZIP (método «deflate»), en orden estable.
function zip(archivos) {
  const locales = []; const centrales = []; let desplazamiento = 0;
  for (const [nombre, datos] of archivos) {
    const n = Buffer.from(nombre, 'utf8'); const comp = deflateRawSync(datos, { level: 9 }); const crc = crc32(datos);
    const loc = Buffer.alloc(30); loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(0x0800, 6); loc.writeUInt16LE(8, 8);
    loc.writeUInt16LE(0, 10); loc.writeUInt16LE(0x21, 12); loc.writeUInt32LE(crc, 14); loc.writeUInt32LE(comp.length, 18); loc.writeUInt32LE(datos.length, 22); loc.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(0x0314, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(0, 12); cen.writeUInt16LE(0x21, 14); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(datos.length, 24); cen.writeUInt16LE(n.length, 28);
    cen.writeUInt32LE((0o100644 << 16) >>> 0, 38); cen.writeUInt32LE(desplazamiento, 42);
    locales.push(loc, n, comp); centrales.push(cen, n); desplazamiento += 30 + n.length + comp.length;
  }
  const central = Buffer.concat(centrales);
  const fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(archivos.length, 8); fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(central.length, 12); fin.writeUInt32LE(desplazamiento, 16);
  return Buffer.concat([...locales, central, fin]);
}
const contenido = ['manifest.json', 'README.md', 'THIRD_PARTY_NOTICES.txt', 'server/index.mjs'].map((f) => [f, readFileSync(join(TMP, f))]);
const paquete = zip(contenido);
const destino = join(RAIZ, 'paquete', `terra-link-${VERSION}.mcpb`);
writeFileSync(destino, paquete);
const huella = createHash('sha256').update(paquete).digest('hex');
writeFileSync(`${destino}.sha256`, `${huella}  terra-link-${VERSION}.mcpb\n`);
rmSync(TMP, { recursive: true, force: true });
if (process.argv.includes('--web')) {
  const web = resolve(RAIZ, '..', 'web', 'public', 'descargas');
  mkdirSync(web, { recursive: true });
  copyFileSync(destino, join(web, 'terra-link.mcpb'));
  writeFileSync(join(web, 'terra-link.mcpb.sha256'), `${huella}  terra-link.mcpb\n`);
}
process.stdout.write(`✓ ${destino} (${(paquete.length / 1024).toFixed(0)} KiB, ${tools.length} herramientas de solo lectura)\n  SHA-256 ${huella}\n  API por omisión ${API_POR_OMISION} · web ${WEB_POR_OMISION}\n`);
