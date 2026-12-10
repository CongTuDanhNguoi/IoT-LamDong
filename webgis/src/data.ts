// Kiểu dữ liệu và phần hiển thị bản đồ. Số liệu và nghiệp vụ nằm ở backend/logic.py.
// shortcut: toạ độ trạm là gần đúng (trừ Nam Ban và Bắc Gia Nghĩa lấy từ khảo sát), cập nhật sau khi chốt vị trí lắp.
import type { Feature, FeatureCollection, Polygon } from 'geojson'

export type Crop = 'coffee' | 'pepper'
export type LayerKey = 'ph' | 'om' | 'n' | 'p' | 'k' | 'cec'
export type MetricKey = 'vwc' | 'ph' | 'ec' | 'temp'
export type StageKey = 'bloom' | 'fruit' | 'after'
export type Nutrient = 'N' | 'P' | 'K'
export type Tab = 'map' | 'monitor' | 'advice' | 'compare' | 'accounts' | 'export'

export type Station = Record<LayerKey | MetricKey, number> & {
  id: string
  name: string
  cluster: 1 | 2
  crop: Crop
  lat: number
  lng: number
  danger: boolean
}
export interface Layer { name: string; key: LayerKey; label: string; unit: string; min: number; max: number }
export interface Metric { key: MetricKey; label: string; unit: string; lo: number; hi: number; digits: number }
export interface Alert { stationId: string; stationName: string; metric: MetricKey; level: 'warn' | 'danger'; text: string; badDays: number }
export interface Dose { el: Nutrient; practice: number; base: number; dose: number; saving: number; parts: { label: string; value: number }[] }
export interface Recommendation { doses: Dose[]; guards: { ok: boolean; text: string }[] }

// Nạp từ API khi mở trang (xem main.tsx).
export const STATIONS: Station[] = []

export const GATEWAYS = [
  { id: 'GW1', name: 'Gateway 1, cụm cà phê Lâm Đồng', lat: 11.72, lng: 108.12 },
  { id: 'GW2', name: 'Gateway 2, cụm hồ tiêu Đắk Nông', lat: 12.13, lng: 107.6 },
]

export const EXPANSION: [number, number][] = [[107.42, 11.28], [107.78, 11.3], [107.98, 11.42], [107.82, 11.04], [107.46, 11.02], [107.42, 11.28]]

export const CROPS: Record<Crop, string> = { coffee: 'Cà phê', pepper: 'Hồ tiêu' }

export const LAYERS: Layer[] = [
  { key: 'ph', name: 'Độ chua (pH)', label: 'pH', unit: '', min: 4, max: 6.8 },
  { key: 'om', name: 'Chất hữu cơ', label: 'OM', unit: '%', min: 2.5, max: 5 },
  { key: 'n', name: 'Đạm (N)', label: 'N', unit: '%', min: 0.15, max: 0.29 },
  { key: 'p', name: 'Lân (P)', label: 'P', unit: 'mg/100g', min: 5, max: 28 },
  { key: 'k', name: 'Kali (K)', label: 'K', unit: 'mg/kg', min: 90, max: 195 },
  { key: 'cec', name: 'Giữ phân (CEC)', label: 'CEC', unit: 'cmol/kg', min: 11, max: 16.5 },
]

const RAMP = ['#f3e7c4', '#cfd89a', '#93bf7c', '#519b66', '#1f6f50', '#0c4636']
export const color = (t: number) => RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.floor(t * RAMP.length)))]
export const RAMP_CSS = `linear-gradient(90deg, ${RAMP.join(',')})`

// Nội suy IDW từ 8 trạm; độ bất định tăng theo khoảng cách tới trạm gần nhất.
export function grid(key: LayerKey, uncertainty: boolean): FeatureCollection<Polygon> {
  const layer = LAYERS.find((l) => l.key === key)!
  const features: Feature<Polygon>[] = []
  const s = 0.035
  for (let lng = 107.25; lng < 108.55; lng += s) {
    for (let lat = 11.4; lat < 12.45; lat += s) {
      const cx = lng + s / 2, cy = lat + s / 2
      let sum = 0, wsum = 0, near = Infinity
      for (const t of STATIONS) {
        const d = Math.hypot(t.lng - cx, t.lat - cy)
        near = Math.min(near, d)
        const w = 1 / (d * d + 0.002)
        sum += w * t[key]; wsum += w
      }
      if (near > 0.23) continue
      const value = sum / wsum
      const u = near / 0.23
      features.push({
        type: 'Feature',
        properties: {
          color: uncertainty ? ['#fdf0e0', '#f6cf9b', '#e9a45c', '#cc7428', '#9a4d12'][Math.min(4, Math.floor(u * 5))]
            : color((value - layer.min) / (layer.max - layer.min)),
        },
        geometry: { type: 'Polygon', coordinates: [[[lng, lat], [lng + s, lat], [lng + s, lat + s], [lng, lat + s], [lng, lat]]] },
      })
    }
  }
  return { type: 'FeatureCollection', features }
}

export const METRICS: Metric[] = [
  { key: 'vwc', label: 'Độ ẩm đất', unit: '%', lo: 25, hi: 40, digits: 1 },
  { key: 'ph', label: 'pH', unit: '', lo: 4.5, hi: 5.5, digits: 2 },
  { key: 'ec', label: 'EC', unit: 'dS/m', lo: 0.2, hi: 1.2, digits: 2 },
  { key: 'temp', label: 'Nhiệt độ đất', unit: '°C', lo: 18, hi: 28, digits: 1 },
]

export const STAGES: { key: StageKey; label: string }[] = [
  { key: 'bloom', label: 'Ra hoa' },
  { key: 'fruit', label: 'Nuôi quả' },
  { key: 'after', label: 'Sau thu hoạch' },
]
