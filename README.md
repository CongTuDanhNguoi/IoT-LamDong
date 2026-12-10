# Dinh dưỡng đất Lâm Đồng (demo)

```
backend/   FastAPI. Số liệu giả lập và toàn bộ nghiệp vụ (logic.py)
webgis/    Web: React + TypeScript + MapLibre
app/       App điện thoại: React Native (Expo)

web ─┐
     ├──> backend :8000
app ─┘
```

## Chạy bằng Docker (chỉ cần Docker Desktop)

```powershell
docker compose up -d --build
```

Mở http://localhost:8080. Cổng này mở cả cho máy khác cùng mạng; chỉ dùng ở mạng tin cậy. Đổi cổng: đặt `$env:WEB_PORT=8085` trước khi chạy.

App Expo chạy ngoài Docker và gọi API qua cùng cổng đó (thay `192.168.1.10` bằng IP máy tính):

```powershell
$env:EXPO_PUBLIC_API_URL="http://192.168.1.10:8080"; npm --prefix app start
```

Tắt:

```powershell
docker compose down
```

## Cài lần đầu (chạy không cần Docker)

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm --prefix webgis install
npm --prefix app install
```

## Chạy (mỗi lệnh một cửa sổ terminal, đứng ở thư mục này)

1. Backend. `--host 0.0.0.0` để điện thoại cùng Wi-Fi gọi được; chỉ dùng ở mạng tin cậy.

```powershell
backend\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000
```

2. Web, mở http://localhost:5173

```powershell
npm --prefix webgis run dev
```

3. App: cài **Expo Go** trên điện thoại rồi quét mã QR hiện ra.

```powershell
npm --prefix app start
```

## Kiểm tra

```powershell
cd backend; .venv\Scripts\python.exe test_api.py
```

## App nông hộ (web trên điện thoại)

Mở `http://localhost:8080/app` (Docker) hoặc `http://localhost:5173/app` (chạy dev). Trên điện thoại cùng Wi-Fi: `http://<IP máy tính>:8080/app`.
Nhật ký chỉ lưu trong bộ nhớ và chưa có đăng nhập.
