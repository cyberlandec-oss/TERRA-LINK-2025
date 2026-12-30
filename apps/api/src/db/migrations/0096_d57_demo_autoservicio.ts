import { Kysely, sql } from 'kysely';

// D-57 / ADR-0010 (2026-12-24) — demo de autoservicio de 3 a 5 días provisionada desde el CRM o por el súper
// administrador. Migración ADITIVA: dos columnas con valor por omisión en `organizations` y dos tablas nuevas.
//   · organizations.is_demo / demo_expires_at: marca de organización de demo y su vencimiento. Solo una organización
//     marcada como demo puede tener vencimiento; las organizaciones existentes quedan `is_demo = false`.
//   · demo_trials: una demo por prospecto (referencia del CRM = clave de idempotencia), su perfil, estado y fechas.
//     Los datos de contacto se guardan solo para la invitación y se BORRAN al cerrar la demo (`PURGED`).
//   · demo_trial_notifications: eventos de uso AGREGADOS hacia el CRM (sin datos personales ni operativos), con
//     reintentos. Nada se borra: enviar o fallar es una marca con fecha.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`ALTER TABLE organizations ADD COLUMN is_demo boolean NOT NULL DEFAULT false`.execute(db);
  await sql`ALTER TABLE organizations ADD COLUMN demo_expires_at timestamptz NULL`.execute(db);
  await sql`ALTER TABLE organizations ADD CONSTRAINT organizations_demo_expiry CHECK (is_demo OR demo_expires_at IS NULL)`.execute(db);

  await sql`
    CREATE TABLE demo_trials (
      id uuid PRIMARY KEY,
      trial_ref text NOT NULL UNIQUE CHECK (trial_ref ~ '^[A-Za-z0-9_-]{6,80}$'),
      source text NOT NULL CHECK (source IN ('CRM', 'MANUAL')),
      profile text NOT NULL CHECK (profile IN ('EXPORTER', 'COOP', 'BUYER')),
      organization_id uuid NOT NULL UNIQUE REFERENCES organizations(id),
      supplier_organization_id uuid NULL UNIQUE REFERENCES organizations(id),
      company text NOT NULL CHECK (char_length(btrim(company)) BETWEEN 1 AND 160),
      contact_email text NULL CHECK (contact_email IS NULL OR contact_email = lower(contact_email)),
      contact_first_name text NULL,
      contact_last_name text NULL,
      focus_blocks text[] NOT NULL DEFAULT '{}',
      duration_days integer NOT NULL CHECK (duration_days BETWEEN 1 AND 14),
      status text NOT NULL CHECK (status IN ('ACTIVE', 'SUSPENDED', 'EXPIRED', 'PURGED')),
      sample_data_status text NOT NULL DEFAULT 'PENDING' CHECK (sample_data_status IN ('PENDING', 'LOADED', 'FAILED')),
      sample_data_error text NULL,
      sample_data_attempts integer NOT NULL DEFAULT 0,
      grant_status text NOT NULL DEFAULT 'NOT_APPLICABLE' CHECK (grant_status IN ('NOT_APPLICABLE', 'WAITING_USER', 'GRANTED')),
      invitation_id uuid NULL REFERENCES invitations(id),
      prospect_user_id uuid NULL REFERENCES users(id),
      expires_at timestamptz NOT NULL,
      extensions integer NOT NULL DEFAULT 0 CHECK (extensions >= 0),
      first_login_at timestamptz NULL,
      last_active_day date NULL,
      active_days integer NOT NULL DEFAULT 0,
      milestones text[] NOT NULL DEFAULT '{}',
      expired_at timestamptz NULL,
      purged_at timestamptz NULL,
      created_by uuid NOT NULL REFERENCES users(id),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CHECK (status <> 'PURGED' OR (contact_email IS NULL AND contact_first_name IS NULL AND contact_last_name IS NULL)),
      CHECK ((profile = 'BUYER') = (supplier_organization_id IS NOT NULL))
    )`.execute(db);
  await sql`CREATE INDEX demo_trials_status_idx ON demo_trials (status, expires_at)`.execute(db);
  await sql`CREATE INDEX demo_trials_created_idx ON demo_trials (created_at DESC)`.execute(db);
  // Una sola demo VIVA por correo: la regla de 90 días por dominio o cuenta la aplica el CRM, que conoce la cuenta.
  await sql`CREATE UNIQUE INDEX demo_trials_one_live_per_email ON demo_trials (contact_email) WHERE status IN ('ACTIVE', 'SUSPENDED')`.execute(db);

  await sql`
    CREATE TABLE demo_trial_notifications (
      id uuid PRIMARY KEY,
      trial_id uuid NOT NULL REFERENCES demo_trials(id),
      event text NOT NULL CHECK (event IN ('TRIAL_GRANTED', 'TRIAL_STARTED', 'TRIAL_ACTIVE_DAY', 'TRIAL_MILESTONE', 'TRIAL_EXTENDED', 'TRIAL_EXPIRED', 'TRIAL_SUSPENDED', 'TRIAL_REACTIVATED', 'TRIAL_PURGED')),
      milestone text NULL CHECK (milestone IS NULL OR milestone IN ('PLOT', 'DOCUMENT', 'LOT', 'DD_CASE', 'AI_CONNECTED', 'IMPORT')),
      occurred_at timestamptz NOT NULL DEFAULT now(),
      status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'FAILED', 'SKIPPED')),
      attempts integer NOT NULL DEFAULT 0,
      next_attempt_at timestamptz NOT NULL DEFAULT now(),
      last_error text NULL,
      sent_at timestamptz NULL
    )`.execute(db);
  await sql`CREATE INDEX demo_trial_notifications_pending_idx ON demo_trial_notifications (next_attempt_at) WHERE status = 'PENDING'`.execute(db);
  // Un día activo e hito se notifican UNA vez por demo.
  await sql`CREATE UNIQUE INDEX demo_trial_notifications_once ON demo_trial_notifications (trial_id, event, coalesce(milestone, ''))
    WHERE event IN ('TRIAL_GRANTED', 'TRIAL_STARTED', 'TRIAL_MILESTONE', 'TRIAL_PURGED')`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE demo_trial_notifications`.execute(db);
  await sql`DROP TABLE demo_trials`.execute(db);
  await sql`ALTER TABLE organizations DROP CONSTRAINT organizations_demo_expiry`.execute(db);
  await sql`ALTER TABLE organizations DROP COLUMN demo_expires_at`.execute(db);
  await sql`ALTER TABLE organizations DROP COLUMN is_demo`.execute(db);
}
