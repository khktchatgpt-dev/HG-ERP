---
paths:
  - 'vercel.json'
  - 'next.config.ts'
  - 'tsconfig*.json'
  - 'scripts/**/*.ts'
---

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
