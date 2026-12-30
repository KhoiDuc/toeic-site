# Khả năng tiếp cận: toeic-site

## Phạm vi

- Ứng dụng: toeic-site (Vite 6, Preact 10, TypeScript, CSS thuần, hash routing).
- Mục tiêu: WCAG 2.2 Level AA.
- Khung tiêu chí: W3C, [WCAG 2.2](https://www.w3.org/TR/WCAG22/).
- Tài liệu của sản phẩm khác (Practera App V3) đã chuyển ra khỏi repo, không áp dụng cho dự án này.

## Phương pháp kiểm tra

- Lighthouse, chỉ nhóm accessibility, Chrome headless, chạy trên `npm run dev`:
  - Trạng thái mặc định, light: Lighthouse 13.9.1 qua `npx` (không thêm vào `package.json`).
  - Trạng thái sau nộp bài, dark mode: công cụ `lighthouse_audit` của chrome-devtools (mode snapshot, phiên bản không xác định).
- axe-core CLI không chạy được: ChromeDriver hỗ trợ Chrome 154, máy có Chrome 159. Không dùng kết quả axe làm căn cứ.
- Bàn phím, title, focus, reflow, zoom: chrome-devtools (Tab thật qua `press_key`, đọc DOM qua `evaluate_script`).
- Contrast: đo bằng script trên trang thật (`getComputedStyle`, công thức WCAG, nền lấy từ tổ tiên gần nhất có nền không trong suốt). Chữ đo trên mọi phần tử có text hiển thị. Viền đo trên nút, ô nhập, panel, thẻ.
- Đo đồng hồ: rút ngắn `setInterval` trong trang 100 lần để tới các mốc 5 phút và 1 phút. Không phải thời gian thực.

## Kết quả Lighthouse (accessibility)

| Route | Trạng thái | Điểm |
|-------|-----------|------|
| `#/` | Mặc định, light | 1.0 |
| `#/test/2024/1/listening` | Mặc định, light | 1.0 |
| `#/test/2024/1/reading` | Mặc định, light | 1.0 |
| `#/test/2024/1/reading` | Sau nộp bài, light | 1.0 |
| `#/test/2024/1/reading` | Sau nộp bài, dark | 1.0 |
| `#/` | Dark | 1.0 |
| `#/history` | Dark | 1.0 |
| `#/dictation` | Mặc định, light | 1.0 |
| `#/dictation/2024/1` | Mặc định, light | 1.0 |
| `#/dictation/2024/1` | Dark, trước sửa `.dict-label` | 0.95 (`color-contrast`, 3.97:1) |
| `#/dictation/2024/1` | Dark, sau sửa | 1.0 |
| `#/wrong` | Mặc định, light | 1.0 |
| `#/history` | Mặc định, light | 1.0 |

Không có audit accessibility nào fail ở các lần chạy sau sửa. Các mục SEO và agentic-browsing fail (meta-description, robots.txt, llms.txt, ARD) nằm ngoài phạm vi WCAG và không được xử lý.

## Contrast đo trên trang thật

| Chế độ | Chữ | Viền UI (nút, ô nhập, panel) |
|--------|-----|------------------------------|
| Light, `#/dictation/2024/1` | 0 phần tử dưới ngưỡng | 4.55 đến 6.70:1 |
| Dark, `#/`, `#/history`, `#/dictation/2024/1` | 0 phần tử dưới ngưỡng (sau sửa) | 3.07 đến 3.75:1 |

Viền dark thấp nhất 3.07:1 là viền nút `.btn-small` trên nền surface, vẫn đạt 3:1 của 1.4.11. Light trước sửa `#cbd5e1` đo 1.42:1, không đạt; đã đổi `--border` thành `#64748b`.

## Trạng thái theo tiêu chí

Cột "Trạng thái" chỉ ghi "Đã kiểm tra" khi đã chạy thật. Các mục khác ghi rõ phương pháp hoặc "Chưa kiểm tra".

| SC | Tên | Kết quả | Trạng thái |
|----|-----|---------|------------|
| 1.1.1 | Non-text Content | Alt ảnh là "Hình câu N, Part P". Không mô tả nội dung ảnh | Đã sửa, giới hạn đã biết |
| 1.2.x | Audio | Audio nghe là nội dung bài thi, không có bản thay thế | Ngoại lệ (mục đích bài kiểm tra) |
| 1.3.1 | Info and Relationships | Nhóm đáp án `role="group"` + `aria-labelledby`; `<nav aria-label>`; `aria-current` | Đã kiểm tra bằng Lighthouse (không fail) |
| 1.4.1 | Use of Color | Đúng/sai có chữ sr-only và ký hiệu ✓/✗ (aria-hidden) | Đã kiểm tra DOM sau nộp bài |
| 1.4.3 | Contrast (Minimum) | Chữ trên trang đạt ở light và dark (xem bảng contrast) | Đã kiểm tra trên trang |
| 1.4.4 | Resize Text | Font-size gốc 200% ở viewport 320px: `.nav` tràn ngang (scrollWidth 422). Đã sửa bằng `flex-wrap`, sau sửa scrollWidth 305 | Đã kiểm tra |
| 1.4.10 | Reflow | Viewport 320px: scrollWidth không vượt viewport trên `#/`, `#/test/2024/1/reading`, `#/dictation/2024/1`. Bảng lịch sử cuộn trong `.table-wrap` (chấp nhận, là bảng dữ liệu) | Đã kiểm tra |
| 1.4.11 | Non-text Contrast | Viền light và dark đạt 3:1 trên trang (xem bảng contrast). Viền cũ `#cbd5e1` 1.42:1 đã thay | Đã kiểm tra trên trang |
| 1.4.13 | Content on Hover or Focus | Không có tooltip hover | Không áp dụng |
| 2.1.1 | Keyboard | Trên `#/test/2024/1/reading`: skip link, Tab qua bộ lọc và đáp án, chọn đáp án bằng Enter (aria-pressed chuyển true), nộp bài bằng Enter. Shift+Tab từ đáp án đầu đi tới "Nộp bài" đúng thứ tự DOM | Đã kiểm tra |
| 2.1.4 | Character Key Shortcuts | `Enter` chuyển ô, `Ctrl+Space` phát/dừng audio | Giữ nguyên, ghi nhận |
| 2.2.1 | Timing Adjustable | Có chế độ đếm tự do; tự nộp khi hết giờ (đã xác nhận: đếm về 00:00 thì có kết quả nộp). Có thể chọn đếm tự do thay vì đếm ngược | Đã kiểm tra (đồng hồ rút ngắn) |
| 2.4.1 | Bypass Blocks | Skip link "Bỏ qua đến nội dung chính", focus vào `#main` | Đã kiểm tra |
| 2.4.2 | Page Titled | `document.title` đổi theo route | Đã kiểm tra trên các route đo |
| 2.4.3 | Focus Order | Focus vào h1 ở route đồng bộ (`#/history`). Route tải dữ liệu bất đồng bộ (`#/dictation`) rơi về `#main` vì h1 chưa render | Đã kiểm tra; fallback được chấp nhận |
| 2.4.7 | Focus Visible | `:focus-visible` outline 3px solid | Đã kiểm tra (outline đo được) |
| 2.4.11 | Focus Not Obscured | Đã thêm `scroll-padding-top: 72px`. Quét focus bằng `focus()` trên 113 phần tử ở 1280x800 và 320x640: 0 phần tử bị topbar che. Tab thật 3 lần ở 320x640: không bị che. Skip link (z-index 100) nằm trên topbar | Đã kiểm tra; không tái hiện được lỗi |
| 2.4.13 | Focus Appearance | Outline 3px, offset 2px | Đã kiểm tra (outline đo được) |
| 2.5.8 | Target Size (Minimum) | Đo trên các trang: không phần tử nào dưới 24x24 px (`.btn-small` 46x32 đến 48x32, `.nav a` 54x30) | Đã kiểm tra |
| 3.1.1 | Language of Page | `<html lang="vi">` | Đạt |
| 3.1.2 | Language of Parts | `lang="en"` cho stem, lựa chọn, transcript, đáp án điền | Đã thêm, chưa kiểm tra bằng screen reader |
| 3.3.2 | Labels or Instructions | `aria-label` cho ô điền theo số câu, `aria-invalid` sau kiểm tra | Đã thêm |
| 4.1.2 | Name, Role, Value | `aria-pressed` cho nút chuyển trạng thái, nhãn audio | Đã kiểm tra (Lighthouse, DOM) |
| 4.1.3 | Status Messages | `.result-box` có `role="status"` (đã kiểm tra DOM). Cảnh báo đồng hồ dùng vùng `role="status"` | Đã kiểm tra: cảnh báo 5 phút ("Còn 5 phút."), 1 phút ("Còn 1 phút.") và nhãn "(sắp hết giờ)" xuất hiện đúng mốc (đồng hồ rút ngắn) |

## Thay đổi chính

- `style.css`: `:focus-visible` outline 3px; `.sr-only`; `.skip-link`; `prefers-reduced-motion`; vùng chạm tối thiểu 24px; `--border` đổi thành `#64748b` (light và dark); `flex-wrap` cho `.topbar` và `.nav`; `scroll-padding-top: 72px` cho `html`; `.dict-label` dùng `--vi` thay `--accent` (dark 3.97:1 trước sửa, nay đạt).
- `App.tsx`: skip link (không dùng `href="#main"` để tránh đổi route), `document.title` theo route, dời focus về h1 khi đổi route (fallback `#main`), nhóm đáp án, `aria-pressed`, `aria-current`, `role="status"`, cảnh báo đồng hồ 5 phút và 1 phút, đúng/sai có chữ và ký hiệu, alt ảnh, `lang="en"`.
- `DictationView.tsx`: nhãn ô điền theo số câu, `aria-invalid`, trạng thái đúng/sai có chữ, `lang="en"`.
- `AudioPlayer.tsx`: nhãn audio, `aria-pressed` cho nút tốc độ, ô chọn tệp ẩn có thể focus.

## Giới hạn đã biết

- Ảnh Part 1 và Part 7 chỉ có alt "Hình câu N, Part P", không mô tả nội dung. Mô tả chi tiết cho hàng nghìn ảnh không khả thi.
- Chọn đáp án dùng nhóm nút `aria-pressed`, không dùng `role="radio"`. Không có phím mũi tên; mỗi lựa chọn là một điểm Tab.
- Audio nghe là nội dung bài thi nên không có bản thay thế văn bản trước khi nộp bài.
- Route tải dữ liệu bất đồng bộ (`#/dictation`, `#/test`, `#/wrong`) rơi focus về `#main` thay vì h1.
- Đồng hồ đo bằng cách rút ngắn `setInterval`; không đo trong thời gian thực 75 phút hay 45 phút.

## Chưa kiểm tra

- NVDA, JAWS, VoiceOver: không có trong môi trường này. Cách tự kiểm tra bằng NVDA và Chrome hoặc Firefox:
  1. Nhấn Tab đầu tiên ở `#/test/2024/1/reading`: nghe "Bỏ qua đến nội dung chính", Enter, nghe tiêu đề trang.
  2. Đổi route bằng menu: nghe title mới, tiêu đề h1 được đọc (trừ `#/dictation`, rơi về vùng chính).
  3. Di chuyển qua đáp án: nghe nhãn "Câu N, đáp án X" và trạng thái "nhấn" hoặc "chưa nhấn".
  4. Nộp bài: nghe thông báo kết quả (role status), và đúng/sai đọc được bằng chữ.
  5. Đồng hồ đếm ngược: nghe "Còn 5 phút." và "Còn 1 phút." ở đúng mốc.
- Lighthouse trên trang đang mở menu hoặc trạng thái giữa chừng làm bài: không kiểm tra.
- Điều kiện làm 2.4.11 với đáp án bị topbar che sau nhiều lần cuộn tự nhiên: chưa tái hiện được.
