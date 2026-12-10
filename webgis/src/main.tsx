import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import MapView from './MapView.tsx'
import Monitor from './Monitor.tsx'
import Advice from './Advice.tsx'
import FarmApp from './FarmApp.tsx'
import { STATIONS, CROPS } from './data.ts'
import type { Station, Tab } from './data.ts'
import { get } from './api.ts'
import './styles.css'

const TABS: [Tab, string][] = [
  ['map', 'Bản đồ'],
  ['monitor', 'Quan trắc'],
  ['advice', 'Khuyến nghị AI'],
  ['kpi', 'Nghiệm thu R04'],
]

const KPIS = [
  ['≥ 100', 'người dùng đồng thời', 'Đo bằng kiểm thử tải (k6) khi có máy chủ'],
  ['95%', 'truy vấn dưới 500 ms', 'Đo trên API thật với PostGIS'],
  ['100%', 'mã nguồn bàn giao cho tỉnh', 'Kèm tài liệu quản trị hệ thống'],
]

const ARCH = [
  ['1. Nguồn dữ liệu', 'IoT MQTT/TLS, ảnh lá 8MP và smartphone, lớp GIS Sentinel-2, kết quả lab ISO 17025, nhật ký nông hộ.'],
  ['2. Backend xử lý', 'FastAPI và Mosquitto MQTT Broker, kiến trúc Modular Monolith, API chuẩn hóa kết nối mô hình AI và CV.'],
  ['3. Lưu trữ không gian', 'PostgreSQL và PostGIS lưu dữ liệu 45 vườn, chuỗi cảm biến, ảnh lá và từ điển siêu dữ liệu.'],
  ['4. Giao diện người dùng', 'React, TypeScript và MapLibre GL JS, dùng được trên máy tính và điện thoại.'],
]

function Kpi() {
  return (
    <section className="panel kpi">
      <h2>Chỉ tiêu nghiệm thu nền tảng số</h2>
      <p className="muted">Đây là cam kết mục tiêu. Bản demo chưa có máy chủ nên chưa đo.</p>
      <div className="kpis">
        {KPIS.map(([n, what, how]) => (
          <div key={what}><b>{n}</b><span>{what}</span><small>{how}</small></div>
        ))}
      </div>
      <h3>Kiến trúc phần mềm mở dự kiến</h3>
      <ol className="arch">
        {ARCH.map(([name, what]) => <li key={name}><b>{name}</b><span>{what}</span></li>)}
      </ol>
    </section>
  )
}

function App() {
  const [tab, setTab] = useState<Tab>('map')
  const [station, setStation] = useState(STATIONS[0])

  return (
    <>
      <header>
        <h1>WebGIS dinh dưỡng đất <span>Lâm Đồng</span></h1>
        <nav aria-label="Chức năng">
          {TABS.map(([key, label]) => (
            <button key={key} className="tab" aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>{label}</button>
          ))}
        </nav>
        <label className="picker">
          Trạm
          <select value={station.id} onChange={(e) => setStation(STATIONS.find((s) => s.id === e.target.value)!)}>
            {STATIONS.map((s) => <option key={s.id} value={s.id}>{s.id} · {s.name} · {CROPS[s.crop]}</option>)}
          </select>
        </label>
      </header>
      <main>
        {tab === 'map' && <MapView station={station} onSelect={setStation} onOpen={setTab} />}
        {tab === 'monitor' && <Monitor station={station} onSelect={setStation} />}
        {tab === 'advice' && <Advice station={station} />}
        {tab === 'kpi' && <Kpi />}
      </main>
      <footer>Bản demo dùng dữ liệu giả lập · Viện REMIT và Viện Khoa học sự sống (VAST)</footer>
    </>
  )
}

const root = createRoot(document.getElementById('root')!)
if (location.pathname.startsWith('/app')) {
  root.render(<FarmApp />)
} else {
  get<Station[]>('/api/stations').then(
    (stations) => { STATIONS.push(...stations); root.render(<App />) },
    () => root.render(<main role="alert">Không kết nối được máy chủ. Hãy chạy backend rồi tải lại trang.</main>),
  )
}
