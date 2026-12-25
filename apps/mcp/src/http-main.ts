#!/usr/bin/env node
// Conector MCP remoto de Terra Link por HTTP (A-11 fase 2 / D-56). Ver README: va detrás de un proxy con HTTPS.
import { ConfigError } from './api-client.js';
import { crearServidorHttp, leerConfigHttp } from './http.js';

try {
  const cfg = leerConfigHttp();
  const server = crearServidorHttp(cfg);
  server.listen(cfg.port, cfg.host, () => {
    process.stderr.write(`Terra Link MCP remoto (solo lectura) en http://${cfg.host}:${cfg.port} — recurso público ${cfg.resourceUrl}\n`);
  });
  const parar = () => server.close(() => process.exit(0));
  process.on('SIGTERM', parar);
  process.on('SIGINT', parar);
} catch (e) {
  process.stderr.write(`Terra Link MCP remoto no pudo iniciar: ${e instanceof ConfigError ? e.message : 'error inesperado'}\n`);
  process.exit(1);
}
