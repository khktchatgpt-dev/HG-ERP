---
paths:
  - 'src/modules/dept/production/**'
  - 'src/app/api/dept/production/**'
  - 'src/app/**/production/**'
  - 'src/components/production/**'
  - 'src/lib/{stage-,line-stage-,wip-,khoi-luong,shaping-}*'
  - 'src/app/**/thongke/**'
  - 'src/lib/{phieu-,trang-phieu,so-theo-ngay,pgt-}*'
---

## Thống kê sản xuất — ghi sổ, giao nhận, hồ sơ lệnh, báo cáo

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
