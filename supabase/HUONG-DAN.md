# Bật máy chủ dữ liệu cho đặt lịch spa (Supabase)

Khi chưa làm các bước dưới đây, website vẫn chạy **chế độ demo** (dữ liệu lưu trên trình duyệt).
Làm xong, khách đặt lịch từ điện thoại của họ thì spa thấy ngay trên máy của spa.

Chi phí: gói Free của Supabase đủ cho 1 spa (500 MB dữ liệu). Lưu ý gói Free **tạm dừng dự án nếu 7 ngày không có ai dùng**; spa đang hoạt động thì không bị.

## 1. Tạo dự án (bạn tự làm, khoảng 5 phút)
1. Vào https://supabase.com → **Start your project** → đăng nhập (GitHub hoặc email).
2. **New project**: đặt tên (vd `an-nhien-spa`), đặt mật khẩu database (lưu lại), Region chọn **Southeast Asia (Singapore)**.
3. Chờ khoảng 2 phút cho dự án khởi tạo.

## 2. Tạo bảng và luật chống trùng
1. Menu trái → **SQL Editor** → **New query**.
2. Mở file `supabase/spa-schema.sql`, chép toàn bộ, dán vào, bấm **Run**. Thấy `Success` là xong.

## 3. Tạo tài khoản cho spa
1. **Authentication → Sign In / Providers** (hoặc *Settings*): **tắt** "Allow new users to sign up", để người lạ không tự tạo tài khoản được.
2. **Authentication → Users → Add user → Create new user**: nhập email và mật khẩu của chị chủ spa, tick **Auto Confirm User**.
3. Quay lại **SQL Editor**, chạy (thay email):
   ```sql
   insert into public.spa_admins (user_id, note)
   select id, 'Chủ spa' from auth.users where email = 'email-cua-chu-spa@example.com';
   ```
   Muốn thêm lễ tân: tạo thêm user ở bước 2 rồi chạy lại câu lệnh với email đó.

## 4. Nối website với máy chủ
1. **Project Settings → API** (hoặc nút **Connect**): chép **Project URL** và khoá **anon / publishable**.
   - Chỉ dùng khoá *anon/publishable*. **Không bao giờ** dùng khoá `service_role` / `secret` trong website.
2. Trong thư mục `presale-web-builder`, tạo file `.env.local`:
   ```
   VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=dán-khoá-anon-vào-đây
   ```
   File này đã nằm trong `.gitignore`, không bị đưa lên git.
3. Chạy `npm run dev`, mở website và đặt thử một lịch. Sau đó mở `#/admin` và đăng nhập bằng tài khoản ở bước 3.

## 5. Đưa website lên mạng
Khi đưa lên Vercel hoặc Netlify, khai báo hai biến `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` trong phần Environment Variables của dịch vụ đó, rồi build lại.

## Cách hệ thống chống trùng
- Website chỉ cho khách chọn giờ còn đủ giường và kỹ thuật viên.
- Máy chủ chặn lần cuối bằng ràng buộc trong cơ sở dữ liệu: hai lịch dùng cùng nhân viên, hoặc cùng giường (tính cả thời gian dọn), chồng giờ nhau sẽ bị từ chối, kể cả khi bấm cùng một giây.
- Khách **không** đọc được tên hay số điện thoại của khách khác; khách chỉ thấy giờ nào bận.
- Mỗi số điện thoại đặt tối đa 3 lịch mỗi ngày, để hạn chế phá rối.
