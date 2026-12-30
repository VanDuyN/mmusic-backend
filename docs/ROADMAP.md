# Lộ trình

Những gì backend còn thiếu, xếp theo nhóm. Trạng thái: **xong** (kèm nhánh),
**đang làm**, **chưa làm** (kèm lý do hoặc kế hoạch).

## Kiến trúc

| Thiếu gì | Vì sao cần | Trạng thái |
|---|---|---|
| Tài liệu kiến trúc, bảng so sánh | Có luật chung trước khi mã phình ra | xong, `docs/architecture` |
| Controller và service cho `catalog`, `favourites` | Hai module này mỏng hơn `auth`, route gọi thẳng repository | xong, `refactor/module-layers` |
| Kiểm thử chặn import sai tầng | Luật không ai kiểm thì sẽ hỏng dần | xong, `refactor/module-layers` |

## Thư viện nền

| Thiếu gì | Vì sao cần | Trạng thái |
|---|---|---|
| Kysely và migration có phiên bản | Câu truy vấn được trình biên dịch kiểm | xong, `refactor/kysely` |
| OpenAPI sinh từ schema, trang `/docs` | Tài liệu không lệch mã | xong, `feat/openapi-docs` |
| Log có cấu trúc, mã yêu cầu | Lần được một lỗi khi chạy thật | xong, `feat/structured-logging` |

## Bảo mật

| Thiếu gì | Vì sao cần | Trạng thái |
|---|---|---|
| Database nằm trong thư mục nhạc | `MEDIA_PATH=data` làm file database tải được từ ngoài | xong, `fix/database-in-media-folder`: server không chịu chạy |
| Đăng nhập, băm mật khẩu, JWT | Dữ liệu riêng của người dùng | xong, `feat/auth` |
| Giới hạn đăng ký và đăng nhập sai | Chống dò mật khẩu, tạo tài khoản hàng loạt | xong, `fix/register-rate-limit` |
| Giới hạn chung cho mọi đường dẫn | Một máy có thể gọi dồn dập | xong, `feat/structured-logging` |
| Thu hồi token khi đăng xuất hoặc đổi mật khẩu | Token lộ còn dùng được tới khi hết hạn | xong, `feat/account-and-sessions` |
| Xóa tài khoản | Hai kho ứng dụng bắt buộc | xong, `feat/delete-account` |
| Gia hạn phiên đăng nhập | Dùng app hằng ngày vẫn bị đăng xuất sau 7 ngày | xong, `feat/renew-token` |
| Đặt lại mật khẩu do người quản trị | Chưa gửi được thư thì người quên mật khẩu mất luôn tài khoản | xong, `feat/operator-password-reset` |
| Xác minh email, tự lấy lại mật khẩu khi quên | Cần dịch vụ gửi thư | chưa làm: chủ dự án phải chọn dịch vụ |

## Kiểm thử

| Thiếu gì | Vì sao cần | Trạng thái |
|---|---|---|
| Dữ liệu lạ gửi lên | Một kiểu dữ liệu không lường trước có thể thành lỗi 500 | xong, `test/odd-requests`: mọi endpoint POST và query của `getAllSong` với 17 giá trị lạ, trả đúng dạng trong tài liệu API |
| Kiểm thử HTTP cho 15 đường dẫn | Hợp đồng với app | xong, theo từng nhánh tính năng |
| Kiểm thử riêng cho service, repository | Lỗi chỉ đúng tầng | xong, `test/services-and-repositories` |
| Đo độ phủ, chạy thử cả chương trình (máy chủ, sao lưu, nhập danh mục) | Khởi động, tắt, cổng bị chiếm chưa có test nào | xong, `test/coverage` |

## Hiệu năng

