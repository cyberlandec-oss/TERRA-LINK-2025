#!/usr/bin/env node
// Conector MCP de Terra Link por stdio (A-11 / D-55, fase 1): para Claude Desktop / Claude Code en el equipo de la persona.
// stdout es el canal del protocolo: los mensajes para la persona van a stderr.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ConfigError, leerConfig } from './api-client.js';
import { crearServidor } from './server.js';

try {
  const server = crearServidor(leerConfig());
  await server.connect(new StdioServerTransport());
  process.stderr.write('Terra Link MCP (solo lectura) listo por stdio.\n');
} catch (e) {
  process.stderr.write(`Terra Link MCP no pudo iniciar: ${e instanceof ConfigError ? e.message : 'error inesperado'}\n`);
  process.exit(1);
}
