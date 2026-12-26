'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

const USER_KEY = 'admin_user'

export default function CrossTabSync() {
  const router = useRouter()
  useEffect(() => {
    const handler = (e: StorageEvent) => {
      if (e.key !== USER_KEY) return
      if (!e.newValue) {
        localStorage.removeItem(USER_KEY)
        router.push('/auth/login')
        return
      }
      // Hanya reload tab lain kalau akun user benar-benar berganti (bukan
      // sekadar refresh profil / last_login_at dari getMe di background).
      try {
        const prev = e.oldValue ? JSON.parse(e.oldValue) : null
        const next = JSON.parse(e.newValue)
        if (prev?.id && next?.id && prev.id !== next.id) {
          window.location.reload()
        }
      } catch {
        // abaikan JSON rusak
      }
    }
    window.addEventListener('storage', handler)
    return () => window.removeEventListener('storage', handler)
  }, [router])
  return null
}
