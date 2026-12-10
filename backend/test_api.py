"""Kiểm thử API: đăng nhập, phân quyền theo sơ đồ use case, và các chức năng dữ liệu. Chạy: python test_api.py"""
import base64

from fastapi.testclient import TestClient

import auth
import logic
from main import app

client = TestClient(app)


def login(user, pw=None, scope="web"):
    r = client.post("/api/login", json={"username": user, "password": pw or user + "123", "scope": scope})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


QT = login("quantri")
KN = login("khuyennong")
HTX = login("htx", scope="app")
NH = login("nonghodan", scope="app")

# Phạm vi trang: vai trò không dùng được trang thì không nhận phiên (403, không lộ vai trò).
assert client.post("/api/login", json={"username": "quantri", "password": "quantri123", "scope": "app"}).status_code == 403
assert client.post("/api/login", json={"username": "nonghodan", "password": "nonghodan123", "scope": "web"}).status_code == 403
assert client.post("/api/login", json={"username": "htx", "password": "htx123", "scope": "web"}).status_code == 403
assert client.post("/api/login", json={"username": "khuyennong", "password": "khuyennong123", "scope": "app"}).status_code == 200
get = lambda url, h: client.get(url, headers=h)

# --- đăng nhập và token
assert client.get("/api/stations").status_code == 401, "không token thì bị chặn"
assert client.post("/api/login", json={"username": "quantri", "password": "sai"}).status_code == 401
assert get("/api/me", QT).json()["role"] == "qt"

# --- phân quyền theo sơ đồ
assert get("/api/stations", QT).status_code == 200 and get("/api/stations", KN).status_code == 200
assert get("/api/stations", NH).status_code == 403 and get("/api/stations", HTX).status_code == 403
assert get("/api/users", QT).status_code == 200 and get("/api/users", KN).status_code == 403
assert get("/api/export/anonymized", QT).status_code == 200 and get("/api/export/anonymized", KN).status_code == 403
assert get("/api/stations/T1/series?metric=ph&days=7", KN).status_code == 200
assert get("/api/stations/T1/series?metric=ph&days=7", NH).status_code == 403
assert get("/api/garden", NH).status_code == 200 and get("/api/garden", HTX).status_code == 200
assert get("/api/garden", KN).status_code == 403
assert all(get("/api/regions/advice", h).status_code == 200 for h in (HTX, NH, KN)) and get("/api/regions/advice", QT).status_code == 403
assert get("/api/diary", KN).status_code == 200 and get("/api/diary", HTX).status_code == 403

# nông hộ chỉ xem vườn L1, không xem trạm của tỉnh
assert get("/api/stations/L1/recommendation", NH).status_code == 200
assert get("/api/stations/T1/recommendation", NH).status_code == 403
assert all(a["stationId"] == "L1" for a in get("/api/alerts", NH).json())

# --- dữ liệu cũ vẫn đúng
stations = get("/api/stations", KN).json()
assert len(stations) == 8 and stations[4]["danger"]
for s in stations:
    for metric in logic.METRICS:
        values = get(f'/api/stations/{s["id"]}/series?metric={metric}&days=7', KN).json()
        assert len(values) == 7 and abs(values[-1] - s[metric]) < 1e-9
    seen = set()
    for stage in logic.STAGES:
        r = get(f'/api/stations/{s["id"]}/recommendation?stage={stage}', KN).json()
        seen.add(str(r["guards"]))
        for d in r["doses"]:
            assert abs(d["base"] + sum(p["value"] for p in d["parts"]) - d["dose"]) < 1e-9
            assert 0.15 - 1e-9 <= d["saving"] <= 0.45 + 1e-9
    assert len(seen) == 3, "rào chắn phải đổi theo giai đoạn"
assert len({str(get(f"/api/alerts?back={d}", KN).json()) for d in range(30)}) > 3
assert get("/api/stations/T9/recommendation", KN).status_code == 404
assert get("/api/alerts?back=99", KN).status_code == 422
g = get("/api/garden", NH).json()
assert "18%" in g["advice"][0] and g["ph"] == 4.85

# --- khuyến cáo theo vùng: 2 cụm
regions = get("/api/regions/advice", HTX).json()
assert [r["crop"] for r in regions] == ["coffee", "pepper"] and all(r["doses"] for r in regions)

# --- nhật ký: nông hộ ghi, cán bộ thẩm định
post = client.post("/api/diary", json={"kind": "Bón phân", "note": "NPK 100 kg"}, headers=NH)
assert post.status_code == 201 and post.json()["status"] == "pending"
assert client.post("/api/diary", json={"kind": "Bón phân", "note": "   "}, headers=NH).status_code == 422
assert client.post("/api/diary", json={"kind": "Khác", "note": "x"}, headers=NH).status_code == 422
assert client.post("/api/diary", json={"kind": "Bón phân", "note": "x"}, headers=KN).status_code == 403
assert client.post("/api/diary/1/review", json={"approved": True}, headers=KN).json()["status"] == "approved"
assert client.post("/api/diary/1/review", json={"approved": True}, headers=NH).status_code == 403
assert client.post("/api/diary/99/review", json={"approved": True}, headers=KN).status_code == 404

