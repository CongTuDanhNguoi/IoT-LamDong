"""API dùng chung cho web (React) và app (React Native). Tài liệu tự sinh: http://localhost:8000/docs

Các chức năng bám sơ đồ use case: so-do/web-final, app-final, tong-quat-final.
shortcut: toàn bộ dữ liệu nằm trong bộ nhớ, số liệu giả lập, mất khi khởi động lại.
"""
import base64
import hashlib
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import auth
import logic

app = FastAPI(title="API dinh dưỡng đất Lâm Đồng")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:8081"],
                   allow_methods=["GET", "POST"], allow_headers=["Authorization", "Content-Type", "X-Device-Key"])

Metric = Literal["vwc", "ph", "ec", "temp"]
Stage = Literal["bloom", "fruit", "after"]
VN = timezone(timedelta(hours=7))


def find(station_id: str):
    for s in [*logic.STATIONS, logic.GARDEN]:
        if s["id"] == station_id:
            return s
    raise HTTPException(404, "Không có trạm này")


def visible_to(user: dict, station: dict) -> None:
    """Nông hộ chỉ xem vườn của mình (L1), không xem trạm của tỉnh."""
    if user["role"] == "nh" and station["id"] != logic.GARDEN["id"]:
        raise HTTPException(403, "Nông hộ chỉ xem được vườn của mình")


# ---------- Đăng nhập ----------

class Login(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=100)
    scope: Literal["web", "app"] = "web"


@app.post("/api/login")
def login(body: Login):
    return auth.login(body.username, body.password, body.scope)


@app.get("/api/me")
def me(user: dict = Depends(auth.current_user)):
    return {"username": user["username"], "role": user["role"], "name": user["name"]}


# ---------- Quản trị tỉnh (web) ----------

class NewUser(BaseModel):
    username: str = Field(min_length=3, max_length=50, pattern=r"^[a-z0-9._-]+$")
    password: str = Field(min_length=6, max_length=100)
    name: str = Field(min_length=1, max_length=80)
    role: Literal["qt", "kn", "htx", "nh"]


@app.get("/api/users", dependencies=[Depends(auth.allow("accounts"))])
def list_users():
    return [{"username": u, "name": v["name"], "role": v["role"], "roleName": auth.ROLES[v["role"]]}
            for u, v in auth.USERS.items()]


@app.post("/api/users", status_code=201, dependencies=[Depends(auth.allow("accounts"))])
def add_user(body: NewUser):
    if body.username in auth.USERS:
        raise HTTPException(409, "Tên đăng nhập đã có")
    auth.USERS[body.username] = {"password": body.password, "role": body.role, "name": body.name}
    return {"username": body.username, "name": body.name, "role": body.role, "roleName": auth.ROLES[body.role]}


class RoleIn(BaseModel):
    role: Literal["qt", "kn", "htx", "nh"]


@app.post("/api/users/{username}/role")
def set_role(username: str, body: RoleIn, admin: dict = Depends(auth.allow("accounts"))):
    if username not in auth.USERS:
        raise HTTPException(404, "Không có tài khoản này")
    if username == admin["username"]:
        raise HTTPException(400, "Không tự đổi vai trò của mình")
    auth.USERS[username]["role"] = body.role  # phiên đang mở nhận vai trò mới ngay
    return {"username": username, "role": body.role, "roleName": auth.ROLES[body.role]}


@app.get("/api/export/anonymized", dependencies=[Depends(auth.allow("export"))])
def export_anonymized():
    """Dữ liệu nghiên cứu: bỏ tên vườn, tên trạm, ghi chú nhật ký; tọa độ làm tròn 0,1 độ."""
    stations = [{"code": f"S{i + 1:02d}", "cluster": s["cluster"], "crop": s["crop"],
                 "lat": round(s["lat"], 1), "lng": round(s["lng"], 1),
                 "ph": s["ph"], "om": s["om"], "n": s["n"], "p": s["p"], "k": s["k"], "cec": s["cec"]}
                for i, s in enumerate(logic.STATIONS)]
    lab = [{"code": f"M{i + 1:03d}", "ph": r["ph"], "om": r["om"]} for i, r in enumerate(LAB)]
    diary = [{"kind": d["kind"], "status": d["status"], "time": d["time"][:5]} for d in DIARY]
    return {"stations": stations, "lab": lab, "diary": diary,
            "note": "Đã ẩn danh: không có tên người, tên vườn hay ghi chú tự do."}


