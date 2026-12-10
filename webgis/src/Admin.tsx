// Quản trị tỉnh: quản lý tài khoản và phân quyền, xuất dữ liệu nghiên cứu đã ẩn danh.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, post, useApi } from './api.ts'
import type { ApiError } from './api.ts'

interface User { username: string; name: string; role: string; roleName: string }

const ROLE_OPTIONS: [string, string][] = [['qt', 'Quản trị tỉnh'], ['kn', 'Khuyến nông'], ['htx', 'HTX'], ['nh', 'Nông hộ']]

export function Accounts() {
  const [version, setVersion] = useState(0)
  const [form, setForm] = useState({ username: '', password: '', name: '', role: 'htx' })
  const [msg, setMsg] = useState('')
  const [created, setCreated] = useState('')
  const { data, error } = useApi<User[]>(`/api/users?v=${version}`)

  const setRole = (username: string, role: string) => {
    // select được điều khiển theo dữ liệu, nên bấm Huỷ thì tự giữ vai trò cũ.
    if (!confirm(`Đổi vai trò của ${username} thành "${ROLE_OPTIONS.find(([v]) => v === role)?.[1]}"?`)) return
    post(`/api/users/${username}/role`, { role }).then(
      () => { setMsg(`✓ Đã đổi vai trò của ${username}.`); setVersion((v) => v + 1) },
      (err: ApiError) => setMsg(err.message),
    )
  }

  const add = (e: FormEvent) => {
    e.preventDefault()
    post('/api/users', form).then(
      () => { setCreated(`✓ Đã tạo tài khoản ${form.username}.`); setVersion((v) => v + 1); setForm({ ...form, username: '', password: '', name: '' }) },
      (err: ApiError) => setCreated(err.message),
    )
  }

  return (
    <>
      <section className="panel">
        <h2>Tài khoản và phân quyền</h2>
        {msg && <p role="status" className="verdict">{msg}</p>}
        {error && <p role="alert">{error}</p>}
        {data && (
          <table className="table">
            <thead><tr><th>Tên đăng nhập</th><th>Tên</th><th>Vai trò</th></tr></thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.username}>
                  <td>{u.username}</td>
                  <td>{u.name}</td>
                  <td>
                    <select aria-label={`Vai trò của ${u.username}`} value={u.role} onChange={(e) => setRole(u.username, e.target.value)}>
                      {ROLE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <form className="panel" onSubmit={add}>
        <h2>Cấp tài khoản mới</h2>
        <div className="grid-form">
          <label>Tên đăng nhập (không dấu, viết liền)<input required pattern="[a-z0-9._-]+" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></label>
          <label>Mật khẩu (tối thiểu 6 ký tự)<input required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          <label>Họ tên<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>Vai trò
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {ROLE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
        <button className="btn">Tạo tài khoản</button>
        {created && <p role="status" className="muted">{created}</p>}
      </form>
    </>
  )
}

export function Export() {
  const [msg, setMsg] = useState('')
  const download = () => {
    api<unknown>('/api/export/anonymized').then(
      (data) => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
        const a = Object.assign(document.createElement('a'), { href: url, download: 'du-lieu-an-danh.json' })
        a.click()
        URL.revokeObjectURL(url)
        setMsg('Đã tải file. Dữ liệu đã bỏ tên người, tên vườn và ghi chú.')
      },
      (err: ApiError) => setMsg(err.message),
    )
  }
  return (
    <section className="panel">
      <h2>Xuất dữ liệu nghiên cứu</h2>
      <p className="muted">Trạm, mẫu lab và nhật ký đã ẩn danh. Tọa độ làm tròn 0,1 độ.</p>
      <button className="btn" onClick={download}>Tải dữ liệu đã ẩn danh (JSON)</button>
      {msg && <p role="status" className="muted">{msg}</p>}
    </section>
  )
}
