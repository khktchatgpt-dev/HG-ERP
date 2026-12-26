---
paths:
  - '.env.local.example'
  - '.mcp.json'
  - 'src/server/db.ts'
---

## Environment

Copy `.env.local.example` → `.env.local`. Required:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (unused right now but kept for future client-side queries)
- `SUPABASE_SECRET_KEY` — server-only, bypasses RLS (new format: `sb_secret_*`)
- `SESSION_SECRET` — ≥32 chars. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

Optional (bật tính năng đọc file BOM bằng AI): `ANTHROPIC_API_KEY` **hoặc**
`GEMINI_API_KEY`, cộng `BOM_AI_PROVIDER` / `BOM_AI_MODEL` để chọn bên và tầng
model. Thiếu cả hai key thì route trả lỗi cấu hình, phần còn lại của app không
ảnh hưởng.

## MCP (Supabase) — HTTP transport

Copy the exact command from Supabase dashboard → **Connect → MCP → Claude Code**:

```
claude mcp add --scope project --transport http supabase "https://mcp.supabase.com/mcp?project_ref=<ref>&features=..."
claude /mcp        # then Authenticate (browser OAuth)
```

Project ref: `pcbfvrapknzykhtntuwg`.
