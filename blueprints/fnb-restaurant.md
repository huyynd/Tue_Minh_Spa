# Blueprint: Nhà hàng / Quán ăn / Cafe

## 1. Định danh
- `industryId`: `fnb-restaurant`
- `activeModule`: `FoodMenu`
- `framePreset`: `square` (ảnh món chụp điện thoại lệch tỷ lệ được nền mờ giữ trọn món)

## 2. Bảng màu
- `primaryColor`: `#c2410c` (đỏ cam — kích thích vị giác)
- `accentColor`: `#f59e0b` (vàng ấm)
- `backgroundStyle`: `warm`

## 3. Dòng hàng mẫu (`productLines`)
| id | name | tagline gợi ý |
|---|---|---|
| `mon-chinh` | Món chính | Nấu mới mỗi ngày, đậm vị nhà làm |
| `combo` | Combo tiết kiệm | Ăn no – tiết kiệm đến 20% |
| `do-uong` | Đồ uống / Tráng miệng | Mát lạnh, giải nhiệt |

## 4. Trường bắt buộc
- `specs`: `Thời gian chuẩn bị` (vd "10–15 phút"), `Khẩu phần` (vd "1 người"), tùy chọn `Thành phần chính`.
- `variants`: `Phần` (`Thường`, `Đặc biệt`) hoặc `Size` (`M`, `L`) với đồ uống.
- `badge` gợi ý: `Bán chạy`, `Món mới`, `Tiết kiệm`.
- `moduleConfig.food`: `tasteNotes` (Ít cay, Không hành, Ít đá, Ít ngọt…), `toppings` (tên + giá), `prepTimeMinutes`, `maxGuests`, `bookingSlots`.

## 5. Văn phong
Gần gũi, gợi cảm giác ngon/nóng hổi: "thơm lừng", "đậm đà", "chuẩn vị". Câu ngắn, nhấn ưu đãi combo.

## 6. CTA chuẩn
- Chính: **"Đặt món giao ngay"**, phụ: **"Đặt bàn trước"**.
- Chốt đơn: "Chốt đơn nhanh qua Zalo".

## 7. Lưu ý dữ liệu
Không đưa giá nhập nguyên liệu, công thức bí mật. Giá ghi là giá tham khảo.
