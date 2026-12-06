✅ màn + máy chủ chặn; đơn đã có phiếu nhập thì menu không cho huỷ (đúng) |✅ |✅; lưới "Từng dòng" bày cả phiếu đã đảo → ❌ đã sửa |✅ 400 "đã được xử lý rồi" |✅ |✅ PXK-0068 → PNK-0285 |❌ đã sửa: sự cố của phiếu đã đảo treo "chờ quyết" mãi |✅ chặn, nêu mã |✅ PNK-0286 → PXK-0069 |❌ NẶNG, đã sửa: hai lượt cùng lúc làm khu chờ âm −5 |✅ |❌ đã sửa (dòng tồn không tự cập nhật) |✅ "Khu chờ chỉ còn 5" |✅ |⚠️ cho để nguyên ở KHOA-01, không cảnh báo |❌ đã sửa (mở một phần làm ẩn cả lô) |✅ |✅ PNK-0287: Hàng chờ gắn đúng đơn, Chứng từ kho "1 lệch chờ quyết" |✅ giá 70.000 |✅ |✅ PNK-0287 giá 0 → mở khoá DCK-0017 |✅ PXK-0070; câu "số đã về của đơn giảm" sai với mã ngoài đơn → ❌ đã sửa (cả hai phía) |✅ giá 0, sự cố tự đóng |❌ đã sửa (`lechVuotConCho`) |✅ |✅ |✅ PNK-0288 "3 đơn vị vào khu chờ · 2 sự cố" |✅ |✅ |✅ PXK-0066/0067 |✅ |✅ hai bước; câu gợi ý sai khi dòng ĐÃ chốt → ❌ đã sửa |✅ ⚠️ sự cố không tự đóng khi dòng đã đủ — Cung ứng đóng tay |✅ "Nhận đủ tất cả" bỏ qua dòng đã chốt thiếu / đã đủ |✅ hộp hỏi; Ctrl+Enter trong ô số NCC cũng chốt |✅ PNK-0283 → 0284 |✅ PNK-0283, số NCC THU-0319-01 + ảnh |# Kiểm thử nhận hàng Kho ↔ Cung ứng (06/12/2026)

Phạm vi: luồng nhận hàng theo đơn mua sau đợt B1–B5 (kế hoạch
`UTAagKxh2Sd3xCQiJP9GN6`) + "Thêm vào đơn", "Khoá" ở Tồn kho, giá 0 cho hàng cho
không. Kiểm trên màn thật (localhost, DB thật), tài khoản quản trị đóng cả hai vai.

## Dữ liệu thử — cô lập khỏi số thật

- NCC riêng: **NCC THỬ NGHIỆM — Claude 06/12** (không lẫn công nợ NCC thật).
- Vật tư riêng: **TEST-NH01…TEST-NH06** (không làm lệch giá bình quân / tồn mã thật).
- Đơn ngoài lệnh, tạo bằng service rồi đặt thẳng "Đã duyệt" (bỏ bước gửi Giám đốc
  để không bắn thông báo cho người thật).
- Xong thì đảo hết phiếu, huỷ đơn, ngừng NCC + vật tư thử (không xoá — sổ giữ vết).

Đơn thử: **PO-2026-0319** (id `033a4983-98f0-4ff0-ba5b-1ecef478f3f5`), NCC id `3653937b-…`. Script dựng: `scripts/_tmp/tao-don-test-1206.ts`.

| Dòng | Mã | ĐVT | SL đặt | Đơn giá | Dùng cho trường hợp |
| ---- | --- | --- | ------ | ------- | ------------------- |
| 1 | TEST-NH01 | Kg | 100 | 10.000 | A1–A4, E4, E5 |
| 2 | TEST-NH02 | Cái | 50 | 20.000 | B1 |
| 3 | TEST-NH03 | Cái | 40 | 30.000 | B2 |
| 4 | TEST-NH04 | Cây | 30 | 40.000 | B3, B4, B6–B10, D1–D4 |
| 5 | TEST-NH05 | Cây | 20 | 50.000 | B5 |
| — | TEST-NH06 | Kg | ngoài đơn | — | C1–C3, C6 |
| — | TEST-NH07 | Cái | ngoài đơn → thêm vào đơn | 70.000 khi thêm | C4, C5 |

