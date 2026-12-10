import { StatusBar } from 'expo-status-bar'
import * as ImagePicker from 'expo-image-picker'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { API, ApiError, request, setAppSession, useApi } from './api'
import type { Alert, Entry, Garden, LeafResult, Message, Recommendation, Region, Session } from './api'

// Tab theo vai trò, lấy từ sơ đồ use case app-final.
type Tab = 'Vườn' | 'Cảnh báo' | 'Bón phân' | 'Ảnh lá' | 'Nhật ký' | 'Vùng'
const TABS_BY_ROLE: Record<string, Tab[]> = {
  nh: ['Vườn', 'Cảnh báo', 'Bón phân', 'Ảnh lá', 'Nhật ký', 'Vùng'],
  htx: ['Vườn', 'Vùng'],
  kn: ['Nhật ký', 'Vùng'],
}
const STAGES = [['bloom', 'Ra hoa'], ['fruit', 'Nuôi quả'], ['after', 'Sau thu hoạch']] as const
const CROPS = { coffee: 'Cà phê', pepper: 'Hồ tiêu' }
const NAMES = { N: 'Đạm (N)', P: 'Lân (P)', K: 'Kali (K)' }
const STATUS = { pending: 'Đang chờ cán bộ xem', approved: 'Cán bộ đã duyệt', rejected: 'Cần sửa lại' }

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

