// A01 Đăng nhập: trang dùng chung cho Administrator, Dispatcher và Driver.
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useAuth } from '../auth.jsx'
import { HOME } from '../format.js'
import { Alert, Button, Field } from '../components/ui.jsx'
import BrandMark from '../components/BrandMark.jsx'

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={user.mustChangePassword ? '/account/password' : HOME[user.role]} replace />

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const u = await login(username.trim(), password)
      navigate(u.mustChangePassword ? '/account/password' : HOME[u.role], { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <aside className="login-side">
        <BrandMark className="login-mark" size={240} stroke={1.1} />
        <div className="login-title">
          <BrandMark className="login-mark-sm" size={28} />
          <span>Điều hành giao hàng</span>
        </div>
      </aside>
      <main className="login-main">
        <form className="login-form" onSubmit={submit}>
          <h1 className="h1">Đăng nhập</h1>
          <div className="stack">
            <Field label="Tên đăng nhập">
              <input className="input" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} autoFocus required />
            </Field>
            <Field label="Mật khẩu">
              <input className="input" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
            </Field>
          </div>
          {error && <Alert tone="danger" title={error} />}
          <Button type="submit" block loading={busy}>Đăng nhập</Button>
        </form>
      </main>
    </div>
  )
}
