'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { getApiBase, getMe, login } from '@/app/lib/api'
import { AuthCard, useBrand } from '@repo/ui'

export default function AuthClient() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [successName, setSuccessName] = useState('')

  useEffect(() => {
    if (sessionStorage.getItem('cp_session_expired') === '1') {
      sessionStorage.removeItem('cp_session_expired')
      const id = window.setTimeout(() => {
        setError('Sesi Anda telah berakhir. Silakan masuk kembali.')
      }, 0)
      return () => window.clearTimeout(id)
    }
    // Jika cookie cp_access_token / cp_refresh_token masih valid, langsung ke dashboard.
    let active = true
    getMe({ silent: true })
      .then((me) => {
        if (!active || !me) return
        localStorage.setItem('admin_user', JSON.stringify(me))
        router.replace('/admin/overview')
      })
      .catch(() => { /* belum login — tetap tampilkan form login */ })
    return () => {
      active = false
    }
  }, [router])

  const apiBase = getApiBase?.() ?? ''
  // Logo dinamis via useBrand (GET /companyprofile/settings/logo + live SSE).
  const { logoUrl } = useBrand(apiBase)

  const handleLogin = async (username: string, password: string) => {
    setError('')
    setLoading(true)
    try {
      await login(username, password)
      setSuccessName(username)
      setSuccess(true)
      setTimeout(() => router.push('/admin/overview'), 500)
    } catch (err: unknown) {
      setSuccess(false)
      const msg = err instanceof Error ? err.message : 'Login gagal'
      setError(msg || 'Login gagal')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[var(--bg)] relative overflow-hidden px-4 py-8">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[var(--accent-subtle)] via-transparent to-[var(--color-gold-subtle)] opacity-60" />
      <div className="pointer-events-none absolute inset-0 bg-pattern-dots opacity-[0.35]" />
      <div className="pointer-events-none absolute top-20 right-20 w-72 h-72 rounded-full bg-[var(--accent-subtle)] opacity-40 blur-3xl" />
      <div className="pointer-events-none absolute bottom-20 left-20 w-96 h-96 rounded-full bg-[var(--color-gold-subtle)] opacity-30 blur-3xl" />

      <AuthCard
        title="Selamat Datang"
        subtitle="Sistem PTDARRAHMAN"
        logoUrl={logoUrl || undefined}
        loading={loading}
        success={success}
        error={error}
        successName={successName}
        onSubmit={handleLogin}
        submitText="Masuk"
        forgotText="Lupa username/password?"
        recoveryMode="staff"
        recoveryApiBase={apiBase}
        badgeText="Akses Terbatas"
        badgeIcon={<ShieldCheck className="w-3.5 h-3.5 text-[#D4A853]" />}
      />
    </div>
  )
}
