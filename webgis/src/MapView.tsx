import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { STATIONS, GATEWAYS, EXPANSION, LAYERS, CROPS, RAMP_CSS, grid } from './data.ts'
import type { LayerKey, Station, Tab } from './data.ts'

// MapLibre 6 cần chỉ rõ file worker khi đóng gói bằng Vite.
maplibregl.setWorkerUrl(workerUrl)

const STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    base: {
      type: 'raster', tileSize: 256,
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      attribution: '© OpenStreetMap',
    },
  },
  layers: [{ id: 'base', type: 'raster', source: 'base', paint: { 'raster-saturation': -0.7, 'raster-opacity': 0.85 } }],
}

// Nền OSM ghi tên vùng đảo bằng chữ nước ngoài, nên phủ màu biển lên đó rồi tự ghi tên tiếng Việt.
const SEA_MASK: [number, number][] = [[110, 7.2], [117.2, 7.2], [117.2, 17.8], [110, 17.8], [110, 7.2]]
const SEA_COLOR = '#c8d2d5' // màu biển của nền OSM sau khi giảm bão hoà
const ISLETS: [number, number][] = [
  [111.6, 16.53], [111.72, 16.45], [112.33, 16.84], [112.73, 16.67], [111.2, 15.78],
  [111.92, 8.65], [113.6, 8.86], [114.33, 10.38], [114.37, 11.43], [114.48, 10.73], [115.53, 9.9], [112.9, 7.9],
]
const ISLANDS: [string, number, number][] = [
  ['Quần đảo Hoàng Sa\n(thuộc Việt Nam)', 112.1, 16.15],
  ['Quần đảo Trường Sa\n(thuộc Việt Nam)', 113.9, 9.55],
]

function marker(map: maplibregl.Map, lngLat: [number, number], className: string, label: string, title: string, onClick?: () => void) {
  const el = document.createElement(onClick ? 'button' : 'div')
  el.className = className
  el.textContent = label
  el.title = title
  el.setAttribute('aria-label', title)
  if (onClick) el.addEventListener('click', onClick)
  new maplibregl.Marker({ element: el }).setLngLat(lngLat).addTo(map)
  return el
}

interface Props {
  station: Station
  onSelect: (s: Station) => void
  onOpen?: (tab: Tab) => void // bỏ trống khi vai trò không có trang khuyến nghị, quan trắc
}

export default function MapView({ station, onSelect, onOpen }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const pins = useRef<Record<string, HTMLElement>>({})
  const [ready, setReady] = useState(false)
  const [layer, setLayer] = useState<LayerKey>('ph')
  const [uncertainty, setUncertainty] = useState(false)

  useEffect(() => {
    const m = new maplibregl.Map({ container: box.current!, style: STYLE, bounds: [[107.2, 11.0], [108.6, 12.45]], fitBoundsOptions: { padding: 24 } })
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }))
    m.on('load', () => {
      m.addSource('sea', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [SEA_MASK] } } })
      m.addLayer({ id: 'sea', type: 'fill', source: 'sea', paint: { 'fill-color': SEA_COLOR, 'fill-antialias': false } })
      m.addSource('islets', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'MultiPoint', coordinates: ISLETS } } })
      m.addLayer({ id: 'islets', type: 'circle', source: 'islets', paint: { 'circle-radius': 2.5, 'circle-color': '#f2f1ec', 'circle-stroke-color': '#8b978f', 'circle-stroke-width': 1 } })
      m.addSource('grid', { type: 'geojson', data: grid('ph', false) })
      m.addLayer({ id: 'grid', type: 'fill', source: 'grid', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.72, 'fill-antialias': false } })
      m.addSource('exp', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [EXPANSION] } } })
      m.addLayer({ id: 'exp-fill', type: 'fill', source: 'exp', paint: { 'fill-color': '#b4531a', 'fill-opacity': 0.08 } })
      m.addLayer({ id: 'exp-line', type: 'line', source: 'exp', paint: { 'line-color': '#b4531a', 'line-width': 2, 'line-dasharray': [3, 2] } })
      setReady(true)
    })
    for (const [name, lng, lat] of ISLANDS) marker(m, [lng, lat], 'island', name, name.replace('\n', ' '))
    for (const g of GATEWAYS) marker(m, [g.lng, g.lat], 'pin-gw', g.id, g.name)
    for (const s of STATIONS) {
      pins.current[s.id] = marker(m, [s.lng, s.lat], `pin${s.danger ? ' pin-bad' : ''}`, s.id, `Trạm ${s.id}, ${s.name}`, () => onSelect(s))
    }
    marker(m, [107.66, 11.17], 'pin-exp', 'Vùng mở rộng Bình Thuận', 'Định hướng mở rộng: thêm 01 Gateway và cụm trạm')
    map.current = m
    return () => { setReady(false); m.remove() }
  }, [onSelect])

  useEffect(() => {
    if (ready) map.current?.getSource<maplibregl.GeoJSONSource>('grid')?.setData(grid(layer, uncertainty))
  }, [ready, layer, uncertainty])

  useEffect(() => {
    for (const [id, el] of Object.entries(pins.current)) el.classList.toggle('pin-on', id === station.id)
  }, [station])

  const l = LAYERS.find((x) => x.key === layer)!

  return (
    <div className="split">
      <div className="map-wrap">
        <div ref={box} className="map" />
        <div className="legend">
          <strong>{uncertainty ? `Độ bất định của ${l.label}` : `${l.label}${l.unit && ` (${l.unit})`}`}</strong>
          <span className="ramp" style={{ background: uncertainty ? 'linear-gradient(90deg,#fdf0e0,#e9a45c,#9a4d12)' : RAMP_CSS }} />
          <span className="ramp-ends">
            <span>{uncertainty ? 'Thấp' : l.min}</span>
            <span>{uncertainty ? 'Cao' : l.max}</span>
          </span>
        </div>
      </div>

      <aside className="side">
        <section className="panel">
          <h2>Lớp dinh dưỡng đất</h2>
          <div className="chips">
            {LAYERS.map((x) => (
              <button key={x.key} className="chip" aria-pressed={x.key === layer} onClick={() => setLayer(x.key)}>{x.label}</button>
            ))}
          </div>
          <label className="check">
            <input type="checkbox" checked={uncertainty} onChange={(e) => setUncertainty(e.target.checked)} />
            Xem bản đồ độ bất định
          </label>
        </section>

        <section className="panel">
          <h2>{station.id} · {station.name}</h2>
          <p className="muted">Cụm {station.cluster} (GW{station.cluster}) · {CROPS[station.crop]}</p>
          <dl className="values">
            {LAYERS.map((x) => (
              <div key={x.key} className={x.key === layer ? 'on' : ''}>
                <dt>{x.label}</dt>
                <dd>{station[x.key]} <small>{x.unit}</small></dd>
              </div>
            ))}
          </dl>
          {onOpen && (
            <div className="actions">
              <button className="btn" onClick={() => onOpen('advice')}>Xem khuyến nghị bón</button>
              <button className="btn ghost" onClick={() => onOpen('monitor')}>Xem quan trắc</button>
            </div>
          )}
        </section>
      </aside>
    </div>
  )
}
