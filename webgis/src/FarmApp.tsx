// App cho nông hộ, HTX và cán bộ khuyến nông: web thích ứng di động tại /app, dùng chung backend với WebGIS.
// Chức năng theo vai trò, lấy từ sơ đồ use case app-final.
import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import Advice from './Advice.tsx'
import Login from './Login.tsx'
import { getSession, post, setSession, useApi } from './api.ts'
import type { ApiError, Session } from './api.ts'
import type { Alert, Crop, Station } from './data.ts'
import { CROPS } from './data.ts'
import './farm.css'
import './auth.css'

interface Garden extends Station {
  station: string
  // HTX chỉ nhận chỉ số đất, nên các mục dưới có thể vắng.
  advice?: string[]
  confidence?: number
  leaf?: string
  alerts?: Alert[]
}
interface Message { id: number; time: string; from: string; text: string }
interface Entry { id: number; time: string; kind: string; note: string; status: 'pending' | 'approved' | 'rejected'; comment: string }
interface RegionData { cluster: number; crop: Crop; stations: number; soil: Record<(typeof GAUGES)[number]['key'], number>; doses: { el: string; dose: number; saving: number }[]; guards: string[] }
interface LeafResult { symptoms: string[]; severity: number; model: string; time: string; crossCheck?: string[] }

type FarmTab = 'garden' | 'alerts' | 'advice' | 'leaf' | 'diary' | 'support' | 'region'

// Biểu tượng nét đơn cho thanh điều hướng.
const ICON: Record<FarmTab, [string, string]> = {
  garden: ['Vườn', 'M4 11 12 4l8 7v9h-5v-6H9v6H4z'],
  alerts: ['Cảnh báo', 'M12 3a6 6 0 0 1 6 6v5l2 3H4l2-3V9a6 6 0 0 1 6-6zm-2 17h4'],
  advice: ['Bón phân', 'M5 19c0-8 5-13 14-14 0 9-5 14-14 14zm0 0 8-8'],
  leaf: ['Ảnh lá', 'M12 3c4 4 6 7 6 11a6 6 0 0 1-12 0c0-4 2-7 6-11z'],
  // Vùng là bảng khuyến cáo theo vùng cho nông hộ không lắp trạm.
  diary: ['Nhật ký', 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4'],
  support: ['Nhắn tin', 'M4 5h16v11H10l-5 4v-4H4z'],
  region: ['Vùng', 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zm0-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
}
const TABS_BY_ROLE: Record<string, FarmTab[]> = {
  nh: ['garden', 'alerts', 'advice', 'leaf', 'diary', 'region'],
  htx: ['garden', 'region'],
  kn: ['diary', 'support', 'region'],
}
const FARM_ROLES = Object.keys(TABS_BY_ROLE)
const STATUS = { pending: 'Đang chờ cán bộ xem', approved: 'Cán bộ đã duyệt', rejected: 'Cần sửa lại' }
const vi = (v: number, digits: number) => v.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits })

// Mỗi số đo: thang hiển thị [min, max] và khoảng tốt [lo, hi].
const GAUGES = [
  { key: 'ph', label: 'Độ chua (pH)', unit: '', digits: 2, min: 3.5, max: 7, lo: 5, hi: 5.5, low: 'Hơi chua', high: 'Hơi kiềm' },
  { key: 'ec', label: 'Muối khoáng trong đất (EC)', unit: 'mS/cm', digits: 2, min: 0, max: 2, lo: 0.2, hi: 1.2, low: 'Hơi ít', high: 'Hơi nhiều' },
  { key: 'vwc', label: 'Độ ẩm đất', unit: '%', digits: 1, min: 10, max: 55, lo: 25, hi: 40, low: 'Đất khô', high: 'Quá ẩm' },
  { key: 'temp', label: 'Nhiệt độ đất', unit: '°C', digits: 1, min: 10, max: 38, lo: 18, hi: 28, low: 'Lạnh', high: 'Nóng' },
] as const

const rate = (g: (typeof GAUGES)[number], v: number) => (v < g.lo ? g.low : v > g.hi ? g.high : 'Tốt')