function Login({ onDone }: { onDone: (s: Session) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = () => {
    setBusy(true)
    setError('')
    request<Session>('/api/login', 'POST', { username, password, scope: 'app' }).then(
      (r) => {
        if (!TABS_BY_ROLE[r.role]) { setError('Tài khoản này dùng WebGIS trên máy tính.'); setBusy(false); return }
        setAppSession(r)
        onDone(r)
      },
      (e: ApiError) => { setError(e.message); setBusy(false) },
    )
  }

  return (
    <View style={s.login}>
      <Text style={s.brand}>Dinh dưỡng đất <Text style={{ color: GREEN }}>Lâm Đồng</Text></Text>
      <Text style={s.muted}>Đăng nhập để xem vườn của bạn</Text>
      <TextInput style={s.input} placeholder="Tên đăng nhập" autoCapitalize="none" value={username} onChangeText={setUsername} accessibilityLabel="Tên đăng nhập" />
      <TextInput style={s.input} placeholder="Mật khẩu" secureTextEntry value={password} onChangeText={setPassword} accessibilityLabel="Mật khẩu" />
      {error ? <Text style={s.bad}>{error}</Text> : null}
      <Pressable style={s.button} onPress={submit} disabled={busy || !username || !password} accessibilityRole="button">
        <Text style={s.buttonText}>{busy ? 'Đang vào…' : 'Đăng nhập'}</Text>
      </Pressable>
      <Text style={s.muted}>Tài khoản demo: nonghodan / nonghodan123 · htx / htx123 · khuyennong / khuyennong123</Text>
    </View>
  )
}

function Garden() {
  const { data, error, reload } = useApi<Garden>('/api/garden')
  if (!data || error) return <Status error={error} retry={reload} />
  return (
    <>
      <Text style={s.h2}>{data.name}</Text>
      <Text style={s.muted}>{data.station}{data.confidence ? ` · độ chắc ${data.confidence}% (giả lập)` : ''}</Text>
      <View style={s.card}>
        <Text style={s.title}>Đất hôm nay</Text>
        <View style={s.line}><Text style={s.text}>pH</Text><Text style={s.title}>{data.ph}</Text></View>
        <View style={s.line}><Text style={s.text}>Độ ẩm</Text><Text style={s.title}>{data.vwc}%</Text></View>
        <View style={s.line}><Text style={s.text}>Muối khoáng (EC)</Text><Text style={s.title}>{data.ec} mS/cm</Text></View>
        <View style={s.line}><Text style={s.text}>Nhiệt độ đất</Text><Text style={s.title}>{data.temp}°C</Text></View>
      </View>
      {data.advice && <Text style={s.h2}>Việc cần làm</Text>}
      {data.advice?.map((a) => <View key={a} style={s.card}><Text style={s.text}>{a}</Text></View>)}
      {data.leaf ? <Text style={s.muted}>{data.leaf}</Text> : null}
    </>
  )
}

function Alerts() {
  const { data, error, reload } = useApi<Alert[]>('/api/alerts')
  if (!data || error) return <Status error={error} retry={reload} />
  if (data.length === 0) return <Text style={s.good}>Hôm nay vườn không có cảnh báo.</Text>
  return (
    <>
      <Text style={s.h2}>Cảnh báo vùng rễ ({data.length})</Text>
      {data.map((a) => (
        <View key={a.stationId + a.metric} style={[s.card, a.level === 'danger' && s.cardBad]}>
          <Text style={a.level === 'danger' ? s.bad : s.warn}>{a.level === 'danger' ? 'Nguy cơ' : 'Chú ý'}</Text>
          <Text style={s.text}>{a.text}</Text>
        </View>
      ))}
    </>
  )
}

function Advice() {
  const [stage, setStage] = useState<string>('fruit')
  const [el, setEl] = useState('N')
  const { data, error, reload } = useApi<Recommendation>(`/api/stations/L1/recommendation?stage=${stage}`)
  const d = data?.doses.find((x) => x.el === el)
  return (
    <>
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

// Chụp ảnh lá gửi lên máy chủ. shortcut: kết quả hiện tại là giả lập.
function Leaf() {
  const [result, setResult] = useState<LeafResult | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const shoot = async () => {
    setMsg('')
    const perm = await ImagePicker.requestCameraPermissionsAsync()
    if (!perm.granted) { setMsg('Cần cho phép dùng camera để chụp ảnh lá.'); return }
    const photo = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.5 })
    const b64 = photo.canceled ? undefined : photo.assets?.[0]?.base64
    if (!b64) return
    setBusy(true)
    request<LeafResult>('/api/leaf/analyze', 'POST', { station_id: 'L1', image_b64: b64 }).then(
      (r) => { setResult(r); setBusy(false) },
      (e: ApiError) => { setMsg(e.message); setBusy(false) },
    )
  }

  return (
    <>
      <Pressable style={s.button} onPress={shoot} disabled={busy} accessibilityRole="button">
        <Text style={s.buttonText}>{busy ? 'Đang phân tích…' : 'Chụp ảnh lá'}</Text>
      </Pressable>
      {msg ? <Text style={s.bad}>{msg}</Text> : null}
      {result && (
        <View style={s.card}>
          <Text style={s.title}>Kết quả thử</Text>
          <Text style={s.text}>Có thể là: {result.symptoms.join(', ')}. Mức {result.severity}%.</Text>
          {result.crossCheck?.map((w) => <Text key={w} style={s.warn}>{w}</Text>)}
          <Text style={s.muted}>Chỉ để thử luồng, chưa phải chẩn đoán thật. Cán bộ sẽ kiểm tra lại.</Text>
        </View>
      )}
    </>
  )
}

// Hỗ trợ từ xa: cán bộ gửi lời nhắn, nông hộ đọc.
function Support({ officer }: { officer: boolean }) {
  const { data, error, reload } = useApi<Message[]>('/api/support')
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const send = () =>
    request('/api/support', 'POST', { text }).then(
      () => { setText(''); setMsg(''); reload() },
      (e: ApiError) => setMsg(e.message),
    )

  if (!officer && !data?.length && !error) return null
  return (
    <View style={s.card}>
      <Text style={s.title}>{officer ? 'Hỗ trợ nông hộ từ xa' : 'Cán bộ nhắn bà con'}</Text>
      {officer && (
        <>
          <TextInput style={[s.input, s.area]} multiline maxLength={500} placeholder="Lời nhắn cho nông hộ" value={text} onChangeText={setText} accessibilityLabel="Lời nhắn cho nông hộ" />
          <Pressable style={s.button} disabled={!text.trim()} onPress={send} accessibilityRole="button">
            <Text style={s.buttonText}>Gửi lời nhắn</Text>
          </Pressable>
        </>
      )}
      {msg || error ? <Text style={s.bad}>{msg || 'Không tải được lời nhắn.'}</Text> : null}
      {data?.map((m) => <Text key={m.id} style={s.text}>{m.text} <Text style={s.muted}>{m.from}, {m.time}</Text></Text>)}
    </View>
  )
}

function Diary({ role }: { role: string }) {
  const { data, error, reload } = useApi<Entry[]>('/api/diary')
  const [kind, setKind] = useState<'Bón phân' | 'Tưới nước'>('Bón phân')
  const [note, setNote] = useState('')
  const [comments, setComments] = useState<Record<number, string>>({})
  const [msg, setMsg] = useState('')
  const officer = role === 'kn'

  const send = (path: string, body: unknown, done?: () => void) =>
    request(path, 'POST', body).then(
      () => { setMsg(''); reload(); done?.() },
      (e: ApiError) => setMsg(e.message),
    )

  return (
    <>
      <Support officer={officer} />
      {!officer && (
        <View style={s.card}>
          <Text style={s.title}>Hôm nay làm gì ở vườn?</Text>
          <View style={s.row}>
            {(['Bón phân', 'Tưới nước'] as const).map((k) => (
              <Pressable key={k} style={[s.chip, k === kind && s.chipOn]} onPress={() => setKind(k)} accessibilityRole="button" accessibilityState={{ selected: k === kind }}>
                <Text style={k === kind ? s.buttonText : s.text}>{k}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput style={[s.input, s.area]} multiline maxLength={300} placeholder="Ví dụ: bón 100 kg NPK, 20 kg vôi" value={note} onChangeText={setNote} accessibilityLabel="Ghi chú việc đã làm" />
          <Pressable style={s.button} disabled={!note.trim()} onPress={() => send('/api/diary', { kind, note }, () => setNote(''))} accessibilityRole="button">
            <Text style={s.buttonText}>Gửi cho cán bộ xem</Text>
          </Pressable>
        </View>
      )}
      {msg ? <Text style={s.bad}>{msg}</Text> : null}
      {!data || error ? <Status error={error} retry={reload} /> : data.length === 0 ? (
        <Text style={s.muted}>{officer ? 'Chưa có ghi chép nào cần xem.' : 'Bà con chưa ghi gì.'}</Text>
      ) : data.map((x) => (
        <View key={x.id} style={s.card}>
          <Text style={s.title}>{x.kind} · <Text style={s.muted}>{x.time}</Text></Text>
          <Text style={s.text}>{x.note}</Text>
          <Text style={x.status === 'approved' ? s.good : x.status === 'rejected' ? s.bad : s.muted}>
            {STATUS[x.status]}{x.comment ? `: ${x.comment}` : ''}
          </Text>
          {officer && x.status === 'pending' && (
            <>
              <TextInput style={s.input} maxLength={300} placeholder="Nhắn cho nông hộ (nếu cần)" value={comments[x.id] ?? ''}
                onChangeText={(t) => setComments({ ...comments, [x.id]: t })} accessibilityLabel="Nhắn cho nông hộ" />
              <View style={s.row}>
                <Pressable style={[s.button, s.half]} onPress={() => send(`/api/diary/${x.id}/review`, { approved: true, comment: comments[x.id] ?? '' })} accessibilityRole="button">
                  <Text style={s.buttonText}>Duyệt</Text>
                </Pressable>
                <Pressable style={[s.button, s.half, s.ghost]} onPress={() => send(`/api/diary/${x.id}/review`, { approved: false, comment: comments[x.id] ?? '' })} accessibilityRole="button">
                  <Text style={s.ghostText}>Bảo sửa lại</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      ))}
    </>
  )
}

function Regions() {
  const { data, error, reload } = useApi<Region[]>('/api/regions/advice')
  if (!data || error) return <Status error={error} retry={reload} />
  return (
    <>
      <Text style={s.muted}>Dùng cho nông hộ chưa lắp trạm: lấy số đo trung bình của vùng.</Text>
      {data.map((r) => (
        <View key={r.cluster} style={s.card}>
          <Text style={s.title}>Vùng {r.cluster} · {CROPS[r.crop]}</Text>
          {r.doses.map((d) => <Text key={d.el} style={s.text}>{d.el}: nên bón khoảng {d.dose} kg/ha, tiết kiệm {d.saving}%</Text>)}
          {r.guards.map((g) => <Text key={g} style={s.muted}>{g}</Text>)}
        </View>
      ))}
    </>
  )
}

function renderTab(tab: Tab) {
  switch (tab) {
    case 'Vườn': return <Garden />
    case 'Cảnh báo': return <Alerts />
    case 'Bón phân': return <Advice />
    case 'Ảnh lá': return <Leaf />
    case 'Nhật ký': return <Diary role="nh" />
    case 'Vùng': return <Regions />
  }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [tab, setTab] = useState<Tab>('Vườn')
  const tabs = session ? TABS_BY_ROLE[session.role] : []

  if (!session) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={s.screen}>
          <StatusBar style="dark" />
          <ScrollView contentContainerStyle={s.content}><Login onDone={(r) => { setSession(r); setTab(TABS_BY_ROLE[r.role][0]) }} /></ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    )
  }

  // Tab Nhật ký dùng chung với nông hộ, cán bộ khuyến nông thì ẩn phần ghi và hiện phần thẩm định.
  const panel = session.role === 'kn' && tab === 'Nhật ký' ? <Diary role="kn" /> : renderTab(tab)
  const logout = () => { setAppSession(null); setSession(null) }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.screen}>
        <StatusBar style="dark" />
        <View style={s.header}>
          <Text style={s.brand}>Dinh dưỡng đất <Text style={{ color: GREEN }}>Lâm Đồng</Text></Text>
          <Pressable onPress={logout} accessibilityRole="button"><Text style={s.muted}>Đăng xuất</Text></Pressable>
        </View>
        <ScrollView key={tab} contentContainerStyle={s.content}>
          {panel}
          <Text style={s.muted}>{session.name} · Bản demo dùng dữ liệu giả lập</Text>
        </ScrollView>
        {tabs.length > 1 && (
          <View style={s.tabs}>
            {tabs.map((t) => (
              <Pressable key={t} style={[s.tab, t === tab && s.chipOn]} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: t === tab }}>
                <Text style={[s.tabText, t === tab ? s.buttonText : s.muted]}>{t}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  )
}

const GREEN = '#12603f'
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f4f5f0' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', padding: 16, borderBottomWidth: 1, borderColor: '#dde2da' },
  brand: { fontSize: 18, fontWeight: '700', color: '#14201a' },
  content: { padding: 16, gap: 10 },
  login: { gap: 12, paddingTop: 40 },
  input: { minHeight: 44, borderWidth: 1, borderColor: '#b9c3b5', borderRadius: 10, paddingHorizontal: 12, backgroundColor: '#fff', fontSize: 15 },
  area: { minHeight: 80, textAlignVertical: 'top', paddingTop: 10 },
  pad: { padding: 32 },
  h2: { fontSize: 17, fontWeight: '700', color: '#14201a', marginTop: 4 },
  card: { backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#dde2da', padding: 14, gap: 6 },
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
  button: { minHeight: 44, justifyContent: 'center', alignItems: 'center', backgroundColor: GREEN, borderRadius: 10, marginTop: 8, paddingHorizontal: 12 },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  ghost: { backgroundColor: '#fff', borderWidth: 1, borderColor: GREEN },
  ghostText: { color: GREEN, fontWeight: '600', fontSize: 14 },
  half: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 4, padding: 6, backgroundColor: '#fff', borderTopWidth: 1, borderColor: '#dde2da' },
  tab: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 10 },
  tabText: { fontSize: 12 },
})
