export const INIT_SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS app_global_settings (
    id TEXT PRIMARY KEY,
    show_author_credit BOOLEAN NOT NULL DEFAULT TRUE,
    master_logo_data_url TEXT,
    opening_sound_preset TEXT NOT NULL DEFAULT 'westminster',
    opening_sound_data_url TEXT,
    opening_sound_name TEXT,
    apps_script_url TEXT NOT NULL DEFAULT '',
    spreadsheet_url TEXT NOT NULL DEFAULT '',
    pro_billing_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    developer_whatsapp_number TEXT NOT NULL DEFAULT '',
    updated_by TEXT NOT NULL DEFAULT 'master_admin',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,

  `CREATE TABLE IF NOT EXISTS school_accounts (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    school_name TEXT NOT NULL,
    normalized_school_name TEXT NOT NULL,
    npsn TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    recovery_proof_hash TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    role TEXT NOT NULL DEFAULT 'school_admin',
    owner_uid TEXT,
    approved_at TIMESTAMPTZ,
    pro_status TEXT NOT NULL DEFAULT 'none',
    pro_activated_at TIMESTAMPTZ,
    pro_expires_at TIMESTAMPTZ,
    pro_requested_at TIMESTAMPTZ,
    pro_payment_method TEXT,
    pro_payment_note TEXT,
    pro_payment_proof_data_url TEXT,
    pro_payment_proof_name TEXT,
    pro_payment_proof_mime TEXT,
    pro_payment_proof_size_bytes INTEGER,
    pro_trial_status TEXT,
    pro_trial_claimed_at TIMESTAMPTZ,
    pro_is_trial BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,

  `CREATE INDEX IF NOT EXISTS idx_school_accounts_updated_at
    ON school_accounts (updated_at DESC);`,

  `CREATE INDEX IF NOT EXISTS idx_school_accounts_npsn
    ON school_accounts (npsn);`,

  `CREATE INDEX IF NOT EXISTS idx_school_accounts_email
    ON school_accounts (LOWER(email));`,

  `CREATE INDEX IF NOT EXISTS idx_school_accounts_norm_name
    ON school_accounts (normalized_school_name);`,

  `CREATE TABLE IF NOT EXISTS school_workspaces (
    school_id TEXT PRIMARY KEY,
    owner_uid TEXT,
    school_name TEXT NOT NULL DEFAULT 'Sekolah',
    school_subtitle TEXT NOT NULL DEFAULT 'Sistem Audio Sekolah Otomatis',
    logo_data_url TEXT,
    active_profile TEXT NOT NULL DEFAULT 'reguler',
    master_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    audio_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    profile_schedules JSONB NOT NULL DEFAULT '{}'::jsonb,
    custom_presets JSONB NOT NULL DEFAULT '[]'::jsonb,
    broadcast_log JSONB NOT NULL DEFAULT '[]'::jsonb,
    appearance_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    sync_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,

  `CREATE INDEX IF NOT EXISTS idx_school_workspaces_updated_at
    ON school_workspaces (updated_at DESC);`,

  `CREATE TABLE IF NOT EXISTS school_activities (
    id TEXT PRIMARY KEY,
    school_id TEXT NOT NULL,
    school_name TEXT NOT NULL,
    username TEXT NOT NULL,
    action_type TEXT NOT NULL,
    description TEXT NOT NULL,
    time_label TEXT NOT NULL,
    event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,

  `CREATE INDEX IF NOT EXISTS idx_school_activities_updated_at
    ON school_activities (updated_at DESC);`,

  `CREATE INDEX IF NOT EXISTS idx_school_activities_school_updated
    ON school_activities (school_id, updated_at DESC);`,

  `CREATE TABLE IF NOT EXISTS support_messages (
    id TEXT PRIMARY KEY,
    school_id TEXT NOT NULL,
    school_name TEXT NOT NULL,
    school_username TEXT NOT NULL,
    sender_role TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'umum',
    text TEXT NOT NULL,
    read_by_master BOOLEAN NOT NULL DEFAULT FALSE,
    read_by_school BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );`,

  `CREATE INDEX IF NOT EXISTS idx_support_messages_updated_at
    ON support_messages (updated_at DESC);`,

  `CREATE INDEX IF NOT EXISTS idx_support_messages_school_updated
    ON support_messages (school_id, updated_at ASC);`,
];
