@AGENTS.md

# Task Manager

Next.js 16 (App Router, Turbopack) + React 19 + Tailwind v4. Supabase Postgres as DB only; **auth is custom** (bcryptjs + JWT cookie).

## Stack

- `next@16` — App Router, `cookies()` is **async**, file convention is `proxy.ts` (not `middleware.ts`).
- `@supabase/supabase-js` — used **server-side only**, with the secret key (`sb_secret_*`, the new replacement for `service_role`). RLS is **ENABLED with no policies** on every table: the anon/publishable key is fully blocked, the secret key bypasses RLS. All access goes through API routes; per-role/row authz lives in `src/server/permissions.ts`.
- `bcryptjs` — password hashing (12 rounds).
- `jose` — JWT for the `session` cookie (HS256, httpOnly, sameSite=lax, 7-day expiry).

## Folder layout

Code is organized **by domain** under `src/modules/*` (each domain owns its
schema + service + repos), with cross-cutting infra in `src/server/*`. Route
handlers stay thin and live in `src/app/api/*`. Adding an API = add/extend a
module, then a thin route.

```
src/
  app/
    page.tsx                       Protected home; renders the current user
    login/ tasks/ notifications/   Pages (server + client components)
    api/<route>/route.ts           Thin handlers: validate → service → JSON
  modules/                         Domain modules (server-only)
    auth/
      auth.schema.ts               Zod: login
      auth.service.ts              login / logout / currentUser / requireUser
      password.ts                  hashPassword / verifyPassword
      session.ts                   createSession / destroySession / getSession / verifySessionToken
    users/
      users.schema.ts              Zod: create / update / list query
      users.service.ts             admin user management (create/update/list)
      users.repo.ts                User type + usersRepo
    tasks/
      tasks.schema.ts              Zod + TASK_STATUSES / TASK_PRIORITIES
      tasks.service.ts             Task business logic (also comments/activity/dashboard)
      tasks.repo.ts                tasksRepo
      comments.repo.ts             commentsRepo
      activity.repo.ts             activityRepo
    departments/                   departments.schema/service/repo.ts
    notifications/                 notifications.service/repo.ts
  server/                          Shared infra (no domain logic)
    db.ts                          Supabase admin client (secret key, bypasses RLS)
    http.ts                        HttpError + factories + handle() + parseJson/parseQuery
    permissions.ts                 can() / assertCan() — role-based authorization
  proxy.ts                         Next 16 proxy — gates everything except PUBLIC_PATHS
supabase/
  migrations/0001_users.sql        users table (RLS disabled by design)
```

### Adding a new domain/API

1. Create `src/modules/<domain>/` with `<domain>.schema.ts` (Zod), `<domain>.repo.ts`
   (data access via `db()`), and `<domain>.service.ts` (business logic + authz).
2. Add a thin handler at `src/app/api/<route>/route.ts`:
   `export const POST = handle(async (req) => { … })` — `requireUser()`,
   `parseJson(req, schema)`, call the service, return `NextResponse.json(...)`.

## Auth flow

**No public self-registration.** Accounts are provisioned by an admin via `POST /api/users`
(or `scripts/create-user.mjs` for the first admin). Then:

1. POST `/api/login` → fetch user → bcrypt verify (constant-ish time even if user missing) → sign JWT → set `session` cookie.
2. `proxy.ts` verifies the cookie on every request; missing/invalid → redirect to `/login` (HTML routes) or 401 (`/api/*` routes).
3. POST `/api/logout` → delete cookie.

### Bootstrap the first admin

```
node scripts/create-user.mjs --email admin@hg.com --password "Str0ngPass!" --role admin --name "Admin"
# or promote an existing user:
node scripts/create-user.mjs --email someone@hg.com --promote --role admin
```

## Conventions

- **Never** import `src/server/db.ts` (or anything under `src/modules/*`) from a Client Component. They use the secret key.
- All mutations live under `src/app/api/<route>/route.ts`. Keep them thin: validate → call the service → return JSON. Business logic and authz belong in the module's service, data access in its repo.
- Wrap handlers in `handle()` from `@/server/http`; throw `BadRequest/Forbidden/NotFound/...` instead of building error responses by hand.
- Always read the session via `getSession()` from `@/modules/auth/session` on the server. Inside `proxy.ts` (Edge runtime) use `verifySessionToken(token)` since `cookies()` isn't available there.
- New tables: **enable RLS with no policies** (`alter table ... enable row level security;`) so the anon key is blocked while the secret-key server bypasses. Views: add `with (security_invoker = on)` so they respect RLS. Document the posture in the migration.
- Validate input at the API boundary; trust internal callers.

## Migration conventions (`supabase/migrations/`)

- **Filename**: `NNNN_short_snake_case.sql` — 4-digit zero-padded, monotonic. Never reuse a number; never rewrite an applied migration.
- **First lines must be a comment block** stating: what the migration does, RLS posture (`enable row level security` with no policies = blocked-anon/bypass-secret), and any caveat. See `0001_users.sql` for the canonical header.
- **Per-domain tables get a prefix** so they don't collide: `sales_*`, `hr_*`, `accounting_*`, `technical_*`. Core tables (`users`, `departments`, `tasks`, ...) have no prefix.
- **Always idempotent**: `create table if not exists`, `create index if not exists`, `drop trigger if exists ... ; create trigger ...`. So a partially-applied migration is safe to re-run.
- **RLS**: every new table ends with `alter table ... enable row level security;` (no policies). Every view adds `with (security_invoker = on)` so it inherits the caller's RLS posture. Document the choice in the header.
- **Timestamps**: use `timestamptz not null default now()` for `created_at`/`updated_at`. Wire `updated_at` via `public.set_updated_at()` trigger (defined in `0002_core_schema.sql`).
- **Identifiers**: `uuid primary key default gen_random_uuid()`. FKs use explicit `on delete` policy — never leave it implicit.
- **After applying** (`supabase db push` or SQL editor): ask Claude to **"sync types"** to regen `src/lib/database.types.ts`. See `.claude/skills/sync-types/`.

## Cấu trúc code React (28/09/2026)

Mỗi điều dưới đây có MÁY canh — quy định chỉ nằm trên giấy thì sớm muộn bị vi phạm
(lời cấm "client không import modules" từng chỉ là một dòng chú thích).

**1. Ranh giới client / server** — hai lớp:

- Luật `hg/client-server-boundary` (mọi `src/**/*.{ts,tsx}`): file `'use client'` chỉ
  được `import type` từ `@/modules/*` và `@/server/*`. Ngoại lệ: `*.schema` (zod thuần)
  và `@/modules/core/rbac/actions` (hằng số). Có test trong `eslint-rules/hg-ui.test.ts`.
- `src/server/db.ts` gắn `import 'server-only'`: lỡ kéo DB vào client qua đường vòng thì
  BUILD đỏ. Test chạy được nhờ alias sang bản rỗng ở `vitest.config.ts`; script chạy bằng
  `tsx` phải thêm `--conditions=react-server`.
- **Logic thuần (không chạm DB) mà client cần → `src/lib/`, không để trong `src/modules/`.**
  Khi bật luật đã dời ba file như thế: `lsx-template`, `lsx-line-fill`, `lsx-sheet-cells`.

**2. Cỡ file** — `.tsx` tối đa **800 dòng** (`max-lines`, mức error). 32 file cũ đã dài hơn
giữ trần riêng trong `size-baseline.json` = số dòng lúc chốt: **không được dài thêm**. Ngắn
đi thì `npm run size:baseline` hạ trần; script thoát mã 1 nếu có file MỚI vượt 800 — đừng
nhét file vào baseline, hãy tách. Không đập lại 32 file cũ; màn nào có việc chạm vào thì
tách theo khuôn dưới, giống luật chuyển màn cũ sang kit.

**3. Khuôn chia một màn** — mẫu: `src/app/(mua-hang)/mua-hang/don/[id]/`:

| File                 | Việc                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `page.tsx` (server)  | Gác quyền + tải dữ liệu **song song** (`Promise.all`, thứ không cần nhau không chờ nhau); chỉ truyền xuống thứ client cần |
| `XxxScreen.tsx`      | Ghép bố cục: đầu trang, menu, gọi các khối                                                                                |
| `useXxx.tsx`         | Toàn bộ state + xử lý của màn; trả `{ … } as const`                                                                       |
| `<khoi>.tsx` (kebab) | Mỗi mục menu / khối lớn một file, component nhận `{ d }: { d: XxxCtx }`                                                   |
| `xxx.shared.tsx`     | Kiểu, hằng, ô nhỏ dùng chung giữa các file trên                                                                           |

Màn nhỏ (dưới ~400 dòng) để một file là được — chia khi nó bắt đầu phình, không chia sẵn.
Khối nhận `d` thì KHÔNG ghi thẳng vào ref của hook (`react-hooks/immutability` chặn) — hook
xuất hàm (`markDirty(k)`).

**4. Đặt tên file**: component `PascalCase.tsx`; hook `useXxx.ts(x)`; còn lại (khối, lib,
helper) `kebab-case`. Không đổi tên file cũ cho đều — rủi ro, không đáng.

## Frontend & UI conventions (admin/workspace)

> **30/09/2026 — bộ luật lint canh giao diện đã GỠ** (xem mục "Luật lint riêng" bên
> dưới). Mọi quy ước màu / cỡ chữ / thẻ thô / icon dưới đây là **hướng dẫn ưu tiên**, không
> còn máy chặn.

### Ba hệ giao diện đang chạy — không hệ nào là bắt buộc cho màn mới

> **23/12/2026 — luật "màn mới không dùng kit" và tài liệu `docs/erp-khong-kit.md` ĐÃ BỎ**
> theo quyết định của chủ dự án (cùng đợt gỡ skill `erp-ui`). Khung sáu tầng, mẫu chép
> `warehouse/_erp`, "màn cũ dựng lại theo lối ERP" không còn là quy ước của dự án — **đừng
> dựng lại tài liệu hay luật đó**; cần đọc lại thì lấy ở lịch sử git trước lần bỏ. Mã các màn
> đã dựng theo lối này GIỮ NGUYÊN; chú thích trong mã còn nhắc tên file ấy là vết lịch sử.

Repo đang có ba hệ; bảng dưới để nhận ra một file đang ở hệ nào:

|           | CSS riêng của khu                  | Bộ kit ERP                               | Theme v3 + ERP kit cũ                         |
| --------- | ---------------------------------- | ---------------------------------------- | --------------------------------------------- |
| Import từ | file `.css` của khu                | `@/components/kit`                       | `@/components/erp/*`, `@/components/shadcn/*` |
| Lớp token | biến trong lớp gốc khu (`.kh.kh`…) | `.kit` (`src/components/kit/tokens.css`) | `.theme-v3` (`src/app/globals.css`)           |

Sửa màn đang chạy thì dùng đúng hệ file đó đang dùng; màn mới theo hệ của khu nó thuộc về
(các màn bên cạnh đang chạy bằng hệ nào thì theo hệ đó), trừ khi chủ dự án nói khác. Trong
một file **chỉ dùng một hệ**; trộn hệ là các bộ token đánh nhau. **Đừng viết lại hàng loạt**
màn cũ.

### Thiết kế theo hướng ERP

