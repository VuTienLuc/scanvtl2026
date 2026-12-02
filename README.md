# Chấm Phiếu VTL

Tác giả: Thầy Vũ Tiến Lực – Trường THPT Nguyễn Hữu Cảnh.

Ứng dụng một file HTML của thầy Vũ Tiến Lực (THPT Nguyễn Hữu Cảnh) để chấm bài trên điện thoại:

- Phiếu ngang 20 · 6 · 6 câu: máy đọc ô tô bằng camera, không cần AI.
- Phiếu dọc A5 và mẫu khác: AI đọc (Claude hoặc Gemini).
- Chấm tự luận Văn, Toán theo hướng dẫn chấm.
- Quản lý lớp, sổ điểm nhiều bài, báo cáo PDF cả lớp, gửi điểm qua Gmail.

## Các file

| File | Dùng để |
|---|---|
| `index.html` | Toàn bộ ứng dụng |
| `Code.gs` | Mã Apps Script dán vào Google Sheet (lưu điểm, đồng bộ nhiều máy, gửi Gmail) |
| `phieu/` | Phiếu trả lời và giấy làm bài để in |
| `icons/`, `manifest.webmanifest` | Biểu tượng app, cài lên màn hình chính điện thoại |
| `version.json` | Số phiên bản; app đọc file này để tự cập nhật |

## Triển khai Cloudflare

Workers & Pages → Create → Import a repository → chọn repo này.
Build command: để trống · Deploy command: `npx wrangler deploy` · Path: `/`.
Cấu hình nằm trong `wrangler.jsonc` (trang tĩnh). Mỗi lần đẩy code mới lên nhánh `main`, Cloudflare tự triển khai lại.

App tự kiểm tra `version.json` khi mở, khi quay lại app và 20 phút một lần. Có bản mới mà chưa có phiếu nào trong phiên chấm thì app tự tải lại; đang chấm dở thì chỉ báo, thầy cập nhật trong Cài đặt.
