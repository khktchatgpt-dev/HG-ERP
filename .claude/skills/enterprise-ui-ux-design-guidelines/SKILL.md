---
name: enterprise-ui-ux-design-guidelines
description: Use when a user designs, implements, or reviews enterprise UI/UX for ERP, CRM, HRM, WMS, accounting, admin dashboards, data tables, forms, navigation, or approval workflows. Áp dụng cho thiết kế, cải tiến và đánh giá giao diện phần mềm quản lý, bảng dữ liệu, nhập liệu, đối soát và phê duyệt nội bộ.
---

# Enterprise UI/UX Design Guidelines

Ưu tiên **hoàn thành đúng nghiệp vụ trước, tránh mất dữ liệu thứ hai, rồi mới rút ngắn thời gian**. Đánh giá mọi màn hình theo công việc thực tế của người dùng, kể cả luồng lỗi và phục hồi. Dùng ngôn ngữ của người yêu cầu và thuật ngữ nghiệp vụ của sản phẩm.

**Khi không áp dụng:** Không dùng bộ quy chuẩn mật độ cao này cho landing page marketing, trang tin/biên tập hay ứng dụng giải trí tiêu dùng.

## Xác định bài toán

Đọc yêu cầu, màn hình hoặc mã hiện có và quy ước thiết kế của dự án trước khi đề xuất. Xác định **ai làm gì, với dữ liệu nào, tần suất bao nhiêu, trên thiết bị nào, hậu quả nếu sai**. Hỏi trước khi tiếp tục nếu thiếu thông tin làm thay đổi quyết định quan trọng — chẳng hạn quyền/hạn mức duyệt, quy tắc đa tiền tệ, hoặc giao dịch sau khi ghi sổ có hoàn tác được không. Với chi tiết nhỏ, nêu rõ giả định và tiếp tục.

Phân loại rõ các quyết định dễ gây tranh cãi:

| Mức | Căn cứ | Ví dụ |
|---|---|---|
| **MUST — bắt buộc** | Yêu cầu nghiệp vụ đã xác nhận, tính toàn vẹn dữ liệu, bảo mật hoặc chuẩn tiếp cận áp dụng | Chặn gửi trùng; phân biệt đã lưu với đang chờ |
| **SHOULD — nên dùng** | Giảm rõ rệt lỗi hoặc công sức cho tác vụ chính | Giữ bộ lọc, sắp xếp và tiêu điểm khi quay lại từ chi tiết |
| **MAY — tùy ngữ cảnh** | Có đánh đổi về diện tích màn hình, độ phức tạp hoặc chi phí | Sidebar thu gọn, xuất Excel/CSV, chuyển mật độ gọn/thoáng |
| **VALIDATE — cần kiểm chứng** | Sở thích, ngưỡng hoặc giả định hành vi chưa có bằng chứng | “Kế toán quen Excel muốn thấy mọi cột cùng lúc” |

Khi bên liên quan đề xuất một con số (giới hạn mục menu, số click, số cột), phân biệt **giả thuyết cần thử nghiệm** với **ràng buộc sản phẩm đã chốt**. Ghi rõ nguồn gốc ràng buộc và chi phí đánh đổi — không gán con số tùy ý cho một định luật tâm lý học.

## Tra nhanh theo nhiệm vụ

| Nhu cầu | Quyết định khởi điểm | Cách kiểm tra |
|---|---|---|
| Tự phục vụ, ít nhóm, nhãn ngắn | Menu ngang, lối vào trực tiếp | Người mới có tìm đúng tác vụ mà không cần hướng dẫn? |
| Thường xuyên đổi chức năng sâu | Sidebar thu gọn theo nghiệp vụ, đánh dấu vị trí hiện tại + tìm kiếm toàn cục/phím tắt | Quay lại có giữ đúng danh sách, bộ lọc và tiêu điểm? |
| Nhiều phân hệ có nhóm chức năng riêng | Thanh chọn phân hệ trên cùng + sidebar theo ngữ cảnh + mục gần đây/đã ghim | Sau khi chuyển phân hệ có còn biết rõ mình đang ở đâu? |
| Đối chiếu nhiều bản ghi | Bảng có cột định danh ghim cố định, panel/drawer chi tiết mở theo nhu cầu, cấu hình cột đã lưu | Có so sánh được hai dòng mà không phải nhớ số liệu? |
| Nhập chứng từ liên tục | Thứ tự bàn phím theo nghiệp vụ, “Lưu và tạo tiếp”, kiểm lỗi tại chỗ | Có thể nhập, sửa lỗi và lưu mà không dùng chuột? |
| Phê duyệt nhiều cấp | Tóm tắt quyết định, ngoại lệ/cảnh báo, lịch sử và hành động theo quyền | Có nhận ra đúng đối tượng, số tiền/tiền tệ và hậu quả trước khi duyệt? |
| Dashboard vận hành | Chỉ số có đơn vị, kỳ, thời điểm cập nhật và đường mở đúng tập bản ghi gốc | Nhấn vào chỉ số bất thường có mở đúng tập dữ liệu cần xử lý? |

