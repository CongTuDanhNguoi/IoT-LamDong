# Kế hoạch demo web Git (hạn: 11/12/2026)

## Mục tiêu
Một web chạy trên máy bạn, đọc **repo Git thật**, đẹp và không lỗi khi trình diễn.

## Phạm vi

| Làm | Không làm cho demo (nói là "giai đoạn 2") |
|---|---|
| Trang repo: cây thư mục + README | Đăng ký, đăng nhập, phân quyền |
| Xem file có tô màu code | Push/clone qua HTTP, SSH |
| Lịch sử commit | Pull request, issue, bình luận |
| Xem diff đỏ/xanh của một commit | Database |
| Đổi branch | Tạo/xóa repo |

## Công nghệ
- Backend: một file Node `server.js`, gọi lệnh `git` bằng `execFile`. Không cần database, không cần framework.
- Frontend: HTML, CSS, JavaScript thuần. Một thư viện: highlight.js để tô màu code.

## API

| Đường dẫn | Lệnh git |
|---|---|
| `/api/branches` | `git for-each-ref refs/heads` |
| `/api/tree?ref=&path=` | `git ls-tree` |
| `/api/file?ref=&path=` | `git show ref:path` |
| `/api/commits?ref=` | `git log` |
| `/api/commit?id=` | `git show` |

An toàn: server chỉ nghe ở `127.0.0.1`; tham số truyền dạng mảng (không ghép chuỗi lệnh); `ref` phải nằm trong danh sách branch hoặc là mã commit hợp lệ, và không được bắt đầu bằng `-`; nội dung file được escape trước khi hiển thị.

## Thiết kế
- Nền trắng ngà, chữ gần đen, một màu nhấn xanh lá đậm. Không gradient, không tím.
- Chữ: Be Vietnam Pro (đủ dấu tiếng Việt), JetBrains Mono cho code.
- Bố cục: thanh trên (tên repo, chọn branch), 3 tab: **Code · Commits · Diff**.
- Code và diff là phần chính, chiếm gần hết màn hình. Không thẻ trang trí, không số liệu giả.
- Chuyển động: chỉ hover và nhấn nút.
- Kiểm ở 2 cỡ màn hình: 1440 (máy chiếu, laptop) và 390 (điện thoại).

## Lịch làm (khoảng 7 giờ)

| Bước | Việc | Thời gian | Xong khi |
|---|---|---|---|
| 1 | Server + 5 API | 1,5h | Mở API thấy dữ liệu thật |
| 2 | Khung giao diện, màu, chữ | 1h | Có thanh trên và 3 tab |
| 3 | Cây thư mục, xem file, README | 1,5h | Bấm vào đọc được mọi file |
| 4 | Lịch sử commit và diff | 1,5h | Bấm commit thấy dòng đỏ/xanh |
| 5 | Đổi branch, trạng thái lỗi/rỗng | 0,5h | Không có màn hình trắng |
| 6 | Kiểm thử, chỉnh đẹp, tập demo | 1h | Chạy trọn kịch bản 2 lần |

Nếu trễ: bỏ bước 5 (đổi branch) trước, không bỏ diff.

## Kịch bản demo (3 phút)
1. Mở trang repo: cây thư mục và README.
2. Mở một file code.
3. Vào Commits, chọn một commit, chỉ vào diff.
4. Sửa một dòng, `git commit` ngay tại chỗ, tải lại trang: commit mới hiện ra. Đây là điểm chứng minh dữ liệu thật.
5. Nói về giai đoạn 2: đăng nhập, pull request, push qua HTTP.

## Chuẩn bị trước
- Máy có Node và Git.
- Một repo mẫu có ít nhất 10 commit, 2 branch, có README.
- Quay sẵn video demo để dự phòng.
