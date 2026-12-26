---
paths:
  - 'supabase/**'
  - 'src/lib/database.types.ts'
---

## Migration conventions (`supabase/migrations/`)

- **Filename**: `NNNN_short_snake_case.sql` — 4-digit zero-padded, monotonic. Never reuse a number; never rewrite an applied migration.
- **First lines must be a comment block** stating: what the migration does, RLS posture (`enable row level security` with no policies = blocked-anon/bypass-secret), and any caveat. See `0001_users.sql` for the canonical header.
- **Per-domain tables get a prefix** so they don't collide: `sales_*`, `hr_*`, `accounting_*`, `technical_*`. Core tables (`users`, `departments`, `tasks`, ...) have no prefix.
- **Always idempotent**: `create table if not exists`, `create index if not exists`, `drop trigger if exists ... ; create trigger ...`. So a partially-applied migration is safe to re-run.
- **RLS**: every new table ends with `alter table ... enable row level security;` (no policies). Every view adds `with (security_invoker = on)` so it inherits the caller's RLS posture. Document the choice in the header.
- **Timestamps**: use `timestamptz not null default now()` for `created_at`/`updated_at`. Wire `updated_at` via `public.set_updated_at()` trigger (defined in `0002_core_schema.sql`).
- **Identifiers**: `uuid primary key default gen_random_uuid()`. FKs use explicit `on delete` policy — never leave it implicit.
- **After applying** (`supabase db push` or SQL editor): ask Claude to **"sync types"** to regen `src/lib/database.types.ts`. See `.claude/skills/sync-types/`.
