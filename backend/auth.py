"""Đăng nhập và phân quyền theo vai trò, khớp với sơ đồ use case (so-do/web-final, app-final, tong-quat-final).

Vai trò: qt = Quản trị tỉnh, kn = Khuyến nông, htx = HTX, nh = Nông hộ.
shortcut: tài khoản demo, mật khẩu và token nằm trong bộ nhớ và trong code.
Khi dùng thật: tài khoản trong PostgreSQL, mật khẩu băm (bcrypt), token JWT có hạn, khóa thiết bị lấy từ biến môi trường.
"""
import os
import secrets

from fastapi import Depends, Header, HTTPException

USERS: dict[str, dict] = {
    "quantri": {"password": "quantri123", "role": "qt", "name": "Quản trị tỉnh"},
    "khuyennong": {"password": "khuyennong123", "role": "kn", "name": "Cán bộ khuyến nông"},
    "htx": {"password": "htx123", "role": "htx", "name": "HTX Nam Ban"},
    "nonghodan": {"password": "nonghodan123", "role": "nh", "name": "Nông hộ Lâm Hà"},
}

ROLES = {"qt": "Quản trị tỉnh", "kn": "Khuyến nông", "htx": "HTX", "nh": "Nông hộ"}

# Quyền theo chức năng, lấy từ sơ đồ use case.
PERMS = {
    "stations": {"qt", "kn"},     # web: bản đồ 6 lớp, độ bất định, 08 trạm
    "accounts": {"qt"},           # web: quản lý tài khoản và phân quyền
    "export": {"qt"},             # web: xuất dữ liệu nghiên cứu (đã ẩn danh)
    "series": {"kn"},             # web: theo dõi chuỗi đo IoT đã hiệu chuẩn
    "alerts": {"kn", "nh"},       # web: cảnh báo ngưỡng vùng rễ, hồ tiêu; app: nhận cảnh báo
    "recommend": {"kn", "nh"},    # khuyến nghị bón phân, SHAP, rào chắn
    "leaf_compare": {"kn"},       # web: xem ảnh lá, đối chiếu với số đo đất
    "soil": {"nh", "htx"},        # app: xem chỉ số đất của vườn
    "region": {"nh", "htx", "kn"},  # app: bảng khuyến cáo bón phân theo vùng
    "leaf_analyze": {"nh"},       # app: chụp ảnh lá, phân tích bằng AI
    "diary_read": {"kn", "nh"},
    "diary_write": {"nh"},        # app: ghi nhật ký canh tác
    "diary_review": {"kn"},       # app: thẩm định nhật ký, hỗ trợ nông hộ từ xa
}

SCOPES = {
    "web": {"qt", "kn"},          # WebGIS tại trang chính
    "app": {"nh", "htx", "kn"},   # Ứng dụng nông hộ tại /app
}

TOKENS: dict[str, str] = {}  # token -> tên đăng nhập


def login(username: str, password: str, scope: str) -> dict:
    user = USERS.get(username)
    if not user or user["password"] != password:
        raise HTTPException(401, "Sai tên đăng nhập hoặc mật khẩu")
    # Chỉ cấp phiên cho vai trò được dùng trang đó; báo chung, không nêu vai trò.
    if user["role"] not in SCOPES[scope]:
        raise HTTPException(403, "Tài khoản này không dùng được trang này")
    token = secrets.token_urlsafe(32)
    TOKENS[token] = username
    return {"token": token, "role": user["role"], "name": user["name"]}


def current_user(authorization: str | None = Header(None)) -> dict:
    token = (authorization or "").removeprefix("Bearer ").strip()
    if token not in TOKENS:
        raise HTTPException(401, "Cần đăng nhập")
    return USERS[TOKENS[token]] | {"username": TOKENS[token]}


def allow(perm: str):
    """Dùng trong dependencies=[...] của route: chặn vai trò không có quyền."""
    def check(user: dict = Depends(current_user)) -> dict:
        if user["role"] not in PERMS[perm]:
            raise HTTPException(403, "Vai trò này không dùng được chức năng này")
        return user
    return check


IOT_KEY = os.environ.get("IOT_DEVICE_KEY", "iot-demo-key")  # shortcut: một khóa chung cho mọi trạm


def device_ok(key: str | None) -> None:
    if not secrets.compare_digest(key or "", IOT_KEY):
        raise HTTPException(401, "Thiết bị chưa được cấp khóa")
