import { Kysely, sql } from 'kysely';

// D-19 (parte «verificación del correo»), decisión del propietario 2026-12-16: el titular de la cuenta confirma el correo con un enlace de un solo uso.
// Aditiva: las cuentas existentes siguen entrando igual (la verificación no bloquea el acceso) y conservan `email_verified_at` como estaba.
// Solo se guarda el SHA-256 del token. `email_verified_method` distingue una verificación por correo real (`MAIL_LINK`) de la local sin buzón (`LOCAL_LINK`),
// que NO prueba el control del buzón.

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE users ADD COLUMN email_verified_method text
    CHECK (email_verified_method IS NULL OR email_verified_method IN ('LOCAL_LINK', 'MAIL_LINK'))`.execute(db);
  await sql`
    CREATE TABLE email_verifications (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id       uuid NOT NULL REFERENCES users(id),
      token_hash    text NOT NULL UNIQUE,
      delivery      text NOT NULL CHECK (delivery IN ('LOCAL_DISPLAY', 'MAIL')),
      requested_at  timestamptz NOT NULL DEFAULT now(),
      expires_at    timestamptz NOT NULL,
      consumed_at   timestamptz,
      CHECK (expires_at > requested_at)
    )`.execute(db);
  await sql`CREATE INDEX email_verifications_user_idx ON email_verifications (user_id, requested_at DESC)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE email_verifications`.execute(db);
  await sql`ALTER TABLE users DROP COLUMN email_verified_method`.execute(db);
}