# ---------- Bản đồ, trạm (web) ----------

@app.get("/api/stations", dependencies=[Depends(auth.allow("stations"))])
def stations():
    return [s | {"danger": any(a["level"] == "danger" for a in logic.station_alerts(s))} for s in logic.STATIONS]


# ---------- Quan trắc, khuyến nghị, cảnh báo ----------

@app.get("/api/stations/{station_id}/series", dependencies=[Depends(auth.allow("series"))])
def series(station_id: str, metric: Metric, days: int = Query(30, ge=2, le=30)):
    return logic.series(find(station_id), metric, days)


@app.get("/api/stations/{station_id}/recommendation")
def recommendation(station_id: str, stage: Stage = "fruit", user: dict = Depends(auth.allow("recommend"))):
    station = find(station_id)
    visible_to(user, station)
    return logic.recommend(station, stage)


@app.get("/api/alerts")
def alerts(back: int = Query(0, ge=0, le=29), days: int = Query(30, ge=2, le=30),
           user: dict = Depends(auth.allow("alerts"))):
    if user["role"] == "nh":
        return [a | {"badDays": 0} for a in logic.station_alerts(logic.GARDEN)]
    return logic.alerts(back, days)


@app.get("/api/regions/advice", dependencies=[Depends(auth.allow("region"))])
def regions_advice(stage: Stage = "fruit"):
    """Bảng khuyến cáo theo vùng: số đo trung bình của từng cụm trạm, dùng cho nông hộ không lắp trạm."""
    out = []
    for cluster in sorted({s["cluster"] for s in logic.STATIONS}):
        members = [s for s in logic.STATIONS if s["cluster"] == cluster]
        crop = members[0]["crop"]
        mean = {k: round(sum(s[k] for s in members) / len(members), 2)
                for k in ["ph", "om", "n", "p", "k", "cec", "vwc", "ec", "temp"]}
        rec = logic.recommend({"id": f"C{cluster}", "crop": crop} | mean, stage)
        out.append({"cluster": cluster, "crop": crop, "stations": len(members), "soil": mean,
                    "doses": [{"el": d["el"], "dose": round(d["dose"]), "saving": round(d["saving"] * 100)}
                              for d in rec["doses"]],
                    "guards": [g["text"] for g in rec["guards"]]})
    return out


@app.post("/api/iot/readings", status_code=201)
def ingest(body: dict, x_device_key: str | None = Header(None)):
    """Trạm IoT đẩy số đo đã hiệu chuẩn. shortcut: chưa qua MQTT, nhận trực tiếp qua HTTP."""
    auth.device_ok(x_device_key)
    station = find(body.get("station_id", ""))
    fields = {"ph", "om", "n", "p", "k", "cec", "vwc", "ec", "temp"}
    updated = {k: float(v) for k, v in body.items() if k in fields and isinstance(v, (int, float))}
    if not updated:
        raise HTTPException(422, "Không có số đo hợp lệ")
    station.update(updated)
    return {"stationId": station["id"], "updated": sorted(updated)}


@app.get("/api/garden")
def garden(user: dict = Depends(auth.allow("soil"))):
    data = logic.garden()
    if user["role"] == "htx":  # sơ đồ: HTX chỉ xem chỉ số đất, không có khuyến nghị, cảnh báo, ảnh lá
        for key in ("advice", "confidence", "leaf", "alerts"):
            del data[key]
    return data


# ---------- Nguồn dữ liệu ngoài: vệ tinh, khí tượng thủy văn ----------

SATELLITE: list[dict] = []  # shortcut: trong bộ nhớ, giữ 500 bản ghi mới nhất
WEATHER: list[dict] = []


