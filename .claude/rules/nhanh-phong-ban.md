---
paths:
  - '.github/**'
  - 'vercel.json'
---

## Nhánh theo phòng ban & đẩy mã lên GitHub (27/12/2026)

> **CHƯA BẬT.** Chủ dự án chốt đây là cách làm cho SAU NÀY ("không cần bây giờ mà là sau
> này"). Trước khi chủ dự án nói bật: đừng tạo nhánh `phong/*`, vẫn làm một nhánh ngắn cho
> mỗi việc rồi gộp vào `main`. Mục "Áp dụng ngay" ở cuối thì có hiệu lực từ bây giờ.

**Mười nhánh phòng + một nhánh nền** — mỗi phần mã có đúng MỘT nhánh chủ:

| Nhánh                | Khu / đường dẫn                                                                                        | Module, API                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `phong/ban-hang`     | `/sales`                                                                                               | `dept/sales`                                                              |
| `phong/ky-thuat`     | `/technical`, `/thu-vien`, `/khuon`                                                                    | `dept/technical`                                                          |
| `phong/cung-ung`     | `/mua-hang`, `/planning`, `/duyet/de-nghi`                                                             | `dept/supply`                                                             |
| `phong/kho`          | `/warehouse`                                                                                           | `dept/warehouse`                                                          |
| `phong/san-xuat`     | `/production`, `/kehoach-sx`, `/to`, `/cat-phoi`                                                       | `dept/production` (lệnh, kế hoạch, giao tổ)                               |
| `phong/thong-ke`     | `/thongke/*`                                                                                           | `dept/production` (ghi sổ, phiếu, giao nhận, gia công)                    |
| `phong/co-dien`      | `/may-moc`                                                                                             | `core/assets`                                                             |
| `phong/nhan-su`      | `/hr`, `(luong)`                                                                                       | `dept/hr`                                                                 |
| `phong/ke-toan`      | `/finance`                                                                                             | `dept/accounting`                                                         |
| `phong/ban-giam-doc` | `/exec`                                                                                                | `core/exec`, `core/approvals`                                             |
| `nen-tang`           | `/admin`, `(app)`, `(manager)`, `(public)`, `print`, đăng nhập, `/phan-cong-viec`, `/gop-y`, thông báo | phần còn lại của `core/*`, `modules/workflow`, `src/server`, `src/events` |

`nen-tang` còn giữ mọi thứ nhiều phòng cùng dùng: `src/components/{kit,erp,shadcn,ui,workspace}`,
`src/workspaces`, `src/proxy.ts`, `globals.css`, `package.json`, `CLAUDE.md`,
**`supabase/migrations`** và `src/lib/database.types.ts`. File trong `src/lib` theo phòng dùng
nó; từ hai phòng trở lên dùng thì thuộc `nen-tang`. QC chưa có khu riêng: tạm theo
`phong/thong-ke`, khi mở khu thì thêm `phong/qc`.

**Đường đi của một việc** (khi đã bật):

1. Gộp `origin/main` vào nhánh phòng, rồi tách nhánh việc `<phòng>/<việc>-<mmdd>`, ví dụ
   `kho/chot-ky-1227`. ĐỪNG đặt `phong/kho/<việc>`: git không cho một tên vừa là nhánh vừa
   là thư mục.
2. Xong việc → PR vào nhánh phòng → xoá nhánh việc.
3. Người của phòng xem ổn → PR nhánh phòng vào `main`. Gộp sau MỖI việc xong hoặc ít nhất
   mỗi tuần, không dồn tới cuối. Nhánh phòng giữ lại, không xoá. Dùng merge commit, KHÔNG
   squash: squash nhánh sống lâu thì lần gộp sau xung đột lại đúng phần đã gộp.
4. Việc chạm phần `nen-tang`: tách phần đó ra, gộp vào `main` TRƯỚC, các phòng lấy về rồi
   làm tiếp. Việc trải hai phòng: để ở phòng khởi xướng, ghi phòng kia vào PR.
5. Lỗi gấp trên bản đang chạy: tách `gap/<việc>-<mmdd>` thẳng từ `main`, gộp lại `main`,
   rồi các nhánh phòng lấy về.
