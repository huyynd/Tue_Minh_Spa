# Chạy máy chủ spa trong wifi của tiệm (không cần tài khoản nào)

Máy chủ chạy trên **1 máy tính để trong tiệm** (bật suốt giờ mở cửa). Mọi điện thoại bắt **cùng wifi** đều dùng chung dữ liệu.

## Chạy
Mở PowerShell trong thư mục `presale-web-builder`:
```
npm run build
npm run spa
```
Màn hình in ra các địa chỉ, ví dụ:
```
Khách đặt lịch : http://192.168.1.20:8080/
Màn hình spa   : http://192.168.1.20:8080/#/admin
```
- Lần đầu Windows hỏi cho phép mạng → chọn **Private network / Mạng riêng** rồi Allow.
- **Mã PIN chủ spa lần đầu**: trong file `server/data/admin-pin.txt`.

## Tài khoản & phân quyền
- **Chủ spa** (toàn quyền): lần đầu đăng nhập bằng PIN trong `admin-pin.txt`, rồi vào **Cài đặt → Tài khoản đăng nhập → Đổi PIN**. Đổi xong file này tự bị xoá, PIN chỉ còn lưu dạng mã hoá một chiều.
- **Nhân viên**: chủ spa tạo ở cùng chỗ (chọn tên + PIN 6 số). Chỉ xem & sắp xếp lịch, tra khách khi có SĐT; không vào được Cài đặt, danh sách khách, tổng chi.
- **Nghỉ việc**: bấm **Khoá** – máy của người đó bị thoát ra và ngừng nhận thông báo.
- **Quên PIN nhân viên**: chủ spa bấm Đổi PIN. **Quên PIN chủ**: người quản lý máy chủ tạo lại file `admin-pin.txt` trong thư mục dữ liệu, ghi PIN mới, rồi khởi động lại máy chủ.
- Sai PIN 5 lần → máy đó phải đợi 5 phút.

## Đổi ảnh dịch vụ
Cài đặt → Dịch vụ → **Thêm ảnh** (chụp hoặc chọn từ máy, tối đa 4) → **Lưu cài đặt**. Ảnh được thu nhỏ và bỏ thông tin vị trí ngay trên điện thoại. Ảnh không còn dùng tự xoá sau 24 giờ, ở lần lưu cài đặt kế tiếp.

## Cài lên iPhone như app
1. Mở địa chỉ trên bằng **Safari** (không dùng Chrome trên iPhone).
2. Bấm nút **Chia sẻ** → **Thêm vào Màn hình chính**.
   - Mở trang khách → icon hoa hồng **"Đặt lịch"**.
   - Mở trang `#/admin` → icon xanh **"Lịch spa"** cho nhân viên, mở thẳng màn hình sắp xếp.

## Giọng nói
- Trên iPhone (web chạy `http://` trong wifi), trình duyệt không cho web dùng micro trực tiếp →
  bấm vào ô "Nói hoặc gõ…", chạm **🎤 trên bàn phím iPhone**, đọc câu, rồi bấm **Điền**.
- Trên máy tính mở `http://localhost:8080` (Chrome/Edge) thì có nút micro ngay trên web.
- Câu mẫu: *"Chị Hà 0987 654 321 gội đầu với nail tay 4 giờ chiều mai, lực nhẹ"*.

## Dữ liệu
- Lịch, khách, tài khoản: `server/data/spa-db.json`; ảnh: `server/data/images/`. **Sao lưu** = copy cả thư mục `server/data/` (vd mỗi tuần vào USB/Google Drive).
- Khách chỉ thấy giờ bận, không thấy tên/SĐT người khác. Chỉ ai có tài khoản mới xem được lịch.

## Giới hạn
- Khách ở ngoài tiệm (không cùng wifi) chưa đặt được. Khi muốn vậy → đưa lên mạng (xem `supabase/HUONG-DAN.md`).
- Tắt máy tính = tắt máy chủ.
