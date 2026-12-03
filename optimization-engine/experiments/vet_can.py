# Lời giải tối ưu bằng vét cạn cho các bài nhỏ do vet_can.js xuất ra (01/12).
# Viết riêng bằng Python, không dùng mã của engine: tự nội suy thời gian chặng theo mô tả ở mục 3.4.2 của báo cáo,
# tự tính lịch giao, tự kiểm tra ràng buộc và tự chấm kế hoạch của engine.
#
# Bài toán: kho và n điểm, mỗi điểm 1–3 đơn giao trong một lần dừng (90 giây dừng xe, 90 giây mỗi đơn), hai xe máy
# và một xe tải nhỏ xuất phát 16:00, về kho trước 18:00, tải trọng và số kiện, loại xe, khung giờ (nếu có) áp cho
# giờ bắt đầu giao từng đơn. Mục tiêu: giờ xe cuối về kho, bằng nhau thì tổng thời lượng các chuyến.
#
# Cách vét cạn (chính xác):
#  1. Với mỗi xe và mỗi tập điểm S, tìm thứ tự đi qua S cho giờ về kho sớm nhất bằng quy hoạch động Held–Karp trên
#     (tập đã đi, điểm cuối), giữ giờ giao xong sớm nhất. Thời gian chặng không giảm khi rời muộn hơn (FIFO) và xe
#     được chờ, nên đến sớm hơn không bao giờ làm phương án tệ đi, giữ giờ sớm nhất là đủ.
#  2. Duyệt mọi cách chia n điểm cho ba xe (3^n cách). Với một cách chia, mỗi xe chạy tuyến tốt nhất của tập điểm
#     của nó: tuyến này vừa cho giờ về sớm nhất vừa cho thời lượng nhỏ nhất, nên tối ưu cả hai mục tiêu.
# Giả định: mỗi điểm được một xe giao trong một lần dừng (engine cũng gom như vậy). Nếu engine tách một điểm, kết
# quả ghi lại để xem riêng.
#   python experiments/vet_can.py [experiments/vet_can_bai_toan.json] [experiments/ket_qua_vet_can.json]
import json
import sys
import time

src = sys.argv[1] if len(sys.argv) > 1 else 'experiments/vet_can_bai_toan.json'
dst = sys.argv[2] if len(sys.argv) > 2 else 'experiments/ket_qua_vet_can.json'
data = json.load(open(src, encoding='utf-8'))
H, END, STOP, SVC = data['H'], data['END'], data['stop'], data['service']
SLOT = [int(g[:2]) * 3600 + int(g[3:]) * 60 for g in data['gio']]
VEH = data['vehicles']
EPS = 1e-6


def make_travel(mats):
    """Thời gian chặng i → j khi rời i lúc t: nội suy tuyến tính giữa hai mốc bao quanh, ngoài khoảng thì lấy mốc gần nhất."""
    def tt(profile, i, j, t):
        if i == j:
            return 0.0
        if t <= SLOT[0]:
            return mats[0][profile][i][j]
        if t >= SLOT[-1]:
            return mats[-1][profile][i][j]
        k = max(x for x in range(len(SLOT)) if SLOT[x] <= t)
        a, b = mats[k][profile][i][j], mats[k + 1][profile][i][j]
        if a is None or b is None:
            return None
        return a + (b - a) * (t - SLOT[k]) / (SLOT[k + 1] - SLOT[k])
    return tt


