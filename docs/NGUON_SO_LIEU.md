# Nguồn gốc số liệu trong báo cáo

Mọi số ở Chương 4, Kết luận và Phụ lục F, G đều lấy từ tệp kết quả trong repo. Mỗi tệp kết quả do một script sinh ra, và các script đều chạy lại được mà không cần gọi TomTom. Để kiểm tra toàn bộ, chạy:

```
cd optimization-engine
node experiments/so_lieu_bao_cao.js
```

Script này đọc các tệp kết quả, tính lại từng số theo đúng cách làm tròn trong báo cáo, rồi in ba cột: số báo cáo ghi, số tính lại và tệp, trường nguồn. Các dòng được gắn nhãn như sau:

- KHỚP: số tính lại trùng nguyên văn với báo cáo.
- XEM: báo cáo ghi dạng "khoảng" hoặc bằng lời, cột tính lại cho số chính xác.
- ĐO: thời gian tính (ms, giây) của đúng lần chạy đã lưu.

Nếu có số không khớp, script thoát với mã 1.

## 1. Chuỗi nguồn

```
TomTom (Geocoding, Batch Routing)            gọi một lần, lưu lại
  └─ test/fixtures/kich_ban_60.json          30 điểm giao, 60 đơn, 4 xe
  └─ test/fixtures/ma_tran_60_*.json         12 ma trận: 3 ngày × 4 mốc giờ
        │  (không gọi TomTom nữa từ đây)
        ├─ experiments/chuong4.js            → ket_qua.json            Bảng 4.2–4.4, 4.6, mục 4.4.3–4.4.6
        ├─ experiments/nhieu_bo_don.js       → ket_qua_nhieu_bo.json   Bảng 4.5
        ├─ experiments/kiem_tra_do_ben.js    → ket_qua_do_ben.json     Phụ lục G
        └─ experiments/thong_ke_ma_tran.js   (in ra màn hình)          mục 4.2.4
  Backend + simulate.js trên DB thử, 5 ca   → ket_qua_5_ca_mo_phong.json   mục 4.3.5
        (backend/scripts/tong_hop_ca_mo_phong.js)
```

## 2. Dữ liệu gốc

**Điểm giao và đơn hàng.** `experiments/tao_kich_ban_60.js` tạo `kich_ban_60.json` với 30 địa chỉ thật ở trung tâm Đà Nẵng. Tọa độ lấy bằng TomTom Geocoding và chỉ nhận kết quả khớp tới số nhà (Point Address, độ khớp ≥ 0,9). Trường `nguon_toa_do` của từng điểm ghi lại kết quả TomTom trả về. Khối lượng, số kiện và loại xe của 60 đơn là dữ liệu giả định. `experiments/them_khung_gio.js` gắn khung giờ theo loại địa chỉ (Phụ lục F).

**Thời gian di chuyển.** `experiments/ghi_ma_tran.js` gọi TomTom Batch Routing cho kho và 30 điểm. Mỗi mốc giờ có 31 × 30 = 930 chặng cho mỗi cấu hình xe (xe máy, xe tải), cộng lại 1.860 chặng. Mỗi tệp ma trận tự ghi lại nguồn gốc của nó:

| Trường | Ý nghĩa |
|---|---|
| `departAt` | Giờ khởi hành đã gửi cho TomTom, ví dụ `2026-10-26T16:00:00+07:00` |
| `bat_dau`, `ket_thuc` | Thời điểm bắt đầu và kết thúc gọi TomTom (UTC) |
| `cau_hinh` | Tham số gửi TomTom: `travelMode`, `routeType: fastest`, `traffic: true` |
| `loi` | Số chặng TomTom trả lỗi (cả 12 tệp đều là 0) |
| `thoi_gian`, `quang_duong` | Ma trận giây và mét theo cấu hình xe |

Ma trận Thứ Hai 26/10 được gọi lúc 00:47–01:14 UTC ngày 24/10. Ma trận Thứ Năm 12/11 và Thứ Bảy 14/11 được gọi ngày 08/11. TomTom chỉ nhận `departAt` ở tương lai và tính thời gian theo lịch sử giao thông của cùng thứ, cùng giờ, nên các ma trận này là **dự báo**, không phải số đo trên đường. Báo cáo cũng ghi rõ điều này ở mục 4.2.4.

`node experiments/thong_ke_ma_tran.js` in lại mọi số của mục 4.2.4: số chặng, chặng lỗi, giờ gọi TomTom, mức tăng trung vị so với 16:00, tốc độ trung bình, chênh lệch giữa các ngày và kiểm tra FIFO.

## 3. Script, lệnh và thời gian chạy

Cả ba thí nghiệm đều tất định:

- Thuật toán của đề tài không dùng số ngẫu nhiên.
- Iterated Local Search dùng seed cố định.
- Các bộ đơn ngẫu nhiên sinh từ `rng(seed × 7919)`.

Vì vậy chạy lại sẽ cho đúng các số trên. Chỉ thời gian tính (ms) thay đổi theo mức bận của máy.

| Phần báo cáo | Lệnh (trong `optimization-engine`) | Tệp kết quả | Thời gian chạy |
|---|---|---|---|
| Bảng 4.2–4.4, 4.6, mục 4.4.3–4.4.6 | `node experiments/chuong4.js --json` | `experiments/ket_qua.json` | khoảng 30 giây |
| Bảng 4.5 | `node experiments/nhieu_bo_don.js --ils 1000000` | `experiments/ket_qua_nhieu_bo.json` | khoảng 2 phút |
| Phụ lục G | `node experiments/kiem_tra_do_ben.js` | `experiments/ket_qua_do_ben.json` | khoảng 4 phút |
| Mục 4.2.4 | `node experiments/thong_ke_ma_tran.js` | in ra màn hình | dưới 1 giây |
| Đối chiếu toàn bộ | `node experiments/so_lieu_bao_cao.js` | in ra màn hình | dưới 1 giây |

Bảng 4.5 phải chạy với `--ils 1000000`, đúng giới hạn ghi trong báo cáo. Mặc định của script là 300.000, nếu chạy mặc định thì riêng cột Iterated Local Search sẽ khác.

Muốn chạy lại mà không đè tệp kết quả gốc thì thêm `--out=<tệp khác>` cho `chuong4.js`, hoặc `--out <tệp khác>` cho hai script còn lại.

### Kết quả chạy lại ngày 22/11/2026

Cả ba thí nghiệm được chạy lại và so với tệp kết quả đã lưu, bỏ qua các trường thời gian tính:

- `chuong4.js`: 2.629 giá trị, khác 0.
- `nhieu_bo_don.js --ils 1000000`: 3.793 giá trị, khác 0.
- `kiem_tra_do_ben.js`: 5.074 giá trị, khác 0.

`ket_qua_do_ben.json` được thay bằng lần chạy ngày 22/11 khi máy không chạy việc khác. Lần này có thêm các trường `lateMax`, `lateDon`, `treKhungLuot`, `treKhungMaxGiay`, là nguồn của câu "3 lượt có 4 đến 6 đơn trễ, chậm nhất 4,4 phút" ở Phụ lục G. Mọi giá trị khác thời gian tính đều trùng bản cũ. Thời gian tính đổi từ trung bình 26–41 ms, lâu nhất 115 ms (bản cũ, máy đang bận) thành 23–28 ms, lâu nhất 64 ms, và báo cáo đã sửa theo.

Thời gian của Iterated Local Search (11–12 giây) và của 30 điểm (16–41 ms) ở mục 4.4.3, 4.4.6 lấy từ đúng lần chạy đã lưu trong `ket_qua.json`.

## 4. Năm ca chạy theo thời gian thật (mục 4.3.5)

Mỗi ca chạy trên một cơ sở dữ liệu thử riêng, không dùng dữ liệu thật. Quy trình một ca:

1. Tạo DB trống, chạy `database/migrations/0*.sql`, rồi `node scripts/seed.js --reset` để nạp kịch bản 60 đơn.
2. Đặt `TZ_OFFSET_MINUTES` để đồng hồ ứng dụng là 16:00 lúc bắt đầu. Chạy Backend với `MATRIX_SOURCE=replay` để dùng ma trận đã ghi, không gọi TomTom.
3. `node scripts/simulate.js prepare --orders 0` để lập kế hoạch với 4 xe và giao chuyến.
4. `node scripts/simulate.js demo --trip active <tham số>`. Xe chạy theo thời gian thật (tốc độ ×1), công cụ mô phỏng đóng vai Driver và khách.

Tham số của năm ca:

| Ca | Tham số |
|---|---|
| 1 | `--seed 1` |
| 2 | `--seed 2 --no-jam` |
| 3 | `--seed 3 --factor 3 --fail 0.2 --defer 2` |
| 4 | `--seed 4 --no-jam --fail 0.05 --defer 0` |
| 5 | `--seed 5 --factor 2` |

`--fail` là tỉ lệ điểm chưa giao được (mặc định 0,1). `--defer` là số khách hẹn giao sau (mặc định 1). `--factor` là mức chậm của ùn tắc giả định.

