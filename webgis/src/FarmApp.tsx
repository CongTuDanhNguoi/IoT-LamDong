// App cho nông hộ và cán bộ khuyến nông: web thích ứng di động tại /app, dùng chung backend với WebGIS.
import { useState } from 'react'
import type { FormEvent } from 'react'
import Advice from './Advice.tsx'
import { useApi } from './api.ts'
import type { Alert, Station } from './data.ts'
import './farm.css'

interface Garden extends Station {
  station: string
  advice: string[]
  confidence: number
  leaf: string
  alerts: Alert[]
}
interface Entry { id: number; time: string; kind: string; note: string; status: 'pending' | 'approved' | 'rejected'; comment: string }

// Biểu tượng nét đơn cho thanh điều hướng.
const TABS = [
  ['garden', 'Vườn', 'M4 11 12 4l8 7v9h-5v-6H9v6H4z'],
  ['alerts', 'Cảnh báo', 'M12 3a6 6 0 0 1 6 6v5l2 3H4l2-3V9a6 6 0 0 1 6-6zm-2 17h4'],
  ['advice', 'Bón phân', 'M5 19c0-8 5-13 14-14 0 9-5 14-14 14zm0 0 8-8'],
  ['diary', 'Nhật ký', 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4'],
] as const
type FarmTab = (typeof TABS)[number][0]
const STATUS = { pending: 'Đang chờ cán bộ xem', approved: 'Cán bộ đã duyệt', rejected: 'Cần sửa lại' }
const vi = (v: number, digits: number) => v.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })

async function post(path: string, body: unknown) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new Error(`API ${res.status}`)
}

// Mỗi số đo: thang hiển thị [min, max] và khoảng tốt [lo, hi].
const GAUGES = [
  { key: 'ph', label: 'Độ chua (pH)', unit: '', digits: 2, min: 3.5, max: 7, lo: 5, hi: 5.5, low: 'Hơi chua', high: 'Hơi kiềm' },
  { key: 'ec', label: 'Muối khoáng trong đất (EC)', unit: 'mS/cm', digits: 2, min: 0, max: 2, lo: 0.2, hi: 1.2, low: 'Hơi ít', high: 'Hơi nhiều' },
  { key: 'vwc', label: 'Độ ẩm đất', unit: '%', digits: 1, min: 10, max: 55, lo: 25, hi: 40, low: 'Đất khô', high: 'Quá ẩm' },
  { key: 'temp', label: 'Nhiệt độ đất', unit: '°C', digits: 1, min: 10, max: 38, lo: 18, hi: 28, low: 'Lạnh', high: 'Nóng' },
] as const

function Home({ garden, onDiary, onWhy }: { garden: Garden; onDiary: () => void; onWhy: () => void }) {
  const [photo, setPhoto] = useState('')
  return (
    <>
      <section className="card">
        <div className="card-head">
          <h2>Việc cần làm</h2>
          <span className="pill">Độ chắc {garden.confidence}% (giả lập)</span>
        </div>
        <ol className="todo">{garden.advice.map((a) => <li key={a}>{a}</li>)}</ol>
        <button className="btn ghost" onClick={onWhy}>Vì sao lại thế?</button>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Đất vườn hôm nay</h2>
          <span className="sub">Sâu 0–20 cm</span>
        </div>
        <dl className="gauges">
          {GAUGES.map((g) => {
            const v = garden[g.key]
            const state = v < g.lo ? g.low : v > g.hi ? g.high : 'Tốt'
            const at = (x: number) => `${Math.max(0, Math.min(1, (x - g.min) / (g.max - g.min))) * 100}%`
            return (
              <div key={g.key} className={state === 'Tốt' ? 'gauge' : 'gauge off'}>
                <dt>{g.label}</dt>
                <dd>
                  <b>{vi(v, g.digits)}<small> {g.unit}</small></b>
                  <span>{state}</span>
                </dd>
                <dd className="bar" aria-hidden="true">
                  <i className="good" style={{ left: at(g.lo), right: `calc(100% - ${at(g.hi)})` }} />
                  <i className="mark" style={{ left: at(v) }} />
                </dd>
              </div>
            )
          })}
        </dl>
      </section>

      <section className="card">
        <h2>Lá cây</h2>
        <p>{garden.leaf}</p>
        {photo && (
          <>
            <img className="leaf" src={photo} alt="Ảnh lá vừa chụp" />
            <p className="sub" role="status">Nhận được ảnh rồi. Bản demo chưa tự nhận ra bệnh được.</p>
          </>
        )}
        <label className="btn ghost file">
          Chụp ảnh lá
          <input type="file" accept="image/*" capture="environment"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhoto(URL.createObjectURL(f)) }} />
        </label>
      </section>

      <button className="btn" onClick={onDiary}>Ghi lại việc vừa làm</button>
    </>
  )
}

