import { Kysely, sql } from 'kysely';
// El nombre de la migración aparece en /version y en los avisos operativos públicos: no debe parecer un secreto.

// A-11 fase 2 / D-56 (2026-12-19) — aplicaciones conectadas por OAuth 2.1 (conector MCP remoto para Claude.ai y ChatGPT).
// Migración ADITIVA: cuatro tablas nuevas; no toca datos existentes.
//   · oauth_clients: clientes PÚBLICOS registrados dinámicamente (RFC 7591), sin secreto; destinos de retorno exactos.
//   · oauth_authorization_requests: solicitud pendiente de consentimiento → decisión del usuario → código de un solo uso
//     (se guarda solo su huella), ligado a PKCE S256 y a la audiencia (`resource`).
//   · oauth_grants: la autorización que la persona concede a una aplicación (lo que se revoca en «Aplicaciones conectadas»).
//   · oauth_grant_credentials: credenciales emitidas (acceso corto y renovación rotatoria); solo huellas SHA-256.
// Nada se borra: revocar, rotar o consumir es una marca con fecha.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE oauth_clients (
      id uuid PRIMARY KEY,
      client_id text NOT NULL UNIQUE CHECK (client_id ~ '^tlc_[A-Za-z0-9_-]{22}$'),
      client_name text NOT NULL CHECK (char_length(btrim(client_name)) BETWEEN 1 AND 120),
      redirect_uris text[] NOT NULL CHECK (cardinality(redirect_uris) BETWEEN 1 AND 5),
      created_at timestamptz NOT NULL DEFAULT now()
    )`.execute(db);
  await sql`
    CREATE TABLE oauth_grants (
      id uuid PRIMARY KEY,
      client_id uuid NOT NULL REFERENCES oauth_clients(id),
      user_id uuid NOT NULL REFERENCES users(id),
      scope text NOT NULL CHECK (scope IN ('mcp:read')),
      resource text NOT NULL,
      -- token_version de la cuenta al conceder: invalidar las sesiones de la cuenta también corta la aplicación.
      user_token_version integer NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      last_used_at timestamptz NULL,
      revoked_at timestamptz NULL,
      revoked_reason text NULL CHECK (revoked_reason IN ('USER', 'CLIENT', 'REUSE_DETECTED')),
      revoked_by uuid NULL REFERENCES users(id),
      CHECK ((revoked_at IS NULL) = (revoked_reason IS NULL))
    )`.execute(db);
  await sql`CREATE INDEX oauth_grants_user_idx ON oauth_grants (user_id, created_at DESC)`.execute(db);
  await sql`
    CREATE TABLE oauth_authorization_requests (
      id uuid PRIMARY KEY,
      client_id uuid NOT NULL REFERENCES oauth_clients(id),
      redirect_uri text NOT NULL,
      state text NULL CHECK (state IS NULL OR char_length(state) <= 500),
      code_challenge text NOT NULL CHECK (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
      scope text NOT NULL CHECK (scope IN ('mcp:read')),
      resource text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      decision text NULL CHECK (decision IN ('APPROVED', 'DENIED')),
      decided_at timestamptz NULL,
      decided_by uuid NULL REFERENCES users(id),
      code_hash text NULL UNIQUE CHECK (code_hash IS NULL OR code_hash ~ '^[0-9a-f]{64}$'),
      code_expires_at timestamptz NULL,
      code_used_at timestamptz NULL,
      grant_id uuid NULL REFERENCES oauth_grants(id),
      CHECK ((decision IS NULL) = (decided_at IS NULL) AND (decision IS NULL) = (decided_by IS NULL)),
      CHECK ((code_hash IS NULL) = (code_expires_at IS NULL))
    )`.execute(db);
  await sql`
    CREATE TABLE oauth_grant_credentials (
      id uuid PRIMARY KEY,
      grant_id uuid NOT NULL REFERENCES oauth_grants(id),
      kind text NOT NULL CHECK (kind IN ('ACCESS', 'REFRESH')),
      secret_hash text NOT NULL UNIQUE CHECK (secret_hash ~ '^[0-9a-f]{64}$'),
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      -- Solo renovación: fecha en que se usó (rota). Usarla otra vez es reutilización → se revoca toda la autorización.
      rotated_at timestamptz NULL,
      revoked_at timestamptz NULL,
      CHECK (expires_at > created_at),
      CHECK (kind = 'REFRESH' OR rotated_at IS NULL)
    )`.execute(db);
  await sql`CREATE INDEX oauth_grant_credentials_grant_idx ON oauth_grant_credentials (grant_id)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS oauth_grant_credentials`.execute(db);
  await sql`DROP TABLE IF EXISTS oauth_authorization_requests`.execute(db);
  await sql`DROP TABLE IF EXISTS oauth_grants`.execute(db);
  await sql`DROP TABLE IF EXISTS oauth_clients`.execute(db);
}
