// Cán bộ khuyến nông: xem ảnh lá, đối chiếu với số đo đất, xem nhật ký canh tác.
import { useState } from 'react'
import { STATIONS } from './data.ts'
import { useApi } from './api.ts'

interface Entry { id: number; time: string; kind: string; note: string; status: 'pending' | 'approved' | 'rejected' }
const STATUS = { pending: 'chờ thẩm định', approved: 'đã duyệt', rejected: 'cần sửa lại' }
interface CompareData {
  stationId: string
  soil: { ph: number; om: number; vwc: number; ec: number; temp: number }
  leaf: { symptoms: string[]; severity: number; time: string; model: string } | null
  warnings: string[]
  layers: { depth: string; vwc: number; ph: number; ec: number }[]
}

export default function Compare() {
  const [station, setStation] = useState(STATIONS[0]?.id ?? '')
  const { data, error } = useApi<CompareData>(`/api/leaf/compare/${station}`)
  const diary = useApi<Entry[]>('/api/diary')
  return (
    <>
    <section className="panel">
      <h2>Đối chiếu ảnh lá với số đo đất</h2>
      <label>Trạm
        <select value={station} onChange={(e) => setStation(e.target.value)}>
          {STATIONS.map((s) => <option key={s.id} value={s.id}>{s.id} · {s.name}</option>)}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <p>Đất: pH {data.soil.ph}, hữu cơ {data.soil.om}%, độ ẩm {data.soil.vwc}%, EC {data.soil.ec} dS/m.</p>
          {data.leaf
            ? <p>Ảnh lá gần nhất ({data.leaf.time}): {data.leaf.symptoms.join(', ')}, mức {data.leaf.severity}%. <span className="muted">{data.leaf.model}</span></p>
            : <p className="muted">Chưa có ảnh lá nào của trạm này.</p>}
          <ul>{data.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          {data.layers.length > 0 && (
            <table className="table">
              <caption>Đo 3 tầng vùng rễ hồ tiêu (số giả lập)</caption>
              <thead><tr><th>Độ sâu</th><th>Độ ẩm (%)</th><th>pH</th><th>EC (dS/m)</th></tr></thead>
              <tbody>{data.layers.map((x) => <tr key={x.depth}><td>{x.depth}</td><td>{x.vwc}</td><td>{x.ph}</td><td>{x.ec}</td></tr>)}</tbody>
            </table>
          )}
        </>
      )}
    </section>
    <section className="panel">
      <h2>Nhật ký canh tác của nông hộ</h2>
      <p className="muted">Thẩm định và hỗ trợ nông hộ trên ứng dụng Smart Farm.</p>
      {diary.error && <p role="alert">{diary.error}</p>}
      {diary.data?.length === 0 && <p className="muted">Chưa có ghi chép nào.</p>}
      <ul>{diary.data?.map((x) => <li key={x.id}>{x.time} · {x.kind}: {x.note} ({STATUS[x.status]})</li>)}</ul>
    </section>
    </>
  )
}
