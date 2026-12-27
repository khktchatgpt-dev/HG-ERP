---
name: lam-viec
description: Chạy một việc của HG-ERP theo đội từ yêu cầu tới kết quả - phân tích, thiết kế, viết mã, kiểm thử, soát, phát hành. Dùng khi người dùng gõ /lam-viec, nói "làm theo đội", hoặc giao một tính năng cỡ vừa trở lên.
---

# Làm một việc theo đội

Phiên chính là trưởng nhóm kiêm lập trình: nói chuyện với chủ dự án, giao việc, viết mã. Agent
phụ không thấy cuộc trò chuyện, nên mỗi lần giao phải kèm: yêu cầu nguyên văn, quyết định đã
chốt, đường dẫn worktree, tiêu chí xong.

## Chọn cỡ trước

| Cỡ  | Ví dụ                                 | Chạy                                   |
| --- | ------------------------------------- | -------------------------------------- |
| Nhỏ | Đổi chữ, thêm một cột, sửa lỗi rõ chỗ | Phiên chính tự làm; kiểm tra khi xong  |
| Vừa | Một màn, một luồng, một API mới       | Đủ các bước dưới                       |
| Lớn | Nhiều phòng, nhiều màn                | Chia thành các việc vừa, làm từng việc |

## Các bước

1. **Nhận việc**: nói lại yêu cầu trong một câu. Điều gì đọc mã trả lời được thì đừng hỏi.
2. **Phân tích** → `phan-tich`. Có câu phải hỏi thì hỏi gộp một lần, kèm đề xuất.
   Việc về cảnh báo hay số liệu: đếm trên dữ liệu thật (chỉ đọc) trước khi thiết kế. Đề bài
   sai thì nói ngay với chủ dự án và đổi hướng, đừng làm cho xong.
3. **Thiết kế** → `thiet-ke`, chỉ khi giao diện đổi đáng kể. Tóm tắt cho chủ dự án rồi làm tiếp;
   chỉ dừng chờ khi có hai hướng khác hẳn nhau hoặc họ xin xem bản vẽ.
4. **Viết mã**: phiên chính, trên nhánh và worktree riêng tách từ `origin/main`. Xong một bước
   xem được thì dừng cho chủ dự án xem màn thật; chưa chạy test ở bước này.
5. **Kiểm thử + soát** khi mã đã xong: gọi `kiem-thu` và `ra-soat` CÙNG LÚC. Lưu diff ra file cho
   `ra-soat` đọc. Trong lúc hai vai chạy, cây mã phải đứng yên: không sửa mã, không để file
   tạm trong `src/`.
6. **Sửa**: xử lý lỗi chặn gộp, chạy lại phần liên quan. Hai vòng chưa xong thì dừng, báo thật.
7. **Báo kết quả**: làm được gì, cách xem, cái gì chưa kiểm, còn vướng gì.
8. **Phát hành**: chỉ khi chủ dự án bảo → skill `day-code`.

**Xem màn khi không có phiên đăng nhập**: test tạm gọi thẳng `page.tsx` với `authService` giả,
`renderToStaticMarkup` ra HTML kèm CSS của khu, chụp bằng Edge headless ở 1280 và 375. Dữ liệu
thật, chỉ đọc; xoá test tạm ngay sau đó. Cách này không thử được bấm nút, phải nói rõ khi báo.

Không để hai agent cùng sửa một file. Kết quả agent báo là lời kể: tự mở mã kiểm điều quan trọng
trước khi nói lại. Migration áp lên DB thật và mọi lượt ghi dữ liệu thật phải hỏi trước.
