# Blueprint: Spa / Làm đẹp (massage, gội đầu, nail)

## 1. Định danh
- `industryId`: `spa-beauty`
- `activeModule`: `SpaBooking`
- `framePreset`: `portrait`

## 2. Bảng màu
- `primaryColor`: `#be185d` (hồng đậm)
- `accentColor`: `#0d9488` (xanh ngọc)
- `backgroundStyle`: `warm`

## 3. Dòng hàng mẫu
| id | name | tagline gợi ý |
|---|---|---|
| `massage` | Massage body | Giãn cơ – ngủ ngon |
| `goi-dau` | Gội đầu dưỡng sinh | Thư thái từ mái tóc |
| `nail` | Làm nail | Đôi tay xinh mỗi ngày |

## 4. Trường bắt buộc
- `specs`: `Thời gian` (phải khớp `durationMin`), thêm tinh dầu / thảo dược nếu có.
- `moduleConfig.spa`:
  - `openTime`, `closeTime` (`HH:mm`), `slotStepMin` (thường 30), `cleanupMin` (phút dọn giường, thường 10).
  - `resourceTypes`: loại chỗ (giường massage, giường gội, ghế nail…).
  - `resources`: từng giường/ghế thật, mỗi cái 1 `type`. Hỏi khách: "Có bao nhiêu giường, giường nào dùng cho dịch vụ nào?"
  - `staff`: từng kỹ thuật viên + `skills` (danh sách `id` dịch vụ làm được). Tên dạng "KTV Lan", không dùng họ tên đầy đủ.
  - `services`: mỗi dịch vụ đặt được = `itemId` + `durationMin` + `resourceType`. Dịch vụ không có ở đây sẽ không hiện trong form đặt lịch.
  - `commitments`: 3–4 cam kết.

## 5. Quy tắc xếp lịch (đã có trong `src/utils/spa-schedule.ts`)
- Mỗi dịch vụ giữ đồng thời 1 nhân viên có kỹ năng + 1 chỗ đúng loại; giường giữ thêm `cleanupMin` sau lượt.
- Khách chọn nhiều dịch vụ → làm nối tiếp theo thứ tự chọn.
- Web chỉ cho chọn giờ còn xếp được; kiểm tra lại lúc gửi. Admin `#/admin` có bảng lịch theo giường/nhân viên, tô đỏ lịch trùng, nút Xác nhận / Đổi giờ (gợi ý giờ trống gần nhất) / Từ chối.

## 6. Văn phong & CTA
Nhẹ nhàng, chăm sóc: "thư giãn", "không phải chờ", "spa gọi xác nhận ngay".
CTA: **"Đặt lịch ngay"** → **"Gửi yêu cầu đặt lịch"**.

## 7. Lưu ý dữ liệu
Demo lưu trên trình duyệt. Khi spa dùng thật (khách đặt từ điện thoại riêng) cần thêm máy chủ dữ liệu – báo người dùng trước khi làm.
