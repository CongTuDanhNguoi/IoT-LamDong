"""API dùng chung cho web (React) và app (React Native). Tài liệu tự sinh: http://localhost:8000/docs"""
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import logic

app = FastAPI(title="API dinh dưỡng đất Lâm Đồng")
# Chỉ bản app chạy thử trên trình duyệt cần CORS; web đi qua proxy của Vite, app điện thoại không cần.
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:8081"], allow_methods=["GET"])  # app Expo chỉ đọc

Metric = Literal["vwc", "ph", "ec", "temp"]
Stage = Literal["bloom", "fruit", "after"]


def find(station_id: str):
    for s in [*logic.STATIONS, logic.GARDEN]:
        if s["id"] == station_id:
            return s
    raise HTTPException(404, "Không có trạm này")


@app.get("/api/stations")
def stations():
    return [s | {"danger": any(a["level"] == "danger" for a in logic.station_alerts(s))} for s in logic.STATIONS]


@app.get("/api/stations/{station_id}/series")
def series(station_id: str, metric: Metric, days: int = Query(30, ge=2, le=30)):
    return logic.series(find(station_id), metric, days)


@app.get("/api/stations/{station_id}/recommendation")
def recommendation(station_id: str, stage: Stage = "fruit"):
    return logic.recommend(find(station_id), stage)


@app.get("/api/alerts")
def alerts(back: int = Query(0, ge=0, le=29), days: int = Query(30, ge=2, le=30)):
    return logic.alerts(back, days)


@app.get("/api/garden")
def garden():
    return logic.garden()


# shortcut: nhật ký nằm trong bộ nhớ (mất khi khởi động lại) và chưa có đăng nhập,
# nên vai trò cán bộ chưa được kiểm soát. Khi dùng thật: lưu PostgreSQL và thêm RBAC.
DIARY: list[dict] = []
VN = timezone(timedelta(hours=7))


class Entry(BaseModel):
    kind: Literal["Bón phân", "Tưới nước"]
    note: str = Field(min_length=1, max_length=300, pattern=r"\S")


class Review(BaseModel):
    approved: bool
    comment: str = Field("", max_length=300)


@app.get("/api/diary")
def diary():
    return DIARY[::-1]


@app.post("/api/diary", status_code=201)
def add_entry(entry: Entry):
    if len(DIARY) >= 200:
        raise HTTPException(429, "Nhật ký demo đã đầy")
    item = {"id": len(DIARY) + 1, "time": datetime.now(VN).strftime("%d/%m %H:%M"),
            "kind": entry.kind, "note": entry.note.strip(), "status": "pending", "comment": ""}
    DIARY.append(item)
    return item


@app.post("/api/diary/{entry_id}/review")
def review(entry_id: int, body: Review):
    if not 1 <= entry_id <= len(DIARY):
        raise HTTPException(404, "Không có mục này")
    item = DIARY[entry_id - 1]
    item["status"] = "approved" if body.approved else "rejected"
    item["comment"] = body.comment.strip()
    return item
