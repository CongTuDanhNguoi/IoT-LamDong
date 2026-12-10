import { useState } from 'react'
import type { PointerEvent } from 'react'
import { STATIONS, METRICS } from './data.ts'
import { useApi } from './api.ts'
import type { Alert, Metric, MetricKey, Station } from './data.ts'

const W = 760, H = 300, PAD = { l: 44, r: 12, t: 12, b: 28 }
const END = new Date('2026-12-10').getTime()
const dayLabel = (back: number) => new Date(END - back * 864e5).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })

function Chart({ values, metric, back, onPick }: { values: number[]; metric: Metric; back: number; onPick: (back: number) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  const min = Math.min(...values, metric.lo), max = Math.max(...values, metric.hi)
  const pad = (max - min) * 0.12
  const x = (i: number) => PAD.l + (i / (values.length - 1)) * (W - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - (v - (min - pad)) / (max - min + 2 * pad)) * (H - PAD.t - PAD.b)
  const picked = Math.max(0, values.length - 1 - back)
  const i = Math.min(hover ?? picked, values.length - 1)

  const indexAt = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const t = ((e.clientX - r.left) / r.width * W - PAD.l) / (W - PAD.l - PAD.r)
    return Math.max(0, Math.min(values.length - 1, Math.round(t * (values.length - 1))))
  }

  return (
    <>
      <p className="reading">
        <b>{values[i].toFixed(metric.digits)} {metric.unit}</b>
        <span className="muted">ngày {dayLabel(values.length - 1 - i)}</span>
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" onPointerMove={(e) => setHover(indexAt(e))} onClick={(e) => onPick(values.length - 1 - indexAt(e as unknown as PointerEvent<SVGSVGElement>))} onPointerLeave={() => setHover(null)}
        role="img" aria-label={`${metric.label} ${values.length} ngày, hiện tại ${values.at(-1)!.toFixed(metric.digits)} ${metric.unit}`}>
        <rect x={PAD.l} width={W - PAD.l - PAD.r} y={y(metric.hi)} height={y(metric.lo) - y(metric.hi)} className="band" />
        {[metric.lo, metric.hi].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className="limit" />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end">{v}</text>
          </g>
        ))}
        <polyline className="line" points={values.map((v, n) => `${x(n)},${y(v)}`).join(' ')} />
        <line x1={x(i)} x2={x(i)} y1={PAD.t} y2={H - PAD.b} className="cursor" />
        <circle cx={x(i)} cy={y(values[i])} r="5" className="dot" />
        <text x={PAD.l} y={H - 6}>{dayLabel(values.length - 1)}</text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end">{dayLabel(0)}</text>
      </svg>
      <label className="day">
        Kéo để xem lại ngày trước: <b>{dayLabel(back)}</b>
        <input type="range" aria-valuetext={dayLabel(back)} min="0" max={values.length - 1} value={picked}
          onChange={(e) => onPick(values.length - 1 - Number(e.target.value))} />
      </label>
    </>
  )
}

export default function Monitor({ station, onSelect }: { station: Station; onSelect: (s: Station) => void }) {
  const [metricKey, setMetric] = useState<MetricKey>('vwc')
  const [days, setDays] = useState(30)
  const [pickedBack, setBack] = useState(0)
  const back = Math.min(pickedBack, days - 1)
  const metric = METRICS.find((m) => m.key === metricKey)!
  const { data: values, error } = useApi<number[]>(`/api/stations/${station.id}/series?metric=${metricKey}&days=${days}`)
  const alerts = useApi<Alert[]>(`/api/alerts?back=${back}&days=${days}`)
  const all = alerts.data ?? []

  return (
    <div className="split alerts-first">
      <section className="panel main-panel">
        <h2>Chuỗi đo tại {station.id} · {station.name}</h2>
        <p className="muted">Vùng xanh là mức tốt cho cây. Đường ra ngoài vùng xanh là cần chú ý. Số đã hiệu chuẩn Sensor-to-Lab.</p>
        <div className="toolbar">
          <div className="chips">
            {METRICS.map((m) => (
              <button key={m.key} className="chip" aria-pressed={m.key === metricKey} onClick={() => setMetric(m.key)}>{m.label}</button>
            ))}
          </div>
          <div className="chips">
            {[7, 30].map((d) => (
              <button key={d} className="chip" aria-pressed={d === days} onClick={() => setDays(d)}>{d} ngày</button>
            ))}
          </div>
        </div>
        {error && <p role="alert">Không kết nối được máy chủ.</p>}
        {values && <Chart values={values} metric={metric} back={back} onPick={setBack} />}
      </section>

      <aside className="side">
        <section className="panel">
          <h2>Cảnh báo vùng rễ{alerts.data && ` (${all.length})`}</h2>
          <p className="muted">Bấm vào cảnh báo để xem biểu đồ.</p>
          <ul className="alerts">
            {all.map((a) => {
              const original = STATIONS.find((s) => s.id === a.stationId)!
              return (
              <li key={a.stationId + a.metric}>
                <button className={`alert ${a.level}`} aria-current={a.stationId === station.id && a.metric === metricKey} onClick={() => { onSelect(original); setMetric(a.metric) }}>
                  <b>{a.level === 'danger' ? 'Nguy cơ' : 'Chú ý'} · {a.stationId} {a.stationName}</b>
                  <span>{a.text}</span>
                  <small>Vượt ngưỡng {a.badDays}/{days} ngày qua</small>
                </button>
              </li>
              )
            })}
            {alerts.error ? <li role="alert">Không tải được cảnh báo. Hãy tải lại trang.</li>
              : !alerts.data ? <li className="muted">Đang tải cảnh báo…</li>
              : !all.length && <li className="muted">Không có cảnh báo trong ngày này.</li>}
          </ul>
        </section>
      </aside>
    </div>
  )
}
