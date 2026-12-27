@AGENTS.md

# Task Manager

Next.js 16 (App Router, Turbopack) + React 19 + Tailwind v4. Supabase Postgres as DB only; **auth is custom** (bcryptjs + JWT cookie).

## Stack

- `next@16` — App Router, `cookies()` is **async**, file convention is `proxy.ts` (not `middleware.ts`).
- `@supabase/supabase-js` — used **server-side only**, with the secret key (`sb_secret_*`, the new replacement for `service_role`). RLS is **ENABLED with no policies** on every table: the anon/publishable key is fully blocked, the secret key bypasses RLS. All access goes through API routes; per-role/row authz lives in `src/server/permissions.ts`.
- `bcryptjs` — password hashing (12 rounds).
- `jose` — JWT for the `session` cookie (HS256, httpOnly, sameSite=lax, 7-day expiry).

## Quy tắc theo khu (`.claude/rules/`)

File dưới đây TỰ NẠP khi mở file khớp `paths` ở đầu nó. **Lập kế hoạch, trả lời câu hỏi hay
sửa bằng lệnh shell thì nó không tự nạp: đọc file tương ứng trước.** Thêm quy tắc riêng của
một khu thì ghi vào đó, không ghi vào CLAUDE.md (giữ dưới 200 dòng). Chú thích trong mã ghi
"xem CLAUDE.md" có thể đang trỏ tới một trong các file này.

| File                                                  | Nội dung                                                                |
| ----------------------------------------------------- | ----------------------------------------------------------------------- |
| [`cau-truc-react`](.claude/rules/cau-truc-react.md)   | Ranh giới client / server, trần 800 dòng, khuôn chia màn, đặt tên file  |
| [`giao-dien`](.claude/rules/giao-dien.md)             | Ba hệ giao diện, sáu khuôn màn, sáu nguyên tắc, token, shell, khung chờ |
| [`lint`](.claude/rules/lint.md)                       | Hai luật lint còn lại, sáu luật đã gỡ, Tailwind chỉ quét `src/`         |
| [`migration`](.claude/rules/migration.md)             | Đặt tên, RLS, idempotent, sync types                                    |
| [`dang-nhap`](.claude/rules/dang-nhap.md)             | Luồng đăng nhập, tạo admin đầu tiên, giới hạn bảo mật, ví dụ gọi API    |
| [`moi-truong`](.claude/rules/moi-truong.md)           | Biến môi trường, kết nối MCP Supabase                                   |
| [`vercel`](.claude/rules/vercel.md)                   | Trần dung lượng deploy, build không kiểm kiểu `scripts/`                |
| [`nhanh-phong-ban`](.claude/rules/nhanh-phong-ban.md) | Nhánh theo phòng ban (CHƯA BẬT): bảng nhánh, đường đi của một việc      |
| [`skill-ngoai`](.claude/rules/skill-ngoai.md)         | Skill nội bộ và ngoài; chỗ skill ngoài thua luật dự án                  |
| [`san-xuat`](.claude/rules/san-xuat.md)               | Cấu hình công đoạn, lộ trình, giao tổ & hạn, trang Vào việc, menu       |
| [`thong-ke`](.claude/rules/thong-ke.md)               | Ghi sản lượng, phiếu, giao nhận, hồ sơ lệnh, báo cáo; bỏ chốt sổ        |
| [`bom-ai`](.claude/rules/bom-ai.md)                   | Đọc file BOM bằng AI, tạo SP từ BOM                                     |
| [`cat-phoi`](.claude/rules/cat-phoi.md)               | Quy cắt phôi                                                            |
| [`may-moc`](.claude/rules/may-moc.md)                 | Máy móc & bảo trì                                                       |
| [`gop-y`](.claude/rules/gop-y.md)                     | Góp ý hệ thống                                                          |
| [`viec-va-chuong`](.claude/rules/viec-va-chuong.md)   | Giao việc dùng chung, chuông, nhóm VIỆC trên menu                       |
| [`tai-file`](.claude/rules/tai-file.md)               | Tải file tên tiếng Việt                                                 |

