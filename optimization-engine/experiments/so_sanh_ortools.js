// So sánh với Google OR-Tools (29/11). Không gọi TomTom, chỉ dùng ma trận đã ghi.
// OR-Tools không có thời gian di chuyển phụ thuộc giờ, nên lập kế hoạch trên ma trận cố định 16:00. Để so thuật toán
// với thuật toán, đề tài cũng được lập trên cùng ma trận 16:00, ngoài ra có thêm đề tài lập theo giờ (cách hệ thống chạy).
// Mọi kế hoạch được chấm lại trên giao thông tham chiếu (nội suy bốn mốc giờ) như Chương 4.
// Bài toán đưa cho OR-Tools là bài toán đã gom đơn cùng điểm (groupedProblem), nên đơn cùng địa chỉ vẫn đi liền nhau.
//   node experiments/so_sanh_ortools.js --xuat <bai_toan.json>      xuất các bài toán
//   python experiments/ortools_vrp.py <bai_toan.json> <loi_giai.json> 2 10
//   node experiments/so_sanh_ortools.js --cham <loi_giai.json> [--out experiments/ket_qua_ortools.json]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { clockSeconds, groupedProblem, interpolateSlots, plan, routeSchedule } from '../src/index.js';
import { rng } from './mo_phong.js';

const args = process.argv.slice(2);
const lay = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SO_BO = Number(lay('--bo', 30));

const fx = name => new URL(`../test/fixtures/${name}`, import.meta.url);
const read = name => JSON.parse(readFileSync(fx(name), 'utf8'));
const kb = read('kich_ban_60.json');
const TYPE = { xe_may: 'motorcycle', xe_tai: 'small_truck' };
const GIO = ['16:00', '16:30', '17:00', '17:30'];
const file = (d, g) => (d === '20261026' ? `ma_tran_60_${g.replace(':', '')}.json` : `ma_tran_60_${d}_${g.replace(':', '')}.json`);
const NGAY = [['20261026', 'Thứ Hai'], ['20261112', 'Thứ Năm'], ['20261114', 'Thứ Bảy']]
  .filter(([d]) => GIO.every(g => existsSync(fx(file(d, g)))));
const matrices = d => GIO.map(label => ({ label, m: read(file(d, label)) }));
function slotsOf(d) {
  return matrices(d).map(({ label, m }) => {
    const index = new Map(m.diem.map((p, i) => [p.ma, i]));
    return { label, seconds: clockSeconds(label), travel: (p, a, b) => m.thoi_gian[p][index.get(a)][index.get(b)] };
  });
}
const H = clockSeconds(kb.ca.bat_dau), END = clockSeconds(kb.ca.ket_thuc);
const vehicles = kb.xe.map((x, i) => ({ id: i + 1, type: TYPE[x.loai], profile: x.cau_hinh, capacityKg: x.tai_trong_kg, capacityParcels: x.so_kien_toi_da }));
const windowsOf = d => (d.khung_gio ? { notBeforeSeconds: clockSeconds(d.khung_gio.tu), notAfterSeconds: clockSeconds(d.khung_gio.den) } : {});

function problem(orders, travelAt, staticTravel = null, windows = false) {
  return {
    depot: 'KHO', objective: 'makespan',
    travel: staticTravel ?? ((p, a, b) => travelAt(p, a, b, H)), travelAt: staticTravel ? null : travelAt,
    startSeconds: H, shiftEndSeconds: END, stopSeconds: kb.phuc_vu.moi_diem_giay, serviceSeconds: kb.phuc_vu.moi_don_giay,
    orders: orders.map((d, i) => ({
      id: i + 1, code: d.ma, point: d.diem, weightKg: d.khoi_luong_kg, parcels: d.so_kien,
      vehicleTypes: d.loai_xe.map(t => TYPE[t]), ...(windows ? windowsOf(d) : {}),
    })),
    vehicles,
  };
}