def solve(bai):
    pts = bai['points']
    n = len(pts)
    idx = {p: i + 1 for i, p in enumerate(pts)}  # 0 là kho
    tt = make_travel(bai['thoi_gian'])
    orders = {o['id']: o for o in bai['orders']}
    # Gom đơn theo điểm
    node = []
    for p in pts:
        os_ = [o for o in bai['orders'] if o['point'] == p]
        types = set(os_[0]['vehicleTypes'])
        for o in os_:
            types &= set(o['vehicleTypes'])
        node.append({
            'k': len(os_), 'kg': sum(o['weightKg'] for o in os_), 'parcels': sum(o.get('parcels', 1) for o in os_),
            'types': types, 'nb': os_[0].get('notBeforeSeconds'), 'na': os_[0].get('notAfterSeconds'),
        })

    def arrive(profile, prev, clock, u):
        """Đến điểm u (chỉ số 0..n-1) từ prev lúc clock; trả về giờ giao xong cả điểm, None nếu không hợp lệ."""
        t = tt(profile, prev, u + 1, clock)
        if t is None:
            return None
        s = clock + t
        nd = node[u]
        if nd['nb'] is not None and s < nd['nb']:
            s = nd['nb']
        # Đơn cuối của điểm bắt đầu giao sau lần dừng và các đơn trước nó
        if nd['na'] is not None and s + STOP + SVC * (nd['k'] - 1) > nd['na'] + EPS:
            return None
        return s + STOP + SVC * nd['k']

    full = 1 << n
    best = {}  # (profile, kg, parcels, type) -> mảng giờ về kho sớm nhất theo tập
    for v in VEH:
        key = (v['profile'], v['capacityKg'], v.get('capacityParcels'), v['type'])
        if key in best:
            continue
        prof = v['profile']
        ok = [v['type'] in node[u]['types'] for u in range(n)]
        kg = [0.0] * full
        pc = [0] * full
        for m in range(1, full):
            low = (m & -m).bit_length() - 1
            kg[m] = kg[m ^ (1 << low)] + node[low]['kg']
            pc[m] = pc[m ^ (1 << low)] + node[low]['parcels']
        INF = float('inf')
        dp = [[INF] * n for _ in range(full)]
        for u in range(n):
            if ok[u]:
                f = arrive(prof, 0, H, u)
                if f is not None:
                    dp[1 << u][u] = f
        ret = [INF] * full
        ret[0] = H
        for m in range(1, full):
            if kg[m] > v['capacityKg'] + EPS or (v.get('capacityParcels') is not None and pc[m] > v['capacityParcels']):
                continue
            row = dp[m]
            for j in range(n):
                f = row[j]
                if f == INF:
                    continue
                back = tt(prof, j + 1, 0, f)
                if back is not None and f + back <= END + EPS and f + back < ret[m]:
                    ret[m] = f + back
                for u in range(n):
                    if m >> u & 1 or not ok[u]:
                        continue
                    m2 = m | 1 << u
                    if kg[m2] > v['capacityKg'] + EPS:
                        continue
                    g = arrive(prof, j + 1, f, u)
                    if g is not None and g < dp[m2][u]:
                        dp[m2][u] = g
        best[key] = ret

    rets = [best[(v['profile'], v['capacityKg'], v.get('capacityParcels'), v['type'])] for v in VEH]
    # Duyệt mọi cách chia: xe 0 lấy tập a, xe 1 lấy tập b trong phần còn lại, xe 2 lấy phần còn lại
    INF = float('inf')
    opt = None
    for a in range(full):
        ra = rets[0][a]
        if ra == INF:
            continue
        rest = (full - 1) ^ a
        b = rest
        while True:
            rb = rets[1][b]
            rc = rets[2][rest ^ b]
            if rb != INF and rc != INF:
                M = max(ra, rb, rc)
                T = (ra - H) + (rb - H) + (rc - H)
                if opt is None or M < opt[0] - EPS or (M <= opt[0] + EPS and T < opt[1] - EPS):
                    opt = (M, T, a, b)
            if b == 0:
                break
            b = (b - 1) & rest

    # Chấm lại kế hoạch của engine bằng cùng quy tắc
    def score(routes):
        M, T, bad = H, 0.0, []
        for v, r in zip(VEH, routes):
            if not r:
                continue
            prof = v['profile']
            clock, prev, kg, pc = H, 0, 0.0, 0
            for oid in r:
                o = orders[oid]
                u = idx[o['point']]
                if v['type'] not in o['vehicleTypes']:
                    bad.append(f'{oid}: sai loại xe')
                kg += o['weightKg']
                pc += o.get('parcels', 1)
                t = tt(prof, prev, u, clock)
                if t is None:
                    bad.append(f'{oid}: thiếu chặng')
                    t = 0
                clock += t
                if o.get('notBeforeSeconds') is not None and clock < o['notBeforeSeconds']:
                    clock = o['notBeforeSeconds']
                if o.get('notAfterSeconds') is not None and clock > o['notAfterSeconds'] + EPS:
                    bad.append(f'{oid}: trễ khung giờ')
                if u != prev:
                    clock += STOP
                clock += SVC
                prev = u
            end = clock + (tt(prof, prev, 0, clock) or 0)
            if end > END + EPS:
                bad.append(f'xe {v["code"]}: về sau giờ hết ca')
            if kg > v['capacityKg'] + EPS or pc > v.get('capacityParcels', 10**9):
                bad.append(f'xe {v["code"]}: quá tải')
            M = max(M, end)
            T += end - H
        return M, T, bad

    eM, eT, bad = score(bai['engine']['routes'])
    pts_used = [orders[o]['point'] for r in bai['engine']['routes'] for o in r]
    visits = sum(1 for r in bai['engine']['routes'] for k in range(len(r))
                 if k == 0 or orders[r[k]]['point'] != orders[r[k - 1]]['point'])
    return {
        'n': n, 'windows': bai['windows'], 'seed': bai['seed'], 'orders': len(bai['orders']),
        'opt': None if opt is None else {'finish': opt[0], 'total': opt[1]},
        'engine': {'finish': eM, 'total': eT, 'violations': bad, 'unassigned': len(bai['engine']['unassigned']),
                   'split': visits != len(set(pts_used)),
                   'selfFinish': bai['engine']['finish'], 'selfTotal': bai['engine']['total']},
    }


t0 = time.time()
rows = []
for bai in data['bai']:
    r = solve(bai)
    rows.append(r)
    o, e = r['opt'], r['engine']
    gap = (e['finish'] - o['finish']) / (o['finish'] - H) * 100 if o else float('nan')
    print(f"n={r['n']:2d} kg={'co ' if r['windows'] else 'khong'} seed={r['seed']:4d}  toi uu {(o['finish'] - H) / 60:6.1f}  "
          f"engine {(e['finish'] - H) / 60:6.1f}  chenh {gap:5.2f}%  vi pham {len(e['violations'])}  "
          f"tu cham lech {abs(e['finish'] - e['selfFinish']):.3f}s", flush=True)
json.dump({'nguon': src, 'giay': time.time() - t0, 'rows': rows}, open(dst, 'w', encoding='utf-8'), ensure_ascii=False)
print(f'xong {len(rows)} bài trong {time.time() - t0:.0f} giây')
