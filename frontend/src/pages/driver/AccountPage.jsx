// Tài khoản Driver: tên người đang đăng nhập, đổi mật khẩu và đăng xuất.
import { ChevronLeft, KeyRound, LogOut } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../auth.jsx'
import { Button } from '../../components/ui.jsx'
import { DriverScreen } from '../../layouts/DriverLayout.jsx'
import { initials } from '../../format.js'

export default function AccountPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const back = <button type="button" className="btn ghost icon-only" onClick={() => navigate(-1)} title="Quay lại"><ChevronLeft size={22} /></button>
  return (
    <DriverScreen title="Tài khoản" back={back}>
      <div className="card driver-profile">
        <span className="avatar avatar-lg">{initials(user.fullName || user.username)}</span>
        <div className="col">
          <span className="driver-title">{user.fullName || user.username}</span>
          <span className="caption muted">Tài xế · {user.username}</span>
        </div>
      </div>
      <Link to="/account/password" className="btn secondary large block"><KeyRound size={18} />Đổi mật khẩu</Link>
      <Button variant="secondary" size="large" block icon={LogOut} onClick={logout}>Đăng xuất</Button>
    </DriverScreen>
  )
}