# --- ảnh lá
img = base64.b64encode(bytes(range(256)) * 8).decode()
leaf = client.post("/api/leaf/analyze", json={"station_id": "L1", "image_b64": img}, headers=NH)
assert leaf.status_code == 201 and leaf.json()["symptoms"]
assert client.post("/api/leaf/analyze", json={"image_b64": img}, headers=KN).status_code == 403
assert client.post("/api/leaf/analyze", json={"image_b64": "!!!!!!!!"}, headers=NH).status_code == 422
assert get("/api/leaf/compare/T1", KN).json()["soil"]["ph"] == stations[0]["ph"]

# --- lab: phòng thí nghiệm gửi bằng khóa, chặn trùng
lab = {"station_id": "T1", "sample_id": "LAB-001", "ph": 5.2, "om": 3.1, "n": 0.2, "p": 12, "k": 110, "cec": 14}
LABKEY = {"X-Device-Key": auth.IOT_KEY}
assert client.post("/api/lab", json=lab, headers=KN).status_code == 401, "người dùng không nhập tay"
assert client.post("/api/lab", json=lab, headers=LABKEY).status_code == 201
assert client.post("/api/lab", json=lab, headers=LABKEY).status_code == 409
assert client.post("/api/lab", json={**lab, "sample_id": "X", "ph": 99}, headers=LABKEY).status_code == 422

# --- tài khoản và xuất dữ liệu ẩn danh
assert client.post("/api/users", json={"username": "xa.lam", "password": "xalam123", "name": "Cán bộ xã", "role": "htx"},
                   headers=QT).status_code == 201
assert client.post("/api/users", json={"username": "xa.lam", "password": "xalam123", "name": "x", "role": "htx"},
                   headers=QT).status_code == 409
assert login("xa.lam", "xalam123", scope="app")
ex = get("/api/export/anonymized", QT).json()
assert all("name" not in s for s in ex["stations"]) and ex["stations"][0]["code"] == "S01"

# --- IoT: khóa thiết bị
DEVICE = {"X-Device-Key": auth.IOT_KEY}
assert client.post("/api/iot/readings", json={"station_id": "T1", "ph": 5.0}).status_code == 401
assert client.post("/api/iot/readings", json={"station_id": "T1", "ph": 5.0}, headers=DEVICE).status_code == 201
assert get("/api/stations", KN).json()[0]["ph"] == 5.0

# --- HTX chỉ thấy chỉ số đất
h = get("/api/garden", HTX).json()
assert h["ph"] and not {"advice", "leaf", "alerts", "confidence"} & h.keys()
assert get("/api/garden", NH).json()["advice"]

# --- đối chiếu 3 tầng chỉ cho hồ tiêu
pepper = next(s for s in stations if s["crop"] == "pepper")
coffee = next(s for s in stations if s["crop"] == "coffee")
assert [x["depth"] for x in get(f'/api/leaf/compare/{pepper["id"]}', KN).json()["layers"]] == ["0–20 cm", "30 cm", "45 cm"]
assert get(f'/api/leaf/compare/{coffee["id"]}', KN).json()["layers"] == []

# --- hỗ trợ từ xa: cán bộ gửi, nông hộ đọc
assert client.post("/api/support", json={"text": "Khơi rãnh trước mưa"}, headers=KN).status_code == 201
assert client.post("/api/support", json={"text": "x"}, headers=NH).status_code == 403
assert client.post("/api/support", json={"text": "  "}, headers=KN).status_code == 422
assert get("/api/support", NH).json()[0]["text"] == "Khơi rãnh trước mưa"
assert get("/api/support", HTX).status_code == 403

# --- đổi vai trò: chỉ quản trị, không tự đổi mình, có hiệu lực ngay
XA = login("xa.lam", "xalam123", scope="app")
assert get("/api/diary", XA).status_code == 403
assert client.post("/api/users/xa.lam/role", json={"role": "kn"}, headers=KN).status_code == 403
assert client.post("/api/users/xa.lam/role", json={"role": "kn"}, headers=QT).status_code == 200
assert get("/api/diary", XA).status_code == 200
assert client.post("/api/users/quantri/role", json={"role": "nh"}, headers=QT).status_code == 400
assert client.post("/api/users/khongco/role", json={"role": "nh"}, headers=QT).status_code == 404

# --- vệ tinh và khí tượng: chỉ nhận khi có khóa
sat = {"station_id": "T1", "date": "2026-12-01", "ndvi": 0.7, "ndre": 0.4}
met = {"station_id": "T1", "date": "2026-12-01", "rain_mm": 12, "air_temp": 24, "humidity": 80}
for url, body in [("/api/satellite", sat), ("/api/weather", met)]:
    assert client.post(url, json=body).status_code == 401
    assert client.post(url, json=body, headers=DEVICE).status_code == 201
    assert client.post(url, json={**body, "station_id": "T99"}, headers=DEVICE).status_code == 404
assert client.post("/api/satellite", json={**sat, "ndvi": 3}, headers=DEVICE).status_code == 422

print("API OK")
