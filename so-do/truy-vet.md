# Bảng truy vết use case theo thuyết minh (40 trang)

Sơ đồ theo **thiết kế trong tài liệu**, không theo code hiện tại.
"Ghi rõ" = tài liệu nói thẳng. "Suy ra" = mình suy luận, cần chủ nhiệm đề tài xác nhận.

## Chức năng

| Use case | Trang | Chức năng | Ai dùng |
|---|---|---|---|
| Đăng nhập (RBAC) | 26 | Ghi rõ 4 vai trò: Quản trị tỉnh, Khuyến nông, HTX, Nông hộ | Ghi rõ |
| Xem bản đồ 6 lớp, 08 trạm | 14, 24 | Ghi rõ | Khuyến nông: ghi rõ (tr.38, Sở NN&MT khai thác Bản đồ R11). Quản trị tỉnh: suy ra |
| Xem bản đồ độ bất định | 15, 24 | Ghi rõ | Như trên |
| Theo dõi chuỗi đo IoT đã hiệu chuẩn | 24 | Ghi rõ | Suy ra: Khuyến nông |
| Nhận cảnh báo ngưỡng vùng rễ | 24, 25 | Ghi rõ | Nông hộ: theo hình app tr.25. Khuyến nông: suy ra |
| Cảnh báo nguy cơ bệnh rễ hồ tiêu | 20 | Ghi rõ | Mở rộng của cảnh báo (cách vẽ là suy ra) |
| Xem khuyến nghị bón phân theo cây, giai đoạn | 5, 24, 25 | Ghi rõ | Nông hộ: ghi rõ (tr.25, "gửi tới nông hộ"). Khuyến nông: suy ra |
| Giải thích SHAP | 24, 25 | Ghi rõ | include |
| Kiểm tra rào chắn nông học | 21, 25 | Ghi rõ, 100% khuyến nghị | include |
| Xem bảng khuyến cáo theo vùng | 19, 38 | Ghi rõ | Nông hộ, Khuyến nông: ghi rõ (tr.38). HTX: suy ra |
| Xem chỉ số đất của vườn | 25 | Hình minh họa app | Nông hộ, HTX: theo tiêu đề app "Hỗ trợ nông hộ & HTX" |
| Chụp ảnh lá | 25 | Nút trên hình app (tr.23: smartphone của kỹ thuật viên) | Nông hộ: suy ra từ hình |
| Phân tích ảnh lá bằng AI | 22, 23, 25 | Ghi rõ | include |
| Đối chiếu lá vàng hồ tiêu với đất 3 tầng | 20 | Ghi rõ | Mở rộng của ảnh lá (cách vẽ là suy ra) |
| Xem ảnh lá và nhật ký (web) | 24 | Tab trên hình WebGIS | Suy ra: Khuyến nông |
| Ghi nhật ký canh tác (bón phân, tưới nước) | 25 | Ghi rõ | Ghi rõ: Nông hộ |
| Thẩm định nhật ký | 25 | Ghi rõ | Ghi rõ: cán bộ kỹ thuật Sở NN&MT / Khuyến nông |
| Hỗ trợ nông hộ từ xa | 25 | Ghi rõ | Như trên |
| Quản lý tài khoản và phân quyền | 26, 38 | Suy ra từ RBAC và "được cấp tài khoản" | Suy ra: Quản trị tỉnh |
| Xuất dữ liệu nghiên cứu, gồm ẩn danh hóa | 26 | Ẩn danh: ghi rõ. Chức năng xuất: suy ra | Suy ra: Quản trị tỉnh |

## Nguồn dữ liệu ngoài (sơ đồ tổng quát)

| Tác nhân | Trang |
|---|---|
| Trạm IoT qua Gateway | 17, 18 |
| Nguồn ảnh vệ tinh Sentinel-2 | 26 |
| Đài Khí tượng Thủy văn | 5, 17 |
| Phòng thí nghiệm ISO/IEC 17025 | 25, 26 |

## Đã sửa so với bản trước

1. Bản đồ chỉ nối Quản trị tỉnh: thêm Khuyến nông (tr.38).
2. Sơ đồ tổng quát nối HTX với chụp ảnh lá, nhật ký, và gộp nhiều chức năng vào một hình: tách ra, nối lại khớp hai sơ đồ chi tiết.
3. Khuyến nông thiếu bảng khuyến cáo theo vùng: thêm (tr.38).
4. Thiếu "hỗ trợ từ xa": thêm (tr.25), thay cho "Góp ý cho nông hộ".
5. Bỏ "Xem lớp ảnh Sentinel-2": tài liệu chỉ coi là nguồn dữ liệu.
6. Bỏ "Nhập kết quả lab": tài liệu không nói ai nhập; để phòng thí nghiệm là nguồn dữ liệu.
7. Thiếu Đài Khí tượng Thủy văn: thêm.
8. Tab "Ảnh lá CV & Nhật ký" trên web (tr.24) chưa có use case: thêm.

## Không vẽ

- Sao lưu và khôi phục dữ liệu (tr.26): yêu cầu vận hành, không nói ai thao tác.
- HTX vận hành trạm (tr.38): việc ngoài thực địa, không phải chức năng phần mềm.

## Code so với sơ đồ

Mọi use case đã có API và giao diện tương ứng. Còn giả lập hoặc khác tài liệu:

- Số đo, đối chiếu 3 tầng, phân tích ảnh lá và khuyến nghị đều là giả lập.
- Ảnh vệ tinh, khí tượng, kết quả lab mới có cổng nhận dữ liệu, chưa nối nguồn thật, chưa dùng trong tính toán.
- Trạm IoT gửi qua HTTP, chưa qua MQTT/TLS.
- App Expo là app native, tr.25 ghi giao diện là web thích ứng di động.