## Folder layout

Code is organized **by domain** under `src/modules/*` (each domain owns its
schema + service + repos), with cross-cutting infra in `src/server/*`. Route
handlers stay thin and live in `src/app/api/*`. Adding an API = add/extend a
module, then a thin route.

```
src/
  app/                             Route group theo khu; page/layout + client component
    (workspace)/                   sales finance warehouse technical production kehoach-sx
                                   thongke to hr exec
    (mua-hang)/ (san-xuat)/ (luong)/ (may-moc)/   Khu có vỏ riêng
    (shared)/                      Trang mọi phòng dùng chung (thu-vien, phan-cong-viec…)
    (admin)/ (app)/ (manager)/ (public)/ print/
    api/<route>/route.ts           Thin handlers: validate → service → JSON
  modules/                         Domain modules (server-only): *.schema / *.service / *.repo
    core/                          account approvals assets auth catalogs departments doc-notes
                                   doc-templates exec feedback files notifications rbac
                                   settings users
    dept/                          accounting hr production sales supply technical warehouse
    workflow/                      tasks team
  server/                          Shared infra (no domain logic)
    db.ts                          Supabase admin client (secret key, bypasses RLS)
    http.ts                        HttpError + factories + handle() + parseJson/parseQuery
    permissions.ts                 can() / assertCan() — role-based authorization
  events/                          Event bus: bus, types, register, handlers/
  components/                      kit erp shadcn ui workspace + thành phần theo phòng
  lib/                             Logic thuần, client dùng được
  workspaces/                      Khai báo khu làm việc + menu
  proxy.ts                         Next 16 proxy — gates everything except PUBLIC_PATHS
supabase/migrations/               NNNN_*.sql — RLS bật, không policy
```

### Adding a new domain/API

1. Create `src/modules/{core,dept,workflow}/<domain>/` with `<domain>.schema.ts` (Zod), `<domain>.repo.ts`
   (data access via `db()`), and `<domain>.service.ts` (business logic + authz).
2. Add a thin handler at `src/app/api/<route>/route.ts`:
   `export const POST = handle(async (req) => { … })` — `requireUser()`,
   `parseJson(req, schema)`, call the service, return `NextResponse.json(...)`.

## Conventions

- **Never** import `src/server/db.ts` (or anything under `src/modules/*`) from a Client Component. They use the secret key.
- All mutations live under `src/app/api/<route>/route.ts`. Keep them thin: validate → call the service → return JSON. Business logic and authz belong in the module's service, data access in its repo.
- Wrap handlers in `handle()` from `@/server/http`; throw `BadRequest/Forbidden/NotFound/...` instead of building error responses by hand.
- Always read the session via `getSession()` from `@/modules/core/auth/session` on the server. Inside `proxy.ts` (Edge runtime) use `verifySessionToken(token)` since `cookies()` isn't available there.
- New tables: **enable RLS with no policies** (`alter table ... enable row level security;`) so the anon key is blocked while the secret-key server bypasses. Views: add `with (security_invoker = on)` so they respect RLS. Document the posture in the migration.
- Validate input at the API boundary; trust internal callers.

## Cross-module side effects — Event Bus

- KHÔNG gọi service module khác trực tiếp cho side-effect (notify/audit/KPI). `emit()` một domain event từ `@/events/bus`, khai type ở `src/events/types.ts`, viết handler ở `src/events/handlers/` (đăng ký trong `register.ts`). Handler lỗi được nuốt + log, không làm rollback caller. Mẫu: `tasks.service.ts` → `task.notifications.ts`.

## Testing & quality gates

