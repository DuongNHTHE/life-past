# Our Story

Không gian riêng tư lưu kỷ niệm, ảnh và dựng video chuyện tình. Tài khoản MongoDB/NextAuth từ dự án trước được giữ nguyên; collection cũ không bị xóa.

## Chạy local

- Node.js theo `.nvmrc` hoặc package.json.
- `npm install` rồi `npm run dev`.
- Giữ MONGODB_URI (hoặc DATABASE_URL), NEXTAUTH_SECRET, NEXTAUTH_URL và Google OAuth hiện tại trong .env.
- Ảnh và video lưu tại STORY_STORAGE_DIR (mặc định .story-data), cần volume bền vững và sao lưu cùng MongoDB.
- Khai báo OPENAI_API_KEY và OPENAI_MODEL hoặc GEMINI_API_KEY và GEMINI_MODEL (model hỗ trợ ảnh). AI_PROVIDER chọn openai hoặc gemini; nếu chỉ có Gemini key thì mặc định dùng Gemini. AI chỉ chạy khi người dùng bấm tạo kịch bản; tối đa 50 kỷ niệm, 24 ảnh thumbnail.
- Cài FFmpeg có libx264, AAC; thêm vào PATH hoặc đặt FFMPEG_PATH. Render chạy trong request trên server Node lâu dài, cần reverse proxy timeout phù hợp. Không dùng triển khai serverless ngắn hạn. Video có thể dựng thủ công khi chưa cấu hình AI.
- OPENAI_TTS_MODEL tùy chọn, dùng cho giọng đọc (cần OPENAI_API_KEY riêng).

## Tính năng

- Timeline ngang theo ngày, tháng, năm; chưa rõ năm nằm riêng. Zoom, kéo, gom nhóm và ảnh lazy load.
- Tất cả trường của kỷ niệm là tùy chọn, kể cả bản ghi trống. Ảnh tối đa 30 mỗi kỷ niệm, 20 MB/ảnh, 100 MB/lần lưu. Ảnh gốc và hai kích cỡ WebP lưu ở server ngoài public.
- AI tạo kịch bản có thể chỉnh sửa; video MP4 dùng ảnh gốc qua bản preview, chuyển cảnh fade và zoom, tùy chọn giọng đọc, nhạc do người dùng cung cấp, tỷ lệ và độ phân giải.
- Quyền sở hữu được kiểm tra phía server đối với kỷ niệm, ảnh và video. Không có chia sẻ công khai.

## Hạn chế của bản triển khai

Storage hiện dùng đĩa local; chưa tích hợp Garage S3. Timeline dùng DOM/CSS và lazy load, chưa benchmark 5.000 ảnh. Render FFmpeg chạy đồng bộ với request và cập nhật tiến độ MongoDB, chưa dùng hàng đợi Redis/BullMQ. Cần triển khai worker riêng khi mở rộng. Nếu server dừng giữa lúc render, job có thể giữ trạng thái processing. AI cần API key hợp lệ và FFmpeg để kiểm thử dựng video thực tế.

