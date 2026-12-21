# Presale Web Builder + Đặt lịch Spa

Website demo đa ngành để đi chào khách (nhà hàng, thời trang, phụ tùng ô tô, vệ sinh, spa) và **hệ thống đặt lịch spa chạy thật**:
khách đặt trên web, spa sắp xếp nhân viên/giường không trùng lịch, nhận thông báo ngay trên iPhone.

## Chạy nhanh
```bash
npm ci --ignore-scripts
npm run dev          # bản demo, dữ liệu lưu trên trình duyệt – http://localhost:5173
```
Bản spa có máy chủ (dùng chung dữ liệu cho mọi điện thoại):
```bash
npm run build
npm run spa          # http://localhost:8080 – màn hình spa ở /#/admin (PIN chủ lần đầu: server/data/admin-pin.txt)
```
Bản cho khách thật (chỉ trang spa, không chữ DEMO): `VITE_LIVE_SITE=1 npm run build`.

## Tính năng đặt lịch spa
| Khách (web `/`) | Spa (web `/#/admin`, cài lên màn hình chính như app) |
|---|---|
| Chọn dịch vụ (nhiều dịch vụ làm nối tiếp) | Lịch theo danh sách / theo giường / theo nhân viên, tô đỏ lịch trùng |
| Chỉ hiện giờ còn giường **và** còn KTV phù hợp | Xác nhận, đổi giờ (gợi ý giờ trống), đổi nhân viên/giường, hủy, đánh dấu đã làm |
| Nói/gõ 1 câu để điền nhanh form | Thêm lịch khách gọi điện bằng giọng nói; nhập SĐT tự hiện tên & sở thích |
| Chọn lực massage, ghi chú | Hồ sơ khách theo SĐT: lịch sử, lực massage, ghi chú nhu cầu, tổng chi |
| | Khoá giờ khi nhân viên nghỉ / giường hỏng |
| | Cài đặt: dịch vụ, giá, thời gian, nhân viên & kỹ năng, giường, giờ mở cửa |
| | Hai quyền: **Chủ** (toàn quyền) / **Nhân viên** (chỉ lịch), mỗi người 1 PIN; ghi lại ai làm gì với lịch |
| | Chủ spa tự đổi ảnh dịch vụ từ điện thoại |
| | Thông báo đẩy khi có lịch mới (iOS 16.4+, cần https) |

Chống trùng 2 lớp: web chỉ cho chọn giờ xếp được; máy chủ kiểm tra lại lúc lưu (kể cả 2 người bấm cùng lúc).

## Cấu trúc
```
src/
  components/modules/SpaBooking.tsx      màn hình khách đặt lịch
  components/shared/SpaStaffScreen.tsx   màn hình spa (lịch, khách hàng, cài đặt)
  components/shared/SpaSchedulePanel.tsx bảng lịch + danh sách cần phản hồi
  components/shared/SpaSettingsEditor.tsx cài đặt của chủ spa
  utils/spa-schedule.ts                  thuật toán xếp lịch không trùng
  utils/spa-voice.ts                     hiểu câu nói tiếng Việt → điền form
  utils/spa-api.ts                       lớp dữ liệu: demo (trình duyệt) / máy chủ / Supabase
  data/site-config.json                  nội dung website mọi ngành
server/
  spa-server.mjs                         máy chủ Node (không thư viện ngoài), lưu JSON
  accounts.mjs                           tài khoản, PIN băm, phân quyền, chống dò PIN
  images.mjs                             ảnh dịch vụ chủ spa tải lên
  web-push.mjs                           gửi thông báo đẩy (RFC 8291/8292)
  HUONG-DAN-MAY-CHU.md                   chạy trong wifi tiệm
  HUONG-DAN-DUA-LEN-MANG.md              đưa lên tên miền qua Cloudflare Tunnel
blueprints/                              quy chuẩn từng ngành (spa-beauty.md…)
supabase/                                phương án lưu trữ Supabase (chưa dùng)
```

## Bảo mật & dữ liệu
- Dữ liệu thật nằm ở `server/data/` (hoặc `SPA_DATA_DIR`) – **đã loại khỏi git**, gồm lịch, khách hàng, tài khoản, ảnh tải lên, khóa thông báo.
- Khách không xem được tên/SĐT người khác; mọi thao tác quản lý cần đăng nhập, quyền được kiểm tra ở máy chủ; sai PIN 5 lần khoá 5 phút.
- Không đưa `.env*` hay thư mục `server/data/` lên GitHub.