## Nguyên tắc cốt lõi

### Điều hướng và phân cấp thị giác

- **Cấu trúc theo nghiệp vụ:** Nhóm chức năng theo cách người dùng gọi công việc. Giữ nhất quán nhãn, cặp biểu tượng kèm nhãn, vị trí hành động và thứ tự quy trình giữa các phân hệ. Chỉ thêm breadcrumb khi cần định vị trong phân cấp.
- **Lối tắt cho hệ thống sâu:** Với ERP/quản trị nhiều phân hệ, kết hợp điều hướng có cấu trúc với tìm kiếm toàn cục, mục gần đây hoặc mục yêu thích thay vì ép nén chức năng không liên quan vào menu nông.
- **Phân cấp rõ ràng & kỷ luật màu cảnh báo:** Dùng khoảng cách, đường viền và tiêu đề để nhóm trường liên quan. Dành độ nổi bật cao nhất cho hành động chính hoặc ngoại lệ cần xử lý. Tái sử dụng thành phần và vai trò màu sẵn có của dự án — chỉ dùng màu đỏ/nguy hiểm cho lỗi nghiêm trọng hoặc thao tác phá hủy để tránh nhờn cảnh báo.
- **Giữ thông tin ra quyết định trong tầm nhìn:** Không giấu dữ liệu cốt lõi sau nhiều lần bấm. Chỉ thu gọn chi tiết phụ; nếu vùng bị thu gọn có lỗi nhập liệu, hiện số lỗi và tự mở tới đúng trường khi người dùng chọn lỗi.
- **Kiểm tra đa ngôn ngữ và khung nhìn:** Thử nhãn tiếng Việt dài, màn hình hẹp và mức phóng to 200%. Sidebar đánh đổi chiều ngang; thanh trên đánh đổi chiều cao. Trên màn hình nhỏ, giữ định danh, trạng thái và hành động thiết yếu; gói cuộn ngang trong vùng bảng khi cần đối chiếu hai chiều.

### Bảng dữ liệu, lọc và thao tác hàng loạt

- **Cột mặc định theo nhiệm vụ & hiển thị số chính xác:** Mặc định chỉ hiện cột cần để ra quyết định; cung cấp bộ chọn cột, chế độ xem đã lưu và tùy chọn mật độ (gọn/thoáng) cho vai trò quen bảng tính. Căn phải số với chữ số đều độ rộng (`tabular-nums`), ghi rõ đơn vị, tiền tệ và kỳ; phân biệt `0` với thiếu dữ liệu (`—`).
- **Sắp xếp và tổng hợp:** Sắp xếp theo giá trị gốc thay vì chuỗi đã định dạng. Tách bạch **tổng trang**, **tổng đã chọn** và **tổng toàn bộ kết quả lọc** (tách theo từng tiền tệ nếu có nhiều loại tiền).
- **Trạng thái lọc và tính liên tục:** Hiện rõ bộ lọc đang áp dụng kèm nút xóa lọc. Giữ vị trí cuộn, thứ tự sắp xếp, bộ lọc và tiêu điểm bàn phím khi quay về từ màn chi tiết. Cân nhắc ghim cột định danh và lưu cấu hình cho công việc lặp lại.
- **Phạm vi chọn hàng loạt minh bạch:** Luôn ghi rõ tập chọn thuộc **trang hiện tại hay toàn bộ kết quả lọc**, kèm số lượng và ngoại lệ bị loại trừ. Khi đổi bộ lọc, xóa lựa chọn kèm thông báo hoặc yêu cầu xác nhận lại phạm vi — không âm thầm mở rộng hay giữ chéo tập đã chọn.
- **Xác nhận tác động lớn và lỗi cục bộ:** Trước thao tác khó đảo ngược, hiện tóm tắt đối tượng, số lượng, giá trị theo từng tiền tệ và hậu quả. Sau xử lý, tách bạch bản ghi **thành công**, **thất bại** và **chưa rõ kết quả**. Chỉ thử lại bản ghi xác định chưa xử lý — không gửi lại mù quáng cả lô.
- **Xuất dữ liệu có phạm vi và phân quyền:** Xác định rõ phạm vi dòng, cột và quyền RBAC khi xuất. Không suy ra quyền xuất dữ liệu từ việc nhìn thấy bảng hay một nút bấm.

