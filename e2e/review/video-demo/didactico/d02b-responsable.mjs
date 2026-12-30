// Capítulo 2 (reposición del paso «responsable»): la sección con Rosa Cedeño ya asignada a Gloria Bailón (DEMO-RV-012).
// No cambia nada: el botón solo se resalta (la asignación ya se guardó y está en la auditoría).
import { toma, entrarOrg, cerrar, WEB } from './comun-d.mjs';
const t = await toma('d02b-responsable', 'supervisor.cooperativa'); const { p } = t;
const org = await entrarOrg(t, /Río Verde/);
await p.goto(`${WEB}/organizaciones/${org}/productores?q=DEMO-RV-012`); await t.w(1500);
await p.getByRole('link', { name: /DEMO-RV-012/ }).first().click(); await p.getByLabel('Técnico o responsable asignado').waitFor({ timeout: 30000 }); await t.w(1200);
const resp = p.getByLabel('Técnico o responsable asignado');
await t.paso('c2-responsable', async () => {
  await t.explicar(resp, { titulo: 'Técnico o responsable asignado', filas: [['Qué va', 'La técnica que atiende a esta productora'], ['Elegimos', 'Rosa Cedeño'], ['Efecto', 'Rosa verá a Gloria en su lista de trabajo'], ['Queda', 'En la auditoría: fecha y persona']] }, { zoom: 1.35 });
  await t.w(4000);
  await t.explicar(p.getByRole('button', { name: 'Guardar responsable' }), null, { zoom: 1.4 }); await t.w(4000);
  await t.normal();
  await t.explicar(p.getByLabel(/Motivo de la baja|Motivo \(queda en el historial\)/), { titulo: 'Esto es de otra sección', filas: [['Dar de baja', 'Retirar a un productor (se conserva su historial)'], ['Aquí', 'No se toca']] }, { zoom: 1.3 });
});
await t.normal(); await t.fin(); await cerrar();
