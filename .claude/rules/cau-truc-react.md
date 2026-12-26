---
paths:
  - 'src/**/*.{ts,tsx}'
---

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
