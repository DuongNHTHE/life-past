# Our Story

Không gian riêng tư lưu kỷ niệm, ảnh và dựng video chuyện tình. Tài khoản MongoDB/NextAuth từ dự án trước được giữ nguyên; collection cũ không bị xóa.

## Chạy local

- Node.js theo `.nvmrc` hoặc package.json.
- `npm install` rồi `npm run dev`.
- Giữ MONGODB_URI (hoặc DATABASE_URL), NEXTAUTH_SECRET, NEXTAUTH_URL và Google OAuth hiện tại trong .env.
- Ảnh mới được lưu tạm tại STORY_STORAGE_DIR (mặc định .story-data), sau đó tự động chuyển lên Google Drive. Video MP4 vẫn lưu tại thư mục local. Cần volume bền vững.
- Khai báo OPENAI_API_KEY và OPENAI_MODEL hoặc GEMINI_API_KEY và GEMINI_MODEL (model hỗ trợ ảnh). AI_PROVIDER chọn openai hoặc gemini; nếu chỉ có Gemini key thì mặc định dùng Gemini. AI chỉ chạy khi người dùng bấm tạo kịch bản; tối đa 50 kỷ niệm, 24 ảnh thumbnail.
- Cài FFmpeg có libx264, AAC; thêm vào PATH hoặc đặt FFMPEG_PATH. Render chạy trong request trên server Node lâu dài, cần reverse proxy timeout phù hợp. Không dùng triển khai serverless ngắn hạn. Video có thể dựng thủ công khi chưa cấu hình AI.
- OPENAI_TTS_MODEL tùy chọn, dùng cho giọng đọc (cần OPENAI_API_KEY riêng).

## Tính năng

- Timeline ngang theo ngày, tháng, năm; chưa rõ năm nằm riêng. Zoom, kéo, gom nhóm và ảnh lazy load.
- Tất cả trường của kỷ niệm là tùy chọn, kể cả bản ghi trống. Ảnh tối đa 30 mỗi kỷ niệm, 20 MB/ảnh, 100 MB/lần lưu. Ảnh gốc và hai kích cỡ WebP lưu ở server ngoài public.
- AI tạo kịch bản có thể chỉnh sửa; video MP4 dùng ảnh gốc qua bản preview, chuyển cảnh fade và zoom, tùy chọn giọng đọc, nhạc do người dùng cung cấp, tỷ lệ và độ phân giải.
- Quyền sở hữu được kiểm tra phía server đối với kỷ niệm, ảnh và video. Không có chia sẻ công khai.

## Hạn chế của bản triển khai

Ảnh dùng Google Drive với local staging; video vẫn lưu local. Chưa tích hợp Garage S3. Timeline dùng DOM/CSS và lazy load, chưa benchmark 5.000 ảnh. Render FFmpeg chạy đồng bộ với request và cập nhật tiến độ MongoDB, chưa dùng hàng đợi Redis/BullMQ. Cần triển khai worker riêng khi mở rộng. Nếu server dừng giữa lúc render, job có thể giữ trạng thái processing. AI cần API key hợp lệ và FFmpeg để kiểm thử dựng video thực tế.

## Google Drive photo storage

Cấu hình Drive API và OAuth 2.0 cho tài khoản lưu trữ riêng, với thư mục Drive được tài khoản đó cho phép truy cập. Lấy refresh token offline cho OAuth client (ví dụ OAuth Playground dùng credentials riêng). Điền GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_REFRESH_TOKEN và GOOGLE_DRIVE_ROOT_FOLDER (ID thư mục, không phải URL) trong .env. Phạm vi drive.file nếu thư mục được cấp quyền cho ứng dụng; scope rộng hơn chỉ khi cần quản trị thư mục đã tồn tại. Không công khai thư mục hoặc tệp. Khởi động lại server sau khi cấu hình.

STORAGE_DRIVER=google_drive (mặc định): tạo tác vụ đồng bộ cho ảnh mới, kể cả khi chưa đủ cấu hình Drive. Worker tự chạy trên Next.js Node server lâu dài, chu kỳ DRIVE_SYNC_INTERVAL_MS (mặc định 15000). Lưu file original/preview/thumb tại local, lưu Drive IDs trước khi upload để retry không tạo bản sao. Xác minh MD5 và dung lượng ba file, ghi trạng thái cleanup vào MongoDB rồi mới xóa local. Nếu lỗi, giữ dữ liệu và retry theo backoff. API ảnh, AI và FFmpeg đọc local trước hoặc Drive khi local không còn. Nếu ảnh bị xóa khỏi kỷ niệm, file Drive được chuyển vào thùng rác theo job. Các ảnh cũ không có job được giữ nguyên local.
STORAGE_DRIVER=local: lưu các ảnh mới trực tiếp local, không tạo job mới. Các ảnh Drive đã đồng bộ vẫn đọc qua Drive. Không xóa thông tin credentials nếu các ảnh cũ nằm trên Drive.

Collection story_photo_storage gồm trạng thái pending, cleanup, synced, attempts, nextAttemptAt, driveIds, syncedAt và localDeletedAt. Server cần truy cập cùng ổ đĩa staging; thiết kế phù hợp một máy chủ Node lâu dài, không dùng filesystem tạm trên serverless. Khi worker dừng giữa chừng, lease hết hạn sẽ cho phép thử lại. Không thay đổi tài khoản Drive khi vẫn đang dùng file cũ.

Video MP4 chưa tự động chuyển lên Drive; thay đổi lần này chỉ áp dụng ảnh.

## Quyền truy cập

Tài khoản đăng ký bằng email/mật khẩu hoặc Google mới có accessStatus=pending. Admin có role=ADMIN luôn được truy cập; các tài khoản khác, kể cả tài khoản cũ chưa có accessStatus, phải được cấp quyền. Admin chỉ quản lý quyền tài khoản; mọi tài khoản được duyệt chỉ xem và thao tác dữ liệu của chính mình.

- Đăng nhập bằng một tài khoản ADMIN hiện có rồi mở /admin/users để duyệt hoặc thu hồi.
- Nếu chưa có admin, đăng ký tài khoản muốn dùng làm admin rồi chạy trên máy chủ: npm run admin:grant -- your-email@example.com . Lệnh này chỉ cập nhật tài khoản đã tồn tại; không tạo admin tự động khi đăng ký.
- User chờ duyệt vào /pending, tự kiểm tra quyền mỗi 10 giây. Sau khi được duyệt, mở Timeline.
- API ảnh, kỷ niệm, timeline, video và các trang bảo vệ đọc lại role và accessStatus từ MongoDB mỗi yêu cầu. Token đã phát hành không cho phép bỏ qua việc thu hồi quyền.
- Khi cấp hoặc thu hồi, ghi thời gian, ID admin và audit log. Không xóa dữ liệu khi thu hồi quyền.

## Giám sát lưu trữ

Admin mở `/admin/storage` từ menu Lưu trữ. API `GET /api/admin/storage` chỉ dành cho ADMIN, không trả token, secret, ID Drive hay nội dung ảnh. Trang tự cập nhật mỗi phút khi mở; kiểm tra Drive chỉ đọc, cache tối đa 60 giây. Dung lượng là quota tài khoản/đơn vị Google báo, không phải quota riêng của thư mục hoặc Shared Drive. Thống kê phản ánh các job hiện còn trong story_photo_storage, lỗi được phân nhóm. Chưa có cảnh báo nền khi đóng trang hoặc lịch sử kiểm tra.
