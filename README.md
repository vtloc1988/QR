# QR Code Generator – Công cụ tạo mã QR đa năng

Phần mềm tạo mã QR chạy hoàn toàn trên trình duyệt, giao diện tiếng Việt, không cần đăng nhập và không gửi dữ liệu lên máy chủ.

![Giao diện chính](assets/images/giao-dien.png)

## Chức năng

- **14 loại mã:** Website, Văn bản, Wi-Fi, Email, Điện thoại, SMS, Danh thiếp (vCard), Địa điểm, Sự kiện, Thiệp mời, Tài liệu, Zalo, Facebook, YouTube.
- **Tùy chỉnh:** màu sắc và 10 mẫu màu, 8 kiểu điểm, 6 kiểu viền góc, 5 kiểu tâm góc, logo, 8 lựa chọn khung, 7 kiểu chữ tiếng Việt.
- **Xuất tệp:** PNG, JPEG, SVG, PDF; 256 đến 2048 px hoặc kích thước tự chọn (128–4096 px).
- **Tạo hàng loạt:** dán từ Excel, tải tệp `.xlsx`, `.xls`, `.csv`; tối đa 1.000 mã mỗi lần; tải ZIP hoặc PDF A4 có đường cắt.
- **Thiệp mời, thư mời:** 5 mẫu thiệp có sẵn mã QR, 6 tông màu, in A5 hoặc A4. Khách quét mã để xem thiệp online kèm nút chỉ đường, lưu lịch hẹn, đọc nội dung chữ hoặc mở đường dẫn riêng. Dán danh sách khách để tạo thiệp ghi tên từng người.
- **Lịch sử:** lưu trên trình duyệt (IndexedDB), xem lại, mở lại, tải lại, xóa, bật hoặc tắt.
- **Quét thử tự động:** mỗi mã được đọc lại bằng một bộ giải mã độc lập. Sau khi tải PNG, JPEG hoặc SVG, chính tệp đó được mở lại để quét.

![Năm mẫu thiệp mời](assets/images/thiep-moi.png)

## Chạy trên máy

Bấm đúp vào `index.html`. Không cần cài đặt hay biên dịch.

Khi mở trực tiếp từ ổ đĩa, một số trình duyệt có thể không cho dùng “Sao chép ảnh” và “Lấy vị trí hiện tại”. Hai chức năng này hoạt động đầy đủ khi trang chạy qua HTTPS, ví dụ GitHub Pages.

## Đưa lên GitHub Pages

### Bước 1. Tạo repository