function Gauges({ soil }: { soil: Record<(typeof GAUGES)[number]['key'], number> }) {
  return (
    <dl className="gauges">
      {GAUGES.map((g) => {
        const v = soil[g.key]
        const state = rate(g, v)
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
  )
}

// HTX không có khuyến nghị, nên tóm tắt chính các chỉ số đất thành một câu đọc ngay được.
function SoilSummary({ garden }: { garden: Garden }) {
  const off = GAUGES.filter((g) => rate(g, garden[g.key]) !== 'Tốt')
  return (
    <section className="card focus">
      <h2>{off.length ? `${off.length} chỉ số đất cần để ý` : 'Đất đang tốt'}</h2>
      <p className="big"><b>{GAUGES.length - off.length}/{GAUGES.length}</b> chỉ số ở mức tốt</p>
      {off.length > 0 && (
        <ul className="offs">
          {off.map((g) => <li key={g.key}><span>{g.label}</span><b>{rate(g, garden[g.key])}</b></li>)}
        </ul>
      )}
    </section>
  )
}

function Hero({ title, line }: { title: string; line: string }) {
  return (
    <div className="hero">
      <img src="/vuon.jpg" alt="Nhóm nghiên cứu khảo sát vườn cà phê" />
      <div>
        <h1>{title}</h1>
        <p className="live">{line}</p>
      </div>
    </div>
  )
}

function Home({ garden, onDiary, onWhy, onAlerts, onRegion }: { garden: Garden; onDiary: () => void; onWhy: () => void; onAlerts: () => void; onRegion: () => void }) {
  return (
    <>
      <Hero title={garden.name} line="Máy đo trong vườn đang chạy" />
      {!!garden.alerts?.length && (
        <button className="btn alarm" onClick={onAlerts}>⚠ Có {garden.alerts.length} cảnh báo. Bấm để xem</button>
      )}
      {!garden.advice && <SoilSummary garden={garden} />}
      {garden.advice && (
        <section className="card focus">
          <h2>Việc cần làm</h2>
          <ol className="todo">{garden.advice.map((a) => <li key={a}>{a}</li>)}</ol>
          <button className="btn ghost" onClick={onWhy}>Vì sao lại thế?</button>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Đất vườn hôm nay</h2>
          <span className="sub">Sâu 0–20 cm</span>
        </div>
        <Gauges soil={garden} />
      </section>

      {garden.leaf && (
        <section className="card">
          <h2>Lá cây</h2>
          <p>{garden.leaf}</p>
        </section>
      )}

      {garden.advice
        ? <button className="btn" onClick={onDiary}>Ghi lại việc vừa làm</button>
        : <button className="btn" onClick={onRegion}>Xem khuyến cáo bón phân theo vùng</button>}
    </>
  )
}

// Chụp ảnh lá gửi lên máy chủ để phân tích. shortcut: kết quả hiện tại là giả lập.
function Leaf() {
  const [preview, setPreview] = useState('')
  const [result, setResult] = useState<LeafResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const pick = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      const url = String(reader.result)
      setPreview(url)
      setResult(null)
      setBusy(true)
      setError('')
      post<LeafResult>('/api/leaf/analyze', { station_id: 'L1', image_b64: url.split(',')[1] }).then(
        (r) => { setResult(r); setBusy(false) },
        (e: ApiError) => { setError(e.message); setBusy(false) },
      )
    }
    reader.readAsDataURL(file)
  }

  return (
    <>
      <p>Chụp gần một chiếc lá bị bệnh, chỗ đủ sáng.</p>
      <label className="btn file shoot">
        {preview ? '📷 Chụp lại' : '📷 Chụp ảnh lá'}
        <input type="file" accept="image/*" capture="environment" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = '' }} />
      </label>
      {preview && <img className="leaf" src={preview} alt="Ảnh lá vừa chụp" />}
      {busy && <p className="sub" role="status">Đang phân tích ảnh…</p>}
      {error && <p role="alert">{error}</p>}
      {result && (
        <section className="card">
          <h2>Kết quả: {result.symptoms.join(', ')}</h2>
          {result.severity > 0 && <p>Mức độ: {result.severity}%</p>}
          {result.crossCheck?.map((w) => <p key={w}>{w}</p>)}
          <p className="sub">Đây là kết quả thử, chưa phải chẩn đoán thật. Hỏi cán bộ trước khi phun thuốc.</p>
        </section>
      )}
    </>
  )
}

const QUICK = ['Nhớ khơi rãnh trước mưa', 'Chưa nên bón, chờ đất ráo', 'Chụp thêm ảnh lá giúp cán bộ']

// Hỗ trợ từ xa: cán bộ gửi lời nhắn, nông hộ đọc.
function Support({ officer }: { officer: boolean }) {
  const [version, setVersion] = useState(0)
  const [text, setText] = useState('')
  const [failed, setFailed] = useState('')
  const { data, error } = useApi<Message[]>(`/api/support?v=${version}`)

  const send = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    post('/api/support', { text }).then(
      () => { setText(''); setFailed(''); setVersion((v) => v + 1) },
      (err: ApiError) => setFailed(err.message),
    )
  }

  if (!officer && !data?.length && !error) return null
  return (
    <section className="card entry">
      <h2>{officer ? 'Hỗ trợ nông hộ từ xa' : 'Cán bộ nhắn bà con'}</h2>
      {officer && (
        <form className="entry" onSubmit={send}>
          <div className="chips" role="group" aria-label="Câu viết sẵn">
            {QUICK.map((q) => <button type="button" key={q} className="chip" onClick={() => setText(q)}>{q}</button>)}
          </div>
          <label>Lời nhắn
            <textarea required maxLength={500} rows={2} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <button className="btn">Gửi lời nhắn</button>
        </form>
      )}
      {(failed || error) && <p role="alert">{failed || error}</p>}
      {officer && !!data?.length && <h3>Đã gửi</h3>}
      {data?.map((m) => <p key={m.id} className="msg">{m.text}<span className="sub">{m.from}, {m.time}</span></p>)}
    </section>
  )
}

