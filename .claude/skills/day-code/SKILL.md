---
name: day-code
description: Đưa một phần việc đã xong lên GitHub và main của HG-ERP đúng quy tắc - gộp main mới, kiểm tra, build, quét dữ liệu nhạy cảm rồi mới đẩy. Dùng khi chủ dự án bảo "đẩy code", "đưa lên main", "gộp main".
---

# Đẩy mã

Luật gốc: mục "Đẩy mã lên GitHub" trong `CLAUDE.md`. Chỉ đẩy `main` khi chủ dự án đã bảo.

1. `git fetch`; làm trên worktree tách từ `origin/main`. Thư mục chính hay có việc dở của phiên
   khác: chỉ lấy đúng file của việc này.
2. `git add` từng file. Đọc `git diff --cached --stat` xem có file lạ không.
3. Quét diff: khoá, mật khẩu kể cả dạng băm, danh sách người / nhà cung cấp, giá, file sao lưu.
   Có thì dừng.
4. Có migration: so số với `origin/main`; nói rõ đã áp lên DB chưa. Mã cần cột mới mà DB chưa áp
   thì chưa đẩy.
5. Typecheck, lint, test sạch (nếu `kiem-thu` chưa chạy trên đúng bản này), rồi build. Build chạy
   nền và chạy riêng. Worktree không có `node_modules`: đặt `HG_TURBOPACK_ROOT=D:\HG-ERP`.
6. Commit: `feat(kho): …`, một commit một phòng.
7. `git fetch` lần nữa. `main` có commit mới thì gộp vào, chạy lại phần kiểm liên quan.
8. `git push origin HEAD:main`, không `--force`. Kiểm `origin/main` đúng commit vừa đẩy.
9. Báo mã commit rồi dừng, không ngồi theo dõi deploy.

Dọn worktree: `git worktree remove` không `--force`; không `rm -rf` `.next` hay `node_modules`
(có liên kết tới gói thật của thư mục chính).
