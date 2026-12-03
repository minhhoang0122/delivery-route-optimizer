# Chấm độc lập kế hoạch của engine trên bộ Solomon (01/12): tự đọc đề .vrp, kiểm tra tải trọng, khung giờ, giờ về
# kho và mỗi khách được giao đúng một lần, tính tổng quãng đường theo quy ước DIMACS (khoảng cách Euclid làm tròn
# xuống một chữ số thập phân), rồi so với lời giải tốt nhất đã công bố trong .sol. Không dùng mã của engine.
#   python experiments/solomon_cham.py [experiments/solomon_ke_hoach.json] [experiments/ket_qua_solomon.json]
import json
import math
import os
import sys

src = sys.argv[1] if len(sys.argv) > 1 else 'experiments/solomon_ke_hoach.json'
dst = sys.argv[2] if len(sys.argv) > 2 else 'experiments/ket_qua_solomon.json'
DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'solomon')
EPS = 1e-6


def read_vrp(path):
    head, sec, cur = {}, {}, None
    for line in open(path, encoding='utf-8'):
        s = line.strip()
        if not s or s == 'EOF':
            continue
        if ':' in s and s.split(':')[0].strip().isupper() and not s.endswith('SECTION'):
            k, v = s.split(':', 1)
            head[k.strip()] = v.strip()
            continue
        if s.endswith('_SECTION'):
            cur = s
            sec[cur] = []
            continue
        sec[cur].append([float(x) for x in s.split()])
    return head, sec


def dist(a, b):
    return math.floor(10 * math.hypot(a[0] - b[0], a[1] - b[1])) / 10


def bks(path):
    routes, cost = [], None
    for line in open(path, encoding='utf-8'):
        if line.startswith('Route'):
            routes.append([int(x) for x in line.split(':')[1].split()])
        elif line.startswith('Cost'):
            cost = float(line.split()[1])
    return routes, cost


plan = json.load(open(src, encoding='utf-8'))
rows = []
for r in plan['rows']:
    name = r['ten']
    head, sec = read_vrp(os.path.join(DIR, name + '.vrp'))
    xy = [(row[1], row[2]) for row in sec['NODE_COORD_SECTION']]
    dem = [row[1] for row in sec['DEMAND_SECTION']]
    tw = [(row[1], row[2]) for row in sec['TIME_WINDOW_SECTION']]
    svc, cap, n = float(head['SERVICE_TIME']), float(head['CAPACITY']), len(xy)

    def duration(routes):
        """Tổng thời lượng các chuyến (chạy, chờ khung giờ, phục vụ), xe rời kho lúc mở cửa: mục tiêu engine dùng ở đây."""
        out = 0.0
        for route in routes:
            clock, prev = tw[0][0], 0
            for c in route:
                clock = max(clock + dist(xy[prev], xy[c]), tw[c][0]) + svc
                prev = c
            out += clock + dist(xy[prev], xy[0]) - tw[0][0]
        return out

    def check(routes):
        bad, total, seen = [], 0.0, []
        for route in routes:
            load, clock, prev = 0.0, tw[0][0], 0
            for c in route:
                seen.append(c)
                load += dem[c]
                d = dist(xy[prev], xy[c])
                total += d
                clock = max(clock + d, tw[c][0])
                if clock > tw[c][1] + EPS:
                    bad.append(f'khách {c} trễ khung giờ')
                clock += svc
                prev = c
            d = dist(xy[prev], xy[0])
            total += d
            if clock + d > tw[0][1] + EPS:
                bad.append('xe về sau giờ đóng kho')
            if load > cap + EPS:
                bad.append('quá tải')
        missing = set(range(1, n)) - set(seen)
        if len(seen) != len(set(seen)):
            bad.append('khách giao hai lần')
        return round(total, 1), bad, missing

    total, bad, missing = check(r['routes'])
    b_routes, b_cost = bks(os.path.join(DIR, name + '.sol'))
    b_total, b_bad, b_missing = check(b_routes)
    rows.append({
        'ten': name, 'xe': len(r['routes']), 'tong': total, 'vi_pham': bad, 'chua_xep': sorted(missing),
        'bks': b_cost, 'bks_xe': len(b_routes), 'bks_tinh_lai': b_total, 'bks_vi_pham': b_bad + (['thiếu khách'] if b_missing else []),
        'chenh': (total - b_cost) / b_cost * 100,
        'thoi_luong': duration(r['routes']), 'bks_thoi_luong': duration(b_routes),
        'chenh_thoi_luong': (duration(r['routes']) - duration(b_routes)) / duration(b_routes) * 100, 'ms': r['ms'], 'evaluations': r['evaluations'], 'dung': r['stopReason'],
    })
    x = rows[-1]
    print(f"{name:6s} engine {total:8.1f} ({x['xe']:2d} xe)  công bố {b_cost:8.1f} ({x['bks_xe']:2d} xe, tính lại {b_total:8.1f})  "
          f"chênh {x['chenh']:6.2f}%  vi phạm {len(bad)}  chưa xếp {len(missing)}")

json.dump({'nguon': src, 'rows': rows}, open(dst, 'w', encoding='utf-8'), ensure_ascii=False)
for fam in ['C1', 'C2', 'R1', 'R2', 'RC1', 'RC2']:
    xs = [x['chenh'] for x in rows if x['ten'][:len(fam)] == fam and x['ten'][len(fam)].isdigit()]
    ys = [x['chenh_thoi_luong'] for x in rows if x['ten'][:len(fam)] == fam and x['ten'][len(fam)].isdigit()]
    print(f'{fam:4s} {len(xs):2d} bài  quãng đường chênh TB {sum(xs) / len(xs):6.2f}%  lớn nhất {max(xs):6.2f}%   '
          f'tổng thời lượng chênh TB {sum(ys) / len(ys):6.2f}%  (âm: engine tốt hơn lời giải công bố theo mục tiêu của engine)')
xs = [x['chenh'] for x in rows]
print(f'Tất cả {len(xs)} bài: chênh TB {sum(xs) / len(xs):.2f}%, vi phạm {sum(len(x["vi_pham"]) for x in rows)}, '
      f'lời giải công bố tính lại lệch tối đa {max(abs(x["bks_tinh_lai"] - x["bks"]) for x in rows):.1f}')