## Trường hợp

Cột KQ: ✅ đúng · ❌ lỗi (đã sửa / còn) · ⚠️ đúng nhưng có điểm cần bàn.

### A · Luồng chính

| # | Trường hợp | Kỳ vọng | KQ |
| --- | --- | --- | --- |
| A1 | Nhận đủ một dòng, có số phiếu NCC + ảnh phiếu giao | Tồn cộng đúng, phiếu mang giá đơn, ảnh mở được từ trang đơn, Đã về "Nhận n dòng · đơn còn chờ" | |
| A2 | Nhận một dòng làm hai lần (từng phần) | Lần 1 đơn "partial", lần 2 dòng đủ; số "đã về" cộng dồn đúng | |
| A3 | Ghi sổ không có số phiếu NCC | Hộp hỏi "Ghi sổ không có số" / "Gõ số trước"; phiếu vào rổ thiếu số NCC | |
| A4 | Nhận hết mọi dòng | Đơn tự sang "Đã về đủ", Đã về ghi "Đủ · n dòng" | |

### B · Lệch trên dòng đơn

| # | Trường hợp | Kỳ vọng | KQ |
| --- | --- | --- | --- |
| B1 | Thiếu · NCC giao bù | Không đổi tồn, sự cố "thiếu" trên đơn, đơn còn chờ; Cung ứng "NCC đã giao bù" sau phiếu bù | |
| B2 | Thiếu · NCC không giao nữa | Sự cố nói "chờ Cung ứng đóng dòng"; Cung ứng chốt thiếu dòng → đơn tính đủ | |
| B3 | Sai quy cách → Chấp nhận dùng | Phần sai vào khu chờ (tồn khoá); Hàng chờ "Mở khoá"; mở khoá cất vào kệ chọn | |
| B4 | Hỏng → Trả NCC | Kho ghi phiếu trả từ khu chờ; "đã về" của dòng giảm, đơn quay về còn chờ | |
| B5 | Hỏng → NCC đổi hàng | Kho trả từ khu chờ; NCC giao lại bằng phiếu mới, dòng đủ | |
| B6 | Một dòng vừa đạt vừa hỏng | Phiếu có hai dòng sổ (đạt + khoá), câu báo tách "vào tồn" / "khu chờ" | |
| B7 | Đạt 0, chỉ có phần hỏng | Câu báo không nói "0 dòng · 0 đơn vị" | |
| B8 | Sai / hỏng không ghi chú | Chặn tại chỗ, nói thiếu ghi chú | |
| B9 | Lệch số lượng 0 hoặc trống | Chặn tại chỗ | |
| B10 | Đạt + lệch vượt SL còn chờ của dòng | Chặn / hỏi vượt (không âm thầm nhận vượt) | |

### C · Mã không có trong đơn

| # | Trường hợp | Kỳ vọng | KQ |
| --- | --- | --- | --- |
| C1 | NCC giao kèm, không tính tiền | Vào tồn dùng được, **giá 0**, sự cố tự đóng; giá trị tồn không đội lên | |
| C2 | Chưa rõ → Trả NCC | Khu chờ → Kho trả NCC → tồn về 0 | |
| C3 | Chưa rõ → Nhận không tính tiền | Dòng nhập được ghi **giá 0**; Kho mở khoá vào tồn | |
| C4 | Chưa rõ → Thêm vào đơn, đơn chưa có dòng mã đó | Câu chặn "bấm Sửa đơn thêm dòng trước", nút Đóng khoá | |
| C5 | Chưa rõ → Thêm vào đơn sau khi đã thêm dòng | Dòng sổ nối vào dòng đơn, mang giá đơn; đơn tính dòng đó đã về; lô mở khoá được | |
| C6 | Phiếu CHỈ có mã ngoài đơn | Hiện ở Đã về ("Chỉ mã ngoài đơn"), Chứng từ kho của đơn, Hàng chờ gắn đúng đơn | |
| C7 | Chọn mã ngoài đơn trùng mã đang có trong đơn | Không cho (phải ghi trên dòng đơn) hoặc cảnh báo | |

