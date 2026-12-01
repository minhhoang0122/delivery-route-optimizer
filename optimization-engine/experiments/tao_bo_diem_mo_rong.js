// Tạo test/fixtures/bo_diem_mo_rong.json: kho như kich_ban_60.json và tối đa 45 điểm giao thật trải khắp các quận cũ của Đà Nẵng
// (Hải Châu, Thanh Khê, Sơn Trà, Ngũ Hành Sơn, Liên Chiểu, Cẩm Lệ), dùng cho các kịch bản ngẫu nhiên (01/12).
// Lọc địa chỉ đúng như tao_kich_ban_60.js: chỉ nhận mức số nhà (Point Address), đúng số nhà và tên đường, độ khớp ≥ 0,9,
// nằm trong Đà Nẵng. Địa chỉ không đạt thì bỏ qua (danh sách ứng viên dài hơn số điểm cần), không đoán tọa độ.
//   node experiments/tao_bo_diem_mo_rong.js
// Khóa đọc từ backend/.env (TOMTOM_API_KEY) lúc chạy, không in, không ghi ra file.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

function docKhoa() {
  const f = new URL('../../backend/.env', import.meta.url);
  if (!existsSync(f)) return '';
  const m = readFileSync(f, 'utf8').match(/^\s*TOMTOM_API_KEY\s*=\s*(.+?)\s*$/m);
  return m ? m[1].replace(/^["']|["']$/g, '') : '';
}
const KEY = docKhoa();
if (!KEY) { console.log('Không có TOMTOM_API_KEY trong backend/.env'); process.exit(1); }

const SO_DIEM = 45;
// Ứng viên [quận cũ, số nhà, đường], xếp xen kẽ các quận để khi đủ 45 điểm vẫn trải đều
const UNG_VIEN = [
  ['Sơn Trà', '500', 'Ngô Quyền'], ['Ngũ Hành Sơn', '150', 'Lê Văn Hiến'], ['Liên Chiểu', '300', 'Tôn Đức Thắng'],
  ['Cẩm Lệ', '200', 'Cách Mạng Tháng Tám'], ['Thanh Khê', '150', 'Hà Huy Tập'], ['Hải Châu', '100', 'Duy Tân'],
  ['Sơn Trà', '120', 'Phạm Văn Đồng'], ['Ngũ Hành Sơn', '50', 'Ngũ Hành Sơn'], ['Liên Chiểu', '100', 'Nguyễn Lương Bằng'],
  ['Cẩm Lệ', '150', 'Ông Ích Đường'], ['Thanh Khê', '200', 'Trần Cao Vân'], ['Hải Châu', '300', '2 Tháng 9'],
  ['Sơn Trà', '95', 'Hồ Nghinh'], ['Ngũ Hành Sơn', '80', 'Châu Thị Vĩnh Tế'], ['Liên Chiểu', '200', 'Âu Cơ'],
  ['Cẩm Lệ', '500', 'Trường Chinh'], ['Thanh Khê', '120', 'Lê Độ'], ['Hải Châu', '100', 'Nguyễn Hữu Thọ'],
  ['Sơn Trà', '230', 'Lê Văn Duyệt'], ['Ngũ Hành Sơn', '300', 'Lê Văn Hiến'], ['Liên Chiểu', '50', 'Hoàng Thị Loan'],
  ['Cẩm Lệ', '200', 'Tôn Đản'], ['Thanh Khê', '400', 'Điện Biên Phủ'], ['Hải Châu', '100', 'Phan Đăng Lưu'],
  ['Sơn Trà', '400', 'Trần Hưng Đạo'], ['Ngũ Hành Sơn', '200', 'Ngũ Hành Sơn'], ['Liên Chiểu', '600', 'Tôn Đức Thắng'],
  ['Cẩm Lệ', '300', 'Ông Ích Đường'], ['Thanh Khê', '300', 'Hà Huy Tập'], ['Hải Châu', '200', 'Trưng Nữ Vương'],
  ['Sơn Trà', '1000', 'Ngô Quyền'], ['Ngũ Hành Sơn', '100', 'Mai Đăng Chơn'], ['Liên Chiểu', '150', 'Nguyễn Sinh Sắc'],
  ['Cẩm Lệ', '400', 'Cách Mạng Tháng Tám'], ['Thanh Khê', '500', 'Nguyễn Tất Thành'], ['Hải Châu', '150', 'Nguyễn Chí Thanh'],
  ['Sơn Trà', '50', 'Lê Quang Đạo'], ['Ngũ Hành Sơn', '50', 'Hồ Xuân Hương'], ['Liên Chiểu', '400', 'Nguyễn Lương Bằng'],
  ['Cẩm Lệ', '100', 'Lê Đại Hành'], ['Thanh Khê', '80', 'Thái Thị Bôi'], ['Hải Châu', '300', 'Hoàng Diệu'],
  ['Sơn Trà', '200', 'Nguyễn Công Trứ'], ['Ngũ Hành Sơn', '120', 'Trường Sa'], ['Liên Chiểu', '300', 'Kinh Dương Vương'],
  ['Cẩm Lệ', '50', 'Phạm Hùng'], ['Thanh Khê', '100', 'Huỳnh Ngọc Huệ'], ['Hải Châu', '200', 'Hàm Nghi'],
  ['Sơn Trà', '300', 'Võ Nguyên Giáp'], ['Ngũ Hành Sơn', '400', 'Lê Văn Hiến'], ['Liên Chiểu', '100', 'Ngô Thì Nhậm'],
  ['Cẩm Lệ', '700', 'Trường Chinh'], ['Thanh Khê', '50', 'Dũng Sĩ Thanh Khê'], ['Hải Châu', '50', 'Lý Tự Trọng'],
  ['Sơn Trà', '150', 'Nguyễn Duy Hiệu'], ['Ngũ Hành Sơn', '60', 'Lê Hữu Trác'], ['Liên Chiểu', '500', 'Âu Cơ'],
  ['Cẩm Lệ', '600', 'Cách Mạng Tháng Tám'], ['Thanh Khê', '600', 'Trần Cao Vân'], ['Hải Châu', '400', 'Núi Thành'],
  ['Sơn Trà', '700', 'Ngô Quyền'], ['Ngũ Hành Sơn', '250', 'Nguyễn Văn Thoại'], ['Liên Chiểu', '800', 'Tôn Đức Thắng'],
  ['Cẩm Lệ', '120', 'Hồ Nguyên Trừng'], ['Thanh Khê', '250', 'Lê Duẩn'], ['Hải Châu', '50', 'Nguyễn Văn Linh'],
];

const VUNG = { lat: [15.90, 16.20], lon: [107.95, 108.40] };
const chuan = s => s.normalize('NFC').toLowerCase().replace(/(^|\s)(đường|phố)\s+/g, '$1').trim();
let soRequest = 0;

async function geocode([quan, so, duong]) {
  const truyVan = `${so} ${duong}, Đà Nẵng`;
  const p = new URLSearchParams({ countrySet: 'VN', limit: '1', language: 'vi-VN', lat: '16.06', lon: '108.21', radius: '30000' });
  soRequest++;
  const res = await fetch(`https://api.tomtom.com/search/2/geocode/${encodeURIComponent(truyVan)}.json?${p}&key=${encodeURIComponent(KEY)}`);
  if (res.status === 401 || res.status === 403) throw new Error(`Khóa TomTom bị từ chối (HTTP ${res.status})`);
  const g = (await res.json())?.results?.[0];
  if (!g) return { quan, truyVan, lyDo: [`không có kết quả (HTTP ${res.status})`] };
  const { lat, lon } = g.position;
  const diemKhop = g.matchConfidence?.score ?? 0;
  const lyDo = [
    g.type !== 'Point Address' && `chỉ khớp mức ${g.type}`,
    g.address.streetNumber !== so && `khớp sang số nhà ${g.address.streetNumber ?? '(không có)'}`,
    !chuan(g.address.streetName ?? '').includes(chuan(duong)) && `khớp sang đường "${g.address.streetName}"`,
    diemKhop < 0.9 && `độ khớp ${diemKhop.toFixed(3)} < 0,9`,
    (lat < VUNG.lat[0] || lat > VUNG.lat[1] || lon < VUNG.lon[0] || lon > VUNG.lon[1]) && 'nằm ngoài Đà Nẵng',
  ].filter(Boolean);
  return { quan, truyVan, so, duong, lat, lon, lyDo, nguon: `TomTom Geocoding: ${g.address.freeformAddress} (${g.type}, độ khớp ${diemKhop.toFixed(3)})` };
}

const kb60 = JSON.parse(readFileSync(new URL('../test/fixtures/kich_ban_60.json', import.meta.url), 'utf8'));
const dat = [];
for (const u of UNG_VIEN) {
  if (dat.length >= SO_DIEM) break;
  const r = await geocode(u);
  // Hai địa chỉ khớp về cùng một tọa độ thì chỉ giữ một
  const trung = !r.lyDo.length && dat.some(d => Math.abs(d.lat - r.lat) < 1e-5 && Math.abs(d.lon - r.lon) < 1e-5);
  if (trung) r.lyDo.push('trùng tọa độ điểm khác');
  console.log(`  ${r.quan.padEnd(13)} ${r.truyVan} → ${r.lyDo.length ? `LOẠI: ${r.lyDo.join(', ')}` : `${r.lat}, ${r.lon}`}`);
  if (!r.lyDo.length) dat.push(r);
  await new Promise(ok => setTimeout(ok, 250));
}
console.log(`${soRequest} request Search, ${dat.length} điểm đạt`);
const theoQuan = {};
for (const d of dat) theoQuan[d.quan] = (theoQuan[d.quan] ?? 0) + 1;
console.log(theoQuan);

const out = {
  ghi_chu: `Bộ ${dat.length} điểm giao thật trải khắp Đà Nẵng cho các kịch bản ngẫu nhiên, kho như kich_ban_60.json. ` +
    'Tọa độ lấy bằng TomTom Geocoding với cùng điều kiện như kich_ban_60.json (experiments/tao_bo_diem_mo_rong.js). ' +
    'Trường quan_cu chỉ để thống kê độ phủ, theo địa giới trước 1/7/2025.',
  kho: kb60.kho,
  diem: dat.map((d, i) => ({
    ma: `M${String(i + 1).padStart(2, '0')}`, dia_chi: `${d.so} ${d.duong}, Đà Nẵng`, quan_cu: d.quan, lat: d.lat, lon: d.lon, nguon_toa_do: d.nguon,
  })),
};
const dong = o => '    ' + JSON.stringify(o);
writeFileSync(new URL('../test/fixtures/bo_diem_mo_rong.json', import.meta.url),
  `{\n  "ghi_chu": ${JSON.stringify(out.ghi_chu)},\n  "kho": ${JSON.stringify(out.kho)},\n  "diem": [\n${out.diem.map(dong).join(',\n')}\n  ]\n}\n`);
console.log(`→ test/fixtures/bo_diem_mo_rong.json: ${out.diem.length} điểm`);
