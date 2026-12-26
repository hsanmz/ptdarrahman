import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react'
import * as api from '@/api/client'

export interface AuthUser {
  id: string; username: string; email: string; phone?: string; full_name: string; role_id: string; role_name?: string; user_type: string; is_active: boolean
  avatar_url?: string
  permissions: Record<string, string>
  is_superadmin: boolean
  page_permissions: string[]
  crud_permissions?: string[]
  payment_status?: string
  payment_deadline?: string
  created_at?: string
  last_login_at?: string
}

interface AuthContextType {
  user: AuthUser | null
  loading: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({ user: null, loading: true, login: async () => {}, logout: async () => {}, refreshUser: async () => {} })

// Dummy auth: pilih peran mock sesuai path supaya tiap panel bisa dibuka
// langsung. `/applicant` & `/checkout` → user applicant; sisanya admin. Hanya
// aktif saat VITE_MOCK_AUTH=true; produksi tidak terpengaruh.
function resolveInitialUser(): AuthUser | null {
  const stored = api.getStoredUser() as AuthUser | null
  if (!api.MOCK_AUTH) return stored
  const wantApplicant = /^\/(applicant|checkout)(\/|$)/.test(window.location.pathname)
  if (stored && (stored.user_type === 'applicant') === wantApplicant) return stored
  return api.getMockUser(wantApplicant ? 'pendaftar' : 'admin') as AuthUser
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => resolveInitialUser())
  // loading hanya true jika ada sesi tersimpan ATAU user membuka rute auth/portal
  // (supaya cookie HTTP-only yang masih valid langsung masuk dashboard meski localStorage kosong).
  const needsAuthProbe = () => {
    if (api.getStoredUser()) return true
    return /^\/(admin|applicant|checkout|exam|auth\/login)(\/|$)/.test(window.location.pathname)
  }
  const [loading, setLoading] = useState(() => needsAuthProbe())
  const consecutiveFailures = useRef(0)

