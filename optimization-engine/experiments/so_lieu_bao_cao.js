// Đối chiếu số liệu báo cáo (Chương 4, Kết luận, Phụ lục F, G) với kết quả thí nghiệm đã lưu.
// Mỗi dòng: vị trí trong báo cáo, số báo cáo ghi, số tính lại từ tệp kết quả, tệp và trường nguồn.
// Không chạy lại thí nghiệm và không gọi TomTom: chỉ đọc experiments/ket_qua*.json và test/fixtures.
//   node experiments/so_lieu_bao_cao.js          bảng đối chiếu, mã thoát 1 nếu có số không khớp
//   node experiments/so_lieu_bao_cao.js --sai    chỉ in dòng không khớp
//
// Cách làm tròn giống khi đưa số vào báo cáo: một chữ số thập phân, làm tròn nửa lên; giờ (HH:MM) bỏ phần giây.
// Thời gian tính (ms, giây) là số đo của đúng lần chạy đã lưu, chạy lại sẽ khác theo mức bận của máy.
import { readFileSync } from 'node:fs';
import { thongKeMaTran } from './thong_ke_ma_tran.js';

const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const K = read('./ket_qua.json'), NB = read('./ket_qua_nhieu_bo.json'), DB = read('./ket_qua_do_ben.json');
const CA5 = read('./ket_qua_5_ca_mo_phong.json'), kb = read('../test/fixtures/kich_ban_60.json');
const MT = thongKeMaTran();

