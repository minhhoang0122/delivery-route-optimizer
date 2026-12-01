// Kịch bản ngẫu nhiên trên bộ điểm mở rộng (01/12): 45 điểm thật khắp Đà Nẵng (bo_diem_mo_rong.json), giao thông
// TomTom Thứ Hai ghi sẵn lúc 16:00 và 17:00 (ma_tran_mr_HHMM.json), không gọi TomTom.
// Mỗi kịch bản sinh theo hạt giống nên chạy lại cho cùng kết quả:
//  - số điểm 5–45 chọn ngẫu nhiên trong bộ điểm, số đơn từ số điểm đến 3 lần số điểm (tối đa 120);
//  - mỗi đơn lấy khối lượng, số kiện, loại xe của một đơn ngẫu nhiên trong kich_ban_60.json (có đơn chỉ đi xe tải);
//  - đội xe 1–5 xe máy (60 kg, 20 kiện) và 0–2 xe tải nhỏ (750 kg, 120 kiện), ca 16:00–18:00;
//  - kịch bản số chẵn: mỗi điểm có 25% khả năng có khung giờ 60 phút bắt đầu lúc 16:00, 16:30 hoặc 17:00.
// Mọi kế hoạch được kiểm tra ràng buộc (mỗi đơn đúng một lần, loại xe, tải, số kiện, về trước hết ca, khung giờ)
// và chấm trên giao thông tham chiếu (nội suy hai mốc giờ).
//   node experiments/kich_ban_ngau_nhien.js [--so 120] [--ils 1000000]          chạy đề tài, Insertion, ILS
//   node experiments/kich_ban_ngau_nhien.js --xuat <bai_toan.json>               xuất bài toán cho OR-Tools
//   python experiments/ortools_vrp.py <bai_toan.json> <loi_giai.json> 10
//   node experiments/kich_ban_ngau_nhien.js --cham <loi_giai.json>               chấm OR-Tools
//   node experiments/kich_ban_ngau_nhien.js --tong-hop                           ghi tong_hop_ngau_nhien.json
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { clockSeconds, groupedProblem, insertion, interpolateSlots, plan, routeSchedule } from '../src/index.js';
import { ils, rng } from './mo_phong.js';

const args = process.argv.slice(2);
const lay = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SO = Number(lay('--so', 120));
const ILS_CAP = Number(lay('--ils', 1_000_000));
const OUT = new URL('./ket_qua_ngau_nhien.json', import.meta.url);

const fx = name => new URL(`../test/fixtures/${name}`, import.meta.url);
const read = name => JSON.parse(readFileSync(fx(name), 'utf8'));
const bo = read('bo_diem_mo_rong.json');
const kb = read('kich_ban_60.json');
const GIO = ['16:00', '17:00'];
const mats = GIO.map(g => ({ label: g, m: read(`ma_tran_mr_${g.replace(':', '')}.json`) }));
const slots = mats.map(({ label, m }) => {
  const index = new Map(m.diem.map((p, i) => [p.ma, i]));
  return { label, seconds: clockSeconds(label), travel: (p, a, b) => m.thoi_gian[p][index.get(a)][index.get(b)] };
});
const truth = interpolateSlots(slots);
const S16 = slots[0];
const H = clockSeconds('16:00'), END = clockSeconds('18:00');
const STOP = kb.phuc_vu.moi_diem_giay, SERVICE = kb.phuc_vu.moi_don_giay;
const TYPE = { xe_may: 'motorcycle', xe_tai: 'small_truck' };
const XE_MAY = { type: 'motorcycle', profile: 'motorcycle', capacityKg: 60, capacityParcels: 20 };
const XE_TAI = { type: 'small_truck', profile: 'truck', capacityKg: 750, capacityParcels: 120 };