Sau khi năm ca chạy xong, `node backend/scripts/tong_hop_ca_mo_phong.js > optimization-engine/experiments/ket_qua_5_ca_mo_phong.json` đọc năm DB (`lastmile_sim1` đến `lastmile_sim5`) và ghi kết quả. Script chỉ đọc, không sửa DB. Giờ đến lệch giờ dự kiến được tính bằng trị tuyệt đối của hiệu giữa giờ Driver ghi kết quả và giờ dự kiến trong kế hoạch đầu ca, lấy trung bình trên các lượt giao của ca.

### Lần chạy ngày 22/11/2026

Năm ca trong `ket_qua_5_ca_mo_phong.json` hiện tại chạy ngày 22/11/2026. Nhật ký của simulator và Backend từng ca nằm trong `docs/nhat_ky_22_11/` (`ca1.log` … `ca5.log`). Dump DB của từng ca giữ ở máy trong `du_lieu_thu/` (không đưa lên git). Muốn tính lại thì `pg_restore` vào DB trống rồi chạy script tổng hợp.

Lần chạy trước (08/11) chỉ còn bản tổng hợp, DB gốc đã mất. So hai lần:

- Giống hệt: 300 lượt giao, 261 thành công, 39 chưa giao được, lý do từng lượt, 5 lần khách hẹn lại. Các số này do seed của simulator quyết định.
- Khác: những số phụ thuộc thời gian thật, gồm giờ đến lệch giờ dự kiến, thời gian điện thoại nhận tuyến mới và việc kiểm tra định kỳ có bắt được ùn tắc hay không. Lần 22/11 có 2 lần tự đổi tuyến vì ùn tắc (ca 1, ca 5), lần 08/11 không có lần nào.

Báo cáo dùng số của lần 22/11 vì còn đủ dữ liệu gốc. Ở ca 2, khách hẹn lại đơn vốn đã là điểm cuối, nên hệ thống giữ thứ tự (`customer_deferred` với `outcome: kept`). Vì vậy báo cáo ghi "4 lần sắp lại tuyến, lần còn lại giữ nguyên thứ tự".

## 5. Đổi tuyến khi có ùn tắc giả định (mục 4.4.5)

Câu "chỉ chuyến 2 tự đổi tuyến, tiết kiệm dự kiến 7 phút" lấy từ bốn lượt chạy ngày 22/11/2026, mỗi lượt trên một DB thử riêng, theo cùng quy trình ở mục 4 nhưng Backend kiểm tra đổi tuyến mỗi 15 giây (`REROUTE_CHECK_SECONDS=15`) và xe chạy nhanh gấp 10 lần:

```
node scripts/simulate.js demo --trip <X>,<các chuyến còn lại> --speed 10 --defer 0
```

Chuyến đứng đầu danh sách gặp ùn tắc: simulator chọn chặng dài nhất mà phía sau còn ít nhất 3 địa điểm, làm chặng đó chậm 3 lần, rồi chờ Backend quyết định.

| Chuyến gặp ùn tắc | Thời gian còn lại tăng | Thứ tự mới tiết kiệm | Kết quả |
|---|---|---|---|
| 1 | 937 giây | 0 giây | giữ tuyến |
| 2 | 526 giây | 414 giây (7 phút) | đổi sang tuyến phiên bản 2 |
| 3 | 441 giây | 177 giây | giữ tuyến (dưới ngưỡng) |
| 4 | 591 giây | 193 giây | giữ tuyến (dưới ngưỡng) |

Ngưỡng đổi tuyến là tiết kiệm ít nhất max(60 giây, 5% thời gian còn lại) (`REROUTE_MIN_SAVING_SECONDS`, `REROUTE_MIN_SAVING_RATIO`). Dòng "Kiểm tra định kỳ ..." trong nhật ký Backend ghi đúng hai số ở bảng trên.

Chạy lặp với cùng đồng hồ 16:00 cho cùng kết quả: lượt thứ hai của chuyến 2 cũng đổi tuyến, tiết kiệm 411 giây. Khi ùn tắc nặng hơn (`--factor 5`), chuyến 3 đổi tuyến ngay lần kiểm tra đầu, tiết kiệm 666 giây (11 phút).

Kết quả phụ thuộc giờ bắt đầu ca và thời điểm kiểm tra định kỳ chạy, nên lượt khác có thể chọn chặng khác. Hình 4.3 lấy từ một lượt chạy riêng có ùn tắc trên chuyến 1.

Trước ngày 22/11, simulator chọn chỗ đặt ùn tắc theo số lượt dừng còn lại, trong khi hàm tạo ùn tắc cần 3 địa điểm khác nhau. Vì nhiều đơn chung địa chỉ, chuyến 3 từng bị đặt ùn tắc quá muộn và không tạo được. Lỗi này đã sửa trong `backend/scripts/simulate.js`.
