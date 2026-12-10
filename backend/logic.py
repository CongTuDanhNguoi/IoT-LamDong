"""Dữ liệu và nghiệp vụ dùng chung cho web và app.

Toàn bộ số liệu là GIẢ LẬP.
shortcut: dữ liệu nằm trong bộ nhớ, khi có số đo thật thì thay STATIONS và series() bằng truy vấn PostgreSQL/PostGIS.
"""
from math import sin

_FIELDS = "id name cluster crop lat lng ph om n p k cec vwc ec temp".split()
STATIONS = [dict(zip(_FIELDS, row)) for row in [
    ("T1", "Nam Ban, Lâm Hà", 1, "coffee", 11.8086, 108.3321, 6.5, 3.8, 0.19, 18, 160, 14.2, 33, 0.8, 23.4),
    ("T2", "Phú Sơn, Lâm Hà", 1, "coffee", 11.86, 108.22, 4.8, 3.2, 0.16, 12, 120, 12.1, 31, 0.6, 23.1),
    ("T3", "Di Linh", 1, "coffee", 11.58, 108.07, 4.2, 4.4, 0.23, 9, 95, 15.6, 36, 0.5, 22.2),
    ("T4", "Bảo Lâm", 1, "coffee", 11.64, 107.82, 4.6, 4.9, 0.25, 14, 140, 16.3, 38, 0.7, 21.8),
    ("T5", "Bắc Gia Nghĩa", 2, "pepper", 12.0491, 107.7335, 6.6, 3.1, 0.28, 6, 175, 13.0, 43, 1.1, 24.6),
    ("T6", "Đắk Song", 2, "pepper", 12.27, 107.61, 4.3, 2.8, 0.18, 22, 110, 11.4, 41, 1.4, 23.9),
    ("T7", "Đắk R'lấp", 2, "pepper", 11.98, 107.52, 5.1, 3.5, 0.21, 27, 190, 12.8, 34, 0.9, 25.1),
    ("T8", "Tuy Đức", 2, "coffee", 12.2, 107.42, 4.4, 4.1, 0.2, 10, 105, 14.0, 29, 0.5, 23.0),
]]

METRICS = {
    "vwc": dict(label="Độ ẩm đất", unit="%", lo=25, hi=40, digits=1, swing=4),
    "ph": dict(label="pH", unit="", lo=4.5, hi=5.5, digits=2, swing=0.15),
    "ec": dict(label="EC", unit="dS/m", lo=0.2, hi=1.2, digits=2, swing=0.12),
    "temp": dict(label="Nhiệt độ đất", unit="°C", lo=18, hi=28, digits=1, swing=1.2),
}

# share: phần lượng phân cả năm dành cho giai đoạn (giả định, cần cán bộ nông học duyệt).
STAGES = {
    "bloom": dict(N=0.25, P=0.45, K=0.2),
    "fruit": dict(N=0.45, P=0.25, K=0.5),
    "after": dict(N=0.3, P=0.3, K=0.3),
}

# Tập quán nông hộ (kg/ha/năm), giả định cho demo.
PRACTICE = {"coffee": dict(N=300, P=120, K=280), "pepper": dict(N=250, P=150, K=200)}
SOIL = {"N": ("n", 0.21), "P": ("p", 15), "K": ("k", 135)}


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def num(v):
    """In số gọn: 41.0 -> 41, 4.50 -> 4.5."""
    return f"{v:g}"


def series(station, key, days=30):
    """Chuỗi tất định, điểm cuối bằng giá trị hiện tại của trạm."""
    seed = int(station["id"][1:])

    def wave(i):
        return sin(i / 3.1 + seed) * 0.7 + sin(i / 1.3 + seed * 2) * 0.3

    swing = METRICS[key]["swing"]
    return [station[key] + swing * (wave(i + 30 - days) - wave(29)) for i in range(days)]


def snapshot(station, back):
    """Số đo của trạm cách đây `back` ngày (0 = hôm nay)."""
    return station | {k: round(series(station, k)[29 - back], m["digits"]) for k, m in METRICS.items()}


def out_of_range(v, m):
    return v < m["lo"] or v > m["hi"]


def layers(s):
    """Đo 3 tầng vùng rễ hồ tiêu (thuyết minh tr.20): VWC, pH, EC. GIẢ LẬP từ số đo tầng mặt."""
    return [dict(depth=d, vwc=round(s["vwc"] + dv, 1), ph=round(s["ph"] + dp, 2), ec=round(s["ec"] + de, 2))
            for d, dv, dp, de in [("0–20 cm", 0, 0, 0), ("30 cm", 2.5, -0.1, -0.1), ("45 cm", 4.5, -0.2, -0.15)]]


def station_alerts(station):
    out = []
    for key, m in METRICS.items():
        v = station[key]
        if not out_of_range(v, m):
            continue
        high = v > m["hi"]
        text = f'{m["label"]} đang {"cao" if high else "thấp"}: {num(v)} {m["unit"]}, mức phù hợp là {num(m["lo"])} đến {num(m["hi"])}'
        level = "warn"
        if key == "vwc" and high and station["crop"] == "pepper":
            text = f"Gốc đang quá ẩm ({num(v)}%), tiêu dễ bị bệnh chết nhanh"
            level = "danger"
        if key == "ph" and not high:
            level = "danger"
        out.append(dict(stationId=station["id"], stationName=station["name"], metric=key, level=level, text=text))
    return out


