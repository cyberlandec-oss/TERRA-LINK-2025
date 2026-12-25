import type { Kysely } from 'kysely';
import { AppError } from '../common/errors';
import type { Database } from '../db/schema';

// D-57 / ADR-0010 — límites de una organización de DEMO. Una demo muestra la plataforma con datos sintéticos;
// no abre salidas hacia terceros ni genera costes de proveedor:
//   · sin destinos de webhook (salida a URL arbitraria),
//   · sin solicitudes a proveedores satelitales ni credenciales de proveedor,
//   · concesiones externas solo hacia cuentas que pertenecen únicamente a organizaciones de demo.
// Las organizaciones reales no se ven afectadas: la consulta solo mira `is_demo`.

export async function isDemoOrg(db: Kysely<Database>, orgId: string): Promise<boolean> {
  const o = await db.selectFrom('organizations').select('is_demo').where('id', '=', orgId).executeTakeFirst();
  return o?.is_demo === true;
}

export async function assertNotDemo(db: Kysely<Database>, orgId: string, what: string): Promise<void> {
  if (await isDemoOrg(db, orgId)) {
    throw new AppError(403, 'DEMO_RESTRICTED', `En la demo no está disponible: ${what}. Escríbanos para activarlo en un piloto.`);
  }
}

/** En una organización de demo, el destinatario de una concesión no puede pertenecer a una organización real. */
export async function assertDemoGrantee(db: Kysely<Database>, orgId: string, granteeId: string): Promise<void> {
  if (!(await isDemoOrg(db, orgId))) return;
  const real = await db.selectFrom('memberships as m').innerJoin('organizations as o', 'o.id', 'm.organization_id').select('m.id')
    .where('m.user_id', '=', granteeId).where('m.status', '=', 'ACTIVE').where('o.is_demo', '=', false).executeTakeFirst();
  const plataforma = await db.selectFrom('users').select('platform_role').where('id', '=', granteeId).executeTakeFirst();
  if (real || plataforma?.platform_role) {
    throw new AppError(422, 'DEMO_RESTRICTED', 'Desde una demo solo se comparte con cuentas de demostración.', [{ field: 'grantee_email', reason: 'DEMO_RESTRICTED' }]);
  }
}
