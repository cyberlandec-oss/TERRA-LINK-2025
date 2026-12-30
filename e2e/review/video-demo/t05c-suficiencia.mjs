// Corrección honesta: el proveedor devolvió «more_info_needed»; se registra una evaluación NUEVA «Insuficiente» (la anterior se conserva).
import { toma, entrarOrg, cerrar, WEB } from './comun.mjs';
const t = await toma('t05c-suficiencia', 'eudr.cooperativa'); const { p, w } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/parcelas/${process.env.PL}`); await w(3000);
await t.ver(p.getByRole('heading', { name: 'Análisis satelital' }), 3000); await t.marca('lectura');
await t.ver(p.getByText(/more_info_needed/).first(), 4000);
const ins = p.getByRole('radio', { name: 'Insuficiente', exact: true }).first(); await t.ver(ins, 2500); await t.marca('corregir');
await ins.check(); await w(800);
await t.escribir(p.getByLabel('Motivo de la decisión').first(), 'Corrección: Whisp devolvió «more_info_needed» para este polígono; el proveedor no tiene información suficiente. No se puede concluir ausencia de deforestación: se requiere evidencia adicional (verificación de campo o imágenes históricas).');
await t.tocar(p.getByRole('button', { name: /^Registrar (una )?evaluación/ }).first()); await w(3500);
await t.ver(p.getByText(/Corrección: Whisp devolvió/).first(), 5000); await t.marca('corregido'); await t.desliza(300); await w(3000);
await t.fin(); await cerrar();