// ---- Định dạng số như trong báo cáo
const round1 = x => Math.sign(x) * Math.round(Math.abs(x) * 10 + 1e-9) / 10;
const n1 = x => round1(x).toFixed(1).replace('.', ',').replace('-', '−');
const n0 = x => Math.round(x + 1e-9).toLocaleString('de-DE');
const mins = s => n1(s / 60);
const pct = r => n1(r * 100) + '%';
const clock = s => { const m = Math.floor(s / 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const range = (xs, f = n1) => { const a = f(Math.min(...xs)), b = f(Math.max(...xs)); return a === b ? a : `${a}–${b}`; };
const mean = xs => xs.reduce((s, x) => s + x, 0) / xs.length;
const H = 16 * 3600;

const rows = [];
let muc = '';
const section = s => { muc = s; };
/** loai: 'so' số liệu xác định, 'ms' thời gian tính của lần chạy đã lưu. */
const check = (ten, baoCao, tinh, nguon, loai = 'so') => rows.push({ muc, ten, baoCao, tinh: String(tinh), nguon, loai });

// ================================================================ 4.2 Dữ liệu
const k60 = K.k60, D = k60.data;
section('4.2.2–4.2.3 Dữ liệu');
const loai = t => kb.diem.filter(p => p.loai === t).length;
check('Số điểm giao', '30', kb.diem.length, 'test/fixtures/kich_ban_60.json: diem');
check('Nhà riêng / kiệt / cửa hàng / văn phòng / chợ / chung cư / TTTM', '17/2/4/3/2/1/1',
  ['nha_rieng', 'kiet', 'cua_hang', 'van_phong', 'cho', 'chung_cu', 'trung_tam_thuong_mai'].map(loai).join('/'), 'kich_ban_60.json: diem[].loai');
const donMoiDiem = kb.diem.map(p => kb.don.filter(o => o.diem === p.ma).length);
check('Số đơn mỗi điểm', '1–5', range(donMoiDiem, String), 'kich_ban_60.json: don[].diem');
check('Số đơn', '60', D.orders, 'ket_qua.json: k60.data.orders');
check('Tổng khối lượng (kg)', '461,9', n1(D.kg), 'k60.data.kg');
check('Tổng số kiện', '68', D.parcels, 'k60.data.parcels');
check('Đơn chỉ xe tải chở được', '4', D.truckOnly.length, 'k60.data.truckOnly');
check('Đơn xe máy chở được (kg)', '202,9', n1(D.bikeEligibleKg), 'k60.data.bikeEligibleKg');
check('Sức chở ba xe máy (kg)', '180', D.bikeCapacityKg, 'k60.data.bikeCapacityKg');
check('Xe máy: kg / kiện; xe tải: kg / kiện', '60/20; 750/120',
  `${kb.xe[0].tai_trong_kg}/${kb.xe[0].so_kien_toi_da}; ${kb.xe[3].tai_trong_kg}/${kb.xe[3].so_kien_toi_da}`, 'kich_ban_60.json: xe');
check('Đơn có khung giờ', '21', k60.windows.windowedOrders, 'k60.windows.windowedOrders');
check('Thời gian dừng / giao mỗi đơn (giây), giờ hết ca', '90/90, 18:00', `${kb.phuc_vu.moi_diem_giay}/${kb.phuc_vu.moi_don_giay}, ${kb.ca.ket_thuc}`, 'kich_ban_60.json: phuc_vu, ca');

section('4.2.4 Dữ liệu giao thông (ma trận TomTom đã ghi)');
const [mon, thu, sat] = MT.ngay;
const allK = MT.ngay.flatMap(d => d.khung);
check('Chặng mỗi ma trận', '1.860', range(allK.map(k => k.chang), n0), 'test/fixtures/ma_tran_60_*.json (31 điểm × 30 × 2 cấu hình)');
check('Chặng lỗi (12 ma trận)', '0', allK.reduce((s, k) => s + k.changLoi + k.changThieu, 0), 'ma_tran_60_*.json: loi, thoi_gian');
check('Xe máy tăng trung vị so với 16:00 (Thứ Hai)', '2,7/4,9/6,2', mon.tangTrungVi.motorcycle.map(n1).join('/'), 'thong_ke_ma_tran.js');
check('Xe tải tăng trung vị so với 16:00 (Thứ Hai)', '3,2/6,1/7,8', mon.tangTrungVi.truck.map(n1).join('/'), 'thong_ke_ma_tran.js');
check('Cặp chặng và khung xét FIFO (Thứ Hai)', '5.580', n0(mon.fifo.checked), 'thong_ke_ma_tran.js; ket_qua.json: k60.fifo.checked');
check('Vi phạm FIFO (Thứ Hai)', '0', mon.fifo.violations + k60.fifo.violations, 'thong_ke_ma_tran.js; k60.fifo.violations');
check('Vi phạm FIFO Thứ Năm, Thứ Bảy', '0', thu.fifo.violations + sat.fifo.violations, 'thong_ke_ma_tran.js');
check('Chặng TB Thứ Năm so với Thứ Hai (xe máy/xe tải)', 'gần như bằng', `${n1(thu.soVoiThuHaiPhanTram.motorcycle)}%/${n1(thu.soVoiThuHaiPhanTram.truck)}%`, 'thong_ke_ma_tran.js');
check('Chặng TB Thứ Bảy so với Thứ Hai (xe máy/xe tải)', 'nhanh hơn khoảng 2%', `${n1(sat.soVoiThuHaiPhanTram.motorcycle)}%/${n1(sat.soVoiThuHaiPhanTram.truck)}%`, 'thong_ke_ma_tran.js');
check('Tốc độ TB xe máy (km/h, 4 khung, Thứ Hai)', 'khoảng 17–18', range(mon.tocDoKmh.motorcycle), 'thong_ke_ma_tran.js (tổng quãng đường / tổng thời gian)');

// ================================================================ 4.3 Năm ca mô phỏng
section('4.3.5 Năm ca chạy theo thời gian thật');
const sumCa = k => CA5.reduce((s, c) => s + c[k], 0);
check('Số ca', '5', CA5.length, 'ket_qua_5_ca_mo_phong.json');
check('Lượt giao / thành công / chưa giao được', '300/261/39', `${sumCa('don')}/${sumCa('thanhCong')}/${sumCa('chuaGiao')}`, 'ket_qua_5_ca_mo_phong.json: don, thanhCong, chuaGiao');
check('Lượt chưa giao được có lý do', '39', CA5.reduce((s, c) => s + Object.values(c.lyDo).reduce((a, b) => a + b, 0), 0), 'lyDo');
check('Lần khách hẹn giao sau', '5', sumCa('khachHenLai'), 'khachHenLai');
check('Khách hẹn lại: sắp lại tuyến / giữ nguyên', '4 / 1', `${CA5.reduce((s, c) => s + (c.phienBan.customer ?? 0), 0)} / ${sumCa('khachHenLai') - CA5.reduce((s, c) => s + (c.phienBan.customer ?? 0), 0)}`, 'phienBan.customer, khachHenLai');
check('Ca có tự đổi tuyến vì ùn tắc', '1, 5', CA5.filter(c => c.doiTuyenGiaoThong === 1).map(c => c.lan).join(', '), 'doiTuyenGiaoThong');
check('Điện thoại nhận tuyến mới sau (giây)', '3–4', range(CA5.flatMap(c => c.xacNhanTuyenMoiGiay), n0), 'xacNhanTuyenMoiGiay');
check('Giờ đến lệch giờ dự kiến, TB mỗi ca (phút)', '0,7–4,1', range(CA5.map(c => c.lechGioDenPhut.tb)), 'lechGioDenPhut.tb');
check('Ca không có khách hẹn lại và ùn tắc, lệch tối đa (phút)', '1,4', n1(CA5.find(c => c.khachHenLai === 0 && c.doiTuyenGiaoThong === 0).lechGioDenPhut.max), 'lechGioDenPhut.max');

// ================================================================ 4.4.2 Bảng 4.2–4.4
const obj = Object.fromEntries(k60.objectives.map(e => [e.objective, e]));
const ls = Object.fromEntries(k60.insertionVsLs.map(e => [e.method, e]));
const ref = Object.fromEntries(k60.reference.map(e => [e.method, e]));
const td = Object.fromEntries(k60.staticVsTd.map(e => [e.method, e]));
const win = Object.fromEntries(k60.windows.rows.map(e => [e.key, e]));
const base = ref.regret_rs, ils = k60.reference.filter(e => e.method.startsWith('ils_'));
const ilsBest = ils.reduce((a, b) => (b.finish < a.finish ? b : a));

section('Bảng 4.2 Mục tiêu lập kế hoạch');
const BANG42 = {
  total: '3 | 17:59 | 135,9 | 50,6 | 112,7 | 0',
  makespan: '4 | 17:17 | 165,0 | 34,9 | 68,8 | 0',
  waiting: '4 | 17:31 | 186,2 | 30,1 | 80,2 | 2',
};
for (const [k, v] of Object.entries(BANG42)) {
  const e = obj[k];
  check(`Dòng ${k}`, v, [e.vehicles, clock(e.finish), mins(e.travel), mins(e.waitAvg), mins(e.waitMax), e.unassigned].join(' | '), `ket_qua.json: k60.objectives[${k}]`);
}
check('Xe cuối về sớm hơn (phút)', '42,5', mins(obj.total.finish - obj.makespan.finish), 'objectives total.finish − makespan.finish');
check('Tổng thời gian chạy tăng', '21,4%', pct(obj.makespan.travel / obj.total.travel - 1), 'objectives makespan.travel / total.travel');
check('Bỏ giới hạn kg và kiện sớm hơn (giây)', '57', n0(obj.makespan.finish - k60.capacityRelaxed.finish), 'k60.capacityRelaxed');

section('Bảng 4.3 Insertion và Relocate, Swap');
const BANG43 = {
  greedy_only: ['5 | 17:59 | 119,1 | 191,6 | —', '0,4'],
  greedy_default: ['0 | 17:22 | 82,6 | 167,4 | 27.822', '92,3'],
  regret2_only: ['0 | 17:17 | 78,0 | 163,6 | —', '5,3'],
  regret2_default: ['0 | 17:17 | 77,1 | 165,0 | 3.573', '14,0'],
};
for (const [k, [v, ms]] of Object.entries(BANG43)) {
  const e = ls[k];
  check(`Dòng ${k}`, v, [e.unassigned, clock(e.finish), mins(e.finish - H), mins(e.travel), e.evaluations ? n0(e.evaluations) : '—'].join(' | '), `k60.insertionVsLs[${k}]`);
  check(`Dòng ${k}: thời gian tính (ms)`, ms, n1(e.ms), `k60.insertionVsLs[${k}].ms`, 'ms');
}
const lsGain = 1 - (ls.regret2_default.finish - H) / (ls.regret2_only.finish - H);
check('Relocate, Swap rút thêm', '1,1%', pct(lsGain), 'regret2_default so với regret2_only');
check('Regret-2 sớm hơn Insertion theo khối lượng (phút, Tổng kết chương)', '5,5', mins(ls.greedy_default.finish - ls.regret2_default.finish), 'greedy_default − regret2_default');

section('Bảng 4.4 Khung giờ giao');
const BANG44 = {
  asPlanned: '17:17 | 300,0 | 0,0 | 13/21 (10 / 3) | 4,9 | 0',
  ignore: '17:59 | 413,1 | 111,0 | 4/21 (0 / 4) | 171,7 | 0',
  hard: '17:36 | 327,7 | 2,0 | 0/21 (0 / 0) | 0,0 | 0',
};
for (const [k, v] of Object.entries(BANG44)) {
  const e = win[k];
  check(`Dòng ${k}`, v, [clock(e.finish), mins(e.total), mins(e.wait), `${e.outside}/${k60.windows.windowedOrders} (${e.early} / ${e.outside - e.early})`, mins(e.late), e.unassigned].join(' | '), `k60.windows.rows[${k}]`);
}
check('Xét khung giờ làm xe cuối về muộn hơn (phút)', '19,7', mins(win.hard.finish - win.asPlanned.finish), 'windows hard − asPlanned');

// ================================================================ 4.4.3
section('4.4.3 So với tìm kiếm mạnh hơn (kịch bản 60 đơn)');
check('Thêm Or-opt, 2-opt sớm hơn (giây)', '4', n0(base.finish - ref.regret_all.finish), 'k60.reference regret_rs − regret_all');
check('Evaluation của Iterated Local Search', '3.000.000', n0(ils[0].cap), 'k60.reference[ils_*].cap');
check('Gấp số evaluation của đề tài', 'khoảng 840', n0(ils[0].cap / base.evaluations), 'cap / regret_rs.evaluations');
check('Iterated Local Search, xe cuối về (3 seed)', '17:13', [...new Set(ils.map(e => clock(e.finish)))].join(', '), 'k60.reference[ils_*].finish');
check('Sớm hơn đề tài (phút)', '3,6', mins(base.finish - ilsBest.finish), 'regret_rs − ils');
check('Đề tài kém Iterated Local Search (% thời gian tới lúc về kho của ILS)', '5,0%', pct((base.finish - ilsBest.finish) / (ilsBest.finish - H)), 'regret_rs, ils');
check('Giảm tổng thời gian chạy', '6,5%–7,4%', range(ils.map(e => 1 - e.travel / base.travel), pct), 'ils.travel / regret_rs.travel');
check('Thời gian một lần Iterated Local Search (giây)', '11–12', range(ils.map(e => e.ms / 1000), n0), 'k60.reference[ils_*].ms', 'ms');

section('Bảng 4.5 Ba mươi bộ đơn × ba ngày');
const BANG45 = { 20261026: ['6 / 0 | 4,3 / 15,9 | 5,3 / 11,5 | 420 / 0', '17,4'], 20261112: ['6 / 0 | 3,2 / 10,2 | 5,2 / 13,0 | 419 / 0', '16,8'], 20261114: ['5 / 0 | 2,4 / 10,6 | 5,0 / 14,3 | 420 / 0', '11,3'] };
for (const s of NB.summary) {
  const R = NB.rows.filter(r => r.ngay === s.ngay);
  const gain = R.map(r => (r.insertion.finish - r.engine.finish) / (r.insertion.finish - H) * 100);
  const gap = R.map(r => (r.engine.finish - r.ils.finish) / (r.ils.finish - H) * 100);
  const [v, ms] = BANG45[s.ngay];
  check(`${s.nhan}`, v, `${s.chuaXep.greedy} / ${s.chuaXep.engine} | ${n1(mean(gain))} / ${n1(Math.max(...gain))} | ${n1(mean(gap))} / ${n1(Math.max(...gap))} | ${s.doiTuyen.danhGia} / ${s.doiTuyen.dat}`, `ket_qua_nhieu_bo.json: rows (ngay ${s.ngay})`);
  check(`${s.nhan}: thời gian tính TB (ms)`, ms, n1(s.engineMs.mean), 'summary.engineMs.mean', 'ms');
}
check('Đề tài xếp hết đơn, không xe về sau ca (90 lượt)', '90', NB.rows.filter(r => !r.engine.unassigned && !r.engine.late).length, 'rows[].engine');
check('Insertion theo khối lượng sót đơn (bộ mỗi ngày)', '5–6', range(NB.summary.map(s => s.chuaXep.greedy), String), 'summary.chuaXep.greedy');
check('Iterated Local Search ILS tốt hơn đề tài TB', 'khoảng 5%', range(NB.summary.map(s => mean(NB.rows.filter(r => r.ngay === s.ngay).map(r => (r.engine.finish - r.ils.finish) / (r.ils.finish - H) * 100)))) + '%', 'rows[].ils');
check('Giới hạn evaluation của Iterated Local Search', '1 triệu', `${n0(NB.ils_cap / 1e6)} triệu`, 'ket_qua_nhieu_bo.json: ils_cap');

// ================================================================ Phụ lục G (và đoạn tóm tắt ở 4.4.3)
section('Phụ lục G Kiểm tra thêm trên 30 bộ đơn');
const BANGG1 = { 20261026: '19,0 / 46,9 | 8,4 | 2,1 / 8,2 | 0,2 (11 / 13) | −0,4', 20261112: '19,3 / 47,9 | 8,6 | 2,2 / 13,4 | 0,2 (12 / 12) | −0,5', 20261114: '18,7 / 42,7 | 8,7 | 1,6 / 8,1 | 0,2 (10 / 14) | −0,1' };
DB.sweep.forEach((sw, i) => {
  const wi = DB.windows[i], oo = DB.outOfSample[i];
  check(`Bảng G.1 ${sw.nhan}`, BANGG1[sw.ngay], [`${n1(sw.honPhut.mean)} / ${n1(sw.honPhut.max)}`, n1(wi.muonHonKhongKhungPhut.mean),
    `${n1(wi.cachIlsPhanTram.mean)} / ${n1(wi.cachIlsPhanTram.max)}`, `${n1(oo.phuThuocGioHonCoDinhPhut.mean)} (${oo.boPhuThuocGioTotHon} / ${oo.boCoDinhTotHon})`,
    n1(oo.haiMocThuaBonMocPhut.mean)].join(' | '), `ket_qua_do_ben.json: sweep, windows, outOfSample (ngay ${sw.ngay})`);
});
check('Sweep kết hợp Nearest Neighbor chậm hơn TB (phút)', '18,7–19,3', range(DB.sweep.map(s => s.honPhut.mean)), 'sweep[].honPhut.mean');
check('Đề tài tốt hơn Sweep (lượt)', '88/90', `${DB.sweep.reduce((s, x) => s + x.engineTotHon, 0)}/90`, 'sweep[].engineTotHon');
check('Bộ Sweep về sau giờ hết ca, mỗi ngày', '1', range(DB.sweep.map(s => s.sweepVeSauCa), String), 'sweep[].sweepVeSauCa');
check('Có khung giờ: lượt xếp hết đơn', '90', 90 - DB.windows.reduce((s, w) => s + w.engineChuaXep, 0), 'windows[].engineChuaXep');
check('Có khung giờ: kém Iterated Local Search TB', '1,6–2,2%', range(DB.windows.map(w => w.cachIlsPhanTram.mean)) + '%', 'windows[].cachIlsPhanTram.mean');
check('Có khung giờ: lượt có đơn giao xong sau giờ muộn nhất', '3', DB.rows.windows.filter(r => r.engine.lateWin).length, 'rows.windows[].engine.lateWin');
const lateRows = DB.rows.windows.filter(r => r.engine.lateWin);
check('Số đơn tại điểm có đơn trễ', '4 đến 6', lateRows.every(r => r.engine.lateDon) ? range(lateRows.flatMap(r => r.engine.lateDon), String).replace('–', ' đến ') : 'thiếu trường lateDon', 'rows.windows[].engine.lateDon');
check('Đơn trễ nhất sau giờ muộn nhất (phút)', '4,4', lateRows.every(r => r.engine.lateMax) ? mins(Math.max(...lateRows.map(r => r.engine.lateMax))) : 'thiếu trường lateMax', 'rows.windows[].engine.lateMax');
check('Có khung giờ: thời gian tính TB (ms)', '23–28', range(DB.windows.map(w => w.engineMs.mean), n0), 'windows[].engineMs.mean', 'ms');
check('Có khung giờ: thời gian tính lâu nhất (ms)', '64', n0(Math.max(...DB.windows.map(w => w.engineMs.max))), 'windows[].engineMs.max', 'ms');
check('Lập theo giờ sớm hơn ma trận 16:00, ngoài mẫu (phút)', '0,2', n1(mean(DB.outOfSample.map(s => s.phuThuocGioHonCoDinhPhut.mean))), 'outOfSample[].phuThuocGioHonCoDinhPhut');
const SE = DB.sensitivity;
check('Độ nhạy: số tổ hợp', '9', SE.length, 'sensitivity');
check('Độ nhạy: xếp hết đơn, không xe về sau ca', '9', SE.filter(s => !s.engineChuaXep && !s.engineVeSauCa).length, 'sensitivity[].engineChuaXep, engineVeSauCa');
check('Độ nhạy: sớm hơn mục tiêu tổng thời lượng (phút)', '26–39', range(SE.map(s => s.honTongPhut), n0), 'sensitivity[].honTongPhut');
check('Độ nhạy: sớm hơn Sweep (phút)', '15,3–21,2', range(SE.map(s => s.honSweepPhut)), 'sensitivity[].honSweepPhut');
check('Độ nhạy: chênh với Insertion theo khối lượng + Relocate, Swap (phút)', '−0,3 đến 2,1', `${n1(Math.min(...SE.map(s => s.honGreedyPhut)))} đến ${n1(Math.max(...SE.map(s => s.honGreedyPhut)))}`, 'sensitivity[].honGreedyPhut');

// ================================================================ 4.4.4–4.4.6
section('Bảng 4.6 Ma trận cố định và phụ thuộc giờ');
const BANG46 = { static_1600: '17:16 | 17:20 | 169,1 | 0,8 | 4,7', static_1700: '17:22 | 17:21 | 166,4 | 1,0 | 3,7', time_dependent: '17:17 | 17:17 | 165,0 | 0,0 | 0,0' };
for (const [k, v] of Object.entries(BANG46)) {
  const e = td[k];
  check(`Dòng ${k}`, v, [clock(e.predictedFinish), clock(e.finish), mins(e.travel), mins(e.etaMean), mins(e.etaMax)].join(' | '), `k60.staticVsTd[${k}]`);
}
check('Lập theo giờ sớm hơn ma trận 16:00 (phút)', '3,6', mins(td.static_1600.finish - td.time_dependent.finish), 'staticVsTd');

section('4.4.5 Đổi tuyến khi đang giao');
const rrHist = k60.reroute.filter(e => !e.stress), rrJam = k60.reroute.find(e => e.stress && e.reroute === 'td');
check('Lần đánh giá mỗi cách, dữ liệu lịch sử', '18', range(rrHist.map(e => e.evaluations), String), 'k60.reroute[].evaluations');
check('Đổi tuyến trên dữ liệu lịch sử', '0', rrHist.reduce((s, e) => s + e.accepted, 0), 'k60.reroute[].accepted');
check('Ùn tắc giả định: số lần đổi / cặp điểm đổi', '1 / 5', `${rrJam.accepted} / ${rrJam.flippedMax}`, 'k60.reroute[stress, td]');
check('Ùn tắc giả định: xe cuối về sớm hơn (phút)', '5,6', mins(rrJam.finishWithout - rrJam.finishWith), 'finishWithout − finishWith');
check('Đánh giá theo thời gian lúc đó: đổi tuyến', '0', k60.reroute.find(e => e.stress && e.reroute === 'static').accepted, 'k60.reroute[stress, static]');
check('Đánh giá lại trên 90 lượt / số lần đổi', '1.259 / 0', `${n0(NB.summary.reduce((s, x) => s + x.doiTuyen.danhGia, 0))} / ${NB.summary.reduce((s, x) => s + x.doiTuyen.dat, 0)}`, 'ket_qua_nhieu_bo.json: summary.doiTuyen');

section('4.4.6 Thời gian tính và số yêu cầu TomTom');
const sc = Object.fromEntries(k60.scaling.map(e => [e.n, e])), s60 = sc[60];
check('15 điểm (ms)', 'khoảng 4', n0(sc[15].insertionMs + sc[15].lsMs), 'k60.scaling[n=15] (trung vị năm lần)', 'ms');
check('30 điểm, 30–60 đơn (ms)', '16–41', range([30, 45, 60].map(n => sc[n].insertionMs + sc[n].lsMs), n0), 'k60.scaling[n=30,45,60] (trung vị năm lần)', 'ms');
check('Chặng mỗi cấu hình xe mỗi mốc, 30 điểm', '930', n0(s60.legsPerProfile), 'k60.scaling.legsPerProfile');
check('Yêu cầu cho hai cấu hình, hai mốc', '3.720', n0(s60.legsPerProfile * 2 * 2), 'legsPerProfile × 2 × 2');
check('Số lần lập kế hoạch với 20.000 yêu cầu', 'khoảng 5', Math.floor(20000 / (s60.legsPerProfile * 4)), '20.000 / 3.720');

section('4.5, Tổng kết, Kết luận');
check('Thời gian tính kế hoạch 60 đơn (ms)', 'khoảng 14', n1(ls.regret2_default.ms), 'k60.insertionVsLs[regret2_default].ms', 'ms');
check('Lâu nhất ở các lượt thử thêm (ms)', '64', n0(Math.max(...DB.rows.windows.map(r => r.ms), ...DB.rows.sweep.map(r => r.ms ?? 0), ...DB.rows.outOfSample.map(r => r.ms ?? 0), ...NB.rows.map(r => r.engine.ms))), 'ket_qua_do_ben.json rows[].ms, ket_qua_nhieu_bo.json rows[].engine.ms', 'ms');
check('Đề tài kém Iterated Local Search, 90 lượt (TB)', 'khoảng 5%', range(NB.summary.map(s => mean(NB.rows.filter(r => r.ngay === s.ngay).map(r => (r.engine.finish - r.ils.finish) / (r.ils.finish - H) * 100)))) + '%', 'ket_qua_nhieu_bo.json');
check('Sớm hơn Sweep TB (phút)', 'khoảng 19', range(DB.sweep.map(s => s.honPhut.mean)), 'ket_qua_do_ben.json: sweep');
check('Khách chờ TB giảm (phút)', '50,6 → 34,9', `${mins(obj.total.waitAvg)} → ${mins(obj.makespan.waitAvg)}`, 'k60.objectives');
check('Tránh đơn ngoài khung giờ', '13', win.asPlanned.outside, 'k60.windows.rows[asPlanned].outside');

// ================================================================ In kết quả
const onlyBad = process.argv.includes('--sai');
const ok = r => r.baoCao === r.tinh;
let lastMuc = '', bad = 0;
for (const r of rows) {
  const good = ok(r);
  if (!good && r.loai === 'so' && !/khoảng|gần như|nhanh hơn|không vi phạm|đến/.test(r.baoCao)) bad++;
  if (onlyBad && good) continue;
  if (r.muc !== lastMuc) { console.log(`\n${r.muc}`); lastMuc = r.muc; }
  const mark = good ? 'KHỚP' : r.loai === 'ms' ? 'ĐO  ' : 'XEM ';
  console.log(`  [${mark}] ${r.ten}: báo cáo ${r.baoCao} | tính lại ${r.tinh}  (${r.nguon})`);
}
const n = rows.length, khop = rows.filter(ok).length;
console.log(`\n${n} số liệu, ${khop} khớp nguyên văn. ĐO: thời gian tính của lần chạy đã lưu. XEM: báo cáo ghi dạng làm tròn hoặc bằng lời, xem cột tính lại.`);
if (bad) { console.log(`${bad} số liệu KHÔNG KHỚP.`); process.exitCode = 1; }