| Thiếu gì | Vì sao cần | Trạng thái |
|---|---|---|
| Phân trang danh sách bài hát | Danh mục lớn không nên trả một lần | xong, `feat/song-search-and-pages` |
| Chỉ mục theo bài hát cho mục yêu thích, danh sách phát, album | Xoá bài phải đọc hết các bảng này | xong, `fix/database-upgrades-and-locks` |
| Nén câu trả lời | 5.000 bài kèm lời là 7 MB, nén còn khoảng 1,2 MB | xong, `feat/compressed-answers` |
| Tìm kiếm phía máy chủ | App đang tìm trên danh sách đã tải hết | xong, `feat/song-search-and-pages` |
| Giới hạn số từ khi tìm bài hát | Mỗi từ so thêm một lượt với mọi bài, một yêu cầu 50 từ làm máy chủ bận lâu | xong, `fix/search-word-limit`: khử trùng, chỉ tính 8 từ đầu |
| Lưu sẵn tên bài, tên nghệ sĩ đã bỏ dấu | Tìm kiếm đang bỏ dấu lại từng dòng mỗi lần | chưa làm: thêm cột ở hai bảng và phải giữ khớp ở mọi chỗ ghi (quản trị, nhập danh mục, dữ liệu mẫu); cần khi có hàng chục nghìn bài |

## Trải nghiệm

| Thiếu gì | Vì sao cần | Trạng thái |
|---|---|---|
| Danh sách phát của người dùng | App có mục thư viện nhưng chưa có API | xong, `feat/playlists` |
| Đổi tên, đổi mật khẩu | Hồ sơ hiện chỉ xem được | xong, `feat/account-and-sessions` |
| Nhập nhạc thật từ file JSON | Dữ liệu mẫu chỉ là tiếng tổng hợp | xong, `feat/import-catalogue` |
| Đổi thứ tự bài trong danh sách phát | Chỉ thêm được vào cuối | xong, `feat/reorder-playlist` |
| Đếm lượt nghe | App có mục "Album nghe nhiều" mà không nơi nào đếm | xong, `feat/play-counts` |
| Quản trị nội dung và tài khoản | Trước đây chỉ đổi được danh mục bằng lệnh nhập, không khoá được tài khoản nào | API xong, `feature/admin-api`; trang web là dự án riêng |
| Tìm theo từng từ, tên khớp đầu lên trước | App chuyển sang tìm qua máy chủ, mà máy chủ chỉ khớp nguyên cụm nên kém hơn tìm trên máy | xong, `feature/search-words` |
| Lịch sử nghe chung cho các máy | Lịch sử chỉ nằm trên một máy, đổi máy là mất | xong, `feature/history-sync`: gộp theo giờ nghe, giữ 50 bài mới nhất |
| Gợi ý bài hát theo người nghe | Trang chủ ai cũng thấy như nhau | xong, `feature/suggestions`: cộng điểm theo ca sĩ, thể loại của bài đã nghe và yêu thích |
| Chia sẻ bài hát và danh sách phát bằng liên kết | Không có cách nào gửi cho người khác | xong, `feature/sharing`: mã chia sẻ thu hồi được, trang web nhỏ mở app; tự mở app không cần bấm nút thì phải có tên miền https |
| Lời chạy theo nhạc | Lời chỉ là chữ, không biết đang hát tới dòng nào | xong, `feature/synced-lyrics`: lời có mốc thời gian kiểu LRC, app cũ vẫn nhận lời dạng chữ |

## Tài liệu

| Thiếu gì | Vì sao cần | Trạng thái |
|---|---|---|
| README đầy đủ, xử lý sự cố, CHANGELOG | README mới có hai dòng | xong, `docs/readme` |

## Vận hành

| Thiếu gì | Vì sao cần | Trạng thái |
|---|---|---|
| Đường dẫn `/health`, tắt êm | Nơi chạy cần biết còn sống | xong, bản dựng khung đầu tiên |
| Dockerfile | Chạy giống nhau ở mọi máy | xong, `feat/docker-and-ci` |
| CI chạy lint, typecheck, test | Nhánh hỏng không vào `main` | xong, `feat/docker-and-ci` |
| Nâng cấp bảng dữ liệu trọn gói hoặc không gì cả | Đứt giữa chừng là máy chủ không khởi động lại được | xong, `fix/database-upgrades-and-locks` |
| Tắt êm thật sự, ghi log khi `/health` hỏng, kiểm cấu hình chặt hơn | Rà lại mã đã gộp thấy các chỗ này sai | xong, `fix/server-edge-cases` |
| Sao lưu file dữ liệu | Một file hỏng là mất hết | xong, `feat/backup-command`; lịch chạy tuỳ nơi triển khai |