// Các bài toán: kịch bản chính (không và có khung giờ, Thứ Hai), 30 bộ đơn ngẫu nhiên × 3 ngày như nhieu_bo_don.js
function instances() {
  const list = [];
  const [MON] = NGAY[0];
  list.push({ id: 'chinh', ngay: MON, seed: 0, orders: kb.don, windows: false });
  list.push({ id: 'chinh_khung_gio', ngay: MON, seed: 0, orders: kb.don, windows: true });
  for (const [d] of NGAY) {
    for (let seed = 1; seed <= SO_BO; seed++) {
      const rand = rng(seed * 7919);
      const orders = kb.don.map(o => ({ ...o, diem: kb.diem[Math.floor(rand() * kb.diem.length)].ma }));
      list.push({ id: `${d}_${seed}`, ngay: d, seed, orders, windows: false });
    }
  }
  return list;
}

function build(inst) {
  const slots = slotsOf(inst.ngay);
  const truth = interpolateSlots(slots);
  const S16 = slots[0];
  const TRUTH = problem(inst.orders, truth, null, inst.windows);
  const STATIC = problem(inst.orders, truth, (p, a, b) => S16.travel(p, a, b), inst.windows);
  return { TRUTH, STATIC, S16 };
}

if (args.includes('--xuat')) {
  const out = { H, END, stop: kb.phuc_vu.moi_diem_giay, vehicles, ngay: {}, bai_toan: [] };
  for (const [d] of NGAY) {
    const m = matrices(d)[0].m;
    out.ngay[d] = { diem: m.diem.map(p => p.ma), thoi_gian: m.thoi_gian };
  }
  for (const inst of instances()) {
    const { Q } = groupedProblem(build(inst).STATIC);
    out.bai_toan.push({
      id: inst.id, ngay: inst.ngay,
      nhom: Q.orders.map(o => ({
        diem: o.point, kg: o.weightKg, kien: o.parcels ?? 1, loai_xe: o.vehicleTypes, phuc_vu: o.serviceSeconds ?? Q.serviceSeconds,
        som_nhat: o.notBeforeSeconds ?? null, muon_nhat: o.notAfterSeconds ?? null,
      })),
    });
  }
  writeFileSync(lay('--xuat'), JSON.stringify(out));
  console.log(`${out.bai_toan.length} bài toán`);
}

