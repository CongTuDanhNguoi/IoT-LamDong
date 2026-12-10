import { StatusBar } from 'expo-status-bar'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { API, useApi } from './api'
import type { Alert, Recommendation, Station } from './api'

const TABS = ['Cảnh báo', 'Trạm', 'Khuyến nghị'] as const
type Tab = (typeof TABS)[number]
const STAGES = [['bloom', 'Ra hoa'], ['fruit', 'Nuôi quả'], ['after', 'Sau thu hoạch']] as const
const CROPS = { coffee: 'Cà phê', pepper: 'Hồ tiêu' }
const NAMES = { N: 'Đạm (N)', P: 'Lân (P)', K: 'Kali (K)' }

function Status({ error, retry }: { error: boolean; retry: () => void }) {
  if (!error) return <ActivityIndicator style={s.pad} color={GREEN} />
  return (
    <View style={s.card}>
      <Text style={s.bad}>Không kết nối được máy chủ</Text>
      <Text style={s.muted}>{API}</Text>
      <Pressable style={s.button} onPress={retry} accessibilityRole="button">
        <Text style={s.buttonText}>Thử lại</Text>
      </Pressable>
    </View>
  )
}

function Alerts({ onOpen }: { onOpen: (id: string) => void }) {
  const { data, error, reload } = useApi<Alert[]>('/api/alerts')
  if (!data || error) return <Status error={error} retry={reload} />
  return (
    <>
      <Text style={s.h2}>Cảnh báo vùng rễ hôm nay ({data.length})</Text>
      {data.map((a) => (
        <Pressable key={a.stationId + a.metric} style={[s.card, a.level === 'danger' && s.cardBad]} onPress={() => onOpen(a.stationId)} accessibilityRole="button">
          <Text style={a.level === 'danger' ? s.bad : s.warn}>
            {a.level === 'danger' ? 'Nguy cơ' : 'Chú ý'} · {a.stationId} {a.stationName}
          </Text>
          <Text style={s.text}>{a.text}</Text>
          <Text style={s.muted}>Vượt ngưỡng {a.badDays}/30 ngày qua</Text>
        </Pressable>
      ))}
    </>
  )
}

function Stations({ selected, onOpen }: { selected: string; onOpen: (id: string) => void }) {
  const { data, error, reload } = useApi<Station[]>('/api/stations')
  if (!data || error) return <Status error={error} retry={reload} />
  return (
    <>
      <Text style={s.h2}>8 trạm quan trắc</Text>
      {data.map((t) => (
        <Pressable key={t.id} style={[s.card, t.id === selected && s.cardOn]} onPress={() => onOpen(t.id)} accessibilityRole="button">
          <Text style={s.title}>{t.id} · {t.name}</Text>
          <Text style={t.danger ? s.bad : s.good}>{CROPS[t.crop]} · {t.danger ? 'Có nguy cơ' : 'Không có nguy cơ'}</Text>
          <Text style={s.muted}>pH {t.ph} · Độ ẩm {t.vwc}% · EC {t.ec} dS/m · {t.temp}°C</Text>
        </Pressable>
      ))}
    </>
  )
}