  useEffect(() => {
    if (!needsAuthProbe()) return
    api.getMe({ silent: true }).then((u) => {
      setUser(u)
      consecutiveFailures.current = 0
    }).catch((e) => {
      if (api.isApiError(e) && e.status === 401) {
        api.clearAuth()
        setUser(null)
      }
    }).finally(() => setLoading(false))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Auto-refresh user permissions every 30 seconds to handle dynamic permission changes or account deactivation.
  // Sesi yang benar-benar 401 langsung keluar; gangguan jaringan/timeout ditoleransi 3 kali berturut-turut.
  useEffect(() => {
    if (!user) return
    const interval = setInterval(() => {
      api.getMe().then((u) => {
        setUser(u)
        consecutiveFailures.current = 0
      }).catch((e) => {
        if (api.isApiError(e) && e.status === 401) {
          sessionStorage.setItem('ppdb_session_expired', '1')
          api.clearAuth()
          setUser(null)
          return
        }
        consecutiveFailures.current += 1
        if (consecutiveFailures.current >= 3) {
          sessionStorage.setItem('ppdb_session_expired', '1')
          api.clearAuth()
          setUser(null)
        }
      })
    }, 30000)
    return () => clearInterval(interval)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]) // only re-run if user id changes

  const loginFn = useCallback(async (username: string, password: string) => { const u = await api.login(username, password); setUser(u) }, [])
  const logoutFn = useCallback(async () => { await api.logout(); setUser(null) }, [])
  const refreshUser = useCallback(async () => { try { setUser(await api.getMe()) } catch (e) { void e } }, [])

  return <AuthContext.Provider value={{ user, loading, login: loginFn, logout: logoutFn, refreshUser }}>{children}</AuthContext.Provider>
}

export function useAuth() { return useContext(AuthContext) }

export function usePermission() {
  const { user } = useAuth()
  return {
    hasModuleAccess: (module: string) => {
      if (!user) return false
      if (user.is_superadmin || user.user_type === 'superadmin') return true
      const perm = user.permissions?.[module]
      return Boolean(perm && perm !== 'none')
    },
    canCrudPage: (pageKey: string) => {
      if (!user) return false
      if (user.is_superadmin || user.user_type === 'superadmin') return true
      const perms = user.crud_permissions || []
      if (perms.includes(pageKey)) return true
      if ((pageKey === 'sessions' || pageKey === 'jadwal-seleksi') && (perms.includes('sessions') || perms.includes('jadwal-seleksi'))) return true
      return false
    },
    canAccessPage: (pageKey: string) => {
      if (!user) return false
      if (user.is_superadmin || user.user_type === 'superadmin') return true
      if (pageKey === 'dashboard') return true
      const pagePerms = user.page_permissions || []
      if (pagePerms.length === 0) return true
      if (pagePerms.includes(pageKey)) return true
      if ((pageKey === 'sessions' || pageKey === 'jadwal-seleksi') && (pagePerms.includes('sessions') || pagePerms.includes('jadwal-seleksi'))) return true
      return false
    },
    isAdmin: () => {
      if (!user) return false
      // Superadmin selalu punya akses admin
      if (user.is_superadmin || user.user_type === 'superadmin') return true
      // Applicant TIDAK punya akses admin
      if (user.user_type === 'applicant') return false
      // Admin biasa: harus punya minimal 1 module bukan 'none'
      return Object.values(user.permissions || {}).some(v => v !== 'none')
    },
    hasApplicantAccess: () => {
      if (!user) return false
      // Hanya user_type=applicant yang punya akses applicant dashboard
      return user.user_type === 'applicant'
    },
    pagePermissions: user?.page_permissions || [],
    crudPermissions: user?.crud_permissions || [],
    permissions: user?.permissions || {},
    isSuperadmin: user?.is_superadmin || user?.user_type === 'superadmin',
  }
}

export function normalizeNavKey(href: string): string {
  const key = href.replace(/^\/admin/, '').replace(/^\//, '') || ''
  if (key.startsWith('sessions') || key.startsWith('jadwal-wawancara')) return 'sessions'
  if (key.startsWith('bank-soal')) return 'bank-soal'
  if (key.startsWith('jadwal-seleksi') || key.startsWith('jadwal-ujian') || key.startsWith('monitoring')) return 'jadwal-seleksi'

  if (key.startsWith('pembayaran-formulir')) return 'pembayaran-formulir'
  if (key.startsWith('kuitansi')) return 'pembayaran-formulir'
  const seg = key.split('/')[0] || ''
  return seg || 'dashboard'
}

export function useFilteredNav(items: { label: string; href?: string; module?: string; minLevel?: 'dashboard' | 'read' | 'crud'; roles?: string[]; children?: { label: string; href: string; module?: string; minLevel?: 'dashboard' | 'read' | 'crud' }[] }[]) {
  const { user } = useAuth()
  const { permissions, isSuperadmin, pagePermissions } = usePermission()

  return useMemo(() => {
    if (!user) return items

    return items.reduce((acc, item) => {
      // Check role access
      if (item.roles && !item.roles.includes(user.user_type) && !isSuperadmin) return acc

      // Check module permission
      if (item.module && !isSuperadmin) {
        const perm = permissions[item.module]
        if (!perm || perm === 'none') return acc
      }

      // Filter children based on page_permissions
      const filteredItem = { ...item }
      if (item.children) {
        filteredItem.children = item.children.filter(c => {
          if (!isSuperadmin && pagePermissions.length > 0) {
            const pageKey = normalizeNavKey(c.href)
            if (pageKey === 'dashboard') return true
            if (!pagePermissions.includes(pageKey)) return false
          }
          return true
        })
        if (filteredItem.children.length === 0) return acc
      } else {
        if (!isSuperadmin && pagePermissions.length > 0 && item.href) {
          const pageKey = normalizeNavKey(item.href)
          if (pageKey === 'dashboard') return acc.concat(filteredItem)
          if (pageKey && !pagePermissions.includes(pageKey)) return acc
        }
      }

      acc.push(filteredItem)
      return acc
    }, [] as typeof items)
  }, [items, user, permissions, isSuperadmin, pagePermissions])
}