### D · Kho ở Hàng chờ / Tồn kho

| # | Trường hợp | Kỳ vọng | KQ |
| --- | --- | --- | --- |
| D1 | Mở khoá một phần lô | Phần còn lại vẫn ở khu chờ, lô vẫn hiện với lượng còn | |
| D2 | Mở khoá "Để nguyên ở KHOA-01" | Hàng dùng được nhưng nằm kệ khoá — xem có hợp lý / có cảnh báo | |
| D3 | Trả NCC một phần lô | Lượng còn lại đúng | |
| D4 | Trả / mở khoá vượt lượng đang chờ | Chặn, nói còn bao nhiêu | |
| D5 | Khoá lại từ Tồn kho (không gắn sự cố) | Lô hiện tab "Không gắn sự cố", mở khoá được | |
| D6 | Khoá vượt tồn kệ / lý do < 3 ký tự | Chặn tại chỗ | |
| D7 | Hai người cùng xử lý một lô (bấm trùng) | Lượt sau bị chặn, không âm khu chờ | |

### E · Sửa và đảo phiếu

| # | Trường hợp | Kỳ vọng | KQ |
| --- | --- | --- | --- |
| E1 | Đảo phiếu, lô khu chờ còn nguyên | Đảo được, tồn và trạng thái đơn về như trước | |
| E2 | Đảo phiếu khi lô đã mở khoá / đã trả | Chặn, nói vì sao và cách gỡ | |
| E3 | Đảo phiếu khi sự cố của phiếu còn mở | Xem sự cố có bị bỏ treo không | |
| E4 | Sửa số lượng (đảo rồi lập lại) | Phiếu mới đúng, đơn đúng | |
| E5 | Sửa thông tin (số phiếu NCC) | Không đổi tồn | |

### F · Trạng thái, quyền, số khớp nhau

| # | Trường hợp | Kỳ vọng | KQ |
| --- | --- | --- | --- |
| F1 | Đóng một sự cố hai lần (hai tab) | Lượt sau "đã xử lý rồi" | |
| F2 | Cung ứng xem đơn: dải Kho đã nhận, Chứng từ kho, cột Lệch · ảnh | Đúng số phiếu, số lệch chờ quyết, link ảnh | |
| F3 | Số trên tab Hàng chờ = số lô trong bảng; chip "Vướng ở Kho" = số đơn lọc ra | Hai số bằng nhau | |
| F4 | Nhận hàng vào đơn đã huỷ / chưa duyệt | Không nhận được | |

## Kết quả & lỗi đã sửa

Chạy 06/12/2026 trên PO-2026-0319: 8 phiếu nhập (PNK-2026-0283…0290), 13 phiếu xuất / đảo
(PXK-2026-0066…0075), 17 phiếu chuyển trạng thái (DCK-2026-0001…0017, thiếu 0014–0015 do lượt gỡ D7).

### Lỗi tìm ra và đã sửa (8)

| # | Lỗi | Sửa ở |
| --- | --- | --- |
| D7 | Hai người mở khoá / trả cùng một lô cùng lúc → cả hai lượt ghi, khu chờ âm, tồn dùng được dư ra | `blocked.service` `giuKhongAm`: ghi xong đếm lại, âm thì gỡ phiếu vừa ghi + 409 `STATUS_RACE` (test) |
| E3 | Đảo phiếu nhập thì sự cố Kho ghi kèm phiếu đó vẫn "chờ Cung ứng quyết" | `reverseDoc` → `poTrackingRepo.closeIssuesOfReversedDoc` (test) |
| F2 | Lưới "Từng dòng" của Giao nhận bày phiếu ĐÃ ĐẢO thành một đợt — cộng ngang ≠ Tổng nhận | `loadReceiptBatches` bỏ phiếu đã bị đảo (dùng chung cả Excel theo lệnh) |
| B10 | Đạt + lệch vượt số còn chờ của dòng không bị chặn | `lechVuotConCho` (test), hộp Ghi lệch + thanh chốt |
| D1 | Mở khoá một phần làm cả lô biến khỏi Hàng chờ tới khi tải lại | trừ lượng đã làm thay vì ẩn lô |
| D5 | Khoá ở Tồn kho xong dòng tồn + giá trị không cập nhật | `router.refresh()` |
| — | Đã về: phiếu có lô khu chờ đã xử lý vẫn "Sai / hỏng n dòng · ở khu chờ" | `con_khoa` theo tồn khoá thật (test) |
| B2/C2 | Câu gợi ý sai: "chốt thiếu dòng" khi dòng đã chốt; "số đã về của đơn giảm" với mã ngoài đơn | `dongDaChot`, `laNgoaiDon` / `po_line_id` |