class SatelliteIn(BaseModel):
    station_id: str
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    ndvi: float = Field(ge=-1, le=1)
    ndre: float = Field(ge=-1, le=1)


class WeatherIn(BaseModel):
    station_id: str
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    rain_mm: float = Field(ge=0, le=2000)
    air_temp: float = Field(ge=-10, le=60)
    humidity: float = Field(ge=0, le=100)


def receive(store: list[dict], body: BaseModel, key: str | None):
    auth.device_ok(key)
    find(body.station_id)
    store.append(body.model_dump())
    del store[:-500]
    return store[-1]


@app.post("/api/satellite", status_code=201)
def satellite(body: SatelliteIn, x_device_key: str | None = Header(None)):
    """Chỉ số từ ảnh Sentinel-2."""
    return receive(SATELLITE, body, x_device_key)


@app.post("/api/weather", status_code=201)
def weather(body: WeatherIn, x_device_key: str | None = Header(None)):
    """Số liệu từ Đài Khí tượng Thủy văn."""
    return receive(WEATHER, body, x_device_key)


# ---------- Lab ISO 17025 (nguồn dữ liệu ngoài) ----------

LAB: list[dict] = []  # shortcut: lưu trong bộ nhớ; thật thì bảng lab_result trong PostgreSQL


class LabIn(BaseModel):
    station_id: str
    sample_id: str = Field(min_length=1, max_length=20, pattern=r"^[A-Za-z0-9._-]+$")
    ph: float = Field(ge=0, le=14)
    om: float = Field(ge=0, le=20)
    n: float = Field(ge=0, le=1)
    p: float = Field(ge=0, le=100)
    k: float = Field(ge=0, le=1000)
    cec: float = Field(ge=0, le=60)


@app.post("/api/lab", status_code=201)
def lab_add(body: LabIn, x_device_key: str | None = Header(None)):
    """Phòng thí nghiệm gửi kết quả. shortcut: dùng chung khóa với trạm IoT, tách khóa riêng khi dùng thật."""
    auth.device_ok(x_device_key)
    find(body.station_id)
    if any(r["sample_id"] == body.sample_id for r in LAB):
        raise HTTPException(409, "Mẫu này đã nhập")
    if len(LAB) >= 120:
        raise HTTPException(429, "Đã đủ 120 mẫu của đề tài")
    row = body.model_dump() | {"iso": "ISO 17025 (giả lập)", "time": datetime.now(VN).strftime("%d/%m %H:%M")}
    LAB.append(row)
    return row


@app.get("/api/leaf/compare/{station_id}", dependencies=[Depends(auth.allow("leaf_compare"))])
def leaf_compare(station_id: str):
    """Đối chiếu ảnh lá với số đo đất; hồ tiêu thì so cả 3 tầng vùng rễ."""
    return cross_check(find(station_id))


def cross_check(station: dict) -> dict:
    station_id = station["id"]
    layers = logic.layers(station) if station["crop"] == "pepper" else []
    wettest = max([x["vwc"] for x in layers], default=station["vwc"])
    sourest = min([x["ph"] for x in layers], default=station["ph"])
    leaves = [x for x in LEAF if x["stationId"] == station_id]
    latest = leaves[-1] if leaves else None
    warn = []
    if latest and latest["severity"] >= 40 and wettest > 36:
        warn.append("Lá có triệu chứng và đất đang ẩm: nghi bệnh rễ hồ tiêu, kiểm tra thoát nước.")
    if latest and "Vàng lá" in latest["symptoms"] and sourest < 5.0:
        warn.append("Vàng lá đi cùng pH thấp: đất chua, ưu tiên bón vôi trước.")
    return {"stationId": station_id, "soil": {k: station[k] for k in ["ph", "om", "vwc", "ec", "temp"]},
            "leaf": latest, "layers": layers, "warnings": warn or ["Chưa thấy mâu thuẫn giữa ảnh lá và số đo đất."]}


# ---------- Ảnh lá (app nông hộ) ----------

