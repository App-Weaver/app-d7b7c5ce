import { getSql } from "@/lib/db";

let schemaInitialized = false;

/**
 * Idempotently creates app-owned QuillCraft tables in Neon Postgres.
 * Never modifies the managed neon_auth schema.
 */
export async function ensureQuillSchema(): Promise<boolean> {
  const sql = getSql();
  if (!sql) return false;
  if (schemaInitialized) return true;

  await sql`
    CREATE TABLE IF NOT EXISTS quill_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS quill_card_progress (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES quill_users(id) ON DELETE CASCADE,
      card_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_progress',
      placed_pieces_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      best_accuracy INTEGER NOT NULL DEFAULT 0,
      best_stars INTEGER NOT NULL DEFAULT 0,
      best_time_ms INTEGER NOT NULL DEFAULT 0,
      cardstock TEXT NOT NULL DEFAULT 'cream_cotton',
      finish TEXT NOT NULL DEFAULT 'matte',
      completed_at TIMESTAMPTZ,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, card_id)
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS quill_daily_challenges (
      challenge_date TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      card_definition_json JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS quill_daily_completions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES quill_users(id) ON DELETE CASCADE,
      challenge_date TEXT NOT NULL,
      accuracy_score INTEGER NOT NULL DEFAULT 0,
      stars INTEGER NOT NULL DEFAULT 1,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      discarded_count INTEGER NOT NULL DEFAULT 0,
      is_archive_play BOOLEAN NOT NULL DEFAULT FALSE,
      completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, challenge_date)
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS quill_user_stats (
      user_id TEXT PRIMARY KEY REFERENCES quill_users(id) ON DELETE CASCADE,
      current_streak INTEGER NOT NULL DEFAULT 0,
      longest_streak INTEGER NOT NULL DEFAULT 0,
      last_daily_date TEXT,
      total_dailies_completed INTEGER NOT NULL DEFAULT 0,
      total_cards_completed INTEGER NOT NULL DEFAULT 0,
      unlocked_cosmetics_json JSONB NOT NULL DEFAULT '{"cardstocks":["cream_cotton"],"finishes":["matte"]}'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  schemaInitialized = true;
  return true;
}

export async function upsertQuillUser(user: { id: string; email: string; name: string }) {
  const sql = getSql();
  if (!sql) return;
  await ensureQuillSchema();
  await sql`
    INSERT INTO quill_users (id, email, display_name)
    VALUES (${user.id}, ${user.email}, ${user.name || ""})
    ON CONFLICT (id) DO UPDATE SET
      email = EXCLUDED.email,
      display_name = CASE WHEN EXCLUDED.display_name <> '' THEN EXCLUDED.display_name ELSE quill_users.display_name END
  `;
  await sql`
    INSERT INTO quill_user_stats (user_id)
    VALUES (${user.id})
    ON CONFLICT (user_id) DO NOTHING
  `;
}