### Biểu mẫu, phê duyệt và phản hồi

- **Trường nhập rõ ràng & định dạng theo đơn vị:** Dùng nhãn cố định (không chỉ dùng placeholder), đánh dấu bắt buộc có giải thích, định dạng mẫu và giá trị mặc định kiểm chứng được. Tuân theo cấu hình đơn vị cho ngày, số, tiền tệ và múi giờ; làm rõ dữ liệu mơ hồ trước khi lưu.
- **Báo lỗi hành động được & bảo vệ bản nháp:** Thông báo lỗi phải chỉ rõ trường, nguyên nhân và cách sửa cụ thể. Giữ nguyên dữ liệu hợp lệ khi người dùng sửa lỗi. Cảnh báo trước khi rời bản nháp chưa lưu. Chỉ báo “đã lưu” khi có xác nhận từ máy chủ.
- **Tách bạch 5 trạng thái vận hành:** Phân biệt rõ **đang tải**, **chưa có dữ liệu**, **không khớp bộ lọc**, **không có quyền** và **lỗi tải** — mỗi trạng thái đi kèm hành động phục hồi tương ứng (tạo mới, bỏ lọc, xin cấp quyền hoặc thử lại).
- **Chống gửi trùng và xung đột đồng thời:** Khóa/chặn gửi lặp khi yêu cầu đang xử lý. Nếu mất phản hồi mạng, giữ nguyên dữ liệu đã nhập và kiểm tra trạng thái giao dịch trước khi gửi lại. Khi bản ghi đã thay đổi đồng thời, hiển thị khác biệt để đối chiếu thay vì ghi đè âm thầm.
- **Góc nhìn theo vai trò phê duyệt:** Người tạo cần biết bước hiện tại và người xử lý tiếp theo (dạng timeline/stepper); người duyệt cần căn cứ, cảnh báo vi phạm và hệ quả; người giám sát/kiểm toán cần ngoại lệ và lịch sử trong phạm vi được phép. Nếu quyền hoặc khả năng hoàn tác chưa rõ, ghi thành câu hỏi nghiệp vụ cần chốt.

### Khả năng tiếp cận trên web (WCAG 2.2 AA)

Dùng **WCAG 2.2 AA** làm mục tiêu mặc định nếu dự án chưa quy định chặt hơn. Đây là các kiểm tra trọng tâm bắt buộc, chưa thay thế một đợt đánh giá tuân thủ đầy đủ.

- **Đo tương phản thực tế theo từng bề mặt và trạng thái:** Đo cặp màu chữ/nền thực tế ở mọi trạng thái tương tác. Chữ thường tối thiểu **4.5:1**, chữ lớn **3:1** (từ 18 pt hoặc 14 pt đậm), thành phần trực quan nhận biết điều khiển/trạng thái tối thiểu **3:1** so với màu kề. Không làm tròn lên để kết luận đạt.
- **Ví dụ bẫy tương phản thường gặp:** Các màu trạng thái xanh lá/cam hay dùng như `#16A34A` (≈3.30:1) và `#EA580C` (≈3.56:1) không đạt 4.5:1 cho chữ thường trên `#FFFFFF`; có thể thay bằng `#15803D` (≈5.02:1) và `#C2410C` (≈5.18:1), đạt chuẩn trên cả `#FFFFFF` lẫn `#F3F4F6`. Ngay cả màu đạt trên nền trắng như `#DC2626` hay `#6B7280` (4.83:1 trên `#FFFFFF`) vẫn tụt xuống 4.39:1 trên nền xám `#F3F4F6`. Luôn đo lại khi đổi màu nền và luôn kèm chữ hoặc biểu tượng ngoài màu sắc.
- **Kích thước vùng bấm:** Đảm bảo vùng tương tác tối thiểu **24 × 24 CSS px** (hoặc thỏa ngoại lệ khoảng cách hợp lệ của tiêu chí WCAG 2.5.8). Đo theo vùng nhận thao tác, không đo theo kích thước hình vẽ icon.
- **Bàn phím và công nghệ hỗ trợ:** Kiểm tra hoàn thành trọn luồng chỉ bằng bàn phím: đi tới tác vụ, mở/đóng menu, sửa lỗi, xác nhận và trả tiêu điểm về vị trí hợp lý. Tiêu điểm phải nhìn thấy rõ, không bị thanh cố định che khuất hoàn toàn. Không giấu thông tin thiết yếu sau thao tác hover. Kiểm tra tên điều khiển dễ tiếp cận, tiêu đề cột và thông báo trạng thái với công nghệ hỗ trợ khi có thể.

