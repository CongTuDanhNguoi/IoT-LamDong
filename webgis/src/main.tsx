import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import MapView from './MapView.tsx'
import Monitor from './Monitor.tsx'
import Advice from './Advice.tsx'
import FarmApp from './FarmApp.tsx'
import Login from './Login.tsx'
import Compare from './Compare.tsx'
import { Accounts, Export } from './Admin.tsx'
import { STATIONS, CROPS } from './data.ts'
import type { Station, Tab } from './data.ts'
import { get, getSession, setSession, useApi } from './api.ts'
import type { Session } from './api.ts'
import './styles.css'
import './auth.css'
import './brand.css'

// Tab theo vai trò, lấy từ sơ đồ use case web-final.
const TABS_BY_ROLE: Record<string, [Tab, string][]> = {
  qt: [['map', 'Bản đồ'], ['accounts', 'Tài khoản'], ['export', 'Xuất dữ liệu']],
  kn: [['map', 'Bản đồ'], ['monitor', 'Quan trắc và cảnh báo'], ['advice', 'Khuyến nghị AI'], ['compare', 'Ảnh lá và nhật ký']],
}

function WebApp({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const tabs = TABS_BY_ROLE[session.role]
  const [tab, setTab] = useState<Tab>(tabs[0][0])
  const [station, setStation] = useState<Station | undefined>(STATIONS[0])
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    if (STATIONS.length) return
    get<Station[]>('/api/stations').then(
      (list) => { STATIONS.push(...list); setStation(list[0]) },
      () => setLoadError('Không tải được danh sách trạm. Hãy kiểm tra máy chủ rồi tải lại trang.'),
    )
  }, [])

  if (loadError) return <main role="alert">{loadError}</main>
  if (!station) return <main className="muted">Đang tải…</main>

  return (
    <>
      <header>
        <h1><img className="brand-logo" src="/brand/remit-logo.png" alt="Logo Viện REMIT" /> <span>WebGIS dinh dưỡng đất Lâm Đồng</span></h1>
        <nav aria-label="Chức năng">
          {tabs.map(([key, label]) => (
            <button key={key} className="tab" aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>{label}</button>
          ))}
        </nav>
        {tab !== 'accounts' && tab !== 'export' && (
          <label className="picker">
            Đang xem trạm
            <select value={station.id} onChange={(e) => setStation(STATIONS.find((s) => s.id === e.target.value)!)}>
              {STATIONS.map((s) => <option key={s.id} value={s.id}>{s.id}, {s.name}, {CROPS[s.crop]}</option>)}
            </select>
          </label>
        )}
        <span className="who">{session.name} <button className="tab" onClick={onLogout}>Đăng xuất</button></span>
      </header>
      <main>
        {tab === 'map' && <MapView station={station} onSelect={setStation} />}
        {tab === 'monitor' && <Monitor station={station} onSelect={setStation} />}
        {tab === 'advice' && <Advice station={station} />}
        {tab === 'compare' && <Compare station={station} />}
        {tab === 'accounts' && <Accounts />}
        {tab === 'export' && <Export />}
      </main>
      <footer>Bản demo dùng dữ liệu giả lập · Viện REMIT và Viện Khoa học sự sống (VAST)</footer>
    </>
  )
}

function Root() {
  const [session, setS] = useState<Session | null>(getSession())
  const valid = session && TABS_BY_ROLE[session.role] ? session : null
  if (!valid) {
    return (
      <Login title="WebGIS dinh dưỡng đất Lâm Đồng" scope="web" onDone={setS} />
    )
  }
  return <WebApp session={valid} onLogout={() => { setSession(null); setS(null) }} />
}

createRoot(document.getElementById('root')!).render(location.pathname.startsWith('/app') ? <FarmApp /> : <Root />)
