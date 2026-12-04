# Kế hoạch hoàn thiện Nhập/xuất kho · Đơn mua · Công nợ NCC cho Kế toán (26/11/2026)

Kế toán HG làm sổ sách ở **MISA** (chủ dự án xác nhận 26/11/2026). Vì thế kế hoạch này
THAY phần Đợt 1–3 của `docs/thiet-ke-cong-no-ncc.md` (11/09): hoá đơn NCC, phiếu chi,
đề nghị thanh toán **không dựng trên ERP** — chúng đã nằm ở MISA. ERP là **gốc của hàng
về / hàng ra / đơn mua**, Kế toán dùng ERP để (1) soát đủ và đúng chứng từ trong tháng,
(2) chốt kỳ kho, (3) chuyển sang MISA không gõ lại, (4) đối chiếu công nợ hai bên.

## 0. Số đo 26/11/2026 (DB thật, script chỉ đọc)

| Đo | Số | Nghĩa với Kế toán |
| --- | --- | --- |
| Phiếu nhập kho | 218 (T9 45 · T10 111 · T11 62) | Luồng nhập CHẠY thật |
| Phiếu xuất kho | 28, **toàn bộ tháng 10, tháng 11 = 0** | Sổ xuất thiếu → tồn ảo, giá xuất sai |
| Dòng nhập có đơn giá | 783 / 867 (84 dòng thiếu giá) | Giá trị kho thiếu |
| Phiếu nhập có "Số CT NCC" | 45 / 218, nội dung kiểu `9/11/26 HG-MT` = mã đơn HG | **Không có số hoá đơn** → không khớp được với MISA |
| Kỳ kho đã chốt | **0** | Chưa có giá xuất bình quân tháng nào |
| Đơn mua | 260 (179 đã về đủ · 5 về một phần · 21 chờ về), 27 đơn USD | Có đủ dữ liệu cam kết mua |
| Đơn trống điều khoản thanh toán | 49 / 260 | Không tính được hạn trả |
| NCC có số ngày nợ | 11 / 230 · có MST 140 / 230 | Tuổi nợ trống; MST là khoá ghép với MISA |
| Hoá đơn NCC · phiếu chi trên ERP | 0 · 0 | Đúng — làm ở MISA |

Kết luận: thứ chặn Kế toán KHÔNG phải thiếu màn mà **thiếu dữ liệu đúng** (xuất kho, số
hoá đơn, giá) và **thiếu đường sang MISA**.

## 1. Câu phải hỏi Kế toán TRƯỚC (bước 0 — không code)

| # | Câu | Quyết định cái gì |
| --- | --- | --- |
| H1 | MISA bản nào: **SME (cài máy)** hay **AMIS (online)**? | File Excel nhập khẩu hay nối API |
| H2 | Hiện đang gõ lại gì vào MISA: phiếu nhập kho? phiếu xuất? chỉ hoá đơn mua? | Bước nào làm trước ở Đợt 3 |
| H3 | MISA có giữ **sổ kho** (152/153) không, hay chỉ hoá đơn + công nợ 331? | Kho có hai sổ hay một; bên nào là gốc |
| H4 | Mã NCC / mã vật tư trên MISA là gì? Có trùng mã ERP không? | Bảng ghép mã |
| H5 | Hoá đơn NCC tới cùng hàng hay tới sau? Ai cầm hoá đơn — Kho hay Kế toán? | Ai ghi số hoá đơn lên phiếu nhập |
| H6 | Xin **một file mẫu nhập khẩu MISA** + một sổ chi tiết 331 xuất từ MISA | Dựng đúng cột ngay lần đầu |

## 2. Các đợt — mỗi đợt nghiệm thu được, làm xong một đợt rồi mới sang đợt sau

### Đợt 1 — Dữ liệu tháng đủ và đúng (nền, không cần MISA)

1. **Số hoá đơn NCC trên phiếu nhập**: ô riêng (ký hiệu · số · ngày HĐ), tách khỏi "Số CT
   NCC" đang bị điền mã đơn HG. Ai điền theo H5. Một hoá đơn trỏ nhiều phiếu được.
2. **Danh sách "chứng từ tháng còn thiếu"** cho Kế toán (chỉ xem): dòng nhập thiếu giá,
   phiếu nhập chưa có số HĐ, đơn trống điều khoản, tháng có nhập mà không có xuất. Mỗi
   dòng trỏ thẳng tới phiếu/đơn để bộ phận giữ nó sửa — Kế toán không sửa kho (chốt
   26/11).
3. **Việc vận hành, không code**: Kho nhập bù phiếu xuất tháng 11 (đường "nhập bù" đã có,
   giữ ngày lùi); Cung ứng khai điều khoản cho 49 đơn + số ngày nợ NCC đang có nợ.

Nghiệm thu: tháng 10 không còn dòng nào trong danh sách thiếu.

### Đợt 2 — Chốt kỳ kho (tính năng đã có, đem vào dùng)

4. Kế toán trưởng chốt **T9 → T10** bằng màn chốt kỳ sẵn có (0297/0300): ra đơn giá
   bình quân tháng, giá trị xuất theo lệnh, tồn cuối. Ghi lại vướng mắc thật khi chốt
   lần đầu — chỉ sửa màn nếu chốt thật lộ ra lỗi.

Nghiệm thu: T10 chốt xong, tồn cuối giá trị khớp sổ 152 của MISA (hoặc ra danh sách lệch).

### Đợt 3 — Cầu nối sang MISA (theo H1–H4, H6)

5. **Bảng ghép mã**: cột "Mã MISA" ở NCC và vật tư (ghép NCC trước bằng MST — 140/230
   đã có).
6. **Xuất phiếu nhập tháng** đúng mẫu nhập khẩu MISA (chứng từ mua hàng nhập kho: NCC,
   số HĐ, vật tư, SL, đơn giá, VAT).
7. **Xuất phiếu xuất tháng có giá** từ bản chốt kỳ (chỉ khi H3 = MISA giữ sổ kho).

Nghiệm thu: Kế toán nhập khẩu một tháng vào MISA không phải sửa tay dòng nào.

### Đợt 4 — Đối chiếu công nợ NCC ERP ↔ MISA

8. Nạp **sổ chi tiết 331 xuất từ MISA** (Excel) vào màn Công nợ NCC theo tháng: mỗi NCC
   bày phát sinh ERP (hàng về) cạnh phát sinh MISA (hoá đơn) + đã trả + dư cuối của MISA,
   lệch thì chỉ ra phiếu nào. Cọc / trả trước đọc từ MISA, ERP không ghi phiếu chi.

Nghiệm thu: T10 mọi NCC hoặc khớp, hoặc có lý do lệch chỉ tới từng phiếu.

### Đợt 5 — Đơn mua nhìn từ Kế toán (sau cùng, khi điều khoản đã đủ)

9. **Dự kiến chi tiền**: đơn đã về + điều khoản → ngày đến hạn theo tuần; đơn duyệt chưa
   về = cam kết sắp phát sinh. Chỉ làm khi số đơn trống điều khoản ≈ 0.

## 3. Không làm

- Hoá đơn NCC, phiếu chi, đề nghị thanh toán, sổ quỹ, bút toán, thuế trên ERP — MISA.
- Kế toán sửa / duyệt phiếu kho (chốt 26/11: chỉ giám sát, giữ chốt kỳ).
- Giá trên phiếu nhập/xuất in (chốt 14/11: phiếu kho không ghi giá — giá ở bản chốt kỳ).
- Màn mới trước khi H1–H6 có câu trả lời.