1. Đăng nhập [github.com](https://github.com), bấm dấu **+** ở góc trên bên phải, chọn **New repository**.
2. Đặt tên `qr-code-generator`, chọn **Public**. Không chọn thêm README, .gitignore hay license vì dự án đã có sẵn.
3. Bấm **Create repository**.

### Bước 2. Tải mã nguồn lên

**Cách A – kéo thả trên trang web:**

1. Trong repository vừa tạo, bấm liên kết **uploading an existing file**.
2. Mở thư mục `qr-code-generator` trên máy, chọn tất cả (Ctrl + A) rồi kéo vào trang. Kéo **các tệp bên trong**, không kéo cả thư mục, để `index.html` nằm ở cấp ngoài cùng.
3. Chờ tải xong rồi bấm **Commit changes**.

**Cách B – dùng Git** (thay `TEN-TAI-KHOAN` bằng tên tài khoản của bạn):

```bash
cd qr-code-generator
git init
git add .
git commit -m "Phiên bản đầu tiên"
git branch -M main
git remote add origin https://github.com/TEN-TAI-KHOAN/qr-code-generator.git
git push -u origin main
```

### Bước 3. Bật GitHub Pages

1. Trong repository, vào **Settings**, chọn **Pages** ở cột bên trái.
2. Mục **Source** chọn **Deploy from a branch**.
3. Mục **Branch** chọn `main`, thư mục `/ (root)`, bấm **Save**.
4. Chờ vài phút rồi tải lại trang này để lấy địa chỉ. Địa chỉ có dạng:

```
https://TEN-TAI-KHOAN.github.io/qr-code-generator/
```

### Cập nhật về sau

Sửa tệp rồi tải lên lại (cách A) hoặc `git add . && git commit -m "Cập nhật" && git push` (cách B). Nếu chưa thấy thay đổi, nhấn Ctrl + F5.

> Nếu đã in thiệp mời dạng online, đừng đổi tên repository hay xóa `thiep.html`: mã trên thiệp trỏ tới đúng địa chỉ đó.

### Lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Trang báo 404 | Kiểm tra `index.html` nằm ngay ở cấp ngoài cùng, và chờ thêm vài phút |
| Trang hiện nhưng không có màu sắc, nút không bấm được | Thiếu thư mục `css` hoặc `js`, hãy tải lên lại đủ các thư mục |
| Không đọc được Excel | Thiếu `js/vendor/xlsx.core.min.js` và máy không vào được CDN dự phòng |

## Cấu trúc dự án

```
qr-code-generator/
├── index.html                Toàn bộ giao diện
├── thiep.html                Trang thiệp online khách xem khi quét mã
├── css/
│   ├── style.css             Định dạng, thích ứng màn hình
│   └── thiep.css             Định dạng trang thiệp online
├── js/
│   ├── app.js                Điều khiển giao diện, xem trước, tải xuống
│   ├── data-types.js         14 loại dữ liệu: biểu mẫu, kiểm tra, mã hóa nội dung
│   ├── qr-generator.js       Ma trận QR, mức sửa lỗi, giới hạn an toàn của logo
│   ├── qr-customizer.js      Kiểu điểm, góc, logo, khung; vẽ ra SVG và canvas
│   ├── invite-card.js        Mẫu thiệp mời, dàn chữ, dữ liệu thiệp online
│   ├── thiep.js              Hiển thị trang thiệp online
│   ├── export.js             Xuất PNG, JPEG, SVG, PDF và quét thử
│   ├── batch-generator.js    Tạo hàng loạt, đọc Excel và CSV, ZIP, PDF A4
│   ├── history.js            Lịch sử (IndexedDB)
│   ├── libs.js               Nạp thư viện, có CDN dự phòng
│   ├── icons.js, utils.js    Biểu tượng và hàm dùng chung
│   └── vendor/               Thư viện đóng gói sẵn và giấy phép
├── assets/                   Phông chữ, biểu tượng, hình ảnh
├── README.md
├── LICENSE
├── THIRD-PARTY.md
├── .nojekyll
└── .gitignore
```

### Tùy biến nhanh

- **Thêm mẫu màu:** sửa mảng `PRESETS` trong `js/qr-customizer.js`.
- **Đổi kiểu dáng mặc định:** sửa hàm `defaults()` trong cùng tệp.
- **Thêm loại mã dạng đường dẫn:** thêm một `linkType({...})` vào `LIST` trong `js/data-types.js`; biểu mẫu và phần tạo hàng loạt tự nhận loại mới. Sau đó thêm một dòng ví dụ vào `SAMPLES` trong `js/batch-generator.js`.
- **Thêm mẫu thiệp:** thêm một mục vào `TEMPLATES` và phần vẽ tương ứng trong hàm `art()` của `js/invite-card.js`. Luôn thêm vào **cuối** danh sách để các thiệp đã in vẫn mở đúng mẫu.
- **Đổi màu giao diện:** sửa các biến ở `:root` trong `css/style.css`.

## Chất lượng mã QR

- Mã hóa theo ISO/IEC 18004, tự chọn phiên bản 1–40 nhỏ nhất vừa với nội dung.
- Vùng trống luôn từ 4 ô trở lên, không cho đặt thấp hơn.
- Mức sửa lỗi L, M, Q, H hoặc tự động (thường là M, tăng lên H hoặc Q khi có logo).
- Logo chỉ được dùng tối đa 60% khả năng sửa lỗi ở khối dữ liệu bị che nhiều nhất. Vượt ngưỡng, phần mềm tăng phiên bản mã hoặc thu nhỏ logo.
- Cảnh báo khi độ tương phản thấp hoặc điểm sáng hơn nền, kèm nút sửa màu tự động.

Hãy luôn quét thử bằng điện thoại trước khi in số lượng lớn.

## Quyền riêng tư

Trang có Content Security Policy `connect-src 'none'`, nên trình duyệt chặn các kết nối gửi dữ liệu từ mã lệnh của trang. Yêu cầu duy nhất có thể ra ngoài là tải thư viện dự phòng từ jsDelivr khi tệp trong `js/vendor` bị thiếu; yêu cầu đó không kèm nội dung bạn nhập.

Thiệp mời online: nội dung thiệp nằm sau dấu `#` của đường dẫn, phần này trình duyệt không gửi lên máy chủ. Ai có mã QR hoặc đường dẫn đều xem được thiệp.

## Trình duyệt

Cần Chrome, Edge, Firefox hoặc Safari bản từ năm 2023 trở lên.

## Giấy phép

Mã nguồn phát hành theo [giấy phép MIT](LICENSE). Bạn có thể ghi tên mình hoặc tên trường vào dòng bản quyền trong tệp `LICENSE`. Các thư viện đi kèm xem [THIRD-PARTY.md](THIRD-PARTY.md).
