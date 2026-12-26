import { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react'
import type { AuthUser } from '../types'
import * as api from '../api/client'

/**
 * Tandai sesi berakhir lalu pindah ke halaman login. Flag di sessionStorage
 * dibaca LoginPage untuk menampilkan pesan "sesi berakhir" — window.location
 * memuat ulang seluruh aplikasi sehingga toast biasa tidak sempat tampil.
 */
function forceSessionExpiredRedirect() {
  sessionStorage.setItem('sa_session_expired', '1')
  window.location.href = '/auth/login'
}

interface AuthContextType {
  user: AuthUser | null
  loading: boolean
  login: (username: string, password: string) => Promise<AuthUser>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  login: async () => { throw new Error('AuthContext not initialized') },
  logout: async () => {},
  refreshUser: async () => {},
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() =>
    api.getStoredUser() ?? (api.MOCK_AUTH ? api.getMockUser() : null)
  )
  // loading true saat mount agar cookie HTTP-only yang masih valid langsung
  // memulihkan sesi (termasuk saat membuka /dashboard atau /auth/login dengan localStorage kosong).
  const [loading, setLoading] = useState(true)
  // Hitung kegagalan getMe berturut-turut saat revalidasi berkala.
  const consecutiveFailures = useRef(0)

  useEffect(() => {
    // Validate token in background. Hanya logout kalau benar-benar 401;
    // gangguan jaringan sementara saat buka tab jangan menghapus sesi.
    api.getMe({ silent: true }).then((u) => {
      setUser(u)
      consecutiveFailures.current = 0
    }).catch((e) => {
      if (api.isApiError(e) && e.status === 401) {
        setUser(null)
      }
    }).finally(() => setLoading(false))

    // Revalidasi berkala hanya saat ada sesi aktif (hindari redirect loop di /auth/login).
    const interval = window.setInterval(() => {
      if (!api.getStoredUser()) return
      api.getMe().then((u) => {
        setUser(u)
        consecutiveFailures.current = 0
      }).catch((e) => {
        if (api.isApiError(e) && e.status === 401) {
          setUser(null)
          forceSessionExpiredRedirect()
          return
        }
        consecutiveFailures.current += 1
        if (consecutiveFailures.current >= 3) {
          setUser(null)
          forceSessionExpiredRedirect()
        }
      })
    }, 60_000)

    return () => window.clearInterval(interval)
  }, [])

  const login = useCallback(async (username: string, password: string) => {
    const u = await api.login(username, password)
    setUser(u)
    return u
  }, [])

  const logout = useCallback(async () => {
    await api.logout()
    setUser(null)
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const u = await api.getMe()
      setUser(u)
    } catch { /* ignore */ }
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