if (args.includes('--cham')) {
  const sol = JSON.parse(readFileSync(lay('--cham'), 'utf8'));
  const ilsRows = JSON.parse(readFileSync(new URL('./ket_qua_nhieu_bo.json', import.meta.url), 'utf8')).rows;
  const ilsOf = (d, seed) => ilsRows.find(r => r.ngay === d && r.seed === seed)?.ils ?? null;
  const score = (P, routes, unassigned) => {
    let finish = H, total = 0, late = 0, lateShift = 0;
    routes.forEach((r, v) => {
      if (!r.length) return;
      const s = routeSchedule(P, v, r);
      finish = Math.max(finish, s.end); total += s.seconds; late += s.lateCount; if (s.end > END + 1e-6) lateShift++;
    });
    return { finish, total, late, lateShift, unassigned };
  };
  const planned = P => {
    const t0 = performance.now();
    const r = plan(P);
    const index = new Map(P.orders.map((o, i) => [o.id, i]));
    return { routes: r.routes.map(x => x.orderIds.map(id => index.get(id))), unassigned: r.unassigned.length, ms: performance.now() - t0 };
  };
  const rows = [];
  for (const inst of instances()) {
    const { TRUTH, STATIC } = build(inst);
    const { expand } = groupedProblem(STATIC);
    const s = sol[inst.id];
    if (!s) continue;
    const td = planned(TRUTH), st = planned(STATIC);
    const row = {
      id: inst.id, ngay: inst.ngay, seed: inst.seed,
      engineTd: { ...score(TRUTH, td.routes, td.unassigned), ms: td.ms },
      engineStatic: { ...score(TRUTH, st.routes, st.unassigned), ms: st.ms },
      ortools: {},
    };
    for (const [limit, x] of Object.entries(s)) {
      row.ortools[limit] = { ...score(TRUTH, expand(x.routes), x.dropped.length), ms: x.ms, status: x.status };
    }
    const il = ilsOf(inst.ngay, inst.seed);
    if (il) row.ils = il;
    rows.push(row);
  }
  const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
  const min = s => s / 60;
  const limits = Object.keys(rows[0].ortools);
  const tom = R => {
    const o = {};
    o.bo = R.length;
    o.engineStaticSoOrtools = Object.fromEntries(limits.map(l => [l, {
      // dương: đề tài (ma trận 16:00) về kho muộn hơn OR-Tools
      tbPhut: mean(R.map(r => min(r.engineStatic.finish - r.ortools[l].finish))),
      ortoolsTotHon: R.filter(r => r.engineStatic.finish - r.ortools[l].finish > 1).length,
      deTaiTotHon: R.filter(r => r.ortools[l].finish - r.engineStatic.finish > 1).length,
      tbPhanTram: mean(R.map(r => 100 * (r.engineStatic.finish - r.ortools[l].finish) / (r.ortools[l].finish - H))),
      ortoolsChuaXep: R.filter(r => r.ortools[l].unassigned).length,
      ortoolsVeSauCa: R.filter(r => r.ortools[l].lateShift).length,
      ortoolsTreKhung: R.reduce((a, r) => a + r.ortools[l].late, 0),
      ortoolsMs: mean(R.map(r => r.ortools[l].ms)),
    }]));
    o.engineTdSoOrtools = Object.fromEntries(limits.map(l => [l, {
      tbPhut: mean(R.map(r => min(r.engineTd.finish - r.ortools[l].finish))),
      ortoolsTotHon: R.filter(r => r.engineTd.finish - r.ortools[l].finish > 1).length,
      deTaiTotHon: R.filter(r => r.ortools[l].finish - r.engineTd.finish > 1).length,
    }]));
    const withIls = R.filter(r => r.ils);
    if (withIls.length) {
      o.ortoolsSoIls = Object.fromEntries(limits.map(l => [l, { tbPhut: mean(withIls.map(r => min(r.ortools[l].finish - r.ils.finish))) }]));
    }
    o.engineChuaXep = { td: R.filter(r => r.engineTd.unassigned).length, static: R.filter(r => r.engineStatic.unassigned).length };
    o.engineVeSauCa = { td: R.filter(r => r.engineTd.lateShift).length, static: R.filter(r => r.engineStatic.lateShift).length };
    o.engineMs = { td: mean(R.map(r => r.engineTd.ms)), static: mean(R.map(r => r.engineStatic.ms)) };
    return o;
  };
  const clock = s => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;
  const chinh = rows.filter(r => r.seed === 0).map(r => ({
    id: r.id,
    engineTd: { ve: clock(r.engineTd.finish), phut: min(r.engineTd.finish - H), tongPhut: min(r.engineTd.total), tre: r.engineTd.late, chuaXep: r.engineTd.unassigned },
    engineStatic: { ve: clock(r.engineStatic.finish), phut: min(r.engineStatic.finish - H), tongPhut: min(r.engineStatic.total), tre: r.engineStatic.late, chuaXep: r.engineStatic.unassigned },
    ortools: Object.fromEntries(limits.map(l => [l, { ve: clock(r.ortools[l].finish), phut: min(r.ortools[l].finish - H), tongPhut: min(r.ortools[l].total), tre: r.ortools[l].late, chuaXep: r.ortools[l].unassigned, veSauCa: r.ortools[l].lateShift, ms: r.ortools[l].ms }])),
  }));
  const theoNgay = NGAY.map(([d, nhan]) => ({ ngay: d, nhan, ...tom(rows.filter(r => r.ngay === d && r.seed > 0)) }));
  const out = { chay_luc: new Date().toISOString(), chinh, theoNgay, rows };
  writeFileSync(lay('--out', new URL('./ket_qua_ortools.json', import.meta.url)), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(chinh, null, 1));
  for (const t of theoNgay) console.log(JSON.stringify(t));
}