function Advice({ station }: { station: string }) {
  const [stage, setStage] = useState<string>('fruit')
  const [el, setEl] = useState('N')
  const { data, error, reload } = useApi<Recommendation>(`/api/stations/${station}/recommendation?stage=${stage}`)
  const d = data?.doses.find((x) => x.el === el)
  return (
    <>
      <Text style={s.h2}>Liều bón cho trạm {station}</Text>
      <View style={s.row}>
        {STAGES.map(([key, label]) => (
          <Pressable key={key} style={[s.chip, key === stage && s.chipOn]} onPress={() => setStage(key)} accessibilityRole="button" accessibilityState={{ selected: key === stage }}>
            <Text style={key === stage ? s.buttonText : s.text}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {!data || !d || error ? <Status error={error} retry={reload} /> : (
        <>
          <View style={s.row}>
            {data.doses.map((x) => (
              <Pressable key={x.el} style={[s.dose, x.el === el && s.cardOn]} onPress={() => setEl(x.el)} accessibilityRole="button" accessibilityState={{ selected: x.el === el }}>
                <Text style={s.muted}>{NAMES[x.el]}</Text>
                <Text style={s.big}>{x.dose.toFixed(0)}</Text>
                <Text style={s.muted}>kg/ha</Text>
                <Text style={s.good}>giảm {(x.saving * 100).toFixed(0)}%</Text>
              </Pressable>
            ))}
          </View>
          <View style={s.card}>
            <Text style={s.title}>Vì sao? (SHAP)</Text>
            <View style={s.line}><Text style={s.text}>Liều nền</Text><Text style={s.title}>{d.base.toFixed(1)}</Text></View>
            {d.parts.map((p) => (
              <View key={p.label} style={s.line}>
                <Text style={s.text}>{p.label}</Text>
                <Text style={p.value < 0 ? s.warn : s.good}>{p.value > 0 ? '+' : ''}{p.value.toFixed(1)}</Text>
              </View>
            ))}
            <View style={s.line}><Text style={s.title}>Liều đề xuất</Text><Text style={s.title}>{d.dose.toFixed(1)}</Text></View>
          </View>
          <Text style={s.h2}>Rào chắn nông học</Text>
          {data.guards.map((g) => (
            <View key={g.text} style={[s.card, !g.ok && s.cardBad]}>
              <Text style={g.ok ? s.good : s.bad}>{g.ok ? 'Đạt' : 'Cần xử lý'}</Text>
              <Text style={s.text}>{g.text}</Text>
            </View>
          ))}
        </>
      )}
    </>
  )
}

export default function App() {
  const [tab, setTab] = useState<Tab>('Cảnh báo')
  const [station, setStation] = useState('T1')
  const open = (id: string) => { setStation(id); setTab('Khuyến nghị') }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.screen}>
        <StatusBar style="dark" />
        <View style={s.header}>
          <Text style={s.brand}>Dinh dưỡng đất <Text style={{ color: GREEN }}>Lâm Đồng</Text></Text>
        </View>
        <ScrollView key={tab} contentContainerStyle={s.content}>
          {tab === 'Cảnh báo' && <Alerts onOpen={open} />}
          {tab === 'Trạm' && <Stations selected={station} onOpen={open} />}
          {tab === 'Khuyến nghị' && <Advice station={station} />}
          <Text style={s.muted}>Bản demo dùng dữ liệu giả lập</Text>
        </ScrollView>
        <View style={s.tabs}>
          {TABS.map((t) => (
            <Pressable key={t} style={[s.tab, t === tab && s.chipOn]} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: t === tab }}>
              <Text style={t === tab ? s.buttonText : s.muted}>{t}</Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  )
}

const GREEN = '#12603f'
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f4f5f0' },
  header: { backgroundColor: '#fff', padding: 16, borderBottomWidth: 1, borderColor: '#dde2da' },
  brand: { fontSize: 18, fontWeight: '700', color: '#14201a' },
  content: { padding: 16, gap: 10 },
  pad: { padding: 32 },
  h2: { fontSize: 17, fontWeight: '700', color: '#14201a', marginTop: 4 },
  card: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#dde2da', padding: 14, gap: 4 },
  cardBad: { backgroundColor: '#fdf3f2', borderColor: '#eab7b3' },
  cardOn: { borderColor: GREEN, borderWidth: 2, backgroundColor: '#e3f0e8' },
  title: { fontSize: 15, fontWeight: '700', color: '#14201a' },
  text: { fontSize: 14, color: '#14201a', lineHeight: 20, flexShrink: 1 },
  muted: { fontSize: 13, color: '#5a6860' },
  good: { fontSize: 14, fontWeight: '600', color: GREEN },
  warn: { fontSize: 14, fontWeight: '600', color: '#9a5b00' },
  bad: { fontSize: 14, fontWeight: '600', color: '#b3261e' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: '#dde2da', backgroundColor: '#fff' },
  chipOn: { backgroundColor: GREEN, borderColor: GREEN },
  dose: { flex: 1, alignItems: 'center', backgroundColor: '#fff', borderRadius: 10, borderWidth: 2, borderColor: '#dde2da', paddingVertical: 12 },
  big: { fontSize: 30, fontWeight: '700', color: '#14201a' },
  button: { minHeight: 44, justifyContent: 'center', alignItems: 'center', backgroundColor: GREEN, borderRadius: 10, marginTop: 8 },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  tabs: { flexDirection: 'row', gap: 6, padding: 8, backgroundColor: '#fff', borderTopWidth: 1, borderColor: '#dde2da' },
  tab: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 10 },
})
