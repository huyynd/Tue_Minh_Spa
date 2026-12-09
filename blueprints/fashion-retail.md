# Blueprint: Thời trang / Quần áo / Phụ kiện

## 1. Định danh
- `industryId`: `fashion-retail`
- `activeModule`: `FashionGrid`
- `framePreset`: `portrait` (3:4 kiểu Lookbook, hợp ảnh mặc thử toàn thân)

## 2. Bảng màu
- `primaryColor`: `#1c1917` (đen ấm)
- `accentColor`: `#a8a29e` (be/xám đá)
- `backgroundStyle`: `minimal` (nền trắng ngà, nhiều khoảng trắng)

## 3. Dòng hàng mẫu
| id | name | tagline gợi ý |
|---|---|---|
| `ao` | Áo | Basic dễ phối, mặc mỗi ngày |
| `quan` | Quần | Phom chuẩn, tôn dáng |
| `vay-set` | Váy / Set đồ | Nữ tính cho mọi dịp |
| `phu-kien` | Phụ kiện | Điểm nhấn hoàn thiện outfit |

## 4. Trường bắt buộc
- `variants`: `Size` (`S`,`M`,`L`,`XL`) và `Màu` (theo ảnh thực tế). Phụ kiện có thể chỉ có `Màu`.
- `specs`: `Chất liệu`, `Phom dáng`, `Hướng dẫn giặt`.
- `moduleConfig.fashion.sizeChart`: mỗi size có `heightMin/Max` (cm), `weightMin/Max` (kg); `sizeNote` giải thích.

## 5. Văn phong
Tối giản, tinh tế: "phom đứng", "chất liệu thoáng mát", "dễ phối". Tránh từ ngữ cường điệu.

## 6. CTA chuẩn
Chọn size → **"Thêm vào giỏ"** → **"Chốt đơn qua Zalo"**. Nút phụ: **"Gợi ý size cho tôi"**.

## 7. Lưu ý dữ liệu
Không dùng ảnh người mẫu chưa được phép công khai; không đưa giá sỉ.
