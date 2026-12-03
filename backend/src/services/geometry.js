// Lấy bổ sung đường đi còn thiếu (GeoJSON) cho tuyến của chuyến chưa kết thúc và bản nháp kế hoạch.
// Đường đi thường được lấy ngay khi lập kế hoạch hoặc đổi tuyến; nếu lần đó TomTom từ chối (429, lỗi mạng…)
// thì việc này thử lại theo chu kỳ, mỗi lượt tối đa vài yêu cầu, mỗi tuyến chờ lâu dần giữa các lần thử.
import { query } from '../db.js';
import { hasKey, routeGeometry } from './tomtom.js';

const PER_RUN = 2;
const MAX_ATTEMPTS = 8;
const attempts = new Map();

/** Đến lượt thử lại chưa: lần thử thứ n chờ 2^n phút (tối đa 30 phút), quá MAX_ATTEMPTS thì thôi đến khi khởi động lại. */
function due(key) {
  const a = attempts.get(key);
  return !a || (a.count < MAX_ATTEMPTS && Date.now() >= a.next);
}
function failed(key) {
  const count = (attempts.get(key)?.count ?? 0) + 1;
  attempts.set(key, { count, next: Date.now() + Math.min(30, 2 ** count) * 60_000 });
}

/** Các điểm của một phiên bản tuyến theo đúng thứ tự xe chạy. */
async function routeVersionPoints(rv) {
  const depot = { lat: rv.depot_lat, lon: rv.depot_lon };
  if (rv.reason === 'replan') {
    // Tuyến đổi giữa chừng bắt đầu từ vị trí xe lúc đánh giá, đi qua các điểm còn lại theo thứ tự mới rồi về kho
    const ev = (await query(
      `SELECT e.payload FROM trip_events r
         JOIN trip_events e ON e.trip_id = r.trip_id AND e.event_type = 'reroute_evaluated' AND e.id::text = r.payload->>'evaluationEventId'
        WHERE r.trip_id = $1 AND r.event_type = 'route_replanned' AND (r.payload->>'toVersion')::int = $2
        ORDER BY r.id DESC LIMIT 1`, [rv.trip_id, rv.version_no])).rows[0]?.payload;
    if (!ev?.position || !ev.proposedStopIds?.length) return null;
    const stops = (await query(
      `SELECT s.id, o.latitude AS lat, o.longitude AS lon FROM trip_stops s JOIN orders o ON o.id = s.order_id WHERE s.id = ANY($1)`,
      [ev.proposedStopIds])).rows;
    const byId = new Map(stops.map(s => [s.id, s]));
    if (ev.proposedStopIds.some(id => !byId.has(id))) return null;
    return [ev.position, ...ev.proposedStopIds.map(id => byId.get(id)), depot];
  }
  if (!['initial', 'orders_removed'].includes(rv.reason)) {
    // Giao sau, giao khác thứ tự, lệch tuyến, khách hẹn lại: sự kiện tạo phiên bản ghi điểm xuất phát (vị trí xe hoặc điểm
    // vừa xử lý) và các điểm còn lại theo thứ tự mới; đường đi từ điểm xuất phát qua các điểm đó rồi về kho
    const ev = (await query(
      `SELECT payload FROM trip_events WHERE trip_id = $1 AND (payload->>'routeVersionId')::int = $2 AND payload ? 'stopIds'
        ORDER BY id DESC LIMIT 1`, [rv.trip_id, rv.id])).rows[0]?.payload;
    if (!ev?.start || !ev.stopIds?.length) return null;
    const stops = (await query(
      `SELECT s.id, o.latitude AS lat, o.longitude AS lon FROM trip_stops s JOIN orders o ON o.id = s.order_id WHERE s.id = ANY($1)`,
      [ev.stopIds])).rows;
    const byId = new Map(stops.map(s => [s.id, s]));
    if (ev.stopIds.some(id => !byId.has(id))) return null;
    return [ev.start, ...ev.stopIds.map(id => byId.get(id)), depot];
  }
  const stops = (await query(
    `SELECT o.latitude AS lat, o.longitude AS lon FROM route_stops rs
       JOIN trip_stops s ON s.id = rs.stop_id JOIN orders o ON o.id = s.order_id
      WHERE rs.route_version_id = $1 ORDER BY rs.sequence_no`, [rv.id])).rows;
  return stops.length ? [depot, ...stops, depot] : null;
}

/**
 * Một lượt lấy bổ sung: ưu tiên tuyến của chuyến chưa kết thúc (mới nhất trước), rồi tới bản nháp kế hoạch.
 * Không có khóa TomTom thì không làm gì. Trả về số đường đi đã lấy được.
 */
