// Cán bộ khuyến nông: xem ảnh lá, đối chiếu với số đo đất, xem nhật ký canh tác.
import { useApi } from './api.ts'
import type { Station } from './data.ts'

interface Entry { id: number; time: string; kind: string; note: string; status: 'pending' | 'approved' | 'rejected' }
const STATUS = { pending: 'Chờ thẩm định', approved: 'Đã duyệt', rejected: 'Cần sửa lại' }
interface CompareData {
  stationId: string
  soil: { ph: number; om: number; vwc: number; ec: number; temp: number }
  leaf: { symptoms: string[]; severity: number; time: string; model: string } | null
  warnings: string[]
  layers: { depth: string; vwc: number; ph: number; ec: number }[]
}

export default function Compare({ station }: { station: Station }) {
  const { data, error } = useApi<CompareData>(`/api/leaf/compare/${station.id}`)
  const diary = useApi<Entry[]>('/api/diary')
  return (
    <>
    <section className="panel">
      <h2>Ảnh lá và số đo đất tại {station.name}</h2>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status" className="muted">Đang tải…</p>}
      {data && (
        <>
          <h3>Kết luận đối chiếu</h3>
          <ul className="guards">{data.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          <h3>Ảnh lá gần nhất</h3>
          {data.leaf
            ? <p>{data.leaf.symptoms.join(', ')} · mức độ {data.leaf.severity}% · chụp {data.leaf.time} <span className="muted">(kết quả giả lập)</span></p>
            : <p className="muted">Chưa có ảnh lá nào của trạm này.</p>}
          <p className="muted">Đất tại trạm: pH {data.soil.ph}, hữu cơ {data.soil.om}%, độ ẩm {data.soil.vwc}%, EC {data.soil.ec} dS/m.</p>
          {data.layers.length > 0 && (
            <table className="table">
              <caption>Đo ở 3 độ sâu quanh rễ hồ tiêu (số giả lập)</caption>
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
      {!diary.data && !diary.error && <p role="status" className="muted">Đang tải…</p>}
      {diary.data?.length === 0 && <p className="muted">Chưa có ghi chép nào.</p>}
      {!!diary.data?.length && (
        <table className="table">
          <thead><tr><th>Ngày</th><th>Công việc</th><th>Ghi chú</th><th>Trạng thái</th></tr></thead>
          <tbody>{diary.data.map((x) => <tr key={x.id}><td>{x.time}</td><td>{x.kind}</td><td>{x.note}</td><td>{STATUS[x.status]}</td></tr>)}</tbody>
        </table>
      )}
    </section>
    </>
  )
}