export function scenario(seed) {
  const rand = rng(seed * 104729);
  const pick = xs => xs[Math.floor(rand() * xs.length)];
  const p = 5 + Math.floor(rand() * 41);
  const pool = bo.diem.map(d => d.ma);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const points = pool.slice(0, p);
  const n = p + Math.floor(rand() * (Math.min(120, 3 * p) - p + 1));
  const windows = {};
  if (seed % 2 === 0) {
    for (const d of points) {
      if (rand() < 0.25) { const s = H + 1800 * Math.floor(rand() * 3); windows[d] = { notBeforeSeconds: s, notAfterSeconds: s + 3600 }; }
    }
  }
  const orders = [];
  for (let i = 0; i < n; i++) {
    const point = i < p ? points[i] : pick(points);
    const src = pick(kb.don);
    orders.push({ id: i + 1, code: `R${seed}-${i + 1}`, point, weightKg: src.khoi_luong_kg, parcels: src.so_kien,
      vehicleTypes: src.loai_xe.map(t => TYPE[t]), ...(windows[point] ?? {}) });
  }
  const moto = 1 + Math.floor(rand() * 5), truck = Math.floor(rand() * 3);
  const vehicles = [...Array(moto).fill(XE_MAY), ...Array(truck).fill(XE_TAI)].map((v, i) => ({ id: i + 1, ...v }));
  return { seed, points: p, orders, vehicles, moto, truck, windowPoints: Object.keys(windows).length,
    truckOnly: orders.filter(o => !o.vehicleTypes.includes('motorcycle')).length, kg: orders.reduce((s, o) => s + o.weightKg, 0) };
}

export const problem = (sc, travelStatic = null) => ({
  depot: 'KHO', objective: 'makespan',
  travel: travelStatic ?? ((p, a, b) => truth(p, a, b, H)), travelAt: travelStatic ? null : truth,
  startSeconds: H, shiftEndSeconds: END, stopSeconds: STOP, serviceSeconds: SERVICE,
  orders: sc.orders, vehicles: sc.vehicles,
});

/** Kiểm tra ràng buộc của kế hoạch trên giao thông tham chiếu; trả về danh sách vi phạm (rỗng là hợp lệ). */
function check(P, routes, unassignedIdx) {
  const v = [];
  const seen = new Map();
  routes.forEach((r, k) => r.forEach(o => seen.set(o, (seen.get(o) ?? 0) + 1)));
  unassignedIdx.forEach(o => seen.set(o, (seen.get(o) ?? 0) + 1));
  P.orders.forEach((_, o) => { if (seen.get(o) !== 1) v.push(`đơn ${o} xuất hiện ${seen.get(o) ?? 0} lần`); });
  routes.forEach((r, k) => {
    if (!r.length) return;
    const veh = P.vehicles[k];
    if (r.some(o => !P.orders[o].vehicleTypes.includes(veh.type))) v.push(`xe ${k + 1} chở đơn sai loại xe`);
    if (r.reduce((s, o) => s + P.orders[o].weightKg, 0) > veh.capacityKg + 1e-9) v.push(`xe ${k + 1} quá tải`);
    if (r.reduce((s, o) => s + P.orders[o].parcels, 0) > veh.capacityParcels) v.push(`xe ${k + 1} quá số kiện`);
    const s = routeSchedule(P, k, r);
    if (!s) { v.push(`xe ${k + 1} có chặng không hợp lệ`); return; }
    if (s.end > END + 1e-6) v.push(`xe ${k + 1} về sau giờ hết ca`);
    r.forEach((o, i) => {
      const nb = P.orders[o].notBeforeSeconds, na = P.orders[o].notAfterSeconds;
      if (na != null && s.arrivals[i] > na + 1e-6) v.push(`đơn ${o} bắt đầu giao sau giờ muộn nhất`);
      if (nb != null && s.arrivals[i] < nb - 1e-6) v.push(`đơn ${o} giao trước giờ sớm nhất`);
    });
  });
  return v;
}
/** Chấm kế hoạch trên giao thông tham chiếu: giờ xe cuối về kho, tổng thời lượng, đơn chưa xếp, vi phạm. */
export function score(TRUTH, routes, unassignedIdx, Pplan = TRUTH) {
  let finish = H, total = 0, errSum = 0, errMax = 0, n = 0;
  routes.forEach((r, k) => {
    if (!r.length) return;
    const b = routeSchedule(TRUTH, k, r);
    if (!b) return;
    finish = Math.max(finish, b.end); total += b.seconds;
    if (Pplan !== TRUTH) {
      const a = routeSchedule(Pplan, k, r);
      b.arrivals.forEach((t, i) => { const e = Math.abs(t - a.arrivals[i]); errSum += e; errMax = Math.max(errMax, e); n++; });
    }
  });
  const viPham = check(TRUTH, routes, unassignedIdx);
  return { finish, total, unassigned: unassignedIdx.length, viPham: viPham.length, viPhamMau: viPham.slice(0, 3), ...(n ? { etaMean: errSum / n, etaMax: errMax } : {}) };
}
function planned(P) {
  const t0 = performance.now();
  const r = plan(P);
  const index = new Map(P.orders.map((o, i) => [o.id, i]));
  return { routes: r.routes.map(x => x.orderIds.map(id => index.get(id))), unassigned: r.unassigned.map(u => ({ idx: index.get(u.orderId), reason: u.reason })), ms: performance.now() - t0 };
}