export async function backfillGeometry({ limit = PER_RUN } = {}) {
  if (!hasKey()) return 0;
  let calls = 0;
  let filled = 0;

  const versions = (await query(
    `SELECT rv.id, rv.trip_id, rv.version_no, rv.reason, v.routing_profile,
            dp.latitude AS depot_lat, dp.longitude AS depot_lon
       FROM route_versions rv
       JOIN trips t ON t.id = rv.trip_id
       JOIN vehicles v ON v.id = t.vehicle_id
       JOIN depots dp ON dp.id = t.depot_id
      WHERE rv.geometry IS NULL AND t.status IN ('assigned', 'in_progress')
      ORDER BY rv.id DESC`)).rows;
  for (const rv of versions) {
    const key = `rv${rv.id}`;
    if (calls >= limit) return filled;
    if (!due(key)) continue;
    const points = await routeVersionPoints(rv);
    if (!points) { failed(key); continue; }
    calls++;
    const g = await routeGeometry(points, rv.routing_profile).catch(() => null);
    if (!g) { failed(key); continue; }
    await query('UPDATE route_versions SET geometry = $2 WHERE id = $1 AND geometry IS NULL', [rv.id, g]);
    attempts.delete(key);
    filled++;
  }

  const drafts = (await query(`SELECT id, input_snapshot, result FROM planning_runs WHERE status = 'draft' ORDER BY id DESC`)).rows;
  for (const run of drafts) {
    const snap = run.input_snapshot;
    const routes = run.result?.routes ?? [];
    for (let i = 0; i < routes.length; i++) {
      const r = routes[i];
      const key = `pr${run.id}:${i}`;
      if (r.geometry || !due(key)) continue;
      if (calls >= limit) return filled;
      const v = snap.vehicles.find(x => x.id === r.vehicleId);
      const orders = r.orderIds.map(id => snap.orders.find(o => o.id === id));
      if (!v || orders.some(o => !o)) { failed(key); continue; }
      calls++;
      const g = await routeGeometry([snap.depot, ...orders, snap.depot], v.profile).catch(() => null);
      if (!g) { failed(key); continue; }
      // Chỉ ghi khi bản nháp vẫn còn hiệu lực và tuyến đó vẫn chưa có đường đi
      await query(
        `UPDATE planning_runs SET result = jsonb_set(result, ARRAY['routes', $2::text, 'geometry'], $3::jsonb)
          WHERE id = $1 AND status = 'draft' AND COALESCE(result->'routes'->$4::int->'geometry', 'null'::jsonb) = 'null'::jsonb`,
        [run.id, String(i), JSON.stringify(g), i]);
      attempts.delete(key);
      filled++;
    }
  }
  return filled;
}

