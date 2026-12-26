---
paths:
  - 'src/modules/core/files/**'
  - 'src/app/api/files/**'
---

## Tải file có dấu tiếng Việt

`GET /api/files/[id]?download=1` mới ép tải về kèm tên gốc; không có tham số thì
trả URL xem trực tiếp (cùng endpoint phục vụ `<img>`/`<iframe>` của
`FilePreviewDialog`). Đường dẫn trên Storage đã bị `sanitizeFilename` lột dấu nên
mở thẳng URL sẽ lưu ra `BOM_Gh_5_b_c….xlsx`.

**BẪY**: đừng dùng option `{ download }` của supabase-js — nó mã hoá tên bằng
`URLSearchParams` rồi bọc cả URL trong `encodeURI()`, ra `%25E1%25BA%25BF` (mã
hoá hai lần). `storage.createSignedDownloadUrl` tự nối `&download=` + một lần
`encodeURIComponent`. Có test canh trong `storage.test.ts`.
