// Đối chiếu với lời giải tối ưu bằng vét cạn (01/12): tạo các bài nhỏ 6–12 điểm trên ma trận TomTom đã ghi (Thứ Hai,
// bốn mốc 16:00–17:30), lập kế hoạch bằng engine với tùy chọn mặc định, rồi xuất bài toán và kế hoạch ra JSON.
// Lời giải tối ưu và việc chấm lại kế hoạch của engine do experiments/vet_can.py làm, viết riêng bằng Python và
// không dùng mã của engine, để engine không tự chấm mình. Không gọi TomTom.
//   node experiments/vet_can.js [--moi 15] [--out experiments/vet_can_bai_toan.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { clockSeconds, interpolateSlots, plan } from '../src/index.js';
import { rng } from './mo_phong.js';

const args = process.argv.slice(2);
const lay = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const MOI = Number(lay('--moi', 15));
const OUT = lay('--out', new URL('./vet_can_bai_toan.json', import.meta.url));

const read = name => JSON.parse(readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url), 'utf8'));
const kb = read('kich_ban_60.json');
const TYPE = { xe_may: 'motorcycle', xe_tai: 'small_truck' };
const GIO = ['16:00', '16:30', '17:00', '17:30'];
const mats = GIO.map(g => read(`ma_tran_60_${g.replace(':', '')}.json`));
const index = new Map(mats[0].diem.map((p, i) => [p.ma, i]));
mats.forEach(m => m.diem.forEach((p, i) => { if (index.get(p.ma) !== i) throw new Error('Thứ tự điểm khác nhau giữa các ma trận'); }));
const slots = GIO.map((g, k) => ({ seconds: clockSeconds(g), travel: (p, a, b) => mats[k].thoi_gian[p][index.get(a)][index.get(b)] }));
const travelAt = interpolateSlots(slots);
const H = clockSeconds(kb.ca.bat_dau), END = clockSeconds(kb.ca.ket_thuc);
const STOP = kb.phuc_vu.moi_diem_giay, SVC = kb.phuc_vu.moi_don_giay;
// Hai xe máy và một xe tải nhỏ của kịch bản 60 đơn
const XE = ['XE1', 'XE2', 'XE4'].map(ma => kb.xe.find(x => x.ma === ma));
const vehicles = XE.map((x, i) => ({ id: i + 1, code: x.ma, type: TYPE[x.loai], profile: x.cau_hinh, capacityKg: x.tai_trong_kg, capacityParcels: x.so_kien_toi_da }));

const shuffle = (xs, rand) => { const a = xs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function instance(n, windows, seed) {
  const rand = rng(seed);
  const points = shuffle(kb.diem.map(d => d.ma), rand).slice(0, n);
  const orders = [];
  for (const p of points) {
    // 1–3 đơn mỗi điểm, các đơn cùng điểm phải có loại xe chung để engine giao chung một lần dừng
    const k = 1 + Math.floor(rand() * 3);
    let pick;
    do pick = Array.from({ length: k }, () => kb.don[Math.floor(rand() * kb.don.length)]);
    while (!['xe_may', 'xe_tai'].some(t => pick.every(o => o.loai_xe.includes(t))));
    // Khung giờ 60 phút cho khoảng một nửa số điểm, bắt đầu từ 16:00 đến 17:00 theo bước 15 phút
    const w = windows && rand() < 0.5 ? H + 900 * Math.floor(rand() * 5) : null;
    pick.forEach(o => orders.push({
      id: orders.length + 1, code: `${p}-${orders.length + 1}`, point: p, weightKg: o.khoi_luong_kg, parcels: o.so_kien,
      vehicleTypes: o.loai_xe.map(t => TYPE[t]).filter(t => pick.every(q => q.loai_xe.map(x => TYPE[x]).includes(t))),
      ...(w != null ? { notBeforeSeconds: w, notAfterSeconds: w + 3600 } : {}),
    }));
  }
  return { points, orders };
}

const out = { tao_luc: new Date().toISOString(), gio: GIO, H, END, stop: STOP, service: SVC, vehicles, bai: [] };
let seed = 1;
for (const n of [6, 8, 10, 12]) {
  for (const windows of [false, true]) {
    for (let i = 0; i < MOI; i++, seed++) {
      const { points, orders } = instance(n, windows, seed * 104729);
      const P = {
        depot: 'KHO', objective: 'makespan', travel: (p, a, b) => travelAt(p, a, b, H), travelAt,
        startSeconds: H, shiftEndSeconds: END, stopSeconds: STOP, serviceSeconds: SVC, orders, vehicles,
      };
      const t0 = performance.now();
      const r = plan(P);
      const ms = performance.now() - t0;
      const all = ['KHO', ...points];
      out.bai.push({
        n, windows, seed, points, orders,
        // Ma trận con của bốn mốc: thoi_gian[mốc][cấu hình][i][j] theo thứ tự all
        thoi_gian: mats.map(m => Object.fromEntries(['motorcycle', 'truck'].map(p => [p, all.map(a => all.map(b => m.thoi_gian[p][index.get(a)][index.get(b)]))]))),
        engine: {
          routes: r.routes.map(x => x.orderIds),
          unassigned: r.unassigned.map(u => u.orderId),
          finish: r.stats.finishSeconds, total: r.stats.finalSeconds, evaluations: r.stats.evaluations, ms,
        },
      });
    }
  }
}
writeFileSync(OUT, JSON.stringify(out));
console.log(`${out.bai.length} bài, ghi ${OUT}`);