def alerts(back=0, days=30):
    out = []
    for s in STATIONS:
        for a in station_alerts(snapshot(s, back)):
            m = METRICS[a["metric"]]
            bad = sum(out_of_range(round(v, m["digits"]), m) for v in series(s, a["metric"], days))
            out.append(a | {"badDays": bad})
    return sorted(out, key=lambda a: a["level"] != "danger")


def _stage_guard(s, stage):
    if stage == "bloom":
        if s["vwc"] < 30:
            return dict(ok=False, text=f'Cây đang ra hoa mà đất khô ({num(s["vwc"])}%). Tưới trước rồi hãy bón.')
        return dict(ok=True, text="Lúc ra hoa nên chú trọng lân. Đừng bón thêm đạm kẻo rụng hoa.")
    if stage == "fruit":
        if s["k"] < 120:
            return dict(ok=False, text=f'Cây đang nuôi quả cần nhiều kali mà đất lại thiếu ({num(s["k"])} mg/kg). Đừng bớt kali.')
        return dict(ok=True, text="Lúc nuôi quả, chia đạm và kali ra bón 2 đến 3 lần.")
    if s["om"] < 3.5:
        return dict(ok=False, text=f'Hái xong cần bồi lại đất, mà hữu cơ đang thấp ({num(s["om"])}%). Bón thêm phân hữu cơ.')
    return dict(ok=True, text="Hái xong thì tỉa cành, vùi cành lá xuống cho đất thêm màu.")


def recommend(s, stage):
    """Mô hình cộng tuyến minh hoạ: đóng góp của từng yếu tố cộng lại đúng bằng liều đề xuất."""
    doses = []
    for el, share in STAGES[stage].items():
        practice = PRACTICE[s["crop"]][el] * share
        base = practice * 0.8
        key, ref = SOIL[el]
        parts = [
            (f"{el} có sẵn trong đất", base * clamp(-(s[key] - ref) / ref * 0.35, -0.2, 0.2)),
            ("Chất hữu cơ (OM)", base * (3.5 - s["om"]) * 0.04),
            ("Độ chua (pH)", -base * 0.07 if s["ph"] < 4.5 else -base * 0.03 if s["ph"] > 5.5 else base * 0.02),
            ("Độ ẩm vùng rễ", -base * 0.1 if s["vwc"] > 40 else -base * 0.04 if s["vwc"] < 30 else base * 0.02),
        ]
        raw = base + sum(v for _, v in parts)
        # Rào chắn: giảm tối thiểu 15% so với tập quán, nhưng không dưới 55%.
        dose = clamp(raw, practice * 0.55, practice * 0.85)
        parts.append(("Rào chắn nông học", dose - raw))
        doses.append(dict(el=el, practice=practice, base=base, dose=dose, saving=1 - dose / practice,
                          parts=[dict(label=label, value=value) for label, value in parts]))

    limits = ", ".join(f'{d["el"]} {int(d["practice"] * 0.55 + 0.5)}–{int(d["practice"] * 0.85 + 0.5)}' for d in doses)
    guards = [
        _stage_guard(s, stage),
        dict(ok=True, text=f"Giai đoạn này chỉ nên bón trong khoảng (kg/ha): {limits}"),
        dict(ok=False, text=f'pH {num(s["ph"])} là quá chua. Bón vôi trước, đợi 2 đến 3 tuần rồi mới bón NPK.')
        if s["ph"] < 4.5 else dict(ok=True, text=f'pH {num(s["ph"])} chưa cần bón vôi gấp'),
        dict(ok=False, text=f'Đất đang ướt quá ({num(s["vwc"])}%). Khoan bón, khơi rãnh cho thoát nước đã.')
        if s["vwc"] > 40 else dict(ok=True, text=f'Độ ẩm {num(s["vwc"])}% là bón được'),
    ]
    return dict(doses=doses, guards=guards)


# Vườn của nông hộ trên app: số đo theo giao diện minh hoạ R04 trong thuyết minh.
GARDEN = dict(zip(_FIELDS, ("L1", "Vườn cà phê vối, Lâm Hà (Lô T1)", 1, "coffee", 11.8, 108.33,
                            4.85, 3.8, 0.212, 15, 135, 14.0, 32.4, 1.35, 24.2)))


def garden():
    n = recommend(GARDEN, "fruit")["doses"][0]
    advice = [f'Bớt {n["saving"] * 100:.0f}% đạm (N) so với mức bà con vẫn hay bón']
    if GARDEN["ph"] < 5.0:
        advice.append("Đất hơi chua (pH dưới 5,0), nên bón thêm vôi và phân hữu cơ")
    advice.append("Sau mưa to nhớ xem gốc cây có bị đọng nước không")
    return GARDEN | {
        "station": "Trạm IoT #04",
        "advice": advice,
        "confidence": 88,  # giả lập: chưa có mô hình nên chưa tính được độ tin cậy thật
        "leaf": "Ảnh chụp ngày 14/08: bệnh gỉ sắt chưa đáng lo. Lá hơi vàng vì đất chua.",
        "alerts": station_alerts(GARDEN),
    }
