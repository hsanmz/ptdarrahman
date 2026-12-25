import { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { API_BASE } from '@/api/client'
import { useBrand, AuthCard } from '@repo/ui'
import loginBgFull from '@/assets/2db7c420-42cd-454d-aab2-ccfcfaaf0cac.png'

function translateLoginError(message: string): string {
  const m = message.toLowerCase()
  if (m.startsWith('module_disabled:') || m.includes('module_disabled')) {
    return 'Akses ditolak: semua modul dinonaktifkan oleh superadmin. Hubungi superadmin untuk mengaktifkan akses.'
  }
  if (m.includes('invalid username') || m.includes('wrong password') || m.includes('incorrect')) {
    return 'Username atau password salah. Silakan coba lagi.'
  }
  if (m.includes('inactive')) return 'Akun ini tidak aktif. Hubungi admin.'
  if (m.includes('locked')) return 'Akun terkunci karena terlalu banyak percobaan gagal. Coba lagi nanti.'
  if (m.includes('too many') || m.includes('rate limit')) return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'
  return message
}

export default function LoginPage() {
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const nextDest =
    ((location.state as { from?: string } | null)?.from || '').trim()

  const [loginSuccess, setLoginSuccess] = useState(false)
  const [errorMsg, setErrorMsg] = useState(() =>
    sessionStorage.getItem('ppdb_session_expired') === '1'
      ? 'Sesi Anda telah berakhir. Silakan masuk kembali.'
      : ''
  )
  const [loading, setLoading] = useState(false)
  const [successName, setSuccessName] = useState('')
  const { logoUrl } = useBrand(API_BASE)

  useEffect(() => {
    sessionStorage.removeItem('ppdb_session_expired')
  }, [])

  useEffect(() => {
    if (!user) return
    const isApplicantUser = user.user_type === 'applicant'
    const dest = nextDest || (isApplicantUser ? '/applicant' : '/admin/dashboard')

    if (loginSuccess) {
      const timer = setTimeout(() => navigate(dest, { replace: true }), 500)
      return () => clearTimeout(timer)
    } else {
      navigate(dest, { replace: true })
    }
  }, [loginSuccess, user, nextDest, navigate])

  if (user && !loginSuccess) {
    return null
  }

  const handleLogin = async (username: string, password: string) => {
    try {
      setErrorMsg('')
      setLoading(true)
      await login(username, password)
      setSuccessName(username)
      setLoginSuccess(true)
    } catch (err) {
      setLoginSuccess(false)
      setErrorMsg(translateLoginError(err instanceof Error ? err.message : 'Login gagal'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[#F7F4EC] lg:flex-row">
      {/* Full-page 1-screen background (60/40 split on desktop, cream side on mobile) */}
      <img
        src={loginBgFull}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right lg:object-center"
      />

      {/* ── LEFT SHOWCASE PANEL (60% desktop) ── */}
      <aside className="relative z-10 flex w-full shrink-0 flex-col overflow-hidden bg-white/75 backdrop-blur-md px-5 py-2.5 border-b border-border/40 lg:w-[60%] lg:h-dvh lg:justify-between lg:border-b-0 lg:bg-transparent lg:backdrop-blur-none lg:px-14 lg:pt-10 lg:pb-3.5">
        {/* Desktop subtle back link (absolute top-left, adds 0px height) */}
        <Link
          to="/"
          className="hidden lg:inline-flex items-center gap-1.5 absolute left-8 top-6 z-20 rounded-full border border-white/25 bg-black/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-50 backdrop-blur-xs transition-colors hover:bg-black/25"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Beranda</span>
        </Link>

        {/* Brand mark (mobile) */}
        <div className="relative z-10 flex items-center justify-center lg:hidden">
          <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.28em] text-primary">
            PANDA - PTDARRAHMAN
          </p>
        </div>

        {/* Top Header Copy positioned cleanly in upper emerald arch above the characters */}
        <div className="relative z-10 hidden flex-col items-center text-center lg:flex pt-2">
          <span className="inline-flex items-center rounded-full border border-white/25 bg-black/15 backdrop-blur-xs px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-100">
            Student Admission
          </span>
          <h2 className="font-heading mt-3 text-3xl font-bold leading-tight text-white drop-shadow-xs xl:text-4xl">
            PANDA <span className="text-[#E6C068]">PTDARRAHMAN</span>
          </h2>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-emerald-50/90">
            Pendaftaran Pesantren Tahfidz Qur&apos;an dan Digital Ar-Rahman.
          </p>
        </div>

        <p className="relative z-10 hidden text-center text-[11px] text-emerald-50/90 drop-shadow-xs lg:block">
          Pesantren Tahfidz Qur&apos;an dan Digital Ar-Rahman · Sejak 2021 · Bekasi
        </p>
      </aside>

      {/* Mobile back link below header */}
      <div className="relative z-10 px-4 pt-2 lg:hidden">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Beranda</span>
        </Link>
      </div>

      {/* ── RIGHT FORM (40% desktop) ── */}
      <main className="relative z-10 flex w-full flex-1 min-h-0 flex-col overflow-y-auto px-4 py-1.5 sm:px-8 lg:w-[40%] lg:flex-none lg:overflow-hidden lg:px-10 lg:py-6">
        <div className="my-auto mx-auto w-full max-w-md flex flex-col items-center justify-center">
          <AuthCard
            title="Student Admission"
            subtitle="PANDA - PTDARRAHMAN"
            logoUrl={logoUrl || undefined}
            loading={loading}
            success={loginSuccess}
            error={errorMsg}
            successName={successName}
            onSubmit={handleLogin}
            submitText="Masuk"
            forgotText="Lupa username/password?"
            recoveryMode="applicant"
            recoveryApiBase={API_BASE}
          />

          <p className="mt-2.5 text-center text-sm text-muted-foreground lg:mt-4">
            Belum memiliki akun?{' '}
            <Link to="/register" className="font-semibold text-primary hover:underline">
              Register
            </Link>
          </p>

          <p className="mt-1.5 text-center text-[11px] leading-snug text-muted-foreground lg:mt-2 lg:text-xs">
            <span className="sm:hidden">Lupa akun pendaftar? Pulihkan via NIK &amp; tanggal lahir.</span>
            <span className="hidden sm:inline">
              Pendaftar dapat memulihkan akun dengan NIK dan tanggal lahir. Admin PPDB yang lupa akses dapat menghubungi Superadmin.
            </span>
          </p>
        </div>
      </main>
    </div>
  )
}
