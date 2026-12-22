# Trắc nghiệm Chính trị học

Website ôn tập Chính trị học Đại cương, chạy hoàn toàn offline. Số câu hỏi được lấy trực tiếp từ ngân hàng câu hỏi. Giao diện dùng bảng màu thiên nhiên ấm áp; ảnh nền, ảnh trang trí và nhạc nền được lưu cục bộ trong dự án, không tải nội dung hay thư viện từ internet.

## Mở website

Mở `index.html` trực tiếp bằng trình duyệt. Hai bản nhạc được nhúng trong `music/audio-data.js` để phát ổn định khi dùng `file://`; khi chạy qua máy chủ cục bộ, website vẫn dùng các tệp MP3 trong thư mục `music`.

Nếu trình duyệt chặn tài nguyên cục bộ, hãy chạy máy chủ ngoại tuyến từ thư mục dự án:

```powershell
python -m http.server 8000
```

Sau đó mở `http://127.0.0.1:8000/`. Dừng máy chủ bằng `Ctrl+C`. Không cần kết nối internet.

## Tính năng

- Luyện tập từng câu và nhận phản hồi ngay sau khi chọn.
- Thi thử có đồng hồ, chấm điểm và xem lại đáp án sau khi nộp.
- Lọc câu hỏi theo chủ đề; trộn câu hỏi và lựa chọn.
- Đánh dấu câu cần ôn và luyện lại câu trả lời sai.
- Tạm dừng và tiếp tục lượt chưa nộp; sao lưu, khôi phục hoặc xóa tiến độ trên thiết bị.
- Theo dõi độ chính xác theo chủ đề, lọc câu trả lời trong phần tổng kết và bắt đầu lượt mới cùng cấu hình.
- Điều hướng nhanh bằng lưới câu hỏi, phím tắt, cỡ chữ tùy chỉnh và tùy chọn tự chuyển câu.
- Lưu tiến độ, cỡ chữ, âm lượng và giao diện Light/Dark cục bộ trong trình duyệt hiện tại.
- Bật/tắt nhạc Totoro hoặc Kiki bằng nút riêng; nhạc lặp liên tục, tự chuyển độc quyền khi chọn bài còn lại và vẫn phát xuyên suốt các màn hình.
- Hiển thị lời động viên sau câu trả lời trong chế độ luyện tập và ôn tập.

Đáp án đúng được lấy theo phần chữ màu đỏ trong tài liệu nguồn. Tiến độ không đồng bộ giữa các trình duyệt hoặc thiết bị.
