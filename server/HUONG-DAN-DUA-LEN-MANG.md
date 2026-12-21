# Đưa web spa lên tên miền thật (máy chủ riêng + Cloudflare Tunnel)

Kết quả: khách ở bất cứ đâu vào `https://datlich.tenspa.com.vn` để đặt lịch; điện thoại chủ spa **báo ngay** khi có lịch mới.

```
Khách (4G/wifi nhà) ──https──► Cloudflare ──tunnel mã hóa──► Máy chủ của bạn (Node, cổng 8080)
                                                             └─ gửi thông báo ──► Apple/Google ──► iPhone chủ spa
```
Ưu điểm Cloudflare Tunnel: **không cần mở cổng modem, không cần IP tĩnh, https miễn phí, tự gia hạn**.

---

## Bước 1 – Tên miền + Cloudflare (bạn làm, ~20 phút)
1. Mua tên miền `.com.vn` ở nhà đăng ký Việt Nam (Mắt Bão, PA Việt Nam, iNET, Tenten…). Khai báo chủ thể theo yêu cầu của nhà đăng ký.
2. Tạo tài khoản miễn phí ở https://dash.cloudflare.com → **Add a domain** → nhập tên miền → chọn gói **Free**.
3. Cloudflare đưa 2 nameserver (vd `xxx.ns.cloudflare.com`). Vào trang quản lý tên miền ở nhà đăng ký → **đổi nameserver** sang 2 địa chỉ đó. Chờ vài phút đến vài giờ tới khi Cloudflare báo **Active**.

## Bước 2 – Cài trên máy chủ (Ubuntu 22.04/24.04)
```bash
# Node 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Chép thư mục presale-web-builder lên máy chủ (git clone, scp, hoặc WinSCP) vào /opt/spa
cd /opt/spa
npm ci --ignore-scripts
```

Sửa thông tin spa thật trong `src/data/site-config.json` (tên spa bỏ chữ "(DEMO)", SĐT, Zalo, địa chỉ, giờ mở cửa, giá, giường, nhân viên) rồi build **bản thật**:
```bash
VITE_LIVE_SITE=1 npm run build
```
`VITE_LIVE_SITE=1` = chỉ còn trang spa, bỏ dải chữ DEMO, bỏ nút đổi ngành và nút "Demo Admin".

## Bước 3 – Cho máy chủ spa tự chạy 24/7 (systemd)
Tạo file `/etc/systemd/system/spa.service`:
```ini
[Unit]
Description=Spa booking server
After=network-online.target

[Service]
WorkingDirectory=/opt/spa
ExecStart=/usr/bin/node server/spa-server.mjs
Environment=PORT=8080
Environment=HOST=127.0.0.1
Environment=SPA_DATA_DIR=/opt/spa-data/annhien
# Email hoặc trang web của BẠN (Apple yêu cầu bên gửi thông báo có thông tin liên hệ)
Environment=SPA_PUSH_CONTACT=mailto:email-cua-ban@example.com
Restart=always
User=www-data

[Install]
WantedBy=multi-user.target
```
```bash
sudo mkdir -p /opt/spa-data/annhien && sudo chown www-data /opt/spa-data/annhien
sudo systemctl daemon-reload && sudo systemctl enable --now spa
sudo cat /opt/spa-data/annhien/admin-pin.txt     # mã PIN chủ spa lần đầu – đăng nhập rồi đổi ngay trong Cài đặt
```
`HOST=127.0.0.1` = chỉ Cloudflare Tunnel vào được, người ngoài không gọi thẳng cổng 8080.

## Bước 4 – Cloudflare Tunnel (~5 phút)
1. Cloudflare → **Zero Trust** → **Networks → Tunnels** → **Create a tunnel** → loại **Cloudflared** → đặt tên `spa`.
2. Chọn hệ điều hành của máy chủ → Cloudflare hiện **1 lệnh cài** (có sẵn mã của bạn) → chép, chạy trên máy chủ. Thấy trạng thái **Healthy** là được.
3. Tab **Public Hostname** → **Add**:
   - Subdomain: `datlich` – Domain: `tenspa.com.vn`
   - Service: `HTTP` – URL: `localhost:8080`
4. Mở `https://datlich.tenspa.com.vn` – thấy trang spa là xong.

## Bước 5 – Bật thông báo trên iPhone chủ spa (iOS 16.4+, iPhone 8 trở lên)
1. Safari → `https://datlich.tenspa.com.vn/#/admin` → **Chia sẻ → Thêm vào Màn hình chính**.
2. Mở bằng icon **"Lịch spa"** (không mở trong Safari) → chọn tên, nhập PIN.
3. Bấm **Bật thông báo** → **Cho phép** → bấm **Gửi thử**: iPhone phải kêu và hiện "🔔 Thông báo thử".
4. Mỗi nhân viên muốn nhận thì làm lại trên máy mình (tối đa 30 máy).

Gửi cho khách: link `https://datlich.tenspa.com.vn` (Zalo, Facebook, Google Maps, mã QR ở quầy…).

## Sao lưu (quan trọng)
Toàn bộ dữ liệu 1 spa = thư mục `SPA_DATA_DIR` (`spa-db.json`, `images/`, PIN, khóa thông báo). Sao lưu hằng ngày, ví dụ:
```bash
sudo crontab -e
# thêm dòng: 2 giờ sáng mỗi ngày nén thư mục dữ liệu, giữ 30 bản
0 2 * * * tar czf /opt/backup/spa-$(date +\%F).tgz -C /opt/spa-data . && find /opt/backup -name 'spa-*.tgz' -mtime +30 -delete
```
Và định kỳ tải bản sao lưu về máy khác. **Không xóa `vapid-key.json`** – mất file này thì mọi máy phải bật thông báo lại.

## Nhiều spa trên cùng máy chủ
Mỗi spa: 1 thư mục code đã build với `site-config.json` riêng, 1 file service riêng (`PORT=8081`, `SPA_DATA_DIR=/opt/spa-data/<ten-spa>`), 1 Public Hostname riêng trên cùng tunnel (vd `datlich.spa-b.com.vn` → `localhost:8081`).

## Cập nhật phiên bản mới
```bash
cd /opt/spa && (chép code mới) && npm ci --ignore-scripts && VITE_LIVE_SITE=1 npm run build && sudo systemctl restart spa
```
Dữ liệu nằm ở `SPA_DATA_DIR` nên cập nhật code không mất lịch/khách.

## Máy chủ là Windows?
Vẫn được: cài Node 20, chạy `npm run spa` bằng Task Scheduler ("At startup", "Run whether user is logged on or not", đặt biến môi trường như trên), và ở Bước 4 chọn Windows để lấy lệnh cài `cloudflared` dạng dịch vụ.
