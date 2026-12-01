# Giải các bài toán do so_sanh_ortools.js --xuat tạo bằng Google OR-Tools (Routing Solver), 29/11.
# Mô hình giống Optimization Engine trên ma trận cố định 16:00:
#  - mỗi nút là một nhóm đơn cùng điểm giao (đã gom), có khối lượng, số kiện, loại xe được chở, thời gian giao;
#  - thời gian từ nhóm i đến nhóm j = giao i + chạy chặng + 90 giây dừng xe nếu sang điểm khác;
#  - tải trọng và số kiện từng xe, loại xe, mọi xe về kho trước giờ hết ca, khung giờ là ràng buộc cứng;
#  - mục tiêu: giờ xe cuối về kho (global span, hệ số lớn), sau đó tổng thời lượng;
#  - nhóm không xếp được thì bỏ với phạt rất lớn, như đơn chưa xếp của đề tài.
# Tìm kiếm: PATH_CHEAPEST_ARC rồi Guided Local Search đến hết thời gian cho phép.
#   python experiments/ortools_vrp.py <bai_toan.json> <loi_giai.json> 2 10
import json
import sys
import time

from ortools.constraint_solver import pywrapcp, routing_enums_pb2

src, dst = sys.argv[1], sys.argv[2]
limits = [int(x) for x in sys.argv[3:]] or [2, 10]
data = json.load(open(src, encoding='utf-8'))
H, END, STOP = data['H'], data['END'], data['stop']
vehicles = data['vehicles']
SPAN_WEIGHT = 100  # 1 giây giờ về kho nặng bằng 100 giây tổng thời lượng
DROP_PENALTY = 10**9


def solve(bt, limit):
    # Đội xe riêng của từng bài toán (kịch bản ngẫu nhiên, 01/12), nếu không có thì dùng đội xe chung
    vehicles = bt.get('vehicles') or data['vehicles']
    day = data['ngay'][bt['ngay']]
    idx = {p: i for i, p in enumerate(day['diem'])}
    groups = bt['nhom']
    n = len(groups) + 1
    point = [idx['KHO']] + [idx[g['diem']] for g in groups]
    service = [0] + [int(round(g['phuc_vu'])) for g in groups]
    manager = pywrapcp.RoutingIndexManager(n, len(vehicles), 0)
    routing = pywrapcp.RoutingModel(manager)

    def transit_for(profile):
        m = day['thoi_gian'][profile]

        def cb(fi, ti):
            i, j = manager.IndexToNode(fi), manager.IndexToNode(ti)
            if i == j:
                return 0
            a, b = point[i], point[j]
            travel = 0 if a == b else int(round(m[a][b]))
            stop = STOP if (a != b and j != 0) else 0
            return service[i] + travel + stop
        return routing.RegisterTransitCallback(cb)

    cbs = {p: transit_for(p) for p in {v['profile'] for v in vehicles}}
    per_vehicle = [cbs[v['profile']] for v in vehicles]
    for k, c in enumerate(per_vehicle):
        routing.SetArcCostEvaluatorOfVehicle(c, k)
    routing.AddDimensionWithVehicleTransits(per_vehicle, 3600, END, False, 'Time')
    time_dim = routing.GetDimensionOrDie('Time')
    time_dim.SetGlobalSpanCostCoefficient(SPAN_WEIGHT)
    for k in range(len(vehicles)):
        time_dim.CumulVar(routing.Start(k)).SetRange(H, H)
        time_dim.CumulVar(routing.End(k)).SetRange(H, END)
    # Giờ của nút là lúc xe tới cộng 90 giây dừng, nên khung giờ (so với giờ xe tới) dịch thêm 90 giây
    for g_i, g in enumerate(groups):
        node = manager.NodeToIndex(g_i + 1)
        lo = H if g['som_nhat'] is None else max(H, int(g['som_nhat']) + STOP)
        hi = END if g['muon_nhat'] is None else int(g['muon_nhat']) + STOP
        if hi < lo:
            hi = lo  # không thể kịp: để OR-Tools bỏ nhóm
        time_dim.CumulVar(node).SetRange(lo, hi)

    kg = [0] + [int(round(g['kg'] * 1000)) for g in groups]
    pcs = [0] + [int(g['kien']) for g in groups]
    kg_cb = routing.RegisterUnaryTransitCallback(lambda fi: kg[manager.IndexToNode(fi)])
    pc_cb = routing.RegisterUnaryTransitCallback(lambda fi: pcs[manager.IndexToNode(fi)])
    routing.AddDimensionWithVehicleCapacity(kg_cb, 0, [int(v['capacityKg'] * 1000) for v in vehicles], True, 'Kg')
    routing.AddDimensionWithVehicleCapacity(pc_cb, 0, [int(v['capacityParcels']) for v in vehicles], True, 'Kien')

    for g_i, g in enumerate(groups):
        node = manager.NodeToIndex(g_i + 1)
        allowed = [k for k, v in enumerate(vehicles) if v['type'] in g['loai_xe']]
        routing.VehicleVar(node).SetValues([-1] + allowed)  # -1: nhóm bị bỏ
        routing.AddDisjunction([node], DROP_PENALTY)

    params = pywrapcp.DefaultRoutingSearchParameters()
    params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    params.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    params.time_limit.seconds = limit
    t0 = time.perf_counter()
    sol = routing.SolveWithParameters(params)
    ms = (time.perf_counter() - t0) * 1000
    if sol is None:
        return {'status': 'no_solution', 'routes': [[] for _ in vehicles], 'dropped': list(range(len(groups))), 'ms': ms}
    routes, seen = [], set()
    for k in range(len(vehicles)):
        r, i = [], routing.Start(k)
        while not routing.IsEnd(i):
            node = manager.IndexToNode(i)
            if node:
                r.append(node - 1)
                seen.add(node - 1)
            i = sol.Value(routing.NextVar(i))
        routes.append(r)
    dropped = [g for g in range(len(groups)) if g not in seen]
    return {'status': 'ok', 'routes': routes, 'dropped': dropped, 'ms': ms, 'objective': sol.ObjectiveValue()}


out = {}
for c, bt in enumerate(data['bai_toan']):
    out[bt['id']] = {f'{l}s': solve(bt, l) for l in limits}
    print(f"{c + 1}/{len(data['bai_toan'])} {bt['id']}", flush=True)
json.dump(out, open(dst, 'w', encoding='utf-8'))