## Ví dụ: duyệt hóa đơn sau khi lọc

Kế toán lọc được 200 hóa đơn, trang đầu có 25 dòng. Ô chọn ở tiêu đề chọn 25 dòng. Thanh hành động ghi **“Đã chọn 25 hóa đơn trên trang này”**, kèm lựa chọn tách biệt theo quyền **“Chọn cả 200 kết quả đã lọc”**.

Nếu giữ 25 dòng, hộp thoại xác nhận nêu **“Duyệt 25 hóa đơn · 320.000.000 ₫”** (tổng tính từ đúng tập chọn, tách theo từng tiền tệ nếu có nhiều loại tiền) và nêu rõ khả năng hoàn tác. Nếu 23 thành công, 2 đã thay đổi đồng thời, hiển thị **“Đã duyệt 23/25. Xem 2 hóa đơn cần đối chiếu”**. Mở hai bản ghi đó hiển thị khác biệt giữa bản cũ và hiện tại để kiểm tra lại. Không gửi lại cả lô.

**Nghiệm thu:** 175 hóa đơn ngoài trang không đổi; 23 hóa đơn đã duyệt không bị duyệt lặp; người dùng mở và đối chiếu được 2 bản ghi còn lại chỉ bằng bàn phím mà không mất bộ lọc.

## Lỗi thường gặp và dấu hiệu cần xem lại

| Lập luận hoặc dấu hiệu | Điều cần làm |
|---|---|
| “Miller giới hạn 7 mục; Hick yêu cầu ít mục nhất” | Nhận diện khác ghi nhớ ngắn hạn. So sánh nhóm có nhãn rõ với chi phí mở thêm cấp điều hướng. |
| “Quá 3 click là thất bại” | Đo thời gian, tỷ lệ hoàn thành đúng và số lần đi nhầm. Giữ các bước xác nhận giúp chặn lỗi tốn kém. |
| “Fitts chứng minh sidebar luôn tốt hơn” | So sánh khoảng cách di chuyển, vùng bấm và diện tích nội dung trên màn hình thực tế của người dùng. |
| “Người Việt quen Excel nên phải hiện hết mọi cột” | Thử với từng vai trò trên dữ liệu đại diện và đo lỗi đối chiếu; kết hợp cột mặc định gọn với bộ chọn cột và chế độ xem đã lưu thay vì suy từ tuổi hay quốc tịch. |
| “Giao diện đẹp nên dễ dùng” | Kiểm tra cả tác vụ lặp lại hàng ngày, trạng thái lỗi, xung đột đồng thời và khả năng phục hồi. |

## Kết quả theo yêu cầu

- **Thiết kế:** nêu vai trò, tác vụ chính, câu hỏi nghiệp vụ còn mở/giả định, bố cục và luồng chính; minh họa bằng dữ liệu mẫu, trạng thái ngoại lệ/trống và tiêu chí nghiệm thu quan sát được.
- **Đánh giá:** ưu tiên nguy cơ sai giao dịch hoặc mất dữ liệu trước, rồi đến chặn tác vụ, tốn công và thẩm mỹ. Mỗi phát hiện theo cấu trúc **bằng chứng/vị trí → tác động → sửa cụ thể → cách kiểm tra**. Phân biệt rõ lỗi quan sát trực tiếp với rủi ro suy đoán từ ảnh/mô tả tĩnh.
- **Triển khai:** tái sử dụng thành phần hiện có, thực hiện thay đổi trong phạm vi yêu cầu và chạy kiểm thử cả luồng chính lẫn ít nhất một trường hợp lỗi. Báo rõ đã kiểm tra gì, phần nào chưa chạy được. Không bịa số liệu cải thiện hoặc kết quả thử người dùng.

## Nguồn đối chiếu

- Nielsen Norman Group: [Trí nhớ và menu](https://www.nngroup.com/articles/short-term-memory-and-web-usability/), [quy tắc 3 click](https://www.nngroup.com/articles/3-click-rule/), [điều hướng dọc](https://www.nngroup.com/articles/vertical-nav/).
- W3C: [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [tương phản chữ 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [kích thước vùng bấm 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).
