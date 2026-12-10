from fastapi.testclient import TestClient

import logic
from main import app

client = TestClient(app)
get = lambda url: client.get(url).json()

stations = get("/api/stations")
assert len(stations) == 8 and stations[4]["danger"]

for s in stations:
    for metric in logic.METRICS:
        values = get(f'/api/stations/{s["id"]}/series?metric={metric}&days=7')
        assert len(values) == 7 and abs(values[-1] - s[metric]) < 1e-9
    seen = set()
    for stage in logic.STAGES:
        r = get(f'/api/stations/{s["id"]}/recommendation?stage={stage}')
        seen.add(str(r["guards"]))
        for d in r["doses"]:
            assert abs(d["base"] + sum(p["value"] for p in d["parts"]) - d["dose"]) < 1e-9
            assert 0.15 - 1e-9 <= d["saving"] <= 0.45 + 1e-9
    assert len(seen) == 3, "rào chắn phải đổi theo giai đoạn"

assert len({str(get(f"/api/alerts?back={d}")) for d in range(30)}) > 3, "cảnh báo phải đổi theo ngày"
assert client.get("/api/stations/T9/recommendation").status_code == 404
assert client.get("/api/alerts?back=99").status_code == 422
g = get("/api/garden")
assert "18%" in g["advice"][0] and g["ph"] == 4.85
assert client.get("/api/stations/L1/recommendation").status_code == 200

post = client.post("/api/diary", json={"kind": "Bón phân", "note": "NPK 100 kg"})
assert post.status_code == 201 and post.json()["status"] == "pending"
assert client.post("/api/diary", json={"kind": "Bón phân", "note": "   "}).status_code == 422
assert client.post("/api/diary", json={"kind": "Khác", "note": "x"}).status_code == 422
assert client.post("/api/diary/1/review", json={"approved": True}).json()["status"] == "approved"
assert client.post("/api/diary/99/review", json={"approved": True}).status_code == 404
print("API OK")
