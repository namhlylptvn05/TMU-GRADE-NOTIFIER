# TMU-GRADE-NOTIFIER
# Báo Điểm TMU

Công cụ cá nhân tự động kiểm tra bảng điểm và gửi email khi có thay đổi.

## Chức năng
- Kiểm tra điểm mỗi 15 phút, không cần bật máy tính.
- Báo điểm thành phần, điểm tổng kết và chỉ số học kỳ qua email.
- Dự đoán môn vừa có điểm dựa trên số tín chỉ thay đổi, ghi rõ **DỰ ĐOÁN** và **ĐIỂM THẬT**.

## Cách hoạt động
Đăng nhập → lấy bảng điểm → so sánh với lần trước → gửi email → lưu trạng thái mới.

## Công nghệ
JavaScript, Google Apps Script, REST API, JSON, Bearer token

## Cài đặt
Mã trong kho đã ẩn thông tin thật nên **không chạy được ngay**.

1. Tạo dự án trên [script.google.com](https://script.google.com) và dán nội dung `tmu-grade-notifier.gs`.
2. Điền các giá trị ở phần **CẤU HÌNH** đầu file.
3. Trong **Cài đặt dự án -> Thuộc tính tập lệnh**, thêm:

| Tên | Ý nghĩa |
|---|---|
| `TMU_USER` | Tên đăng nhập |
| `TMU_PASS` | Mật khẩu |
| `TMU_APIKEY` | Khoá API |
| `MAIL_TO` | Email nhận thông báo (không bắt buộc) |

4. Chạy `kiemTraKetNoi`, sau đó chạy `batDau`. Muốn tắt thì chạy `dung`.

## Hạn chế
- Phụ thuộc cấu trúc dữ liệu của trang, trang thay đổi thì có thể lỗi.
- Dự đoán có thể ra nhiều khả năng và không chắc chắn. 

> Dự án được xây dựng **có sự trợ giúp của Claude**.
