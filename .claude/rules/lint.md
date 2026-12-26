---
paths:
  - 'eslint-rules/**'
  - 'eslint.config.*'
  - 'size-baseline.json'
  - 'scripts/size-baseline.mjs'
  - 'src/app/globals.css'
  - 'src/test/tailwind-trap.test.ts'
---

### Luật lint riêng (`eslint-rules/hg-ui.mjs`) — CÒN HAI, GỠ SÁU (30/09/2026)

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
