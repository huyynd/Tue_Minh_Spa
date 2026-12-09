# Blueprint: Dịch vụ vệ sinh công nghiệp / gia đình

## 1. Định danh
- `industryId`: `cleaning-service`
- `activeModule`: `ServiceQuote`
- `framePreset`: `landscape` (16:10, hợp ảnh không gian trước/sau)

## 2. Bảng màu
- `primaryColor`: `#0284c7` (xanh dương)
- `accentColor`: `#16a34a` (xanh lá tươi)
- `backgroundStyle`: `fresh`

## 3. Dòng hàng mẫu
| id | name | tagline gợi ý |
|---|---|---|
| `theo-gio` | Vệ sinh nhà ở theo giờ | Gọn gàng mỗi tuần |
| `sau-xay-dung` | Tổng vệ sinh sau xây dựng | Sạch bụi mịn, sẵn sàng vào ở |
| `giat-sofa-nem` | Giặt sofa / nệm / rèm | Khử khuẩn, hết mùi |
| `van-phong` | Vệ sinh văn phòng | Không gian làm việc chuyên nghiệp |

## 4. Trường bắt buộc
- Dịch vụ tính theo diện tích: `unitPricePerSqm` (VNĐ/m²); `price` = mức tối thiểu tham khảo.
- Dịch vụ theo món (sofa, nệm, rèm): chỉ `price` + `variants` (vd `Loại`: Sofa 2 chỗ/3 chỗ).
- `specs`: `Nhân sự`, `Thời gian`, `Hóa chất`.
- `moduleConfig.cleaning`: `minArea`, `maxArea`, `areaStep`, `roomPackages`, `timeSlots`, `processSteps` (4 bước), `commitments`.

## 5. Văn phong
Tin cậy, minh bạch giá: "báo giá trước – không phát sinh", "nhân viên lý lịch rõ ràng", "làm lại miễn phí nếu chưa sạch".

## 6. CTA chuẩn
**"Tính giá nhanh"** → **"Đặt lịch nhân viên đến"**.

## 7. Lưu ý dữ liệu
Không đưa địa chỉ nhà khách thật, tên/CCCD nhân viên thật.
