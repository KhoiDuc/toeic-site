# Luyện thi TOEIC cá nhân

Ứng dụng web tĩnh (Vite + Preact + TypeScript) dùng để luyện đề thi TOEIC và nghe chép chính tả từ bộ tài liệu 2019–2027 (riêng năm 2021 có 5 đề). Tệp audio MP3 không lưu trong repository mà được nạp cục bộ từ máy người dùng để giữ dung lượng dưới giới hạn GitHub Pages.

- **Trang web:** https://khoiduc.github.io/toeic-site/
- **Repository:** https://github.com/KhoiDuc/toeic-site

## Tính năng

### 1. Luyện đề thi (`#/`)
- **Listening (85/85 đề):** ảnh Part 1, câu hỏi và phương án Part 1–4, nghĩa tiếng Việt, giải thích và transcript song ngữ Anh–Việt (hiển thị sau khi nộp bài).
- **Reading (85/85 đề):** đoạn văn Part 6–7, câu hỏi và phương án Part 5–7 (có dấu chỗ trống `_______` ở Part 5), nghĩa tiếng Việt và giải thích.
- Lọc theo từng Part, bảng chọn câu hỏi nhanh, chấm điểm và hiển thị điểm quy đổi tham khảo (5–495/kỹ năng).
- Chế độ đồng hồ: **Đếm tự do** hoặc **Đếm ngược chuẩn thi thật** (45 phút Listening / 75 phút Reading), cảnh báo khi còn dưới 5 phút và tự động nộp bài khi hết giờ.
- Lọc `Chỉ hiện câu sai / bỏ trống` sau khi nộp bài.

### 2. Nghe chép chính tả (`#/dictation`)
- Đầy đủ **85/85 đề** (2019–2027), dùng chung 1 tệp JSON cho cả hai chế độ:
  - **Bản thường (nghe điền từ):** điền trực tiếp từng ô trống trong câu và chấm từng từ.
  - **Bản khó (nghe chép cả câu):** gõ lại toàn bộ câu và chấm tỷ lệ từ khớp.
- Tự động lưu tiến độ vào `localStorage` (`toeic:v1:dictation`), hiển thị số ô đúng trên danh sách đề và hỗ trợ đặt lại từng đề.
- Phím tắt khi làm bài: `Enter` chuyển sang ô trống kế tiếp, `Ctrl+Space` phát/dừng audio nhóm đang chọn.

### 3. Ôn lại câu từng sai (`#/wrong`)
- Tự tổng hợp các câu đã chọn sai từ các lượt làm bài trong lịch sử.
- Lọc theo kỹ năng (Listening / Reading), xem đáp án đúng, bản dịch tiếng Việt và giải thích.
- Đánh dấu `Đã nắm vững` để ẩn câu đã thuộc (lưu tại `toeic:v1:mastered-wrong`).

### 4. Lịch sử làm bài (`#/history`)
- Lưu trên trình duyệt tại `localStorage` (`toeic:v1:history`).
- Hỗ trợ xuất và nhập tệp JSON để sao lưu hoặc chuyển dữ liệu sang thiết bị khác.

## Cấu trúc thư mục

- `scripts/scan.py`: quét `D:\Toeic` và tạo `data/manifest.json`.
- `scripts/extract.py`: trích xuất đề thi Listening và Reading sang `data/<năm>/test<NN>.json` và ảnh Part 1 sang `public/img/`.
- `scripts/build_index.py`: tạo `data/index.json`.
- `scripts/extract_dictation.py`: trích xuất dữ liệu nghe chép sang `data/dictation/<năm>/test<NN>.json` và `data/dictation/index.json`.
- `scripts/test_extract.py`: kiểm thử dữ liệu mẫu (2019, 2020, 2027 Test 01).
- `src/`: giao diện web SPA dùng hash routing (`#/`) để tương thích GitHub Pages.
- `.github/workflows/deploy.yml`: tự động build và deploy lên GitHub Pages khi push nhánh `main`.

## Dung lượng dữ liệu

| Thành phần | Dung lượng |
| --- | ---: |
| `data/` (85 đề thi JSON) | 23.47 MB |
| `data/dictation/` (85 đề nghe chép JSON) | 5.00 MB |
| `public/img/` (ảnh Part 1 WebP) | 25.37 MB |
| **Tổng cộng** | **~53.84 MB** |

## Sử dụng audio cục bộ

Tệp MP3 của cả phần đề thi lẫn nghe chép đều được giữ cục bộ trên máy người dùng:
- **Máy tính (Chrome/Edge):** bấm `Chọn thư mục D:\Toeic` (hoặc `D:\Toeic\1. De thi`). Trình duyệt lưu handle thư mục trong IndexedDB để tự động nạp tệp MP3 tương ứng với đề/câu đang mở.
- **Điện thoại / trình duyệt khác:** dùng nút `Chọn tệp mp3` để chọn tệp audio thủ công.
- Hỗ trợ tốc độ phát `0.75x`, `1x`, `1.25x`, `1.5x` và tua `-10s` / `+10s`.

## Trích xuất dữ liệu và chạy cục bộ

Trích xuất lại từ nguồn PDF (yêu cầu Python 3, `pymupdf`, `pillow`):

```powershell
python scripts/scan.py --src "D:\Toeic" --check
python scripts/extract.py --src "D:\Toeic"
python scripts/extract_dictation.py --src "D:\Toeic"
python scripts/test_extract.py
```

Chạy kiểm thử và build giao diện web:

```powershell
npm ci
npm test
npm run build
npx vite preview
```

## Ghi chú nguồn và bản quyền

- Nguồn tài liệu tham khảo: Đậu TOEIC (`dauenglish.com`).
- TOEIC là nhãn hiệu đã đăng ký của ETS.
- Repository không chứa tệp PDF, MP3 hay ZIP gốc. Khi lưu trữ công khai trên GitHub Pages, cần lưu ý rủi ro yêu cầu gỡ bỏ nội dung theo bản quyền (DMCA).