function Diary({ role }: { role: string }) {
  const [version, setVersion] = useState(0)
  const [kind, setKind] = useState('Bón phân')
  const [note, setNote] = useState('')
  const [comments, setComments] = useState<Record<number, string>>({})
  const [failed, setFailed] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const { data, error } = useApi<Entry[]>(`/api/diary?v=${version}`)
  const officer = role === 'kn'
  const [filter, setFilter] = useState<Entry['status']>('pending')
  const shown = officer ? data?.filter((x) => x.status === filter) : data

  const send = (path: string, body: unknown, done?: () => void) =>
    post(path, body).then(
      () => { setFailed(''); setVersion((v) => v + 1); done?.() },
      (e: ApiError) => setFailed(e.message),
    )

  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!note.trim() || busy) return
    setBusy(true)
    setSent(false)
    send('/api/diary', { kind, note }, () => { setNote(''); setSent(true) }).finally(() => setBusy(false))
  }

  return (
    <>
      {officer && (
        <div className="counts" role="group" aria-label="Lọc nhật ký">
          {([['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Cần sửa']] as const).map(([key, label]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              <b>{data ? data.filter((x) => x.status === key).length : '–'}</b>
              {label}
            </button>
          ))}
        </div>
      )}
      {!officer && (
        <form className="card entry" onSubmit={add}>
          <h2>Hôm nay làm gì ở vườn?</h2>
          <div className="two" role="group" aria-label="Việc đã làm">
            {['Bón phân', 'Tưới nước'].map((k) => (
              <button type="button" key={k} className={kind === k ? 'btn' : 'btn ghost'} aria-pressed={kind === k} onClick={() => setKind(k)}>
                {kind === k && '✓ '}{k}
              </button>
            ))}
          </div>
          <label>Làm cụ thể ra sao
            <textarea required maxLength={300} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'Bón phân' ? 'Ví dụ: bón 100 kg NPK, 20 kg vôi' : 'Ví dụ: tưới 2 tiếng buổi sáng'} />
          </label>
          <button className="btn" disabled={busy}>{busy ? 'Đang gửi…' : 'Gửi cho cán bộ xem'}</button>
          {sent && <p role="status" className="state approved">✓ Đã gửi. Cán bộ sẽ xem.</p>}
        </form>
      )}
      {!officer && <Support officer={false} />}

      {(failed || error) && <p role="alert">{failed || error}</p>}
      {shown?.length === 0 && (officer
        ? <section className="card empty"><h2>{filter === 'pending' ? '✓ Không còn gì chờ duyệt' : 'Chưa có ghi chép nào'}</h2><p className="sub">Nông hộ gửi nhật ký thì sẽ hiện ở đây.</p></section>
        : <p className="sub">Bà con chưa ghi gì.</p>)}
      {shown?.map((x) => (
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

// Bảng khuyến cáo theo vùng: HTX, nông hộ không lắp trạm và cán bộ khuyến nông.
function Region() {
  const { data, error } = useApi<RegionData[]>('/api/regions/advice')
  if (error) return <p role="alert">{error}</p>
  if (!data) return <p className="sub">Đang tải…</p>
  return (
    <>
      {data.map((r) => (
        <section key={r.cluster} className="card">
          <h2>Vùng {r.cluster}: {CROPS[r.crop]}</h2>
          <p className="sub">Mức chung cho cả vùng, vườn nhà có thể khác. Lượng phân tính cho một héc-ta.</p>
          <dl className="region-doses">
            {r.doses.map((d) => (
              <div key={d.el}>
                <dt>{{ N: 'Đạm', P: 'Lân', K: 'Kali' }[d.el] ?? d.el}</dt>
                <dd><b>{d.dose} kg</b><span className="sub">{d.saving >= 0 ? 'bớt' : 'thêm'} {Math.abs(d.saving)}%</span></dd>
              </div>
            ))}
          </dl>
          <h3>Nhớ trước khi bón</h3>
          <ul className="remind">{r.guards.map((g) => <li key={g}>{g}</li>)}</ul>
          <details className="why">
            <summary>Xem số đo đất của vùng</summary>
            <Gauges soil={r.soil} />
          </details>
        </section>
      ))}
    </>
  )
}

function Shell({ session, tab, setTab, tabs, title, count, onLogout, children }: {
  session: Session; tab: FarmTab; setTab: (t: FarmTab) => void; tabs: FarmTab[]; title: string; count: number; onLogout: () => void; children: ReactNode
}) {
  return (
    <div className="farm">
      <div className="farm-body" key={tab}>
        {title && <h1 className="title">{title}</h1>}
        <div className="stack">
          {children}
          <p className="sub foot">{session.name} · Số liệu trong bản demo là giả lập.</p>
          <button className="btn ghost" onClick={() => confirm('Thoát khỏi app? Lần sau phải nhập lại mật khẩu.') && onLogout()}>Đăng xuất</button>
        </div>
      </div>
      <nav className="farm-tabs" aria-label="Chức năng">
        {tabs.map((key) => (
          <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}
            aria-label={key === 'alerts' && count > 0 ? `Cảnh báo, ${count} mục` : undefined}>
            <span className="icon">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[key][1]} /></svg>
              {key === 'alerts' && count > 0 && <em>{count}</em>}
            </span>
            {ICON[key][0]}
          </button>
        ))}
      </nav>
    </div>
  )
}

// Nông hộ và HTX: có thửa đất, nên tải chỉ số vườn.
function Land({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const tabs = TABS_BY_ROLE[session.role]
  const [tab, setTab] = useState<FarmTab>(tabs[0])
  const { data: garden, error } = useApi<Garden>('/api/garden')
  const count = garden?.alerts?.length ?? 0
  const title = tab === 'garden' ? '' : ICON[tab][0]

  return (
    <Shell session={session} tab={tab} setTab={setTab} tabs={tabs} title={title} count={count} onLogout={onLogout}>
      {error && <p role="alert">Chưa lấy được số liệu. Bà con kiểm tra sóng điện thoại rồi thử lại.</p>}
      {error && <button className="btn" onClick={() => location.reload()}>Thử lại</button>}
      {!garden && !error && ['garden', 'alerts', 'advice'].includes(tab) && <p className="sub" role="status">Đang tải vườn…</p>}
      {garden && tab === 'garden' && <Home garden={garden} onDiary={() => setTab('diary')} onWhy={() => setTab('advice')} onAlerts={() => setTab('alerts')} onRegion={() => setTab('region')} />}
      {garden && tab === 'alerts' && (
        <>
          {garden.alerts?.map((a) => (
            <section key={a.metric} className={`card note ${a.level}`}><h2>{a.level === 'danger' ? 'Nguy hiểm' : 'Để ý'}</h2><p>{a.text}</p></section>
          ))}
          <section className="card note"><h2>Khi trời mưa to</h2><p>Mưa xong ra xem rãnh quanh gốc có thoát nước không.</p></section>
        </>
      )}
      {garden && tab === 'advice' && <Advice station={garden} plain />}
      {tab === 'leaf' && <Leaf />}
      {tab === 'diary' && <Diary role={session.role} />}
      {tab === 'region' && <Region />}
    </Shell>
  )
}

// Cán bộ khuyến nông: thẩm định, nhắn hỗ trợ nông hộ và xem bảng khuyến cáo theo vùng.
function Officer({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const [tab, setTab] = useState<FarmTab>('diary')
  const title = tab === 'diary' ? '' : tab === 'support' ? 'Nhắn nông hộ' : 'Khuyến cáo theo vùng'
  return (
    <Shell session={session} tab={tab} setTab={setTab} tabs={TABS_BY_ROLE.kn} title={title} count={0} onLogout={onLogout}>
      {tab === 'diary' && (
        <>
          <Hero title="Thẩm định nhật ký" line={session.name} />
          <Diary role={session.role} />
        </>
      )}
      {tab === 'support' && <Support officer />}
      {tab === 'region' && <Region />}
    </Shell>
  )
}

export default function FarmApp() {
  const [session, setS] = useState<Session | null>(getSession())
  const valid = session && FARM_ROLES.includes(session.role) ? session : null
  const logout = () => { setSession(null); setS(null) }
  if (!valid) {
    return <Login title="Smart Farm" scope="app" onDone={setS} />
  }
  return valid.role === 'kn' ? <Officer session={valid} onLogout={logout} /> : <Land session={valid} onLogout={logout} />
}