/** Khoảng cách (mét) từ điểm { lat, lon } tới đường gấp khúc GeoJSON (kinh độ, vĩ độ), tính trên mặt phẳng chiếu quanh điểm. */
export function distanceToLine(p, coords) {
  const r = Math.PI / 180;
  const kx = Math.cos(p.lat * r) * r * 6371000;
  const ky = r * 6371000;
  const xy = c => [(c[0] - p.lon) * kx, (c[1] - p.lat) * ky];
  let best = coords.length ? Math.hypot(...xy(coords[0])) : Infinity;
  for (let i = 1; i < coords.length; i++) {
    const [bx, by] = xy(coords[i - 1]);
    const [ax, ay] = xy(coords[i]);
    const dx = ax - bx;
    const dy = ay - by;
    const len2 = dx * dx + dy * dy;
    const k = len2 ? Math.max(0, Math.min(1, -(bx * dx + by * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(bx + k * dx, by + k * dy));
  }
  return best;
}

// ---------------------------------------------------------------- vệt di chuyển để vẽ bản đồ

const SNAP_M = 40;          // vị trí cách đường đi của tuyến trong ngần này mét thì đặt lên đường
const STILL_M = 25;         // vị trí mới cách vị trí đã giữ ít hơn ngần này (hoặc ít hơn tổng sai số hai lần đo) coi như xe đứng yên
const TRAIL_MAX_ACCURACY_M = 50;
const BACKTRACK_M = 30;     // cho phép lùi chút ít dọc đường (sai số), lùi xa hơn thì không coi là cùng một đoạn đường

const metersPerDeg = lat => ({ x: Math.cos((lat * Math.PI) / 180) * 111_320, y: 111_320 });

/** Độ dài cộng dồn (mét) tới từng đỉnh của đường gấp khúc. */
function cumulative(coords) {
  const acc = [0];
  for (let i = 1; i < coords.length; i++) {
    const m = metersPerDeg(coords[i][1]);
    acc.push(acc[i - 1] + Math.hypot((coords[i][0] - coords[i - 1][0]) * m.x, (coords[i][1] - coords[i - 1][1]) * m.y));
  }
  return acc;
}

const LOOKAHEAD_M = 150;     // sau đoạn khớp đầu tiên, xét thêm ngần này mét phía trước để lấy đoạn gần nhất

/**
 * Chiếu điểm lên đường gấp khúc, chỉ xét các đoạn phía trước vị trí dọc đường `fromAlong` (trừ BACKTRACK_M) để đường
 * đi qua một con phố hai lần không bị khớp nhầm sang lần đi kia. Trong SNAP_M mét, lấy đoạn gần nhất trong khoảng
 * LOOKAHEAD_M mét kể từ đoạn khớp đầu tiên (đường vòng, hai làn sát nhau). Không có đoạn nào thì trả về null.
 */
function project(p, line, fromAlong) {
  const { coords, acc } = line;
  const m = metersPerDeg(p.lat);
  let best = null;
  for (let i = 1; i < coords.length; i++) {
    if (best && acc[i - 1] > best.first + LOOKAHEAD_M) break;
    if (acc[i] < fromAlong - BACKTRACK_M) continue;
    const bx = (coords[i - 1][0] - p.lon) * m.x, by = (coords[i - 1][1] - p.lat) * m.y;
    const dx = (coords[i][0] - coords[i - 1][0]) * m.x, dy = (coords[i][1] - coords[i - 1][1]) * m.y;
    const len2 = dx * dx + dy * dy;
    const k = len2 ? Math.max(0, Math.min(1, -(bx * dx + by * dy) / len2)) : 0;
    const d = Math.hypot(bx + k * dx, by + k * dy);
    const along = acc[i - 1] + k * (acc[i] - acc[i - 1]);
    if (d <= SNAP_M && along >= fromAlong - BACKTRACK_M && (!best || d < best.d)) {
      best = {
        d, i, along, first: best?.first ?? along,
        point: [coords[i - 1][0] + k * (coords[i][0] - coords[i - 1][0]), coords[i - 1][1] + k * (coords[i][1] - coords[i - 1][1])],
      };
    }
  }
  return best;
}

/**
 * Vệt di chuyển để vẽ, từ các vị trí đã ghi (theo thời gian) và các phiên bản tuyến (created_at, geometry):
 * bỏ vị trí sai số lớn, bỏ vị trí nhiễu khi xe đứng yên (lúc dừng giao hàng), đặt vị trí lên đường đi của phiên bản tuyến
 * đang dùng lúc đó và nối hai vị trí liền nhau theo đúng đường đi thay vì đường thẳng. Vị trí xa đường đi (lệch tuyến)
 * giữ nguyên. Chỉ dùng để vẽ, vị trí gốc vẫn dùng cho giờ dự kiến và xét lệch tuyến.
 * Trả về coords (kinh độ, vĩ độ) và display: chỗ đặt biểu tượng xe.
 */
export function drawTrail(rows, versions) {
  const lines = versions
    .filter(v => v.geometry?.coordinates?.length > 1)
    .map(v => ({ from: new Date(v.created_at).getTime(), coords: v.geometry.coordinates, acc: cumulative(v.geometry.coordinates) }));
  const lineAt = t => lines.filter(l => l.from <= t).at(-1) ?? null;
  const out = [];
  let kept = null;      // vị trí gốc đã giữ gần nhất
  let snap = null;      // { line, i, along } của điểm vẽ gần nhất
  let display = null;
  for (const r of rows) {
    const p = { lat: Number(r.latitude), lon: Number(r.longitude) };
    const accuracy = Number(r.accuracy_m ?? 0);
    if (accuracy > TRAIL_MAX_ACCURACY_M) continue;
    if (kept) {
      const m = metersPerDeg(p.lat);
      const moved = Math.hypot((p.lon - kept.lon) * m.x, (p.lat - kept.lat) * m.y);
      if (moved < Math.max(STILL_M, accuracy + kept.accuracy)) continue;
    }
    kept = { ...p, accuracy };
    const line = lineAt(new Date(r.observed_at).getTime());
    const hit = line && project(p, line, snap?.line === line ? snap.along : 0);
    if (hit) {
      // Cùng đường đi và đi tới không quá xa so với đường chim bay: nối theo các đỉnh của đường đi
      if (snap?.line === line && hit.i > snap.i) {
        const last = out.at(-1);
        const m = metersPerDeg(p.lat);
        const straight = Math.hypot((hit.point[0] - last[0]) * m.x, (hit.point[1] - last[1]) * m.y);
        if (hit.along - snap.along <= 3 * straight + 200) out.push(...line.coords.slice(snap.i, hit.i));
      }
      out.push(hit.point);
      snap = { line, i: hit.i, along: hit.along };
      display = { lon: hit.point[0], lat: hit.point[1] };
    } else {
      out.push([p.lon, p.lat]);
      snap = null;
      display = { ...p };
    }
  }
  return { coords: out, display };
}
