---
paths:
  - 'src/modules/dept/production/**'
  - 'src/app/api/dept/production/**'
  - 'src/app/**/production/**'
  - 'src/components/production/**'
  - 'src/lib/{stage-,line-stage-,wip-,khoi-luong,shaping-}*'
  - 'src/app/**/kehoach-sx/**'
  - 'src/app/**/thongke/lsx/**'
  - 'src/app/**/thiet-lap/**'
  - 'src/lib/{vao-viec-sx,thu-tu-cong-doan,lo-trinh-sp}*'
---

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
