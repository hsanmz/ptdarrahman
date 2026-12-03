import { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { API_BASE } from '@/api/client'
import { useBrand, AuthCard } from '@repo/ui'
import loginIllustration from '@/assets/login-illustration.jpg'

function translateLoginError(message: string): string {
  const m = message.toLowerCase()
  // Blokir module: semua modul dinonaktifkan oleh superadmin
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

  // Halaman tujuan setelah login: state.from (mis. /exam/:id) bila ada, else dashboard
  const nextDest =
    ((location.state as { from?: string } | null)?.from || '').trim()

  const [loginSuccess, setLoginSuccess] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [loading, setLoading] = useState(false)
  const [successName, setSuccessName] = useState('')
  const { logoUrl } = useBrand(API_BASE)

  // Redirect to dashboard logic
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
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-gradient-to-br from-emerald-50/60 via-background to-amber-50/35 lg:flex-row">
      {/* Unified ambient background */}
      <div className="pointer-events-none absolute -top-28 -left-24 h-[380px] w-[380px] rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 left-1/2 h-[320px] w-[320px] -translate-x-1/2 rounded-full bg-emerald-500/[0.06] blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 -right-24 h-[360px] w-[360px] rounded-full bg-gold-accent/15 blur-3xl" />

      {/* ── LEFT ILLUSTRATION PANEL (60% desktop, transparan lembut menyatu ke kanan) ── */}
      <aside className="relative flex w-full shrink-0 flex-col overflow-hidden bg-white/55 backdrop-blur-md px-5 py-3.5 border-b border-border/40 lg:w-[60%] lg:min-h-dvh lg:justify-between lg:border-b-0 lg:bg-gradient-to-br lg:from-emerald-500/[0.07] lg:via-white/55 lg:to-transparent lg:backdrop-blur-none lg:px-14 lg:py-10">
        {/* Soft radial accent behind illustration */}
        <div className="pointer-events-none hidden lg:block absolute top-1/2 left-1/2 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70 blur-3xl" />
        {/* Smooth horizontal transition fade into right auth panel */}
        <div className="pointer-events-none hidden lg:block absolute inset-y-0 right-0 w-28 bg-gradient-to-r from-transparent to-background/70" />

        {/* Brand mark (mobile) */}
        <div className="relative z-10 flex items-center justify-center lg:hidden">
          <p className="font-heading text-[11px] font-semibold uppercase tracking-[0.28em] text-primary">
            PPDB PTDARRAHMAN
          </p>
        </div>

        {/* Showcase (desktop) */}
        <div className="relative z-10 hidden flex-1 flex-col items-center justify-center text-center lg:flex">
          <span className="inline-flex items-center rounded-full border border-primary/20 bg-white/70 backdrop-blur-xs px-4 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary shadow-2xs">
            Penerimaan Peserta Didik Baru
          </span>
          <h2 className="font-heading mt-4 text-3xl font-bold leading-tight text-foreground xl:text-4xl">
            Portal Admisi <span className="text-primary">PTDARRAHMAN</span>
          </h2>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
            Pesantren Tahfidz Qur&apos;an dan Digital Ar-Rahman — membentuk generasi Qur&apos;ani yang unggul dan melek
            teknologi digital.
          </p>

          <div className="mt-7 w-full max-w-[420px] xl:max-w-[460px]">
            <img
              src={loginIllustration}
              alt="Ilustrasi Santri PPDB PTDARRAHMAN"
              className="mx-auto h-auto w-full object-contain mix-blend-multiply"
            />
          </div>
        </div>

        <p className="relative z-10 hidden text-center text-[11px] text-muted-foreground/75 lg:block">
          Pesantren Tahfidz Qur&apos;an dan Digital Ar-Rahman · Sejak 2021 · Bekasi
        </p>
      </aside>

      {/* ── RIGHT FORM (40% desktop) ── */}
      <main className="relative z-10 flex w-full flex-1 items-center justify-center px-4 py-6 sm:px-8 lg:w-[40%] lg:flex-none lg:px-10 lg:py-12">
        <div className="w-full max-w-md flex flex-col items-center justify-center">
          <AuthCard
            title="Selamat Datang"
            subtitle="Sistem PTDARRAHMAN"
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

          <p className="mt-5 text-center text-sm text-muted-foreground">
            Belum memiliki akun?{' '}
            <Link to="/register" className="font-semibold text-primary hover:underline">
              Register
            </Link>
          </p>

          <p className="mt-3 text-center text-xs text-muted-foreground lg:mt-4">
            Pendaftar dapat memulihkan akun dengan NIK dan tanggal lahir. Admin PPDB yang lupa akses dapat menghubungi Superadmin.
          </p>
        </div>
      </main>
    </div>
  )
}