LEAF: list[dict] = []
SYMPTOMS = ["Gỉ sắt", "Đốm lá", "Vàng lá", "Lá khỏe"]


class LeafIn(BaseModel):
    station_id: str = Field("L1", max_length=10)
    image_b64: str = Field(min_length=8, max_length=8_000_000)


@app.post("/api/leaf/analyze", status_code=201, dependencies=[Depends(auth.allow("leaf_analyze"))])
def leaf_analyze(body: LeafIn):
    """shortcut: mô hình YOLO/U-Net chưa có. Kết quả suy từ mã băm ảnh, chỉ để demo luồng."""
    try:
        raw = base64.b64decode(body.image_b64, validate=True)
    except ValueError:
        raise HTTPException(422, "Ảnh không đúng định dạng base64")
    if len(raw) < 1000:
        raise HTTPException(422, "Ảnh quá nhỏ")
    digest = hashlib.sha256(raw).digest()
    symptoms = [SYMPTOMS[digest[0] % 3]] if digest[1] % 4 else [SYMPTOMS[3]]
    severity = digest[2] % 70 if symptoms[0] != "Lá khỏe" else 0
    item = {"id": len(LEAF) + 1, "stationId": find(body.station_id)["id"], "symptoms": symptoms,
            "severity": severity, "model": "giả lập (chưa có mô hình)",
            "time": datetime.now(VN).strftime("%d/%m %H:%M")}
    LEAF.append(item)
    station = find(body.station_id)
    if station["crop"] == "pepper" and "Vàng lá" in symptoms:  # tr.20: vàng lá hồ tiêu luôn đối chiếu 3 tầng
        return item | {"crossCheck": cross_check(station)["warnings"]}
    return item


# ---------- Nhật ký canh tác (app nông hộ, cán bộ thẩm định) ----------

DIARY: list[dict] = []  # shortcut: trong bộ nhớ, tối đa 200 mục


class Entry(BaseModel):
    kind: Literal["Bón phân", "Tưới nước"]
    note: str = Field(min_length=1, max_length=300, pattern=r"\S")


class Review(BaseModel):
    approved: bool
    comment: str = Field("", max_length=300)


@app.get("/api/diary", dependencies=[Depends(auth.allow("diary_read"))])
def diary():
    return DIARY[::-1]


@app.post("/api/diary", status_code=201, dependencies=[Depends(auth.allow("diary_write"))])
def add_entry(entry: Entry):
    if len(DIARY) >= 200:
        raise HTTPException(429, "Nhật ký demo đã đầy")
    item = {"id": len(DIARY) + 1, "time": datetime.now(VN).strftime("%d/%m %H:%M"),
            "kind": entry.kind, "note": entry.note.strip(), "status": "pending", "comment": ""}
    DIARY.append(item)
    return item


SUPPORT: list[dict] = []  # lời hỗ trợ từ xa của cán bộ gửi nông hộ; shortcut: một vườn demo, trong bộ nhớ


class Message(BaseModel):
    text: str = Field(min_length=1, max_length=500, pattern=r"\S")


@app.get("/api/support", dependencies=[Depends(auth.allow("diary_read"))])
def support_list():
    return SUPPORT[::-1]


@app.post("/api/support", status_code=201)
def support_send(body: Message, user: dict = Depends(auth.allow("diary_review"))):
    if len(SUPPORT) >= 200:
        raise HTTPException(429, "Hộp tin demo đã đầy")
    item = {"id": len(SUPPORT) + 1, "time": datetime.now(VN).strftime("%d/%m %H:%M"),
            "from": user["name"], "text": body.text.strip()}
    SUPPORT.append(item)
    return item


@app.post("/api/diary/{entry_id}/review", dependencies=[Depends(auth.allow("diary_review"))])
def review(entry_id: int, body: Review):
    if not 1 <= entry_id <= len(DIARY):
        raise HTTPException(404, "Không có mục này")
    item = DIARY[entry_id - 1]
    item["status"] = "approved" if body.approved else "rejected"
    item["comment"] = body.comment.strip()
    return item
