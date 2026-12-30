import { Kysely, sql } from 'kysely';
// El nombre de la migración aparece en /version y en los avisos operativos públicos: no debe parecer un secreto
// (las pruebas de RNF-10/RNF-13 prohíben palabras como «token» en esas respuestas).

// A-11 / D-55 (2026-12-19) — tokens personales de acceso para el conector MCP de asistentes de IA (fase 1).
// Migración ADITIVA: una tabla nueva; no toca datos existentes.
//   · El secreto (`tlp_…`) se muestra UNA vez al crearlo y NO se guarda: solo su huella SHA-256 (secreto de 256 bits
//     aleatorios; no necesita un derivador lento). `token_prefix` es solo para reconocerlo en pantalla.
//   · Alcance cerrado (`mcp:read`), vencimiento OBLIGATORIO y revocación con autor y fecha. No se borran filas:
//     revocar es una marca, así la bitácora conserva qué token existió.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE personal_access_tokens (
      id uuid PRIMARY KEY,
      user_id uuid NOT NULL REFERENCES users(id),
      name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
      token_prefix text NOT NULL CHECK (char_length(token_prefix) BETWEEN 8 AND 16),
      token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
      scope text NOT NULL CHECK (scope IN ('mcp:read')),
      -- token_version de la cuenta al crearlo: invalidar todas las sesiones de la cuenta también corta sus tokens.
      user_token_version integer NOT NULL,
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      last_used_at timestamptz NULL,
      revoked_at timestamptz NULL,
      revoked_by uuid NULL REFERENCES users(id),
      CHECK (expires_at > created_at),
      CHECK ((revoked_at IS NULL) = (revoked_by IS NULL))
    )`.execute(db);
  await sql`CREATE INDEX personal_access_tokens_user_idx ON personal_access_tokens (user_id, created_at DESC)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS personal_access_tokens`.execute(db);
}
