import { useState } from 'react'
import { CROPS, STAGES } from './data.ts'
import { useApi } from './api.ts'
import type { Nutrient, Recommendation, StageKey, Station } from './data.ts'

const NAMES: Record<Nutrient, string> = { N: 'Đạm (N)', P: 'Lân (P)', K: 'Kali (K)' }
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`

// plain: lời bình dân cho app nông hộ; web giữ thuật ngữ theo thuyết minh.
export default function Advice({ station, plain = false }: { station: Station; plain?: boolean }) {
  const t = (term: string, simple: string) => (plain ? simple : term)
  const [stage, setStage] = useState<StageKey>('fruit')
  const [el, setEl] = useState<Nutrient>('N')
  const { data, error } = useApi<Recommendation>(`/api/stations/${station.id}/recommendation?stage=${stage}`)
  if (error) return <p role="alert">{t('Không kết nối được máy chủ.', 'Chưa kết nối được máy chủ.')}</p>
  if (!data) return <p className="muted">{t('Đang tải khuyến nghị…', 'Đang tính lượng phân…')}</p>
  const { doses, guards } = data
  const d = doses.find((x) => x.el === el)!
  const biggest = Math.max(...d.parts.map((p) => Math.abs(p.value)), 1)
  const blocked = guards.filter((g) => !g.ok).length
  const nutrient = NAMES[d.el].split(' ')[0].toLowerCase()
  const why = (
    <>
      <p className="muted">Thanh xanh: làm tăng lượng phân. Thanh cam: làm giảm.</p>
      <div className="shap">
        <div className="shap-row total"><span>{t('Liều ban đầu', 'Mức tính ban đầu')}</span><span /><b>{d.base.toFixed(1)}</b></div>
        {d.parts.map((p) => (
          <div className="shap-row" key={p.label}>
            <span>{p.label === 'Rào chắn nông học' ? t(p.label, 'Giới hạn an toàn') : p.label}</span>
            <span className="track">
              <i className={p.value < 0 ? 'neg' : 'pos'} style={{ width: `${Math.abs(p.value) / biggest * 50}%` }} />
            </span>
            <b>{signed(p.value)}</b>
          </div>
        ))}
        <div className="shap-row total"><span>{t('Liều đề xuất', 'Mức nên bón')}</span><span /><b>{d.dose.toFixed(1)}</b></div>
      </div>
    </>
  )

  return (
    <div className="split">
      <section className="panel main-panel">
        <h2>{t(`Liều bón cho ${CROPS[station.crop].toLowerCase()} tại ${station.name}`, `Lượng phân nên bón cho ${CROPS[station.crop].toLowerCase()}`)}</h2>
        <div className="toolbar">
          <div className="chips" role="group" aria-label="Giai đoạn cây">
            {STAGES.map((s) => (
              <button key={s.key} className="chip" aria-pressed={s.key === stage} onClick={() => setStage(s.key)}>{s.label}</button>
            ))}
          </div>
        </div>

        <div className="doses">
          {doses.map((x) => (
            <button key={x.el} className="dose" aria-pressed={x.el === el} onClick={() => setEl(x.el)}>
              <span>{NAMES[x.el]}</span>
              <b>{x.dose.toFixed(0)} <small>kg/ha</small></b>
              <span className="save">{x.saving >= 0 ? t('giảm', 'bớt') : t('tăng', 'thêm')} {Math.abs(x.saving * 100).toFixed(0)}% so với {x.practice.toFixed(0)}{t(' kg đang bón', ' hay bón')}</span>
            </button>
          ))}
        </div>

        {plain ? (
          <details className="why">
            <summary>Xem vì sao nên bón {d.dose.toFixed(0)} kg {nutrient}</summary>
            {why}
          </details>
        ) : (
          <>
            <h3>Vì sao đề xuất {d.dose.toFixed(0)} kg {nutrient}? (giải thích SHAP)</h3>
            {why}
          </>
        )}
      </section>

      <aside className={plain && blocked ? 'side first' : 'side'}>
        <section className="panel">
          <h2>{t('Kiểm tra an toàn (rào chắn nông học)', 'Kiểm tra an toàn trước khi bón')}</h2>
          <ul className="guards">
            {guards.map((g) => (
              <li key={g.text} className={g.ok ? 'ok' : 'stop'}>
                <b>{g.ok ? t('Đạt', 'Ổn') : t('Cần xử lý', 'Phải xử lý trước')}</b>
                <span>{g.text}</span>
              </li>
            ))}
          </ul>
          <p className="muted">{t('Hệ thống chỉ hỗ trợ quyết định, không tự động bón phân.', 'Đây chỉ là gợi ý. Bón hay không vẫn do bà con quyết.')}</p>
        </section>
      </aside>
    </div>
  )
}
