// Tổng hợp các ca mô phỏng chạy theo thời gian thật (mục 4.3.5), mỗi ca một cơ sở dữ liệu thử riêng.
// Cách chạy một ca (xem docs/NGUON_SO_LIEU.md): tạo DB trống, chạy migration, seed --reset, lệch đồng hồ ứng dụng
// (TZ_OFFSET_MINUTES) để "bây giờ" là 16:00, chạy Backend với MATRIX_SOURCE=replay, rồi
//   node scripts/simulate.js prepare --orders 0
//   node scripts/simulate.js demo --trip active --seed <i> [tham số của ca]
// Sau đó:  node scripts/tong_hop_ca_mo_phong.js [--db lastmile_sim1,...,lastmile_sim5] > ket_qua_5_ca_mo_phong.json
// Kết nối theo biến môi trường PGHOST, PGPORT, PGUSER, PGPASSWORD. Chỉ đọc, không ghi dữ liệu.
import pg from 'pg';
const args = process.argv.slice(2);
const k = args.indexOf('--db');
const DBS = k >= 0 ? args[k + 1].split(',') : [1, 2, 3, 4, 5].map(i => `lastmile_sim${i}`);
const out = [];
for (const [n, database] of DBS.entries()) {
  const i = n + 1;
  const c = new pg.Client({ database });
  await c.connect();
  const q = async (s) => (await c.query(s)).rows;
  const plan = (await q(`select result from planning_runs order by id limit 1`))[0].result;
  const planned = new Map();
  let planEnd = 0;
  for (const r of plan.routes) {
    for (const a of r.arrivals) planned.set(a.orderId, new Date(a.at).getTime());
    planEnd = Math.max(planEnd, new Date(r.returnAt).getTime());
  }
  const att = await q(`select s.order_id, s.trip_id, a.result, a.reason, a.occurred_at from delivery_attempts a join trip_stops s on s.id = a.stop_id where s.trip_id in (select trip_id from trip_events where event_type='trip_assigned' and trip_id <= 4)`);
  const lech = att.filter(a => planned.has(a.order_id)).map(a => (new Date(a.occurred_at).getTime() - planned.get(a.order_id)) / 60000);
  const ev = await q(`select trip_id, event_type, payload, created_at from trip_events where trip_id <= 4 order by id`);
  const count = t => ev.filter(e => e.event_type === t).length;
  const versions = await q(`select reason, count(*)::int n from route_versions where trip_id <= 4 group by 1`);
  const returned = ev.filter(e => e.event_type === 'trip_returned');
  const lastReturn = Math.max(...returned.map(e => new Date(e.created_at).getTime()));
  const evals = ev.filter(e => e.event_type === 'reroute_evaluated');
  const replans = ev.filter(e => e.event_type === 'route_replanned');
  // Thời gian từ lúc đổi tuyến tới lúc thiết bị Driver xác nhận
  const acks = ev.filter(e => e.event_type === 'route_acknowledged');
  const vByTrip = await q(`select id, trip_id, reason, created_at from route_versions where trip_id <= 4 and reason <> 'initial'`);
  const ackSec = vByTrip.map(v => { const a = acks.find(x => Number(x.payload.routeVersionId) === v.id); return a ? (new Date(a.created_at) - new Date(v.created_at)) / 1000 : null; }).filter(x => x != null);
  const requeued = await q(`select count(*)::int n from orders where status = 'pending'`);
  out.push({
    lan: i,
    don: att.length, thanhCong: att.filter(a => a.result === 'delivered').length, chuaGiao: att.filter(a => a.result === 'failed').length,
    lyDo: Object.fromEntries([...new Set(att.filter(a => a.reason).map(a => a.reason))].map(r => [r, att.filter(a => a.reason === r).length])),
    phienBan: Object.fromEntries(versions.map(v => [v.reason, v.n])),
    danhGiaDoiTuyen: evals.length, doiTuyenGiaoThong: replans.length,
    khachHenLai: count('customer_deferred'), giaoLech: count('stop_deferred'),
    xacNhanTuyenMoiGiay: ackSec,
    lechGioDenPhut: lech.length ? { tb: lech.reduce((s, x) => s + Math.abs(x), 0) / lech.length, max: Math.max(...lech.map(Math.abs)) } : null,
    veKhoChamHonKeHoachPhut: returned.length ? (lastReturn - planEnd) / 60000 : null,
    chuyenVeKho: returned.length, donChoSauCa: requeued[0].n,
  });
  await c.end();
}
console.log(JSON.stringify(out, null, 1));
