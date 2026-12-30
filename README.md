# Luyện thi TOEIC cá nhân

Ứng dụng web tĩnh (Vite + Preact + TypeScript) dùng để làm đề, chấm điểm, xem đáp án, dịch tiếng Việt, giải thích và transcript cho bộ đề TOEIC 2019–2027. Tệp audio không lưu trong repository mà được nạp cục bộ từ máy người dùng.

## Cấu trúc chính

- `scripts/scan.py`: quét thư mục nguồn `D:\Toeic` và tạo `data/manifest.json`.
- `scripts/extract.py`: trích xuất câu hỏi, đáp án, nghĩa tiếng Việt, giải thích, transcript Part 3–4 và ảnh Part 1 sang `data/<năm>/test<NN>.json` và `public/img/`.
- `scripts/build_index.py`: tạo `data/index.json` liệt kê các đề đã sẵn sàng.
- `scripts/test_extract.py`: kiểm tra nhanh dữ liệu mẫu (2019, 2020, 2027 Test 01).
- `src/`: giao diện web SPA dùng hash routing để tương thích GitHub Pages.
- `.github/workflows/deploy.yml`: workflow tự động build và deploy lên GitHub Pages khi push nhánh `main`.

## Trích xuất dữ liệu từ PDF

Yêu cầu Python 3, `pymupdf` và `pillow`:

```powershell
python scripts/scan.py --src "D:\Toeic" --check
python scripts/extract.py --src "D:\Toeic"
python scripts/test_extract.py
```

Kết quả trích xuất gần nhất: Listening 85/85 đề đạt, Reading 85/85 đề đạt (tổng 170/170 skill-set). Tổng dung lượng `data/` và `public/img/` khoảng 48.8 MB.

## Chạy thử cục bộ

```powershell
npm ci
npm test
npm run build
npx vite preview
```

## Sử dụng Audio cục bộ

- **Máy tính (Chrome/Edge):** bấm `Chọn thư mục D:\Toeic` (hoặc `D:\Toeic\1. De thi`). Tay cầm thư mục được lưu trong IndexedDB để các lần sau tự tìm tệp audio tương ứng với đề đang mở.
- **Điện thoại / trình duyệt khác:** dùng nút `Chọn tệp mp3` để mở tệp audio thủ công.
- Hỗ trợ chỉnh tốc độ `0.75x`, `1x`, `1.25x`, `1.5x` và tua `-10s` / `+10s`.

## Lưu lịch sử làm bài

Lịch sử được lưu trong `localStorage` với khóa `toeic:v1:history`. Trang `Lịch sử` hỗ trợ xuất và nhập tệp JSON để sao lưu hoặc chuyển thiết bị.

## Ghi chú nguồn và bản quyền

- Nguồn tài liệu tham khảo: Đậu TOEIC (`dauenglish.com`).
- TOEIC là nhãn hiệu đã đăng ký của ETS.
- Repository này không chứa tệp PDF, MP3 hay ZIP gốc. Nếu triển khai công khai trên GitHub Pages, cần lưu ý rủi ro yêu cầu gỡ bỏ nội dung theo bản quyền (DMCA).