### Điểm cần bàn — ĐÃ CHỐT VÀ SỬA (06/12/2026)

Chủ dự án chốt: **"hàng hỏng không tính là đã về, NCC giao bù khi giao thiếu hoặc hàng hỏng"**.

1. **Hàng khu chờ không tính là đã về** — `lib/po-khu-cho` (thuần, test) + `supply/khu-cho.repo` (`apKhuCho`):
   khu chờ của dòng = Σ nhập blocked − Σ xuất blocked, trừ khỏi `qty_received` của view ở MỌI chỗ đọc (đơn, Giao
   nhận, đợt về, công nợ, theo lệnh, NPL, Kho hàng về / đề nghị / biên bản). Dòng còn chờ → NCC giao bù. Mở khoá
   (DCK) ghi dòng đơn ở `ref_no = 'po_line:<id>'` (KHÔNG gắn `po_line_id` — ~25 chỗ đọc sổ theo dòng đơn sẽ coi
   nó là phiếu nhận), chia cũ trước (`chiaMoKhoa`), rồi cập nhật trạng thái đơn. Trả NCC từ khu chờ không đổi số
   đã về. Công nợ: hàng khu chờ không vào "chờ HĐ"; mở khoá vào với giá lô gốc.
2. Sự cố thiếu / hỏng / sai quy cách tự đóng khi phiếu giao bù làm dòng về đủ (`closeIssuesWhenLineFull`); hỏng
   mà NCC đã giao bù thì ghi "NCC đổi hàng … Kho trả lô lỗi về NCC" → Hàng chờ ra việc Trả NCC.
3. Ghi "giảm giá" khi đóng sự cố → cảnh báo tại chỗ: không đổi giá tồn / công nợ, dùng Điều chỉnh đơn.
4. Mở khoá chọn "Để nguyên ở KHOA-01" → cảnh báo lẫn với hàng khoá.
5. Chi tiết phiếu nhập (Kho + Cung ứng): lô đã xử lý ghi "Khu chờ · đã xử lý"; Chứng từ kho không cộng lẫn ĐVT.
6. Lưới "Từng dòng" bỏ phần nhập khu chờ khỏi cột đợt; mở khoá thành cột DCK → cộng ngang = Tổng nhận.
7. Menu Huỷ dùng cùng luật với server (`hasStock` = đã về + khu chờ).
8. Thông báo hàng về đã gỡ (b55c22cf, d78fa7dd).
9. `createReturnDoc` + `returnDocSchema` đã xoá.

Kiểm lại trên PO-2026-0320 (PNK-0291 hỏng NH01 3 / NH04 2 / NH05 1 + thiếu NH02 4 → Trả NCC PXK-0076, mở khoá
DCK-0018, giao bù PNK-0292, trả lô đổi PXK-0077): đơn "Về một phần" tới khi giao bù, sau đó "Đã về đủ"; ba sự cố tự
/ tay đóng đúng; mọi dòng đã về = đặt.

### Dọn dữ liệu

Tồn TEST-NH01…07 về 0 (đảo PNK-0285 = PXK-0073; phần còn lại trả NCC PXK-0075 theo kệ, kèm giá; PXK-0074 ghi
nhầm đường không kệ đã đảo bằng PNK-0290). Đơn PO-2026-0319 **Đã huỷ**; NCC thử + 7 vật tư thử **ngừng dùng**
(không xoá — sổ giữ vết). Phiếu PNK-0283 / 0287 không đảo được (lô khu chờ đã xử lý — đúng luật E2).
