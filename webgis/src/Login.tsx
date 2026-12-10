// Màn đăng nhập dùng chung cho WebGIS và /app. Server cấp phiên theo phạm vi trang (scope), client chỉ lọc tài khoản demo.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { post, setSession } from './api.ts'
import type { Session } from './api.ts'

type Scope = 'web' | 'app'

const SCOPE_ROLES: Record<Scope, string[]> = {
  web: ['qt', 'kn'],
  app: ['nh', 'htx', 'kn'],
}

const DEMO: [string, string, string, string][] = [
  ['quantri', 'quantri123', 'Quản trị tỉnh', 'qt'],
  ['khuyennong', 'khuyennong123', 'Khuyến nông', 'kn'],
  ['htx', 'htx123', 'HTX', 'htx'],
  ['nonghodan', 'nonghodan123', 'Nông hộ', 'nh'],
]

export default function Login({ title, scope, onDone }: {
  title: string; scope: Scope; onDone: (s: Session) => void
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    post<Session>('/api/login', { username, password, scope }).then(
      (s) => {
        setSession(s)
        onDone(s)
      },
      (err: Error) => { setError(err.message); setBusy(false) },
    )
  }

  const demo = DEMO.filter(([, , , role]) => SCOPE_ROLES[scope].includes(role))

  return (
    <main className={`login ${scope}`}>
      <form className="login-card" onSubmit={submit}>
        <img className="brand-logo big" src="/brand/remit-logo.png" alt="Logo Viện REMIT" />
        <h1>{title}</h1>
        <label>Tên đăng nhập
          <input autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label>Mật khẩu
          <input type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label className="show"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Hiện mật khẩu</label>
        {error && <p role="alert" className="err">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Đang vào…' : 'Đăng nhập'}</button>
        <details>
          <summary>Tài khoản demo</summary>
          <ul className="demo">
            {demo.map(([u, p, r]) => (
              <li key={u}><button type="button" onClick={() => { setUsername(u); setPassword(p) }}>{r}</button> <code>{u}</code> / <code>{p}</code></li>
            ))}
          </ul>
        </details>
      </form>
    </main>
  )
}