function Diary() {
  const [version, setVersion] = useState(0)
  const [officer, setOfficer] = useState(false)
  const [kind, setKind] = useState('Bón phân')
  const [note, setNote] = useState('')
  const [comments, setComments] = useState<Record<number, string>>({})
  const [failed, setFailed] = useState(false)
  const { data, error } = useApi<Entry[]>(`/api/diary?v=${version}`)

  const send = (path: string, body: unknown, done?: () => void) =>
    post(path, body).then(
      () => { setFailed(false); setVersion((v) => v + 1); done?.() },
      () => setFailed(true),
    )

  const add = (e: FormEvent) => {
    e.preventDefault()
    if (note.trim()) send('/api/diary', { kind, note }, () => setNote(''))
  }

  return (
    <>
      <div className="chips" role="group" aria-label="Vai trò">
        <button className="chip" aria-pressed={!officer} onClick={() => setOfficer(false)}>Nông hộ</button>
        <button className="chip" aria-pressed={officer} onClick={() => setOfficer(true)}>Cán bộ khuyến nông</button>
      </div>

      {!officer && (
        <form className="card entry" onSubmit={add}>
          <h2>Hôm nay làm gì ở vườn?</h2>
          <label>Việc
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option>Bón phân</option>
              <option>Tưới nước</option>
            </select>
          </label>
          <label>Làm cụ thể ra sao
            <textarea required maxLength={300} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: bón 100 kg NPK, 20 kg vôi" />
          </label>
          <button className="btn">Gửi cho cán bộ xem</button>
        </form>
      )}

      {(failed || error) && <p role="alert">Chưa gửi được. Lát nữa thử lại nhé.</p>}
      {data?.length === 0 && <p className="sub">{officer ? 'Chưa có ghi chép nào cần xem.' : 'Bà con chưa ghi gì.'}</p>}
      {data?.map((x) => (
        <article key={x.id} className="card">
          <p><b>{x.kind}</b> · <span className="sub">{x.time}</span></p>
          <p>{x.note}</p>
          <p className={`state ${x.status}`}>{STATUS[x.status]}{x.comment && `: ${x.comment}`}</p>
          {officer && x.status === 'pending' && (
            <div className="entry">
              <input aria-label="Nhắn cho nông hộ" maxLength={300} placeholder="Nhắn cho nông hộ (nếu cần)"
                value={comments[x.id] ?? ''} onChange={(e) => setComments({ ...comments, [x.id]: e.target.value })} />
              <div className="two">
                <button className="btn" onClick={() => send(`/api/diary/${x.id}/review`, { approved: true, comment: comments[x.id] ?? '' })}>Duyệt</button>
                <button className="btn ghost" onClick={() => send(`/api/diary/${x.id}/review`, { approved: false, comment: comments[x.id] ?? '' })}>Bảo sửa lại</button>
              </div>
            </div>
          )}
        </article>
      ))}
    </>
  )
}

export default function FarmApp() {
  const [tab, setTab] = useState<FarmTab>('garden')
  const { data: garden, error } = useApi<Garden>('/api/garden')
  const count = garden?.alerts.length ?? 0

  return (
    <div className="farm">
      {/* Đổi tab thì cuộn về đầu nhờ key. */}
      <div className="farm-body" key={tab}>
        {tab === 'garden' ? (
          <div className="hero">
            <img src="/vuon.jpg" alt="Nhóm nghiên cứu khảo sát vườn cà phê" />
            <div>
              <p>REMIT AIoT · Smart Farm</p>
              <h1>{garden?.name ?? 'Vườn của tôi'}</h1>
              {garden && <p className="live">{garden.station} đang đo, số đã chỉnh theo lab</p>}
            </div>
          </div>
        ) : (
          <h1 className="title">{TABS.find(([key]) => key === tab)![1]}</h1>
        )}
        <div className="stack">
          {error && <p role="alert">Chưa kết nối được máy chủ. Bật backend rồi tải lại trang nhé.</p>}
          {garden && tab === 'garden' && <Home garden={garden} onDiary={() => setTab('diary')} onWhy={() => setTab('advice')} />}
          {garden && tab === 'alerts' && (
            <>
              {garden.alerts.map((a) => (
                <section key={a.metric} className={`card note ${a.level}`}><h2>{a.level === 'danger' ? 'Nguy hiểm' : 'Để ý'}</h2><p>{a.text}</p></section>
              ))}
              <section className="card note"><h2>Khi trời mưa to</h2><p>Mưa xong ra xem rãnh quanh gốc có thoát nước không.</p></section>
            </>
          )}
          {garden && tab === 'advice' && <Advice station={garden} plain />}
          {tab === 'diary' && <Diary />}
          <p className="sub foot">Số liệu trong bản demo là giả lập.</p>
        </div>
      </div>
      <nav className="farm-tabs" aria-label="Chức năng">
        {TABS.map(([key, label, icon]) => (
          <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>
            <span className="icon">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon} /></svg>
              {key === 'alerts' && count > 0 && <em>{count}</em>}
            </span>
            {label}
          </button>
        ))}
      </nav>
    </div>
  )
}
