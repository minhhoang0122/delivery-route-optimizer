// Chuyển dữ liệu chuyến thành lớp vẽ cho MapView.
import { routeHex } from '../format.js'

// Ngưỡng vị trí cũ lấy theo Backend (trip.staleAfterSeconds, POSITION_STALE_SECONDS); 180 giây khi chưa có dữ liệu chuyến
const DEFAULT_STALE_SECONDS = 180
export const staleAfter = trip => trip?.staleAfterSeconds ?? DEFAULT_STALE_SECONDS

/** Đổi GeoJSON LineString sang mảng [vĩ độ, kinh độ] cho Leaflet (GeoJSON ghi kinh độ trước). */
export const geoToLatLngs = g => (g?.coordinates ? g.coordinates.map(([lon, lat]) => [lat, lon]) : null)

/** Trạng thái hiển thị của điểm dừng: done | failed | next | pending */
export const stopState = (stop, nextStopId) =>
  stop.status === 'delivered' ? 'done' : stop.status === 'failed' ? 'failed' : stop.id === nextStopId ? 'next' : 'pending'

export const CONGESTION_HEX = '#d92d20'

// Màu điểm dừng đã xử lý: đã giao tô xám (điểm đã đi qua) để không trùng màu tuyến nào, chưa giao được tô đỏ
export const STOP_DONE_HEX = '#7b8494'
export const STOP_FAILED_HEX = '#c0392b'
export const STOP_LEGEND = [{ color: STOP_DONE_HEX, label: 'Đã giao' }, { color: STOP_FAILED_HEX, label: 'Chưa giao được' }]

// Chưa lấy được đường đi thật: nối các điểm theo thứ tự bằng nét chấm xám, không vẽ như một tuyến đường
export const NO_ROAD_HEX = '#8a94a6'
export const noRoadRoute = points => ({ points, color: NO_ROAD_HEX, weight: 3, opacity: 0.9, dotted: true })
export const NO_ROAD_LEGEND = { color: NO_ROAD_HEX, label: 'Chưa có đường đi', line: true, dotted: true }

/** Hướng chạy (độ, 0 là bắc) từ hai điểm cuối khác nhau của vệt di chuyển. */
function heading(trail) {
  if (!trail || trail.length < 2) return undefined
  const [lon2, lat2] = trail[trail.length - 1]
  for (let i = trail.length - 2; i >= 0; i--) {
    const [lon1, lat1] = trail[i]
    if (Math.abs(lat2 - lat1) + Math.abs(lon2 - lon1) < 2e-5) continue
    const r = Math.PI / 180
    const y = Math.sin((lon2 - lon1) * r) * Math.cos(lat2 * r)
    const x = Math.cos(lat1 * r) * Math.sin(lat2 * r) - Math.sin(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lon2 - lon1) * r)
    return (Math.atan2(y, x) / r + 360) % 360
  }
  return undefined
}

/** Đoạn ùn tắc theo lần đánh giá đổi tuyến gần nhất, vẽ đè lên tuyến. */
export const congestionRoutes = trip => (trip.congestion ?? []).map(c => ({ points: geoToLatLngs({ coordinates: c.points }), color: CONGESTION_HEX, weight: 7, opacity: 0.9 }))

export function tripLayers(trip, { now = Date.now(), opacity = 0.85, label } = {}) {
  const color = routeHex(trip.vehicle.id)
  const depot = [trip.depot.lat, trip.depot.lon]
  const ordered = [...trip.stops].sort((a, b) => a.seq - b.seq)
  const pending = ordered.filter(s => s.status === 'pending')
  const routes = []
  const geom = geoToLatLngs(trip.routeVersion?.geometry)
  const trail = ['in_progress', 'awaiting_reconciliation'].includes(trip.status) && trip.trail?.length > 1 ? geoToLatLngs({ coordinates: trip.trail }) : null
  if (geom) {
    routes.push({ points: geom, color, opacity })
  } else {
    const start = trip.status === 'in_progress' && trip.position ? [trip.position.lat, trip.position.lon] : depot
    const list = trip.status === 'in_progress' ? pending : ordered
    routes.push(noRoadRoute([start, ...list.map(s => [s.order.lat, s.order.lon]), depot]))
  }
  routes.push(...congestionRoutes(trip))
  // Vệt di chuyển thật của xe vẽ sau cùng để nằm trên tuyến
  if (trail) routes.push({ points: trail, color: '#64748b', weight: 4, opacity: 0.95 })
  const stops = ordered.map(s => ({
    lat: s.order.lat, lon: s.order.lon, label: s.seq, color,
    state: s.status === 'delivered' ? 'done' : s.status === 'failed' ? 'failed' : 'pending',
    title: `${s.seq}. ${s.order.code} · ${s.order.recipientName}`,
  }))
  const vehicles = trip.position && trip.status === 'in_progress'
    ? [{
      key: trip.id, heading: heading(trip.trail),
      // Đặt xe ở vị trí đã bám đường (Backend tính cùng vệt di chuyển), không có thì dùng vị trí gốc
      lat: trip.position.display?.lat ?? trip.position.lat, lon: trip.position.display?.lon ?? trip.position.lon, color,
      stale: isStale(trip.position, now, staleAfter(trip)),
      label,
    }] : []
  return { routes, stops, vehicles, depot: trip.depot, noRoad: !geom }
}

export const isStale = (position, now = Date.now(), seconds = DEFAULT_STALE_SECONDS) =>
  !position || now - new Date(position.observedAt).getTime() > seconds * 1000
