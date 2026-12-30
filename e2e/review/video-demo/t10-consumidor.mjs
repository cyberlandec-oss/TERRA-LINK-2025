// Consumidor en la percha: abre el QR en su teléfono, sin sesión. Recorre la página y cambia de idioma.
import { toma, cerrar } from './comun.mjs';
import { readFileSync } from 'node:fs';
const url = JSON.parse(readFileSync('validation-results/ejemplo-completo/fase9.json', 'utf8')).pasaporte.public_url;
const t = await toma('t10-consumidor', null, { movil: true }); const { p, w } = t;
await p.goto(url); await w(4500); await t.marca('abre');
for (let i = 0; i < 9; i++) { await p.evaluate(() => window.scrollBy({ top: 420, behavior: 'smooth' })); await w(2600); if (i === 3) await t.marca('cadena'); }
await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await w(2000);
for (const l of ['English', 'Deutsch']) { const b = p.getByRole('button', { name: l }).or(p.getByRole('link', { name: l })).first(); if (await b.count()) { await t.tocar(b); await w(3500); await t.marca(l); await p.evaluate(() => window.scrollBy({ top: 500, behavior: 'smooth' })); await w(3000); await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await w(1500); } }
await t.fin(); await cerrar();
