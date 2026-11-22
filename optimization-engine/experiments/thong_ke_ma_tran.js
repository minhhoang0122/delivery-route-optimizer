// Thống kê các ma trận TomTom đã ghi (test/fixtures/ma_tran_60_*.json), là nguồn của các số ở mục 4.2.4:
// số chặng, chặng lỗi, giờ gọi TomTom, mức tăng trung vị so với 16:00, so sánh giữa các ngày, tốc độ trung bình, FIFO.
// Không gọi TomTom.   node experiments/thong_ke_ma_tran.js [--json]
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const fx = name => JSON.parse(readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url), 'utf8'));
const GIO = ['1600', '1630', '1700', '1730'];
const NGAY = [['20261026', 'Thứ Hai 26/10'], ['20261112', 'Thứ Năm 12/11'], ['20261114', 'Thứ Bảy 14/11']];
const tep = (d, g) => d === '20261026' ? `ma_tran_60_${g}.json` : `ma_tran_60_${d}_${g}.json`;
const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const sum = xs => xs.reduce((a, b) => a + b, 0);

/** Mọi chặng a≠b của một cấu hình xe: [thời gian (giây), quãng đường (m)]. */
function legs(m, p) {
  const out = [];
  m.diem.forEach((_, i) => m.diem.forEach((_, j) => { if (i !== j) out.push([m.thoi_gian[p][i][j], m.quang_duong[p][i][j]]); }));
  return out;
}

export function thongKeMaTran() {
  const out = { ngay: [] };
  for (const [d, nhan] of NGAY) {
    const M = GIO.map(g => fx(tep(d, g)));
    const profiles = Object.keys(M[0].thoi_gian);
    const day = { ngay: d, nhan, khung: [] };
    for (const [k, m] of M.entries()) {
      const all = profiles.flatMap(p => legs(m, p));
      day.khung.push({
        gio: GIO[k], departAt: m.departAt, goiTomTom: [m.bat_dau, m.ket_thuc], diem: m.diem.length,
        chang: all.length, changLoi: Array.isArray(m.loi) ? m.loi.length : m.loi, changThieu: all.filter(([t]) => t == null).length,
      });
    }
    // Mức tăng trung vị của từng chặng so với 16:00, theo cấu hình xe
    day.tangTrungVi = Object.fromEntries(profiles.map(p => {
      const base = legs(M[0], p);
      return [p, M.slice(1).map(m => 100 * median(legs(m, p).map(([t], i) => t / base[i][0] - 1)))];
    }));
    // Tốc độ trung bình = tổng quãng đường / tổng thời gian của mọi chặng, theo khung giờ
    day.tocDoKmh = Object.fromEntries(profiles.map(p => [p, M.map(m => { const L = legs(m, p); return 3.6 * sum(L.map(x => x[1])) / sum(L.map(x => x[0])); })]));
    day.changTrungBinhGiay = Object.fromEntries(profiles.map(p => [p, sum(M.map(m => sum(legs(m, p).map(x => x[0])) / legs(m, p).length)) / M.length]));
    // FIFO khi nội suy tuyến tính: xuất phát muộn hơn 30 phút thì không đến sớm hơn, xét mọi chặng và cặp khung kề nhau
    let checked = 0, violations = 0;
    for (const p of profiles) for (let k = 0; k + 1 < M.length; k++) {
      const a = legs(M[k], p), b = legs(M[k + 1], p);
      a.forEach(([t], i) => { checked++; if (1800 + b[i][0] < t) violations++; });
    }
    day.fifo = { checked, violations };
    out.ngay.push(day);
  }
  const mon = out.ngay[0];
  for (const day of out.ngay) {
    day.soVoiThuHaiPhanTram = Object.fromEntries(Object.keys(day.changTrungBinhGiay).map(p => [p, 100 * (day.changTrungBinhGiay[p] / mon.changTrungBinhGiay[p] - 1)]));
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = thongKeMaTran();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(out, null, 1));
  } else {
    const f1 = x => x.toFixed(1).replace('.', ',');
    for (const day of out.ngay) {
      console.log(`\n${day.nhan}`);
      for (const k of day.khung) console.log(`  ${k.gio}  departAt ${k.departAt}  gọi TomTom ${k.goiTomTom.join(' → ')}  ${k.diem} điểm, ${k.chang} chặng, lỗi ${k.changLoi}, thiếu ${k.changThieu}`);
      for (const p of Object.keys(day.tangTrungVi)) {
        console.log(`  ${p}: tăng trung vị so với 16:00 ${day.tangTrungVi[p].map(f1).join('% / ')}%, tốc độ TB ${day.tocDoKmh[p].map(f1).join(' / ')} km/h, chặng TB so với Thứ Hai ${f1(day.soVoiThuHaiPhanTram[p])}%`);
      }
      console.log(`  FIFO: ${day.fifo.checked} cặp chặng và khung, vi phạm ${day.fifo.violations}`);
    }
  }
}