const MAIN = import.meta.url === pathToFileURL(process.argv[1]).href;
export { S16, H };
if (!MAIN) { /* chỉ dùng hàm */ } else if (args.includes('--tong-hop')) {
  const { rows } = JSON.parse(readFileSync(OUT, 'utf8'));
  const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  const r1 = x => Math.round(x * 10) / 10;
  const phut = x => (x.finish - H) / 60;
  const ds = ['greedy', 'regret2', 'engine', 'engineStatic', 'ils', ...(rows[0].ortools ? Object.keys(rows[0].ortools).map(l => `ortools.${l}`) : [])];
  const get = (r, k) => k.split('.').reduce((o, x) => o?.[x], r);
  const out = { kichBan: rows.length };
  out.quyMo = { diem: [Math.min(...rows.map(r => r.diem)), Math.max(...rows.map(r => r.diem))], don: [Math.min(...rows.map(r => r.don)), Math.max(...rows.map(r => r.don))],
    coKhungGio: rows.filter(r => r.diemCoKhungGio).length, khongXeTai: rows.filter(r => !r.xeTai).length };
  out.viPham = Object.fromEntries(ds.map(k => [k, rows.filter(r => get(r, k)?.viPham).length]));
  const du = rows.filter(r => !r.engine.unassigned), qua = rows.filter(r => r.engine.unassigned || r.ils.unassigned);
  out.xepHet = { engine: du.length, ils: rows.filter(r => !r.ils.unassigned).length };
  // Kịch bản cả hai xếp hết đơn: so giờ xe cuối về kho
  const ca2 = (k) => rows.filter(r => !r.engine.unassigned && get(r, k) && !get(r, k).unassigned && !get(r, k).viPham);
  out.soGioVe = Object.fromEntries(['greedy', 'regret2', 'ils', ...ds.filter(k => k.startsWith('ortools'))].map(k => {
    const R = ca2(k);
    const d = R.map(r => phut(r.engine) - phut(get(r, k)));
    const pct = R.map(r => 100 * (r.engine.finish - get(r, k).finish) / (get(r, k).finish - H));
    return [k, { kichBan: R.length, deTaiMuonHonPhut: r1(mean(d)), phanTram: r1(mean(pct)), lonNhatPhut: r1(Math.max(...d)), deTaiTotHon: d.filter(x => x < -1 / 60).length, kemHon: d.filter(x => x > 1 / 60).length }];
  }));
  // Kịch bản quá tải: số đơn chưa xếp
  out.quaTai = { kichBan: qua.length, ...Object.fromEntries(['greedy', 'regret2', 'engine', 'ils', ...ds.filter(k => k.startsWith('ortools'))].map(k => [k, {
    tongChuaXep: qua.reduce((a, r) => a + (get(r, k)?.unassigned ?? 0), 0),
    xepNhieuHonDeTai: qua.filter(r => get(r, k) && get(r, k).unassigned < r.engine.unassigned).length,
    xepItHonDeTai: qua.filter(r => get(r, k) && get(r, k).unassigned > r.engine.unassigned).length,
  }])) };
  out.lyDo = {};
  for (const r of rows) for (const l of r.engine.lyDo) for (const x of l.split('; ')) out.lyDo[x] = (out.lyDo[x] ?? 0) + 1;
  const nhom = [[5, 15], [16, 30], [31, 45]];
  out.thoiGianTinh = nhom.map(([a, b]) => { const R = rows.filter(r => r.diem >= a && r.diem <= b);
    return { diem: `${a}–${b}`, kichBan: R.length, tbMs: r1(mean(R.map(r => r.engine.ms))), lonNhatMs: r1(Math.max(...R.map(r => r.engine.ms))) }; });
  out.maTranCoDinh = { viPham: rows.filter(r => r.engineStatic.viPham).length,
    lechEtaTbPhut: r1(mean(rows.filter(r => r.engineStatic.etaMean != null).map(r => r.engineStatic.etaMean / 60))),
    lechEtaMaxPhut: r1(Math.max(...rows.filter(r => r.engineStatic.etaMax != null).map(r => r.engineStatic.etaMax / 60))) };
  console.log(JSON.stringify(out, null, 1));
  writeFileSync(new URL('./tong_hop_ngau_nhien.json', import.meta.url), JSON.stringify(out, null, 1));
} else if (args.includes('--xuat')) {
  const out = { H, END, stop: STOP, vehicles: [], ngay: { mr: { diem: mats[0].m.diem.map(p => p.ma), thoi_gian: mats[0].m.thoi_gian } }, bai_toan: [] };
  for (let seed = 1; seed <= SO; seed++) {
    const sc = scenario(seed);
    const { Q } = groupedProblem(problem(sc, (p, a, b) => S16.travel(p, a, b)));
    out.bai_toan.push({
      id: String(seed), ngay: 'mr', vehicles: sc.vehicles,
      nhom: Q.orders.map(o => ({ diem: o.point, kg: o.weightKg, kien: o.parcels ?? 1, loai_xe: o.vehicleTypes, phuc_vu: o.serviceSeconds ?? Q.serviceSeconds,
        som_nhat: o.notBeforeSeconds ?? null, muon_nhat: o.notAfterSeconds ?? null })),
    });
  }
  writeFileSync(lay('--xuat'), JSON.stringify(out));
  console.log(`${out.bai_toan.length} bài toán`);
} else if (args.includes('--cham')) {
  const sol = JSON.parse(readFileSync(lay('--cham'), 'utf8'));
  const res = JSON.parse(readFileSync(OUT, 'utf8'));
  for (const row of res.rows) {
    const s = sol[String(row.seed)];
    if (!s) continue;
    const sc = scenario(row.seed);
    const TRUTH = problem(sc), STATIC = problem(sc, (p, a, b) => S16.travel(p, a, b));
    const { expand, expandUnassigned } = groupedProblem(STATIC);
    row.ortools = {};
    for (const [limit, x] of Object.entries(s)) {
      const un = expandUnassigned(x.dropped.map(g => ({ order: g, reason: '' }))).map(u => u.order);
      row.ortools[limit] = { ...score(TRUTH, expand(x.routes), un, STATIC), ms: x.ms, status: x.status };
    }
  }
  res.ortools_luc = new Date().toISOString();
  writeFileSync(OUT, JSON.stringify(res, null, 1));
  console.log(`Đã chấm OR-Tools cho ${res.rows.filter(r => r.ortools).length} kịch bản`);
} else {
  const rows = [];
  const t0 = performance.now();
  for (let seed = 1; seed <= SO; seed++) {
    const sc = scenario(seed);
    const TRUTH = problem(sc), STATIC = problem(sc, (p, a, b) => S16.travel(p, a, b));
    const row = { seed, diem: sc.points, don: sc.orders.length, xeMay: sc.moto, xeTai: sc.truck, kg: sc.kg, donChiXeTai: sc.truckOnly, diemCoKhungGio: sc.windowPoints };
    const { Q, expand, expandUnassigned } = groupedProblem(TRUTH);
    const idx = list => expandUnassigned(list).map(u => u.order);
    const g = insertion(Q, { rule: 'greedy' });
    row.greedy = score(TRUTH, expand(g.routes), idx(g.unassigned));
    const r2 = insertion(Q, { rule: 'regret2' });
    row.regret2 = score(TRUTH, expand(r2.routes), idx(r2.unassigned));
    const e = planned(TRUTH);
    row.engine = { ...score(TRUTH, e.routes, e.unassigned.map(u => u.idx)), ms: e.ms, lyDo: [...new Set(e.unassigned.map(u => u.reason))] };
    const st = planned(STATIC);
    row.engineStatic = { ...score(TRUTH, st.routes, st.unassigned.map(u => u.idx), STATIC), ms: st.ms };
    const x = ils(Q, { maxEvaluations: ILS_CAP, seed });
    row.ils = { ...score(TRUTH, expand(x.best.routes), idx(x.best.unassigned)), ms: x.ms };
    rows.push(row);
    process.stdout.write(`  kịch bản ${seed}/${SO}\r`);
  }
  writeFileSync(OUT, JSON.stringify({ chay_luc: new Date().toISOString(), so: SO, ils_cap: ILS_CAP, ms: performance.now() - t0, rows }, null, 1));
  console.log(`\n${rows.length} kịch bản trong ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  const vp = k => rows.filter(r => r[k].viPham).length;
  console.log(`Vi phạm ràng buộc: engine ${vp('engine')}, engineStatic ${vp('engineStatic')}, ils ${vp('ils')}, greedy ${vp('greedy')}, regret2 ${vp('regret2')}`);
}
