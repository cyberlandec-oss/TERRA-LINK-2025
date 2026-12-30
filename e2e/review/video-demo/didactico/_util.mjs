// Utilidades de las tomas didácticas: explicar si el elemento existe (las pantallas cambian según los datos).
export const siHay = async (t, loc, tarjeta, opc) => { if (await loc.count()) { await t.explicar(loc.first(), tarjeta, opc); return true; } return false; };
export const recorrer = async (t, veces, px = 550, ms = 3200) => { for (let i = 0; i < veces; i++) { await t.desliza(px, 22); await t.w(ms); } };