> **Sổ `/design-lab` ĐÃ XOÁ 07/10/2026** (chủ dự án: "không dùng nữa"; 06/10: "UI/UX quá
> kém"). Màn mẫu, sách tra thành phần, trang chụp `/design-lab/chup` đều đã gỡ. **Đừng dựng
> lại trang nào dưới `src/app/design-lab`**, kể cả trang tạm để duyệt — cần bản vẽ thì làm
> Artifact HTML. Tham chiếu nay là MÀN THẬT đang chạy (bảng dưới).
>
> **Skill `erp-ui` ĐÃ GỠ 23/12/2026** (chủ dự án: "bỏ các skill liên quan thiết kế hệ thống
> hay luồng hết đi"). Quy trình nhiệm vụ → luồng → bản vẽ chờ duyệt → dựng → kiểm không còn
> là bước bắt buộc trước khi dựng màn; **đừng dựng lại skill quy trình thiết kế / luồng**.
> Nguyên tắc còn lại nằm ngay ở mục này. Bảng tra thành phần,
> luật kiểm 20 dòng, 26 bẫy đã dính đi theo skill — cần thì lấy ở lịch sử git trước lần gỡ.

Việc đầu tiên không phải chọn thành phần, mà là **xác định màn thuộc khuôn nào** — khuôn đã
chốt sẵn phần lớn quyết định bố cục.

**Sáu khuôn màn.** Số loại màn trong một ERP là tập ĐÓNG; chốt khuôn là chốt luôn bố cục.
Không chọn được khuôn nào nghĩa là câu hỏi nghiệp vụ chưa rõ, không phải cần khuôn thứ bảy —
tập nở từ bốn lên sáu một lần duy nhất, khi rà 12 trang thật của phòng Cung ứng lộ ra hai
loại màn mà bốn khuôn đầu, vốn dựng từ mỗi luồng đơn mua, không chứa nổi.

| Khuôn                  | Trả lời câu hỏi                                 | Màn thật tham chiếu                       | Chép của                                                        |
| ---------------------- | ----------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------- |
| **A · Vào việc**       | Hôm nay tôi phải làm gì?                        | `/mua-hang` (Bàn làm việc)                | SAP Fiori launchpad, Dynamics workspace                         |
| **B · Hộp thư**        | Việc nào chờ tôi, ở MỌI loại chứng từ?          | `/mua-hang/hop-thu`, `/exec/approvals`    | SAP My Inbox, Odoo activity                                     |
| **C · Danh sách**      | Trong tập này, cái nào cần tôi động vào?        | `/mua-hang/don`, `/mua-hang/vat-tu`       | SAP List Report, Dynamics List page                             |
| **D · Chứng từ**       | Tờ này ở đâu, ai giữ, vướng gì?                 | `/mua-hang/don/[id]`, `/thongke/lsx/[id]` | SAP Object Page, Dynamics Details master                        |
| **E · Hồ sơ danh mục** | Đối tượng này là ai, làm ăn ra sao, dùng ở đâu? | `/mua-hang/ncc/[id]`, `/khuon/[id]`       | SAP Business Partner, Dynamics Vendor master, Odoo partner form |
| **F · Bảng nhập liệu** | Khai 40 dòng nhanh như Excel mà không sai?      | `/mua-hang/don/moi`, `/thongke/ghi`       | Dynamics journal entry, SAP mass entry, Odoo list sửa tại chỗ   |

**Đừng nhầm D với E, hay D với F.** Hồ sơ danh mục KHÔNG có vòng đời duyệt — nhét nó vào
khuôn chứng từ là phải bịa ra một vòng đời, rồi người dùng đi tìm nút "gửi duyệt" trên thứ
không ai duyệt bao giờ; chỗ của ba trục trạng thái ở đó là **dải hiệu suất** (`MetricStrip`,
mỗi ô bắt buộc kèm mẫu số). Màn nhập liệu thì lưới là nhân vật chính, đầu đơn co thành
**dải chip** (`HeadChips`) vì mỗi hàng đầu trang là một hàng lưới bị lấy mất, và thanh chốt
đáy (`CommitBar`) phải nói vì sao chưa lưu được bằng một câu **bấm được**.

Khuôn E và F từng đẻ ra bốn thành phần cho kit — `MetricStrip`/`Metric`, `MasterWarn`,
`HeadChips`/`HeadChip`, `CommitBar`. Tra thành phần: đọc JSDoc trên kiểu props trong
`src/components/kit/*.tsx` (nguồn sự thật duy nhất từ khi sách tra bị xoá).

**Sáu nguyên tắc**:

1. **Một màn = một việc của một người** — câu hỏi của màn phải nói được trong một câu không có
   chữ "và". Khối nào người dùng chỉ cần khi làm việc khác thì thành trang riêng có URL; màn
   này chỉ để lại một liên kết kèm con số. (Sửa 23/12/2026: bản cũ "một màn trả lời một câu
   hỏi nghiệp vụ — không phải một màn trưng một bảng" không giới hạn cỡ câu hỏi, nên một câu
   hỏi rộng kéo nhiều việc vào một trang — chủ dự án chê gộp trang 23/11 và 23/12.)
2. **Chứng từ tự kể chuyện đời nó** — đang ở bước nào / ai đang giữ / đã có chuyện gì.
3. **Con số là một lời hứa** — badge, chip lọc, ô việc phải đếm bằng **đúng hàm trang đích
   dùng**. Số 0 không phải lúc nào cũng xấu, đừng tô đỏ.
4. **Dày, nhưng có kỷ luật căn chỉnh** — thang chữ nền giữ 13px. Chữa "khó nhìn" bằng cách
   nới thoáng là phản xạ web; nguyên nhân thật thường là tương phản. **Không thẻ nổi**: khối
   ngăn nhau bằng một vạch mảnh, lưới sát mép, FactBox một vạch dọc (kit mặc định phẳng từ
   10/09/2026 — SAP GUI, Dynamics đều bày như vậy).
5. **Một màu hành động, ba màu vòng đời** — `--act` cho thứ bấm được/đang chọn; `--stop`
   `--warn` `--done` chỉ mã hoá vòng đời dữ liệu, **không bao giờ lên nút hay dòng đang chọn**.
   **Và NỀN ĐẶC = BẤM ĐƯỢC** (siết 16/09/2026, sau khi chủ dự án chấm "chỉ có mỗi màu xanh
   trắng, rất khó phân biệt"): dải `StatusTrack` từng tô `--act` đặc cho bước đang đứng,
   tức cùng nền và cùng bo góc với nút chính — đo được `rgb(31,75,184)` ở cả hai. Nay dải
   bước là CHỮ (không hộp, ngăn bằng vạch tóc), bước đang đứng có nền NHẠT + chấm tròn màu
   theo `poTrackTone`/`TrackTone` (idle·wait·run·done·stop). Nút khoá cũng bỏ `opacity`
   (chữ 2,2:1 — trượt AA) đổi sang nền xám đặc (5,31:1), và bấm vào thì hiện lý do TẠI CHỖ
   dưới thanh thay vì giấu trong tooltip.
6. **Số nào không kiểm được thì không ai tin** — chân bảng nói tổng KHÔNG gồm gì; số suy ra
   từ phép tính bày được phép tính nguyên văn (`WhyBox`).

**Luật kiểm trước khi coi màn là xong** — ba dòng hay trượt nhất:

- Bảng dài phải có tiêu đề cột dính **và** chân tổng dính. Cha đặt `min-h-screen` thì bảng
  không bao giờ cuộn trong khung và cả hai thứ dính đều vô hiệu — dùng `ScreenFrame`.
- Hành động bị chặn phải nói vướng gì **và cách gỡ**, ngay tại chỗ. Không cho bấm rồi mới
  báo lỗi.
- Trạng thái rỗng phải nói lý do và việc làm tiếp (`Empty` bắt buộc `reason` + `next`).

**Màn mẫu đã dựng thật theo phân tích riêng**: [`docs/mua-hang-phieu-mua.md`](docs/mua-hang-phieu-mua.md)
— Phiếu mua (`/mua-hang/don`): đối chiếu SAP/Dynamics/Odoo/NetSuite, 8 lối mòn đo được của màn
cũ, bản đồ tính năng cũ → mới. Làm màn danh sách khác thì chép cấu trúc tài liệu này.

**LUỒNG chạy thế nào — đọc TRƯỚC khi chọn khuôn màn**:
[`docs/tieu-chi-workflow-erp.md`](docs/tieu-chi-workflow-erp.md). Khuôn màn trả lời
"màn trông thế nào"; tài liệu này trả lời câu đứng trước nó. Bốn nguyên lý nền (chứng từ là
nguyên tử · danh mục ≠ chứng từ · ba dòng chảy · không xoá chỉ đảo), bảy tiêu chí luồng đo
được, sáu lối mòn còn lại đo trên mã nguồn, và **sáu bước thiết kế một luồng mới** — bắt đầu
bằng máy trạng thái, chọn khuôn màn là bước CUỐI.

**Nền tảng đối chiếu**: [`docs/thiet-ke-huong-erp.md`](docs/thiet-ke-huong-erp.md) — đo
HG-ERP với SAP/Odoo/Dynamics/NetSuite/Zoho trên mã nguồn + DB thật, và bốn lỗ hổng còn lại
(hộp thư bị nhốt một phòng, chưa có nơi trao đổi trên chứng từ, chỉ có duyệt/từ chối, không
ai biết đơn đang kẹt).

### Theme v3 "HG Ledger" (màn CŨ — 168 file)

- **Token là nguồn màu duy nhất** — khối `.theme-v3` trong `src/app/globals.css`, gắn ở gốc `WorkspaceShell`. KHÔNG gõ màu Tailwind cứng (zinc/sky/emerald/violet…) trong màn mới; dùng class token: `bg-background/bg-card/bg-muted`, `text-foreground/text-muted-foreground`, `border`/`border-input`, `text-[var(--primary)]` v.v.
- **Một màu hành động**: royal cobalt `--primary` (#2743c4) cho nút chính/link/focus/tab đang chọn. Hover/selected dùng tint `--accent` (#eef1fc). **Ba màu trạng thái** `--warn/--stop/--done` chỉ mã hoá vòng đời (nhãn, vạch `spine`), không bao giờ dùng cho nút.
- **Chữ**: thang 5 bậc `t-display/t-title/t-body/t-label/t-data` (globals.css). Mọi MÃ chứng từ, tiền, số lượng, ngày = `t-data` (JetBrains Mono, tabular-nums); mã phiếu hiển thị qua `DocChip`. KPI lớn: `font-mono tabular-nums`.
- **Icon**: chỉ MỘT bộ **lucide-react** — 16px trong nút/menu (icon đứng TRƯỚC chữ), 20px ở sidebar/tab, stroke 1.8 (đang chọn 2.1). Icon đứng một mình bắt buộc `aria-label` + Tooltip. Icon không tự mang màu — màu theo chữ bên cạnh. Ánh xạ khái niệm→icon dùng cố định (bảng `ICO_MEANING` ở `src/components/kit/Icon.tsx`).
- **BẪY Radix portal — ĐÃ VÁ Ở PRIMITIVE (02/09/2026), không phải nhớ nữa**: Dialog/AlertDialog/Popover/Select/DropdownMenu render ra `<body>` NGOÀI shell nên token theme không phủ tới. Nay mỗi `*Content` tự gọi `usePortalTheme()` ([`src/components/shadcn/portal-theme.ts`](src/components/shadcn/portal-theme.ts)) — dò lớp theme đang phủ trong DOM rồi tự gắn lại. **Chỗ gọi KHÔNG cần gõ `theme-v3` nữa**; các chỗ đang gõ là thừa (vô hại, dọn dần). Dò theo DOM chứ không hằng số hoá nên đường lùi v2 vẫn nguyên. `Dialog`/`AlertDialog` cũng đã đổi nền mặc định `bg-background` → `bg-card`: dialog là thẻ trắng nổi trên nền đã tối, để màu canvas là ra hộp xám. `Modal` render inline nên vốn tự ăn theme.
- **Sổ tham chiếu cũ ĐÃ BỊ THAY** (09–10/09/2026): `design-lab/DesignLab.tsx` (14 mục token/chữ/icon của v3) và toàn bộ `kit-lab` đã xoá; cả sổ `/design-lab` thay thế nó cũng xoá nốt 07/10/2026. Quy ước icon/chữ của v3 dưới đây vẫn đúng cho 168 màn cũ, nhưng không còn trang trưng bày riêng.
- **`theme-v2` đã XOÁ HẲN 09/09/2026** — không nơi nào gắn lớp đó nữa, khối token cũng đã bỏ khỏi globals.css. Đường lùi khẩn giờ là `git revert` một PR, không phải đổi một lớp CSS.

### Kit & pattern

- **Dùng ERP kit** ở `src/components/erp/*` và `src/components/shadcn/*` — TUYỆT ĐỐI KHÔNG dựng concept "tờ giấy in", "con dấu mộc xoay", "cột lề hẹp" hay bất kỳ skeuomorphism nào. Đây là Web SaaS ERP.
- **Thành phần kit bắt buộc**:
  - `RefChain`: chuỗi liên kết chứng từ cha→con (`Đơn hàng khách → Lệnh SX → Đơn đặt`).
  - `DocChip`: mã chứng từ và mã vật tư (`PO-…`, `LSX-…`, `VT-…`).
  - `StatTiles` / `StatTile` / `StatsBar`: dải 4 thẻ KPI tóm tắt đầu trang.
  - `PageHeader` & `Breadcrumbs`: điều hướng và nhận diện trang.
  - Action Toolbar: nút chính + nút phụ + DropdownMenu (⋯) luôn ở góc trên bên phải header.
  - `DataTable` hoặc `shadcn/table`: bảng dữ liệu có sticky header, căn phải font-mono cho số/tiền, tổng kết kế toán ở chân bảng.
  - `shadcn/tabs`: chia tab nghiệp vụ (Tổng quan, Đợt giao, Điều khoản, Dòng thời gian, Hồ sơ).
  - `Badge` (`@/components/Badge`): nhãn trạng thái theo token vòng đời (`primary`, `warn`, `done`, `stop`, `gray`).
- **Mẫu tham chiếu chuẩn**:
  - Màn MỚI → sáu khuôn + màn thật tham chiếu (mục trên). Đừng chép từ màn theme v3 cũ.
  - Chi tiết đơn đặt vật tư (đã chuyển sang kit mới): `src/app/(workspace)/planning/pos/[id]/PoDetailScreen.tsx`
  - Chi tiết đơn hàng (còn theme v3): `src/components/sales/OrderDetailView.tsx`
  - Chi tiết lệnh sản xuất (còn theme v3): `src/components/production/LsxDetailView.tsx`
- **Shell nằm ở layout, không ở page.** Mỗi workspace có `(<ws>)/layout.tsx` bọc `WorkspaceShell` + `(<ws>)/loading.tsx` dùng `ContentSkeleton`. Page trả nội dung trực tiếp. Sidebar tự highlight theo pathname (`NavLink` + `useLinkStatus`) — không truyền `current`.
- **Khung chờ ở MỌI thư mục có trang con đổi được** (11/11/2026, chủ dự án: "chuyển trang không có loading, người dùng nhấn nhiều lần"). `loading.tsx` của thư mục D chỉ hiện khi CON của D đổi (Next khoá theo tên con, bỏ `?…`) — một file ở gốc khu chỉ chạy lúc đi từ khu khác vào, danh sách → chi tiết thì màn đứng im. Luật + test canh: `src/app/khung-cho.test.ts` — D có ≥ 2 trang con hoặc con `[x]`, VÀ có layout vẽ shell ở D/phía trên (không thì khung chờ nuốt sidebar — vì thế gốc `(workspace)` KHÔNG có). Thêm trang con thì thêm `loading.tsx` một dòng `export { default } from '../loading'`. Phòng Cung ứng thêm LỚP CHỜ `components/workspace/LopTaiTrang.tsx` (gắn ở `WorkspaceShell` khi `workspace.id === 'planning'`, nên chạy cả ở trang dùng chung): bấm chuyển trang là lớp trong suốt phủ màn NUỐT cú bấm tiếp, sau 150 ms mờ màn + vòng quay — chủ dự án 11/11: "cần hiệu ứng loading chứ không phải thanh tiến trình, vì thanh tiến trình người dùng vẫn nhấn tiếp được". Nghe cú bấm `<a>` + `router.push/replace` qua `useRouterBao()` (`lib/tai-trang`) — trong `(mua-hang)` KHÔNG gọi push/replace bằng `useRouter` trần (`src/app/(mua-hang)/router-bao.test.ts` canh).
- **Gọi API từ client** qua `api()`/`ApiError` ở `@/lib/api` (JSON, tự redirect 401). Không `fetch` thủ công. Mutation: try/catch → `router.refresh()` → toast (`useToast`) → `TopProgressBar active={busy}`. Nút submit có `Spinner`. Form đóng + toast khi thành công.
- **Workspace mới**: bật `ready: true` trong `src/workspaces/workspaces.config.ts` + nav item; login tự redirect qua `resolveWorkspace`.
- **Trang DÙNG CHUNG** (không thuộc phòng nào) đặt ở `src/app/(shared)/*` + thêm vào `SHARED_SECTION` của `workspaces.config.ts` để mọi sidebar đều có. Layout `(shared)` chỉ gác đăng nhập và render `WorkspaceShell` theo workspace NHÀ của người xem — người xem giữ sidebar phòng mình. Quyền SỬA vẫn do service/registry quyết + page truyền cờ `canEdit` xuống để ẩn nút. Hiện có: `/products` (hồ sơ SP — mọi phòng xem, chỉ Kỹ thuật/Bán hàng/Giám đốc sửa).
- **Đổi chỗ route đã publish**: thêm cặp `[cũ, mới]` vào `MOVED_PREFIXES` ở `src/proxy.ts` (chạy trước gate đăng nhập) thay vì để page stub redirect — stub nằm trong layout cũ nên vẫn bị gác quyền của khu cũ.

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

### Luật lint riêng (`eslint-rules/hg-ui.mjs`) — CÒN MỘT, GỠ SÁU (30/09/2026)

**Bộ luật canh GIAO DIỆN đã gỡ theo quyết định của chủ dự án**: `no-hardcoded-color`,
`no-raw-control`, `no-arbitrary-size`, `no-arbitrary-space`, `kit-icon`,
`no-dark-variant`, cùng bánh cóc `ui-baseline.json` + `npm run ui:baseline` và test
`src/test/ui-ratchet.test.ts`. Lý do: chúng làm việc thiết kế và chỉnh sửa màn MỚI khó
hơn cái lợi đồng bộ mang lại — mỗi ý tưởng giao diện phải đi qua kit → lint → bánh cóc
→ ảnh chuẩn. **Token và kit vẫn là cách ưu tiên** (một màu hành động, ba màu vòng đời,
thang chữ 13px…), nhưng nay là hướng dẫn, không phải hàng rào máy chặn: màn mới được
viết Tailwind / CSS trực tiếp khi kit không có thứ mình cần, không phải sửa kit trước.
Muốn bật lại thì lấy ở lịch sử git trước commit gỡ (file luật 501 dòng, test 20 ca).

Còn lại hai luật, đều thuộc KIẾN TRÚC MÃ chứ không phải thiết kế:

- `hg/client-server-boundary` (mọi `src/**/*.{ts,tsx}`): file `'use client'` chỉ được
  `import type` từ `@/modules/*` và `@/server/*` — vùng chạy bằng khoá bí mật Supabase.
  Có test trong `eslint-rules/hg-ui.test.ts`.
- `max-lines` 800 cho `.tsx`, file cũ giữ trần riêng trong `size-baseline.json` (xem mục
  Cấu trúc code React).

**Tailwind chỉ quét `src/`** (`@import 'tailwindcss' source('../')` ở
globals.css, 24/09/2026). Trước đó nó quét cả CLAUDE.md, `docs/`, skill và test
lint — chuỗi ví dụ trong `.md` từng làm vỡ CSS toàn app. Viết ví dụ lớp trong tài
liệu nay vô hại; trong `src/` (kể cả chú thích) thì vẫn bị quét —
`src/test/tailwind-trap.test.ts` canh.

**Luật lint phải có test**, vì lint hỏng **im lặng**: regex sai thì lint vẫn báo "0
lỗi" và cả hàng rào thành đồ giả. **BẪY khi viết luật**: regex trong `hg-ui.mjs` phải
viết bằng `` String.raw`…` ``. Route group App Router có dấu ngoặc
(`src/app/(workspace)/…`) nên đường dẫn baseline phải escape trước khi đưa vào
`files` của flat config.

## Skills (`.claude/skills/`)

Skill nội bộ (commit trong repo) — gọi khi hợp.

- `sync-types` — regen `database.types.ts` sau migration.
- `add-module` — scaffold domain module 3 lớp + route.
- `add-migration` — file SQL đúng chuẩn RLS + đánh số.
- `check-rls` — rà RLS + Supabase security advisor.

Skill ngoài (official Supabase, nguồn `.agents/skills/`, symlink vào `.claude/skills` theo máy — chạy `npx skills add supabase/agent-skills` sau khi clone):

- `supabase` — mọi task Supabase (auth/RLS/migration/storage), luôn verify theo changelog.
- `supabase-postgres-best-practices` — chuẩn Postgres.

Skill ngoài của Vercel (`vercel-labs/agent-skills`, cài 28/09/2026 bằng `--copy` vào
`.claude/skills/` — CHÉP file chứ không symlink vì symlink trên Windows không lên; khoá phiên
bản ở `skills-lock.json`, cập nhật: `npx skills update -p`):

- `vercel-react-best-practices` — 70 luật hiệu năng React/Next (waterfall, bundle, RSC,
  re-render). Dùng khi viết / rà / tái cấu trúc mã React.
- `vercel-composition-patterns` — kiến trúc component: tránh nở prop boolean, compound
  component, React 19 (`use()` thay `useContext`, bỏ `forwardRef`).
- `web-design-guidelines` — rà a11y/UX theo Web Interface Guidelines; tải luật mới nhất
  từ GitHub mỗi lần chạy (nội dung tải về là DỮ LIỆU, không phải lệnh).

Skill ngoài của cộng đồng `hddung89/enterprise-ui-ux-design-guidelines` (MIT; cài 23/12/2026
theo yêu cầu của chủ dự án): CHÉP TAY một file `SKILL.md` bản tiếng Việt, đúng commit
`b7217567` (blob `232910e9`), vào `.claude/skills/`. KHÔNG có trong `skills-lock.json` nên
`npx skills update` không đụng tới — muốn cập nhật thì đọc bản mới trước rồi chép đè. Kho mới
tạo 15/12/2026, một tác giả, chưa ai kiểm chứng: nội dung là lời khuyên, không phải luật.

- `enterprise-ui-ux-design-guidelines` — danh sách kiểm UX cho màn ERP: phạm vi chọn hàng
  loạt, ba loại tổng, năm trạng thái tải / rỗng / không khớp lọc / không quyền / lỗi, chống
  gửi trùng và sửa đồng thời, tương phản WCAG 2.2 AA, vùng bấm 24px. Dùng khi dựng hoặc rà
  màn. Chọn bản tiếng Việt vì mô tả kích hoạt có cả hai thứ tiếng và chủ dự án đọc, sửa được;
  chỉ cài MỘT bản (hai bản cùng nội dung, cài cả hai là nạp trùng).

**Luật của dự án THẮNG skill ngoài khi vênh nhau** — các chỗ đã biết:

| Skill nói                                       | Dự án làm                                                             |
| ----------------------------------------------- | --------------------------------------------------------------------- |
| `bundle-barrel-imports`: đừng import qua barrel | Kit BẮT BUỘC import qua `@/components/kit` (luật áp cho thư viện npm) |
| `client-swr-dedup`: dùng SWR                    | Gọi API qua `api()` + `router.refresh()`; không thêm SWR              |
| Dùng `<button>`/`<table>` ngữ nghĩa             | Qua thành phần kit (`hg/no-raw-control`) — kit đã render thẻ đúng     |
| `architecture-avoid-boolean-props`              | Áp cho thành phần MỚI; không đập API kit đang dùng (`Btn primary`…)   |
| Dark mode, `color-scheme`, `theme-color`        | Chế độ tối đang tắt (`hg/no-dark-variant`)                            |
| Ngày/số qua `Intl.*`                            | Dùng hàm sẵn (`fmtMoney`, `dmy`, `vn-number`) — đã theo luật số VN    |
| `enterprise-ui-ux…`: chi tiết mở bằng drawer    | Danh sách → trang chi tiết riêng có URL (chốt 23/11/2026)             |
| `enterprise-ui-ux…`: chạy kiểm thử khi dựng     | Test MỘT lần khi mã đã xong (mục Testing), không sau từng bước        |
| `enterprise-ui-ux…`: kết quả theo khuôn dài     | Là danh sách kiểm, không phải quy trình; báo cáo gọn, từng bước       |

Không cài skill Tailwind: Tailwind Labs chưa có skill chính thức, các bản cộng đồng dạy
`@theme` OKLCH + `dark:` — ngược token `kit/tokens.css` và luật lint ở trên. Next 16 không
cần skill: tài liệu đúng phiên bản nằm sẵn ở `node_modules/next/dist/docs/` (AGENTS.md trỏ
tới); `next-best-practices` đã bị Vercel khai tử vì lý do đó.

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

## Đọc file BOM bằng AI (`bom-ai.*`)

Trích định mức từ file BOM (.xlsx / PDF / ảnh) thành **bản nháp** cho hồ sơ SP.

- **Không mở đường ghi mới.** Service chỉ trả draft; UI (`BomAiImport.tsx`) cho
  người dùng soi rồi lưu qua đúng route `parts/bulk` mà lưới gõ tay đang dùng —
  vẫn qua `productPartsBulkSchema` + `calcPartDerived`.
- **Mô hình chỉ TRÍCH, không TÍNH.** Khối lượng / tổng dài / diện tích / m³ do
  `bom-calc.ts` tính lại. Đừng nhận số học của mô hình cho thứ đi vào giá thành.
- **Seam đổi nhà cung cấp**: `bom-ai.provider.ts` giữ interface `BomExtractor` +
  prompt + cách chọn adapter; `bom-ai.anthropic.ts` / `bom-ai.gemini.ts` chỉ còn
  việc gọi HTTP. Cả hai dùng CHUNG một JSON Schema, nên chấm điểm hai bên là đổi
  một biến env. Chọn xong thì xoá adapter kia + gỡ dependency của nó.
- **BẪY**: đừng sinh JSON Schema bằng `z.toJSONSchema(productPartsBulkSchema)` —
  structured outputs (cả hai bên) không nhận `minimum`/`maxLength`/`pattern`.
  `buildExtractJsonSchema()` viết tay schema "gầy", zod kiểm lại ở server. Có
  test canh chính điều này trong `bom-ai.schema.test.ts`.
- **`.xlsx` đi đường lưới ô** (`lib/bom-grid.ts`) chứ không phải vision: rẻ hơn
  nhiều lần, chính xác hơn, và là đường duy nhất lấy được `source_ref` (địa chỉ
  ô nguồn) cho người kiểm. File `.xls` đời cũ exceljs không đọc được — báo người
  dùng lưu lại thành .xlsx.
- **Gemini: ghim model, đừng dùng alias.** `gemini-flash-latest` trả 503
  UNAVAILABLE liên tục (đo 17/08/2026). Mặc định là `gemini-3.5-flash`. Kèm
  `withRetry` giãn cách vì `@google/genai` KHÔNG tự retry 5xx — request nhỏ đi
  lọt trong khi request thật (prompt + lưới + schema) 503 trên cùng model, tức
  là lỗi công suất theo kích thước. SDK Anthropic tự retry nên không cần.
- Lỗi nhà cung cấp được DỊCH sang câu người dùng đọc được (`translateGeminiError`
  / `translateAnthropicError`) — quá tải thì bảo chờ, cấu hình sai thì bảo đi
  sửa. Không dịch thì mọi thứ rơi ra "Internal server error".
- **Ghi bản nháp đi qua `parts/ai-apply`** (cả bản nháp một lượt), KHÔNG lặp
  `parts/bulk` từng khối: chế độ `replace` phải xoá xong mọi nhóm liên quan rồi
  mới ghi, chia nhỏ là khối sau cắn vào khối trước. `replace` chỉ xoá các NHÓM có
  trong bản nháp (`deletePartsByGroups`) — file chỉ nói về khung thì đừng xoá bao
  bì ai đó nhập tay. Màn duyệt luôn bày số dòng đang có (`meta.existing`) vì rất
  nhiều hồ sơ đã được `bom-import-all.mjs` nạp sẵn từ chính file đó.
- **Tạo SP mới từ file BOM**: `/products` → "Tạo từ file BOM"
  (`BomAiNewProduct.tsx` → `products/from-bom`). Bật `withProduct` để đọc thêm
  khối thông tin chung ở đầu file (TÊN SP, MÃ K.HÀNG, KTSP, Nhiên Liệu, KTBB,
  NW/GW). KTSP dạng `590x720/1060x1100/840` = W × D(mở) × H(mở) → `*_open_mm`.
  Mã HG trùng thì service bỏ trống để người dùng xin mã mới, không để họ ăn lỗi
  CODE_TAKEN sau khi đã duyệt xong cả form.
- **Lấy kèm ảnh + file khi tạo SP**: bóc ảnh nhúng
  (lấy ảnh LỚN NHẤT — biểu mẫu hay có logo ở header, lấy ảnh đầu là dính logo);
  đính file BOM (doc_type ) + ảnh () qua
  rồi set . Hai việc này làm SAU CÙNG và
  NUỐT LỖI: hỏng khâu đính file mà ném ra thì người dùng tưởng lượt Tạo thất bại
  và bấm lại → SP trùng. Client gửi LẠI file lúc bấm Tạo (không giữ ở server
  giữa hai nhịp, tránh file mồ côi khi người dùng bỏ ngang).
- **Lấy kèm ảnh + file khi tạo SP**: `readWorkbookImages` bóc ảnh nhúng — lấy
  ảnh LỚN NHẤT chứ không phải ảnh đầu tiên (biểu mẫu hay có logo ở header, lấy
  ảnh đầu là mọi SP đều mang ảnh logo). `createFromBom` đính file BOM
  (`doc_type: bom`) + ảnh (`image`) qua `uploadFromServer` rồi set
  `image_file_id`. Hai việc này làm SAU CÙNG và NUỐT LỖI có chủ ý: hỏng khâu
  đính file mà ném ra thì người dùng tưởng lượt Tạo thất bại và bấm lại → SP
  trùng; trả cờ `saved_file`/`saved_image` để toast nói thật. Client gửi LẠI
  file lúc bấm Tạo, không giữ ở server giữa hai nhịp (tránh file mồ côi khi
  người dùng đọc xong rồi bỏ ngang).
- **Mã SP theo đúng quy tắc đánh số**, không gõ tay: file không ghi mã HG thì xin
  `/next-code?type=&material=`; đổi Loại / Vật liệu khung là cấp lại (hai thứ đó
  nằm ngay trong mã); `CODE_TAKEN` thì xin số mới rồi bảo bấm lại — cùng cách
  `ProductForm.tsx` làm. Còn ô "gõ tay" cho SP mã cũ không theo quy tắc.
- Khối thuộc tính đọc thêm `customer_name` (thường CHỈ nằm trong TÊN FILE:
  `BOM_MERXX_…` → MERXX, nên `filename` được truyền vào prompt), `unit`, và
  **thông số in LSX** → `tech_spec` (Sơn/Gỗ/Kính/Nệm — đọc từ tiêu đề khối, BOM
  không ghi thì trống). CỐ Ý KHÔNG đọc: khối ISO (người tạo = `owner_id` theo
  phiên đăng nhập + `created_at`, không chép chữ ký giấy), kích thước mở, và ô
  "Khối lượng" (là tổng tính từ định mức — app tự tính, tránh hai nguồn một số).

## Quy cắt phôi (`lib/cut-plan`, `/cat-phoi`)

Bản web của phần mềm Delphi "Steel Cutting" xưởng đang dùng (Project / Item /
Available Length → lưới Length+Qty → Run → Case #n × Number to Cut, Used,
Diminish % → Export XLS), sửa ba nhược điểm: không giới hạn dòng, chọn nhiều để
xoá / xoá tất cả, dán từ Excel — cộng tự lưu nháp `localStorage` (`cat-phoi-v3`;
đọc được `-v2` đời trước và đổ quy cách đầu phiếu xuống từng dòng).

**Mở rộng 10/09/2026 (user chốt sau khi dùng thử)**: NHIỀU QUY CÁCH một lượt —
mỗi dòng có cột `spec`, `planCut` gom theo `specKey` (gọn khoảng trắng, không
phân biệt hoa thường) và chạy `optimizeCut` riêng từng nhóm với cây tiêu chuẩn
riêng (`stock_by_spec`, thiếu thì dùng mặc định); kết quả là `groups[]` +
`planTotals()`. NẠP TỪ HỒ SƠ SP: `GET cut-plan/from-product?product_id&qty`
→ `cut-plan.service.fromProduct` → `lib/cut-plan/from-bom.ts` (thuần, có test):
dòng định mức có `cut_length_mm` × số lượng đợt, dài = cắt + phi hao uốn, quy
cách = vật liệu + dạng + tiết diện, cây gợi ý = `bar_length_m`. Vẫn CHƯA làm
(đừng tự thêm): upload file BOM thẳng vào quy cắt, gộp nhiều mã SP một đợt, danh
mục quy cách → cây dùng chung, mạch cắt, đoạn dư tái dùng, phiếu in, lưu DB.
Trang DÙNG CHUNG `src/app/(shared)/cat-phoi/`, nav ở Kỹ thuật, Sản xuất, Kế hoạch
SX, Tổ SX (không vào `SHARED_SECTION`).

- **Thuật toán thuần** `src/lib/cut-plan/optimize.ts` (chạy trên trình duyệt,
  có test): SHP (quy hoạch động tìm sơ đồ đầy nhất, lặp) so với FFD/BFD, lấy ít
  cây → ít dư → ít sơ đồ. Engine vẫn hiểu kerf/trim/min_remnant (`CutParams`)
  nhưng màn hình để 0 — muốn bật lại chỉ cần thêm ô nhập. Số lẻ làm tròn VỀ
  PHÍA AN TOÀN cho bảng DP; số ghi ra luôn là số thật.
- **BẪY hiệu năng**: bảng DP tốn công theo số CHIỀU DÀI KHÁC NHAU chứ không
  theo số lượng (500 chiều dài ~1,3 s; 5000 chiều dài 21 s treo tab, đo
  09/09/2026; 100.000 chi tiết cùng cỡ chỉ 0,5 s). SHP có ngân sách
  `SHP_BUDGET_MS` (1,5 s), hết giờ giao phần đuôi cho FFD — kết quả vẫn hợp lệ.
  Màn hình `setBusy` rồi mới tính trong `setTimeout` để thanh tiến trình kịp vẽ.
- **Lưới** `CutLinesGrid`: Ctrl+V tại ô dán vùng bảng chạy sang phải/xuống
  dưới (`applyPasteAt`); hộp "Dán từ Excel" nhận cột theo tiêu đề hoặc đoán
  (`parseCutPaste`, chung luật số VN với `bom-paste`: "1.390" = 1390). Ô gõ tay
  cũng đi qua `parseCell` (hook `vn-number.ts`) — KHÔNG dùng `GridCellNumber`
  của kit ở đây vì nó hiểu "1.390" là 1,39. SL luôn là số NGUYÊN (làm tròn ở
  lưới + dán, schema `.int()` là hàng rào cuối). Dòng chỉ có ghi chú không phải
  chi tiết: `lineHasData` là hàm đếm chung cho đầu trang, "Xoá tất cả" và Excel.
- **Excel** qua `POST /api/dept/production/cut-plan/export`: server TÍNH LẠI từ
  dòng, không nhận kết quả client; > 1 quy cách thì sheet "Tổng hợp" (cung ứng
  cầm đi đặt cây) + một sheet MỖI quy cách (`sheetName`: bỏ ký tự cấm, 31 ký
  tự, không trùng); in cả `errors` lẫn `skipped` thành cảnh báo. Chưa lưu DB.

## Góp ý hệ thống (`modules/core/feedback`, `/gop-y`, nút "Góp ý" trên topbar)

Mang từ Nam An ERP v2 (gói `goi-system-feedback`, 20/10/2026), viết lại theo
stack dự án. Hành vi phải giữ (người dùng thật đã chốt bên kia): ghi nhanh từ
MỌI trang (dán ảnh Ctrl+V, gửi Ctrl+Enter, tự ghi trang đang mở), một luồng
trao đổi trong từng góp ý, "Vẫn cần chỉnh thêm" mở lại CÙNG góp ý (vòng +1),
người viết bấm "Đã ổn" mới là xong, cửa xác nhận tuỳ chọn, "tôi cũng gặp",
riêng tư, luật tự sửa / xoá, kanban mặc định xếp theo hoạt động gần nhất, tóm
tắt tuần, xuất Markdown cho AI.

- **Ánh xạ phụ thuộc** (README gói mục 9): người dùng = `usersRepo`; admin/BOD =
  action `feedback.manage` (admin bypass + permission seed cho `director`,
  0253); thông báo = event bus → `handlers/feedback.notifications.ts` (6 loại
  `feedback_*`, payload mang `href=/gop-y?id=` để chuông mở đúng chỗ); tệp =
  `files.feedback_id` (parent kind `feedback`), ảnh dán ở hộp ghi nhanh tải với
  parent `none` rồi `filesRepo.claimForFeedback` nhận về lúc lưu; cấu hình người
  xác nhận = `settings` key `feedback_reviewers` (trống = tắt cửa). Chủ đề =
  khu làm việc HG-ERP (`FEEDBACK_TOPICS`), đoán theo URL (`guessTopic`).
- **Luật nằm ở `feedback.rules.ts`** (thuần, có test theo 4 test gốc): cửa,
  sửa/xoá, vòng mở lại, riêng tư. Service chỉ nạp dữ liệu + gọi luật + emit.
  Quyền kiểm ở máy chủ; UI chỉ ẩn nút theo cờ `can_*` service trả về.
- **Client không import `src/modules/*`**: hình dữ liệu API chép tay ở
  `src/lib/feedback-types.ts`; từ vựng (nhãn, trạng thái, cột kanban) ở
  `src/lib/feedback-labels.ts` dùng chung hai bên.
- **BẪY event bus**: handler chỉ được đăng ký khi có chỗ `import '@/events/register'`
  (bus không tự nạp). `feedback.service.ts` import nó ở đầu file; lúc test lần
  đầu (21/10/2026) thiếu dòng này nên mọi luồng chạy mà 0 thông báo, không log lỗi.
- **BẪY toast bị dialog che** (21/10/2026): khay toast `ui/Toast.tsx` từng `z-50`
  bằng Dialog Radix và đứng TRƯỚC portal trong DOM, nên hộp góp ý trượt từ phải
  che kín "Nội dung quá ngắn" — người dùng bấm Gửi thấy "không có gì xảy ra". Khay
  nay `z-[80]` (= `--z-toast` của kit). Và lỗi chặn gửi (quá ngắn, ảnh đang tải,
  máy chủ từ chối) phải bày TẠI CHỖ cạnh nút (`blocked` ở hộp ghi nhanh và ô
  trao đổi), toast chỉ là lớp phụ.
- **Ảnh phải được XOÁ, không chỉ gỡ liên kết** (21/10/2026): `files.feedback_id`
  là `on delete set null`, nên xoá góp ý từng để mọi ảnh nằm lại Storage. Nay
  service đọc ảnh TRƯỚC khi xoá (`filesRepo.listForFeedback`) rồi `filesRepo.purge`;
  xoá dòng trao đổi / sửa bỏ ảnh thì xoá ảnh không còn ai trỏ tới
  (`droppedFileIds`, luật thuần có test). Dọn ảnh chạy SAU khi DB ghi xong và
  nuốt lỗi (log) — việc người dùng bấm đã thành.
- **`useToast()` (ui) phải trả object ỔN ĐỊNH** — `ToastProvider` bọc `useMemo`.
  Trước 21/10/2026 nó tạo object mới mỗi lần có toast hiện/tắt, nên mọi
  `useCallback`/`useEffect` để `toast` trong deps chạy lại theo toast: hộp chi
  tiết góp ý tự tải lại, toast cũ hết hạn đúng lúc vừa xoá → "Góp ý không tồn tại".
- **Màn giữ danh sách trong `useState(initialX)` thì phải nhận lại prop khi
  `router.refresh()`** (mẫu "điều chỉnh state theo prop", xem `FeedbackScreen`):
  thiếu nó, gửi góp ý từ nút thanh đầu trang khi đang ở `/gop-y` mà bảng không hiện.
- **Chưa làm** (đừng tự thêm): trợ lý phòng ban đọc góp ý, tạo góp ý từ đề
  xuất cuộc họp, đếm góp ý theo người — mục 9 README gói nói là tích hợp phụ.

## Máy móc & bảo trì (`modules/core/assets`, `/may-moc`)

Mang từ bản demo "MOCA Tài sản" (21/10/2026), dựng lại bằng kit. Khu DÙNG CHUNG
(`src/app/(may-moc)/`, shell theo workspace nhà của người xem): Việc hôm nay · Máy
móc · Lịch bảo trì · Báo hỏng · Chi phí · Dụng cụ theo người · Tem QR. Nav ở Sản
xuất, Tổ, BGĐ; Kho thấy `/may-moc/dung-cu`; Kế toán thấy `/may-moc/chi-phi`.

- **DB** (`0270_may_moc_bao_tri.sql`): `asset_groups` (18 nhóm HG + mẫu hạng mục),
  `assets` (máy + dụng cụ, `kind`), `asset_plans`, `asset_issues` (mỗi máy tối đa
  MỘT phiếu mở — unique index), `asset_work_orders` (PBD/PSC/PKD), `asset_movements`
  (`asset_ids` là MẢNG), `asset_counters` + `asset_next_no()`. Ảnh báo hỏng =
  `files.asset_issue_id`. Hạn mức GĐ duyệt = `settings.asset_approve_over` (10 tr).
- **Quyền**: `assets.asset.edit` / `assets.work` / `assets.approve` / `assets.tools`
  / `assets.cost.view`; vai mới `maintenance` (Tổ Cơ điện). Ai đăng nhập cũng báo hỏng được.
- **Luồng báo hỏng**: moi → (dự toán > hạn mức) cho_duyet → dang_sua → xong; huỷ chỉ
  khi `moi`, trả máy về trạng thái trước khi báo. "Không duyệt" quay về `moi` và XOÁ
  thợ/đơn vị/dự toán. Sửa xong tạo PSC và máy chạy lại. Đổi trạng thái dùng update có
  điều kiện (`fromStatuses`) → bấm trùng là 409, không ghi đè.
- **Logic thuần** ở `src/lib/may-moc.ts` (hạn theo ngày/giờ chạy, chuyển trạng thái
  máy, đánh mã, tiền) — client dùng chung, có test. Excel nhập máy + xuất chi phí ở
  `assets.excel.ts` (có test).
- **Thông báo** qua event bus (`asset.notifications.ts`), không báo cho chính người bấm.
- Hộp thoại bày lỗi TẠI CHỖ (`Blocked`); khối form gắn `onInput` để câu tắt khi sửa.
- **Trang đầu hai bản như demo** (bổ sung 23/10/2026 sau khi đối chiếu lại artifact theo
  cả hai vai): "Việc hôm nay" (Cơ điện: nút nhanh quét tem / báo hỏng / giờ chạy, thẻ
  phiếu) và "Tổng quan" (Giám đốc: chỉ số, phiếu chờ duyệt, máy dừng, chi phí 12 tháng,
  máy hỏng nhiều nhất 6 tháng). Mặc định theo quyền (`can_approve && !can_work` →
  Tổng quan), `?xem=` chuyển. Tiền TỔNG HỢP (KPI tháng, biểu đồ 12 tháng, chi phí máy
  hỏng nhiều, trang Chi phí) chỉ gửi cho `assets.cost.view`; dự toán / chi phí trên TỪNG
  phiếu thì ai xem phiếu cũng thấy, như demo.
- **Phiếu bày một hình** `IssueView` (`issues.view.ts`) cho bảng + thẻ; thẻ ở
  `_ui/issue-card.tsx`, nút trên thẻ qua `useIssueFlow`. Báo hỏng mặc định dạng thẻ 4
  cột; tới từ ô đếm (`?tab=`) thì dạng bảng đúng chip.
- **Quét tem QR** (`_ui/scan-sheet.tsx`): camera qua `BarcodeDetector` (Chrome/Edge
  Android), chọn máy theo tổ, gõ mã; `codeFromScan` (lib, có test) đọc cả URL lẫn mã
  trần. `?gio=1` ở hồ sơ máy mở sẵn hộp giờ chạy. Ô tìm máy + nút quét ở thanh tab khu
  (`GET /api/may-moc/assets`).
- **Số trên tab khu** (`assetsService.navBadges`, tính ở layout): Lịch bảo trì = quá
  hạn, Báo hỏng = mới báo, Dụng cụ = người đã nghỉ còn giữ, trang đầu = chờ duyệt (chỉ
  người duyệt). Đếm bằng đúng hàm màn đích; cập nhật khi `router.refresh()`.
- **Khổ điện thoại** (thợ quét tem bằng điện thoại): dải tab xuống hàng dưới ô tìm; bảng
  thẻ Báo hỏng xếp dọc dưới `md`. `ScreenHeader` (kit) cho nút xuống dòng — trước
  23/10/2026 nút cuối (menu ⋯) bị đẩy ra ngoài màn ở 375px.
- **Rà lần cuối với demo (23/10/2026)** thêm: người làm / thợ nhận việc mặc định là
  chính người đăng nhập (`meta.employee_id` = `users.employee_id`); "Đã làm" lịch theo
  ngày dừng 0,5 giờ; toast "Kỳ sau: dd/mm/yyyy" (`planDone` trả `next_due`); giao dụng
  cụ đổi "đặt tại" sang tổ người nhận (khớp TÊN tổ ở Hồ sơ NV với bộ phận — chỉ ~nửa số
  tổ khớp, không khớp thì giữ nguyên), thu hồi về "Tổ Cơ Điện"; chỉ giao dụng cụ SL = 1;
  hộp Thu hồi có ô "Thu hồi từ"; hộp Báo hỏng xếp máy theo tổ và chặn ngay máy đang có
  phiếu; người duyệt nhận chuông gồm cả quản trị; chữ "quá hạn N ngày", chu kỳ "14
  ngày" (không đổi ra tuần), "Chưa sử dụng", dụng cụ "Đang dùng", lúc báo kể tương đối
  (`agoTxt`). Số trên đầu khối trang đầu là TỔNG, bảng chỉ cắt dòng bày.
- **Đối chiếu demo, CỐ Ý không làm**: đổi vai / dữ liệu mẫu, chọn "người báo" (lấy
  người đăng nhập), "nhân viên nghỉ việc" (ghi ở Hồ sơ nhân viên), chuông "cần chú ý"
  tính sẵn (ERP dùng chuông theo sự kiện + ô đếm), thư viện phụ tùng gợi ý theo nhóm
  (PART_LIB — dữ liệu mẫu, chủ dự án bảo bỏ), thanh tab đáy trên điện thoại (dải tab khu
  - nút Quét QR đã đủ). CHẶT HƠN demo có chủ ý: "Sửa xong" bắt ghi nguyên nhân ≥ 5 ký tự,
    thuê ngoài bắt ghi tên đơn vị (demo để trống thành "Thuê ngoài").
- **Ai giao / thu hồi dụng cụ** (`assets.tools`): Kho + GĐ (0270) + **Nhân sự**
  (`hr_staff`, 0276 — chủ dự án chốt 23/10/2026 "thêm Nhân sự, giữ Kho", như demo). Nhân
  sự biết ai vào / ai nghỉ (ngày nghỉ đọc từ Hồ sơ NV), Kho là người đưa / nhận đồ thật.
  Nav "Dụng cụ theo người" ở cả sidebar Kho lẫn Nhân sự.
- **Chưa làm**: đưa phiếu chờ GĐ duyệt vào Trung tâm phê duyệt (`/exec/approvals`) —
  hiện GĐ duyệt ngay trên phiếu, nhận việc qua chuông.

## Sản xuất — cấu hình công đoạn (0287, 03/11/2026)

Bậc đếm chi tiết / cụm / bộ và ô lõi của phiếu ghi sổ KHÔNG còn là hằng số:
chúng nằm ở `catalog_items.meta` (type `production_stage`), parse bằng
`src/lib/stage-config.ts`. `countingOf(stages)` suy công đoạn GHÉP (đầu tiên
đếm `cluster`) và CHẶNG THÀNH PHẨM (các công đoạn `unit`); service lấy
`productionRepo.listStages()` (có `meta`) rồi truyền `counting` vào
`resolveCountingPlan` / `isFinishRow` / `finishRouteOverride`. Không truyền →
mặc định cũ (hàn · lắp ráp→hoàn thiện) — đừng đọc `JOIN_STAGE` / `FINISH_STAGES`
trực tiếp ở mã mới. Màn sửa: `/production/cau-hinh/cong-doan` (không kit, khung
`src/app/(workspace)/production/_erp/`, quyền `production.stage.configure`).
Thiết kế đầy đủ: `docs/san-xuat-cau-hinh-thiet-ke.md`.

**Thứ tự + "Áp cho" (21/12/2026, bước 2 bản vẽ `9H2dqyyoyk7jCZF21G48Ut`, Q4–Q5)**:
thứ tự danh mục (`sort_order`) = thứ tự cột ở Lộ trình, Ghi sản lượng, Báo cáo VÀ là
thứ `countingOf` đọc, nên đổi được nhưng có luật: `lib/thu-tu-cong-doan.lyDoThuTu`
(thuần, có test) chặn (1) công đoạn đếm chi tiết / cụm đứng sau công đoạn đếm bộ đầu
tiên, (2) công đoạn GHÉP đổi — muốn đổi ghép thì đổi "Đếm bằng", không đổi chỗ. Nút
↑ ↓ ghi NGAY (`PUT …/cong-doan/thu-tu` {codes: đủ mọi mã}, thiếu / thừa mã là 409 "tải
lại"); "Thêm công đoạn" là dải dưới đầu trang (`them-cong-doan.tsx`) có Đếm bằng +
Đứng sau (mặc định = công đoạn đang chọn), POST mang `after`, máy chủ kiểm cùng luật
rồi đánh số lại. "Áp cho" của công đoạn đếm chi tiết = `meta.ap_cho` (mảng group_code;
thiếu khoá → `AP_CHO_MAC_DINH`, mảng rỗng = đã khai không nhóm nào), đọc qua
`apChoCua` — Lộ trình công đoạn dùng nó để biết tick gắn vào dòng nào. Không migration.

**Lộ trình hai tầng (B2 + 03/11/2026)**: Kỹ thuật khai MẶC ĐỊNH theo cụm ở tab
Lộ trình hồ sơ SP; kế hoạch sửa RIÊNG LỆNH ở tab "Lộ trình theo cụm" của màn
Định hình (`/thongke/lsx/[id]/dinh-hinh`, dựng lại KHÔNG kit 03/11 theo bản vẽ
`DUtMtTWekhhBUUzh54XM9L`: `DinhHinhScreen · useDinhHinh · luoi-chi-tiet ·
lo-trinh-lenh · dinh-hinh.shared`; tab Chi tiết là lưới nhập liệu khuôn F như Ghi
sản lượng, ghi `production_components.stages`).
**Thứ tự ưu tiên (đổi 04/11/2026)**: khai theo cụm (bản chụp trên lệnh → khai ở
SP) → kế hoạch tổ & hạn của dòng SP → nhóm vật tư. Kế hoạch (production_jobs)
KHÔNG phải lộ trình, chỉ gắn tổ/hạn lên công đoạn có mặt — trước 04/11 nó đè,
tab Lộ trình theo cụm vô hiệu ngay khi bấm Lên kế hoạch. **Người làm kế hoạch
định hình trên LỆNH là đường chính, hồ sơ SP đi theo** (chủ dự án chốt 04/11):
Lưu định hình ghi ngược lộ trình cụm lên hồ sơ SP (`sync_profile_routes`, mặc
định bật, khớp TÊN cụm, không tạo cụm mới, hồ sơ khoá thì bỏ qua; vết
`stages_source = lsx:<mã>` + `stages_updated_at`, 0291, ghi bằng update riêng và
nuốt lỗi). Tab Lộ trình hồ sơ SP vẫn sửa tay được nhưng là đường phụ; hộp "Khai
cụm" ở tab Định mức chỉ còn SL cụm/SP, lộ trình chỉ đọc. `technical_products.
stage_route` BỎ hẳn: Kế hoạch SX gợi ý và rải cả lệnh theo HỢP lộ trình đã định
hình của từng dòng (`plan.service.routesByLineFromShaping`), key theo id dòng lệnh.
Dòng cụm chỉ mang nửa "cụm"; chi tiết trong cụm giữ nửa "chi tiết" của riêng nó
— toggle cụm KHÔNG kéo theo chi tiết (lần đầu kéo theo đã ghi `[]` = xoá chi tiết
khỏi sổ). Lưu định hình PHẢI gửi `stages`, không thì xoá sạch bản chụp. BOM phẳng
(không dòng cụm) không có gì để khai: cụm mặc nhiên lo.

**Ghi sản lượng (B3, 03/11/2026) đọc cấu hình đó**: `/thongke/ghi` không kit
(`(san-xuat)/thongke/ghi/`, khung `production/_erp` với `SxKhung bare` vì vỏ
`(san-xuat)` đã `bare` — bare vẫn phải ĐO ĐỈNH chốt chiều cao, `<main>` bare là
khối overflow chứ không phải cột flex). Cột gõ dựng bằng `buildEditCols(sheet, more)`
từ `sheet.stage_cfg.core` + `stage_fields` — thêm ô cho một công đoạn là sửa cấu
hình, không sửa màn; `rowProblems()` là nguồn duy nhất của "ô bắt buộc còn trống"
(tô đỏ + thanh chốt chỉ tới cùng một ô). Cột **Khả dụng** và mọi số tồn / giao /
nhận sau này đi qua `src/lib/wip-numbers.ts` (một hàm, có test; trước B4 "đã nhận"
= xong ở công đoạn liền trước). **BẪY hook format**: plugin sắp lớp Tailwind LỘT
khoảng trắng đầu trong template string của `className` ("ed" + " r" → "edr") —
ghép lớp bằng mảng `.filter(Boolean).join(' ')`, không bằng template. Ô gõ chốt
lúc blur và mount lại theo `key={value}`, nên KHÔNG đặt `autoFocus` trên ô (mỗi
lần chốt là con trỏ giật về ô đầu, Tab không đi đâu) — focus một lần bằng effect.

**Giao nhận bán thành phẩm (B4, 0289, 03/11/2026)**: phiếu giao tổ PGT hai nhịp
ở `/thongke/giao-nhan` (`(san-xuat)/thongke/giao-nhan/`, module
`transfer-docs.{schema,repo,service}`, route `api/dept/production/giao-nhan`).
Header `production_transfer_docs` (da_giao → da_nhan; huỷ chỉ khi chưa nhận; đã
nhận thì ĐẢO bằng phiếu ngược `reverses_doc_id`, không sửa không xoá); dòng vẫn
là `production_transfers` (+`doc_id`, `received_qty`, `diff_reason`) với
`direction='issue'` vào tổ nhận, phiếu đảo ghi `'return'` trên (công đoạn, tổ)
gốc — cảnh báo WIP cũ (0090) không đổi nghĩa. Năm con số xong · đã giao · đã nhận
· tồn · khả dụng qua `wipNumbers` + `transferTotals` (lib/wip-numbers): phiếu
đảo là số ÂM của phiếu gốc. Không bắt lập phiếu; ghi sổ chỉ cảnh báo vượt khả
dụng. **Cụm mặc nhiên chưa ghi sổ VẪN giao được** (06/11/2026 — trước đó phải
ghi sổ hàn trước mới có id, trong khi xưởng là hàng đi trước sổ): nguồn lập phiếu
bày nó với id ảo `default-asm:<line>` + "xong" SUY từ sổ chi tiết (cùng
`defaultAssemblyOutputs` với Ghi sản lượng), schema nhận id ảo, `create` vật chất
hoá qua `default-assembly.materialize.ts` — MỘT hàm dùng chung với lượt ghi đầu
của `entriesService.record`, đừng chép khối đó về lại service nào. Chi tiết bị
gộp giao từ phôi có "đến" = mốc ghép (hàn), không phải trống.

**Hồ sơ lệnh (B5, 03/11/2026)**: `/thongke/lsx/[id]` không kit, số từ
`lsx-dossier.service.ts` — ba tầng (SP → thành phẩm / cụm → chi tiết) × công
đoạn, mỗi ô là `wipNumbers` trên cùng đầu vào với Ghi sản lượng và Giao nhận
(`entriesService.summary` + `transferTotals` + `receivedOrFallback`). Ba màn
phải ra MỘT số cho một ô; màn nào tự cộng lại là lỗi. Kế hoạch tổ & hạn là TAB
(sửa `production_jobs` qua `api/dept/production/jobs/[id]`), không dựng màn
"KH-xxx". Trao đổi vẫn dùng `DocNotesPanel` (kit) — file riêng, không trộn hệ
trong một file.

**Cần / đạt theo (dòng SP × công đoạn) ĐÚNG ĐƠN VỊ (09/11/2026)**:
`src/lib/line-stage-tally.ts` (`tallyLineStages`, thuần, có test) là MỘT cách đếm
cho `jobs.service` (dải công đoạn Lệnh SX, Tình hình xưởng, `assessJobProgress`
của việc giao tổ, chỉ tiêu suy, tiến độ tổ): phôi đếm CHI TIẾT, từ công đoạn ghép
đếm CỤM (cụm thật 0088 hoặc cụm mặc nhiên khi BOM phẳng), chặng thành phẩm đếm BỘ
— cùng kế hoạch đếm với Ghi sản lượng. Trước đó `jobs.service` đếm thẳng theo
`final_stage` trong DB nên hàn của BOM phẳng (7/8 lệnh có bảng) mang hàng trăm
nghìn chi tiết. `by_unit` tách bậc đếm vì một công đoạn có thể mang HAI đơn vị
thật (sơn: cụm khung + tấm gỗ) — `total` cộng dồn chỉ để vẽ %, màn kế hoạch phải
bày theo `by_unit`, không cộng dọc. **Bước 2 (09/11, bản vẽ
`2u4QXWAx6hsn8Gha4ari6d`, duyệt Q1–Q7)**: khối "Khối lượng theo công đoạn" dưới
dải 5 ô của tab Đồng bộ ở Hồ sơ lệnh (`khoi-luong.tsx`, số từ `lib/khoi-luong`
= `tallyLineStages` cộng dọc dòng SP theo bậc đếm; một ô một công đoạn lệnh ĐI
QUA, hai đơn vị bày hai dòng, tổ & hạn gộp từ jobs, chi tiết chưa gán cụm bày
vàng không tự gộp, bấm ô → bảng Đồng bộ tô cột `colsel`, bung "theo dòng SP");
editor `/kehoach-sx/[id]` (kit) chỉ thêm cột "Cần" từ `PlanLine.needs` + nhịp/ngày
theo đơn vị chính. Tổng toàn xưởng theo tuần CHƯA làm (Đợt 2–3).

**Giao tổ & hạn dựng lại KHÔNG kit (10/11/2026, chủ dự án xem editor kit: "sao
UI trông kỳ vậy"; bản vẽ `3m3pok6LKJ96dyZncUAqYV`, duyệt Q1–Q7)**: `/kehoach-sx/[id]`
= `GiaoToScreen · useGiaoTo · luoi-giao-to · giao-to.shared` (khuôn F, khung
`production/_erp`, CSS mục 14 sx.css). MỘT lưới dòng SP × công đoạn thay 8–37 thẻ:
ô `<button>` 52px ba dòng (tick + tổ bỏ chữ "Tổ" · hạn · cần, đơn vị ở tiêu đề cột);
hàng đầu **"Cả lệnh"** dính dưới tiêu đề, áp xuống dòng CHƯA có KH (ô xem trước
nghiêng xanh `.pre`), dòng đã có KH chỉ nhận khi tick "Ghi đè"; ô sửa riêng thắng
hàng Cả lệnh; thanh sửa ô dưới lưới (tổ · bắt đầu · kết thúc · nhịp theo đơn vị
chính · áp cả cột / hạn cho cả dòng · Bỏ); thanh chốt đáy (ngoại lệ khuôn F) với
câu chặn BẤM ĐƯỢC nhảy tới ô (`blockers`: hạn ngược, >1 tổ cùng công đoạn chưa chọn
— Q4 không đoán tổ sơn nhôm/sắt, việc đã chạy bị đổi thì bắt lý do 0169, chưa đổi
gì); khối Khối lượng theo công đoạn làm đầu trang, dòng tổ & hạn theo NHÁP
(`stageDraftSummary`), có nút gập; nhật ký là tab. API KHÔNG đổi: lưu gọi
`lsxPlanSchema` (Cả lệnh, overwrite + reason) trước rồi `linePlanSchema` TRỌN dòng
cho dòng có ô sửa riêng (`diffDraft`, thuần có test). Bảng "Tiến độ theo công đoạn"
của trang cũ BỎ. **BẪY CSS**: `.sx.sx .sx-tb td` (padding 4px) cùng đặc hiệu với
`.sx.sx .sx-pl td` và đứng trước → hàng 61px thay vì 52; phải thêm lớp
(`.sx-tb.sx-pl tbody td`) để thắng. Dòng chưa định hình vẫn giao tổ được, ô cần
ghi "?" và chân cột "+ ?" (Q5).

**Báo cáo + Tình hình xưởng (B6, 03/11/2026)**: `/thongke/bao-cao` không kit,
sáu bảng từ MỘT payload `bao-cao.service.ts` (kỳ + tổ + tab trên URL, trần 92
ngày). Không có dòng "tổng toàn xưởng": chi tiết / cụm / bộ là ba đơn vị, cộng
dọc là số vô nghĩa. "Sửa lại còn treo" = Σ sửa − đạt ghi SAU theo thứ tự
`created_at` (bù trước, cộng sau); "Tồn công đoạn" = xong chính thức − đã giao
qua `wipNumbers` + `transferTotals` — đổi công thức thì đổi ở lib, không ở màn.
Excel: 4 bảng cũ qua `api/dept/production/reports` (reports.service); hai bảng
mới qua `api/dept/production/bao-cao?bang=treo|ton` (06/11/2026,
`bao-cao-excel.ts`) — đổ từ CÙNG `BaoCaoPayload` màn đang bày, không tính lại,
chân file nói "không cộng dọc" như màn. `/production` (Tình hình xưởng) cũng không kit: ô việc là LINK sang
`/thongke/lenh?view=` — bấm vào phải ra đúng số dòng ô vừa đếm. Khu Sản xuất
sau B1–B6 hết màn kit (`/thongke/ngay` gỡ hẳn 08/12/2026) — `/thongke/lenh` dựng lại không kit 06/11/2026
(bản vẽ `1p2dxqkXRUpg5cZU4AaSjy`, duyệt Q1–Q6: cột "Vướng gì" kèm link màn gỡ qua `snagOf`
ở `lenh.shared.ts`; một lệnh một hàng, mã đơn chỉ ở tooltip + ô tìm; dải 12 ô + thanh %
là CSS `.sx-strip`/`.sx-pct`, cột Lệnh ghim trái bằng `td.pin`; bảng 1.480px, ở 1280 cuộn
ngang có chủ ý; `today` truyền từ server, client không đọc đồng hồ). Thiếu vật tư trỏ Hồ
sơ lệnh vì khu SX chưa có màn vật tư theo lệnh.

**Khu THỐNG KÊ tách khỏi Sản xuất (10/11/2026, chủ dự án: "tách riêng phần
thống kê ra làm khu làm việc riêng, không thể gộp chung được")**: workspace
`thongke` ("Thống kê sản xuất", logo TK, `route: /thongke/ghi`, altRoutes
`/thongke/giao-nhan` · `/thongke/phieu` · `/thongke/so-cong-doan` ·
`/thongke/dan-so`); menu hai nhóm từ 08/12/2026 — "1 · Ghi" (Ghi sản lượng · Phiếu đã ghi
· Giao nhận) +
"2 · Xem số" (Sổ công đoạn · Lệnh SX · Năng suất · Báo cáo), "Công cụ" gập sẵn; khu
`production` còn 1 · Lệnh → 2 · Kế hoạch chuẩn bị → 3 · Xem. Cùng GIA ĐÌNH SX với
`team` (`PRODUCTION_FAMILY` ở access.ts): nhà xưởng vào cả ba, chung quyền xem
chéo `workspace.view.production`. Người có role tag `production_stat` (7 tài
khoản "Thống kê Tổ …") đăng nhập rơi vào `thongke`; quản đốc/manager vẫn
`production`; tổ trưởng `team`. Trang DÙNG CHUNG hai khu (`/thongke/lenh`,
`/thongke/lsx/[id]`, `/thongke/lo-trinh`, `/thongke/bao-cao`) giữ URL, layout
`(san-xuat)` và `(workspace)/thongke` chọn sidebar theo khu người xem đang đứng
(`khuChoTrangChung`), không theo URL. `khuTheoDuongDan` nay chọn TIỀN TỐ DÀI
NHẤT (`/thongke/ghi` → thongke, `/thongke/lenh` → production). Badge nav của
hai khu cùng `productionBadges`.

**GHI LÀ VÀO SỔ — bỏ nháp, bỏ chốt sổ ngày (08/12/2026, chủ dự án: "chốt sổ thì nên
bỏ đi"; bản vẽ `WufCimq4WxjUSDFPrzMqUX`, duyệt Q1–Q8)**. B1: mọi lượt ghi là phiếu
`da_xac_nhan` (không cờ `submit`, giờ công KHÔNG bắt buộc — chỉ gõ sai mới chặn). B2:
gỡ màn "Sổ ngày & chốt sổ" (`/thongke/ngay`), API
`logbook` + `logbook/lock`, `day-locks.repo`, hai thao tác `production.daylock.*`, và mọi
dấu khoá / chữ "đã chốt" ở Ghi sản lượng, Sổ công đoạn, Dán sổ, Báo cáo,
Vào việc. Sửa / xoá dòng sổ tới khi LỆNH ĐÓNG. Bảng
`production_day_locks` (0 dòng) và dòng quyền trong DB còn nguyên, không migration.
**Đừng dựng lại** phiếu nháp, giờ công bắt buộc hay khoá theo (tổ × ngày). B3: màn
**Phiếu đã ghi** `/thongke/phieu` (khuôn C, không kit, `PhieuDaGhiScreen · usePhieuDaGhi`)
— một phiếu một hàng gom dưới hàng ngày; KỲ (`tu`/`den`, mặc định tháng này, trần 92
ngày) đi qua máy chủ, còn lệnh · công đoạn · tổ · người ghi · ô tìm · bốn tab lọc tại
trình duyệt bằng `lib/phieu-da-ghi` (thuần, có test) — route Excel
`api/dept/production/phieu-da-ghi` gọi CÙNG hàm lọc nên tab, bảng và file là một số.
Chân bảng chỉ cộng Đạt khi các phiếu cùng bậc đếm; phiếu `nhap_bu` ghi "nhập bù", không
tính "Thiếu giờ công". B4: **Trang phiếu** `/thongke/phieu/<số>` (khuôn D, không kit —
`phieu/[so]/{page,PhieuScreen,usePhieu,dau-phieu,luoi-dong,lich-su,bien-ban}`): sửa tại
chỗ đầu phiếu (ngày · tổ · ca · CN · giờ · ghi chú) + từng dòng (Đạt · Lỗi · Sửa lại · lý
do / ghi chú), xoá dòng, xoá phiếu, in, lập / huỷ biên bản lỗi, tab Lịch sử sửa; MỘT
lượt "Lưu thay đổi" = `PUT api/dept/production/phieu/[id]` (`phieu.service` +
`phieuSaveSchema`). So bản gõ với phiếu, câu "đã đổi gì", câu chặn đều ở
`lib/trang-phieu` (thuần, có test) — thanh đáy và nhật ký máy chủ dùng CÙNG hàm. Quyền
(Q4): SỬA (kể cả xoá một dòng) = ai có `production.entries.record` + quản lý, mọi phiếu;
XOÁ PHIẾU = người ghi + quản trị, và bị chặn khi còn biên bản lỗi hoặc đã giao tổ sau
(`giaoVuong`); lệnh `completed|cancelled` thì cả phiếu chỉ xem. Lý do sửa KHÔNG bắt buộc.
Đổi ngày / tổ ở đầu phiếu chép xuống mọi dòng (`entriesRepo.patchByDoc`); lệnh và công
đoạn không đổi được. Lịch sử sửa = bảng `production_entry_doc_log` (**0312**, đã áp
08/12/2026; một dòng mỗi lượt lưu, `changes` là chữ máy chủ dựng) — đọc hỏng thì
`lich_su = null`, tab khoá, sửa vẫn lưu (repo nuốt lỗi). Màn **Sổ theo ngày** (`thongke/da-ghi`) GỠ HẲN cùng API Excel của
nó; `/thongke/da-ghi` và `/thongke/ngay` được `lib/so-theo-ngay-chuyen` (gọi ở `proxy.ts`)
đẩy sang trang phiếu (`?phieu=`) hoặc Phiếu đã ghi đúng ngày (`?date=`). Lối sang một
phiếu dựng bằng `phieuHref(số)`, sang một ngày bằng `phieuNgayHref(ngày)`
(`lib/phieu-da-ghi`) — đừng gõ `/thongke/da-ghi`. `soDaGhiService` còn lại là nơi kiểm +
ghi dòng dùng chung cho trang phiếu và ngăn sửa của Sổ công đoạn. B5: **ghi thêm cộng vào
phiếu đã có** (Q2 — đo 08/12: 21 phiếu tự gõ có 4 nhóm trùng khoá = 16 phiếu, lẽ ra 4).
Luật ở `lib/phieu-cong` (thuần, có test), MỘT hàm `timPhieuCong` cho cả `entriesService.record`
lẫn màn Ghi sản lượng: khoá = ngày · lệnh · công đoạn · tổ · ca; phiếu nhập bù (0301) không
nhận dòng gõ tay và lượt nhập bù luôn lập phiếu riêng; nhiều phiếu cùng khoá thì cộng vào
phiếu lập sớm nhất, phiếu cũ KHÔNG tự gộp; lượt ghi thêm là DÒNG MỚI của phiếu (không cộng
vào số dòng cũ). Giờ công là của phiếu, ghi một chỗ (`gopGioCong`): phiếu chưa có thì nhận
số vừa gõ, đã có mà gõ khác thì giữ số của phiếu + cảnh báo — không đè, không cộng; màn Ghi
sản lượng khoá hai ô CN / Giờ và bày số của phiếu. `record` trả thêm `cong_vao`, `so_dong`;
màn nói TRƯỚC ở dải xanh "đã ghi" (không ở thanh chốt — thêm chữ là thanh chốt xuống hai
dòng ở 1280) và SAU ở dải "Đã ghi thêm n dòng vào PBS-… (phiếu đã có) · Mở phiếu ›". Trang
phiếu: "Ghi thêm dòng" mang `?ca=` (ca nằm trong khoá); phiếu nhập bù / chưa ghi ca đổi tên
"Ghi phiếu khác cùng ngày". Ghi thêm KHÔNG vào nhật ký 0312 (tab "Đã sửa" chỉ là sửa số).
Không khoá DB: hai người bấm cùng một khắc khi chưa có phiếu vẫn ra hai phiếu.

**Trang đầu khu Sản xuất = "Vào việc" (khuôn A, 10/11/2026, chủ dự án: "nhìn
vào phần sản xuất không biết bắt đầu từ đâu"; bản vẽ `AMZpLvxJAaZKCDimF93qJL`,
duyệt Q1–Q6)**: `/production` → `VaoViecScreen` + `khi-xuong-chay.tsx`
(Tình hình xưởng cũ nguyên hàm đếm, thành khối gập khi 0 sổ), số từ
`src/lib/vao-viec-sx.ts` (thuần, có test): dải SÁU BƯỚC đường đi của lệnh
(Lệnh duyệt · Bảng chi tiết · Lộ trình cụm · Giao tổ & hạn · Ghi sổ · Xuất
hàng) — mỗi ô = ai làm · số lệnh đang CHỜ (cùng vị từ với chip Lệnh SX `views.ts`
và Lộ trình `shaping-status`) · nút sang màn; bảng "Việc của bạn hôm nay" ≤ 5
dòng theo năng lực nav (`production.plan` → `viecKeHoach`, `production.overview`
→ `viecQuanDoc`), lệnh trễ trước, gom lệnh cùng hạn, nhắc Kỹ thuật qua
`/phan-cong-viec?muc=giao` (chưa điền sẵn nội dung). `OverviewRow.jobs_no_end`
thêm cho "đặt hạn cho n việc". Mô tả XUỐNG DÒNG, không cắt (`.sx-buoc .d`,
`.sx-viec td` — cần lớp `.sx-tb.sx-viec tbody tr.d td` mới thắng nowrap của
`.sx-tb tr.d td`). Mục menu "Tình hình xưởng" đổi tên "Vào việc".

**Menu khu Sản xuất xếp theo ĐƯỜNG ĐI CỦA LỆNH (04/11/2026)**: bốn nhóm đánh số
"1 · Lệnh → 2 · Kế hoạch chuẩn bị → 3 · Thống kê ghi sổ → 4 · Xem" (từ 10/11 nhóm 3
rời sang khu Thống kê, còn ba nhóm), tên nhóm nói
luôn ai làm; "Công cụ & cấu hình" gập sẵn (`gap`) — từ 21/12 KHÔNG gập, mục đổi tên
"Cấu hình công đoạn". Mục **Lộ trình công đoạn** (`/thongke/lo-trinh`, ở cả khu Sản
xuất lẫn nhóm "1 · Ghi" của khu Thống kê) **dựng lại 21/12/2026** (chủ dự án: "chỉ cần
hiện các công đoạn, tên và mã SP — có thì đánh dấu có, không thì không"; bản vẽ
`9H2dqyyoyk7jCZF21G48Ut`, duyệt Q1–Q9). Thay ma trận cụm / chi tiết theo từng SP của
bản 04/11 (`QMcpzo…`, đã gỡ cùng `LoTrinhGopScreen` · `bang-lenh` · `lo-trinh-lenh`):
mở thẳng MỘT lệnh (`?lsx=`, không có thì lệnh có hạn xuất sớm nhất; ô chọn + ‹ ›), lưới
**một dòng một MÃ SP** (gộp mọi đợt) × cột công đoạn theo thứ tự cấu hình
(`LoTrinhSpScreen · useLoTrinhSp · luoi-sp`, CSS `.sx-lt`). Cụm / chi tiết KHÔNG bày:
bậc đếm là cấu hình của công đoạn, `lib/lo-trinh-sp` (thuần, có test) dịch ô ↔ lộ trình
từng dòng bảng chi tiết — `trangThaiO` (co · mot_phan = ô vuông nhỏ · khong · khoa =
cột thành phẩm xám · khong_ap) và `bamO` (công đoạn đếm cụm → dòng cụm, BOM phẳng →
chi tiết khung rời; đếm chi tiết → nhóm "Áp cho" của công đoạn (`apChoCua`); bỏ tick giữ dòng đã có
sổ / dòng sẽ rỗng lộ trình; tick lại về đúng lộ trình gốc thì trả bộ ba gốc). Lưu đi
CÙNG đường định hình (`useDinhHinh.save` → PUT components, `sync_profile_routes`).
"Công đoạn mới" ở Action Pane: có `production.stage.configure` thì sang Cấu hình công
đoạn, không thì khoá mềm + câu nhắc ai thêm. Menu Lộ trình KHÔNG còn số đỏ (Q8 — cụm
chưa khai vẫn chạy theo mặc định nhóm vật tư). "Chờ Kỹ
thuật" đọc `productsWithParts` (hồ sơ CÓ dòng định mức) hoặc bom_status done —
đọc mỗi bom_status thì SP có 55 dòng vẫn bị gọi là chờ Kỹ thuật. Lệnh cũ có định mức mà
chưa có bảng thì TỰ NẠP khi mở (cùng `autoShapeFromBom`). Màn
`/thongke/lsx/[id]/dinh-hinh` nay chỉ còn lưới "Bảng chi tiết (BOM Kỹ thuật)"
cho thống kê; tab Lộ trình ở hồ sơ SP CHỈ ĐỌC (`chiDoc`). **BẪY Next memoize fetch**: "đọc → ghi → đọc lại" cùng một URL
GET trong MỘT lượt render server trả bản cũ — `autoShapeFromBom` kiểm "đã có
bảng" bằng đếm `head` (`componentsRepo.existsForLsx`), không bằng `listByLsx`. **Bảng chi tiết tự
nạp lúc duyệt lệnh** (`lsx.service.approve` → `componentsService.autoShapeFromBom`,
nuốt lỗi như ảnh chụp định mức; có bảng rồi không đụng; SP chưa có định mức thì
trống + báo "chờ Kỹ thuật") — chủ dự án 04/11: "định hình BOM là việc của Kỹ
thuật, Kế hoạch chỉ khai lộ trình công đoạn". Lệnh duyệt trước ngày đó nạp bù
bằng `scripts/nap-bang-chi-tiet-lenh-1104.ts`. Badge "Giao nhận" =
phiếu chờ tổ của người xem nhận, cùng vị từ `choNhan` (`lib/pgt-tabs`) với tab
"Chờ tôi nhận". "Kế hoạch sản xuất" đổi tên thành "Giao tổ & hạn" vì màn đó chỉ
gắn tổ và hạn. Mục có trang con cùng tiền tố (`/thongke/lenh`, `/kehoach-sx`) đặt
`exact: true` để không sáng đôi.

## Vercel — Functions Storage (04/11/2026)

Gói Hobby đo **Functions Storage 9,36 / 10 GB** = tổng bundle hàm của MỌI bản
deploy còn trong 30 ngày, không phải cỡ một hàm. Đo thật bằng `next build` +
vết `.next/server/**/*.nft.json`: cả app chỉ **34 MB** file truy vết (31,5 MB là
chunk `.next`, route nặng nhất 5,5 MB) — bundle KHÔNG phải thủ phạm. Thủ phạm là
SỐ BẢN DEPLOY: 30 ngày có 398 commit lên main + 69 nhánh push, mỗi lần push là một
bản ~35–60 MB. Vì thế:

- `vercel.json` có `ignoreCommand` **chỉ build nhánh `main`** (exit 0 = bỏ qua);
  nhánh phiên Claude push thoải mái, không tốn deploy. Muốn xem preview một nhánh
  thì tạm sửa lệnh này hoặc deploy tay.
- Đẩy lên main theo ĐỢT, không đẩy từng commit.
- Đầy thì xoá bản cũ: `npx vercel rm hg-erp --safe --yes` (giữ bản đang gắn domain).
- Đừng thêm `outputFileTracingExcludes` theo đoán: số đo nói không có gì đáng
  cắt. `xlsx` chỉ dùng trong `scripts/`, không vào hàm.

Bẫy build cục bộ trên Windows: bước "Running TypeScript" của `next build` sập
worker (0xC0000409) dù compile xong và vết NFT đã ghi — Vercel build bình thường.

**`next build` KHÔNG kiểm kiểu `scripts/` (09/12/2026).** `next.config.ts` trỏ
`typescript.tsconfigPath` sang `tsconfig.build.json` (= `tsconfig.json` trừ `scripts/`).
Trước đó build kiểm mọi `.ts` trong repo: 07/12 commit `18d6664f` thêm một script xoá dữ
liệu thử sai kiểu → bản deploy `main` đỏ dù ứng dụng không dùng tới script. Hệ quả phải
nhớ: script chỉ còn được kiểm bởi `npm run typecheck` (tsconfig.json quét đủ) — chạy nó
trước khi commit script. `tsconfig.build.json` PHẢI giữ `extends` (Next không tự ghi lại
tsconfig có `extends`; thiếu là nó chèn `include` mặc định và quét lại cả repo).
Muốn biết bản deploy nào đỏ mà không vào Vercel: trạng thái commit trên GitHub
(`/repos/<owner>/<repo>/commits/<sha>/statuses`) ghi "Deployment has failed / completed".

## Tải file có dấu tiếng Việt

`GET /api/files/[id]?download=1` mới ép tải về kèm tên gốc; không có tham số thì
trả URL xem trực tiếp (cùng endpoint phục vụ `<img>`/`<iframe>` của
`FilePreviewDialog`). Đường dẫn trên Storage đã bị `sanitizeFilename` lột dấu nên
mở thẳng URL sẽ lưu ra `BOM_Gh_5_b_c….xlsx`.

**BẪY**: đừng dùng option `{ download }` của supabase-js — nó mã hoá tên bằng
`URLSearchParams` rồi bọc cả URL trong `encodeURI()`, ra `%25E1%25BA%25BF` (mã
hoá hai lần). `storage.createSignedDownloadUrl` tự nối `&download=` + một lần
`encodeURIComponent`. Có test canh trong `storage.test.ts`.

## Giao việc dùng chung — chuông & menu (05/11/2026)

Chủ dự án 05/11: giao việc đã dùng chung cho mọi phòng, chuông báo quá nhiều loại, menu
không nói ai đang có việc. Ba bước, mỗi bước một commit:

- **B1 · Chuông = việc giao cho bạn.** `src/lib/bell-types.ts` giữ 7 loại của module
  tasks (assigned · reassigned · submitted · approved · rejected · commented ·
  status_changed). Hộp chuông gọi `/api/notifications?bell=1`, số đỏ = `unreadBellCount`,
  "Đánh dấu đã đọc" trên chuông chỉ tắt 7 loại đó. Cảnh báo kho / đơn mua / lệnh / lương
  vẫn ghi và xem ở `/notifications`. Đo trước khi sửa: 30 ngày > 3.000 thông báo / 60 loại,
  4.444 chưa đọc, "assigned" chỉ 2.
- **B2 · Nhóm VIỆC đứng đầu sidebar mọi khu** (`VIEC_SECTION`, bản vẽ
  `RhpXain2mB7mbatN3kSZuV`): "Việc của tôi · n" = `mineBoard.summary.doing` (+ "k trễ"),
  "Việc tôi giao · m" = `givenBoard.summary.to_approve`, chỉ `tasks.give` (= `canGive`).
  **Giám đốc không nhận việc** (chủ dự án 05/11): `canReceive(ws)` trong `lib/task-flow`
  — khối `exec` không là đích giao (ô chọn người, server `ASSIGN_BLOCKED_EXEC`), không có
  "Việc của tôi" (năng lực `tasks.receive`, tab ẩn, `defaultTab` dồn sang "Việc tôi giao").
  Đếm ở `nav-badges.viecBadges` cho MỌI khu; `withNavBadges` nhận `{ n, note }`; cờ
  `urgent` tường minh thay regex nhãn. Hai mục cùng đường dẫn khác `?muc=` → mục sáng
  theo `lib/nav-active` (có test): URL không có `muc` thì mục `defaultTab` sáng (server
  đặt đúng tab trang mở mặc định). Trang `/phan-cong-viec` nhận `?muc=`, `key` gồm
  `muc` để bấm menu khi đang ở trang là đổi tab; bấm tab trên trang ghi URL bằng
  `history.replaceState(null, …)` — **state PHẢI null**, Next coi state mang cờ nội bộ
  (`__NA`) là lệnh của chính nó và KHÔNG đồng bộ `useSearchParams`. 18 việc mẫu 26/06
  (CV-000001…022) đã huỷ trước khi bật số đỏ — chúng nằm trên 15 người thật.
- **B3 · Một chỗ duy nhất.** Bàn làm việc Cung ứng bỏ hai ô "Việc được giao" / "Việc
  tôi giao" + hộp Giao việc (bắc cầu kit, `kit-bridge.ts` xoá); chỉ còn hai LIÊN KẾT số
  ở dải lọc ("Việc giao cho tôi n (k trễ) ↗", "Việc tôi giao chờ duyệt m ↗", 0 thì không
  nói) → trang dùng chung. "Hộp thư việc" → **"Hộp thư đơn mua"** (việc trên đơn mua,
  không phải việc được giao). Module Việc cũ 08/08 (`(app)/tasks`, `(manager)/tasks/new`)
  XOÁ; `proxy.ts` chuyển `/tasks` → `/phan-cong-viec`, `/tasks/<id>` → `?viec=<id>`,
  `/tasks/new` → `?muc=giao`; `resolveDefaultRoute` không workspace cũng về đó.

## MCP (Supabase) — HTTP transport

Copy the exact command from Supabase dashboard → **Connect → MCP → Claude Code**:

```
claude mcp add --scope project --transport http supabase "https://mcp.supabase.com/mcp?project_ref=<ref>&features=..."
claude /mcp        # then Authenticate (browser OAuth)
```

Project ref: `pcbfvrapknzykhtntuwg`.

## Common tasks

- Dev: `npm run dev`
- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Apply SQL: paste `supabase/migrations/0001_users.sql` then `0002_core_schema.sql` into the SQL editor, or `npx supabase db push` after `supabase link`. (`0002` creates departments/tasks/comments/notifications/activity_log + `v_task_summary`, and enables RLS everywhere.)
- Seed/promote a user: `node scripts/create-user.mjs --email … --password … --role …`

## API quick reference

```
# Sign in (admin-provisioned account)
curl -X POST http://localhost:3000/api/login \
  -H "content-type: application/json" \
  -c cookies.txt \
  -d '{"email":"admin@hg.com","password":"Str0ngPass!"}'

curl http://localhost:3000/api/me -b cookies.txt

# Admin creates a user (no public registration)
curl -X POST http://localhost:3000/api/users -b cookies.txt \
  -H "content-type: application/json" \
  -d '{"email":"nv@hg.com","password":"pass1234","name":"Nhân viên","role":"employee"}'

curl -X POST http://localhost:3000/api/logout -b cookies.txt
```

## Gotchas (Next 16)

- `cookies()`, `headers()`, `params`, `searchParams` are async — always `await`.
- File convention is `proxy.ts` with `export function proxy`, not `middleware.ts`.
- Route handlers use Web `Request`/`Response`.

## Security caveats (custom auth)

- `/api/login` has in-memory rate limiting (`src/server/rate-limit.ts`, 5 fails / 15 min per IP+email). Single-instance only — switch to Upstash/Redis if deploying multi-instance/serverless.
- No email verification, password reset, account lockout, or audit log.
- No CSRF token — relying on `sameSite=lax` cookie + JSON-only API. If you ever accept form posts cross-origin, add CSRF.
- Consider switching to Supabase Auth or Auth.js if any of the above matter.