- **Vitest** (`npm test`). Test file co-located `*.test.ts`. Bắt buộc test cho: logic thuần rủi ro cao (tính tiền/tồn/công nợ), `permissions.can()`, zod schema quan trọng, event bus. UI để verify tay.
- **Test chạy MỘT lần khi mã đã xong, KHÔNG chạy sau từng bước** (chủ dự án 23/12/2026: "chỉ cần test khi code xong và test build khi đẩy code là được" — trước đó họ dừng lượt kiểm kiểu đang chạy giữa chừng vì dài dòng quá trình). Đang làm từng bước: soi màn thật rồi báo cáo, nói một câu là chưa chạy test. Cả phần việc đã xong (trước khi commit): `npm run check` (typecheck + lint + test) một lần, phải sạch. Trước khi đẩy mã lên: chạy thử build (`npm run build`).
- Format: `npm run format` (Prettier + tự sắp class Tailwind). Hook tự chạy prettier+eslint `--fix` trên file vừa sửa.
- **Đừng** commit hay đẩy mã khi typecheck / test / build còn đỏ.
- **Playwright + ảnh chuẩn ĐÃ GỠ 30/09/2026** (cùng đợt gỡ luật lint UI): không còn `ui:shots`,
  `e2e/`, `playwright.config.ts`. Trang `/design-lab/chup/<màn>` cũng đã xoá (07/10/2026, cùng
  sổ). Dữ liệu đóng băng cho test màn (`don-chi-tiet.json` của test phím tắt, `da-ve.json`,
  `nhan-hang.json`) dời sang `src/test/fixtures/`. Kiểm giao diện bằng mắt trên MÀN THẬT
  trong trình duyệt (cần phiên đăng nhập — Claude không tự nhập mật khẩu thật).
- **BẪY `cn`**: tailwind-merge từng coi `text-k-*` là MÀU và xoá cỡ chữ khi đi cùng một lớp màu dạng biến token. Đã khai
  nhóm font-size ở `src/lib/utils.ts` — thêm bậc chữ kit mới thì khai vào đó (test `cn-kit-font.test.ts`).

## Đẩy mã lên GitHub

**Áp dụng ngay, mỗi lần đẩy mã**:

- Trước khi đẩy: `git fetch`, gộp `origin/main` mới nhất; `npm run check` và `npm run build`
  phải sạch (mục Testing).
- Migration: xem số lớn nhất trên `origin/main` ngay trước khi gộp, trùng thì đổi số của
  mình nếu CHƯA áp lên DB; đã áp rồi thì hỏi chủ dự án. Đo 27/12/2026: 0128, 0129, 0233,
  0234, 0235 đã trùng.
- Một commit một phòng: tiền tố ghi phòng, như `feat(kho): …`, `fix(mua-hang): …`.
- KHÔNG đẩy dữ liệu thật: file sao lưu, danh sách nhà cung cấp / nhân viên, giá, mật khẩu kể
  cả dạng băm. Để ở `/backups` (đã gitignore). `git add` đúng tên file, không `git add .`.
- Không đẩy đè (`--force`) lên `main`, `nen-tang` hay `phong/*`.
- **Hook canh hai luật trên** (`scripts/git-hooks/`): git `pre-push` soát mọi commit sắp đẩy, hook
  Claude chặn `--no-verify` và đẩy đè. Cài một lần sau khi clone và mỗi khi sửa luật:
  `node scripts/git-hooks/cai-dat.mjs`. Hook KHÔNG nhận ra giá, tên người / nhà cung cấp viết rời
  — vẫn phải tự soát. Bị chặn thì gỡ dữ liệu khỏi commit, đừng lách.
- Đẩy `main` là lên bản đang chạy thật, nên chỉ làm khi chủ dự án bảo. Nhánh khác không
  build trên Vercel.

## Common tasks

- Dev: `npm run dev`
- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Apply SQL: paste `supabase/migrations/0001_users.sql` then `0002_core_schema.sql` into the SQL editor, or `npx supabase db push` after `supabase link`. (`0002` creates departments/tasks/comments/notifications/activity_log + `v_task_summary`, and enables RLS everywhere.)
- Seed/promote a user: `node scripts/create-user.mjs --email … --password … --role …`

## Gotchas (Next 16)

- `cookies()`, `headers()`, `params`, `searchParams` are async — always `await`.
- File convention is `proxy.ts` with `export function proxy`, not `middleware.ts`.
- Route handlers use Web `Request`/`Response`.
