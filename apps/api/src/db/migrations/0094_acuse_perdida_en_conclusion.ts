import { Kysely, sql } from 'kysely';

// Migración ADITIVA: cuando hay pérdida satelital detectada, la conclusión favorable guarda el acuse escrito de quien concluye y la señal que se le mostró.
// Las conclusiones anteriores quedan con NULL (no se reescriben).
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE risk_conclusions
    ADD COLUMN satellite_loss_acknowledgment text CHECK (satellite_loss_acknowledgment IS NULL OR length(btrim(satellite_loss_acknowledgment)) >= 20),
    ADD COLUMN satellite_loss_signals jsonb`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE risk_conclusions DROP COLUMN satellite_loss_acknowledgment, DROP COLUMN satellite_loss_signals`.execute(db);
}
