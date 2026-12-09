# Blueprint: Thiết bị, phụ tùng & chăm sóc ô tô

## 1. Định danh
- `industryId`: `auto-parts`
- `activeModule`: `AutoFinder`
- `framePreset`: `square`

## 2. Bảng màu
- `primaryColor`: `#1e3a8a` (xanh navy)
- `accentColor`: `#dc2626` (đỏ kỹ thuật)
- `backgroundStyle`: `metal` (xám kim loại)

## 3. Dòng hàng mẫu
| id | name | tagline gợi ý |
|---|---|---|
| `camera-cam-bien` | Camera & Cảm biến | An toàn mỗi hành trình |
| `noi-that` | Nội thất & Bọc ghế | May đo theo form xe |
| `cham-soc` | Chăm sóc & Phụ kiện ngoài | Bảo vệ sơn, mát cabin |

## 4. Trường bắt buộc
- `specs`: thông số kỹ thuật (Độ phân giải, Chất liệu, Điện áp…) **và luôn có** `Bảo hành`.
- `compatibleModels[]`: `{ brand, model, years[] }`. Bỏ trống trường này = sản phẩm lắp được mọi dòng xe.
- `variants`: phiên bản/màu (vd `Phiên bản`: Tiêu chuẩn / Cao cấp).
- `moduleConfig.auto`: `carBrands` (Hãng → Dòng → Đời), `warrantyNote`, `installSlots`, `garageAddressDemo`.

## 5. Văn phong
Chuyên nghiệp, rõ thông số, nhấn bảo hành và lắp đặt chuẩn: "lắp đặt tận nơi", "chính hãng", "không cắt dây zin".

## 6. CTA chuẩn
**"Tìm phụ kiện theo xe"** → **"Đặt mua"** / **"Đặt lịch lắp tại gara"**.

## 7. Lưu ý dữ liệu
Không đưa biển số xe, VIN, thông tin chủ xe thật.
