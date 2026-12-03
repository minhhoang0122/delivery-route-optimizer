// Chạy Optimization Engine trên 56 bài Solomon VRPTW 100 khách (01/12), bộ bài chuẩn có lời giải tốt nhất đã công bố.
// Dữ liệu: experiments/solomon/*.vrp và *.sol, tải từ github.com/PyVRP/Instances (VRPTW/Solomon), lời giải lấy từ CVRPLIB
// theo quy ước DIMACS: khoảng cách Euclid làm tròn xuống một chữ số thập phân, thời gian chạy bằng khoảng cách,
// mục tiêu là tổng quãng đường, số xe không giới hạn (tối đa 25).
// Engine giữ nguyên thuật toán (Regret-2 Insertion rồi Relocate, Swap) nhưng dùng mục tiêu 'total' (tổng thời lượng
// các chuyến), vì mục tiêu mặc định là giờ xe cuối về kho, không so được với lời giải công bố. Tổng thời lượng gồm
// quãng đường, thời gian phục vụ (cố định) và thời gian chờ khung giờ, nên engine không tối ưu đúng tổng quãng đường.
// Kế hoạch được ghi ra JSON để experiments/solomon_cham.py chấm độc lập.
//   node experiments/solomon.js [--lon] [--out experiments/solomon_ke_hoach.json]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { plan } from '../src/index.js';

const args = process.argv.slice(2);
const LON = args.includes('--lon'); // giới hạn tính lớn: 5.000.000 evaluation, 120 giây mỗi bài
const lay = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const OUT = lay('--out', new URL(LON ? './solomon_ke_hoach_lon.json' : './solomon_ke_hoach.json', import.meta.url));
const DIR = new URL('./solomon/', import.meta.url);

function parse(text) {
  const head = {};
  const sec = {};
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s === 'EOF') continue;
    const m = s.match(/^([A-Z_]+)\s*:\s*(.+)$/);
    if (m) { head[m[1]] = m[2]; continue; }
    if (/_SECTION$/.test(s)) { cur = s; sec[cur] = []; continue; }
    sec[cur].push(s.split(/\s+/).map(Number));
  }
  return { head, sec };
}

const rows = [];
for (const f of readdirSync(DIR).filter(x => x.endsWith('.vrp')).sort()) {
  const { head, sec } = parse(readFileSync(new URL(f, DIR), 'utf8'));
  const xy = sec.NODE_COORD_SECTION.map(r => [r[1], r[2]]);
  const dem = sec.DEMAND_SECTION.map(r => r[1]);
  const tw = sec.TIME_WINDOW_SECTION.map(r => [r[1], r[2]]);
  const svc = Number(head.SERVICE_TIME);
  const cap = Number(head.CAPACITY);
  const n = xy.length;
  const dist = (i, j) => Math.floor(10 * Math.hypot(xy[i][0] - xy[j][0], xy[i][1] - xy[j][1])) / 10;
  const key = i => `n${i}`;
  const P = {
    depot: key(0), objective: 'total',
    travel: (p, a, b) => dist(Number(a.slice(1)), Number(b.slice(1))),
    startSeconds: tw[0][0], shiftEndSeconds: tw[0][1], stopSeconds: 0, serviceSeconds: svc,
    orders: Array.from({ length: n - 1 }, (_, k) => ({
      id: k + 1, code: String(k + 1).padStart(3, '0'), point: key(k + 1), weightKg: dem[k + 1], parcels: 0,
      vehicleTypes: ['xe'], notBeforeSeconds: tw[k + 1][0], notAfterSeconds: tw[k + 1][1],
    })),
    vehicles: Array.from({ length: Number(head.VEHICLES) }, (_, v) => ({ id: v + 1, type: 'xe', profile: 'p', capacityKg: cap })),
  };
  const opts = { insertion: 'regret2', ...(LON ? { maxEvaluations: 5_000_000, maxMs: 120_000 } : {}) };
  const t0 = performance.now();
  const r = plan(P, opts);
  const ms = performance.now() - t0;
  rows.push({
    ten: head.NAME, routes: r.routes.map(x => x.orderIds).filter(x => x.length), unassigned: r.unassigned.map(u => u.orderId),
    ms, evaluations: r.stats.evaluations, stopReason: r.stats.stopReason,
  });
  console.log(`${head.NAME.padEnd(6)} xe ${rows.at(-1).routes.length}  chưa xếp ${r.unassigned.length}  ${ms.toFixed(0)} ms  ${r.stats.evaluations} evaluation  ${r.stats.stopReason}`);
}
writeFileSync(OUT, JSON.stringify({ tao_luc: new Date().toISOString(), lon: LON, rows }));
