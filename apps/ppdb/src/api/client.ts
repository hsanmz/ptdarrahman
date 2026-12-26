const USER_KEY = 'ppdb_user'

export function getApiBase(): string {
  if (typeof window !== 'undefined') {
    // Jika halaman dibuka via HTTPS, browser memblokir request ke HTTP (Mixed Content).
    // Kembalikan relative URL ('') agar request otomatis diproxy oleh spa-server via HTTPS same-origin.
    if (window.location.protocol === 'https:') {
      const envApi = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '')
      if (envApi && envApi.startsWith('https://') && !envApi.includes('localhost') && !envApi.includes('127.0.0.1')) {
        return envApi
      }
      return ''
    }
    const envApi = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '')
    if (envApi && !envApi.includes('localhost') && !envApi.includes('127.0.0.1')) {
      return envApi
    }
    // Di browser selalu gunakan relative URL ('') agar diproxy langsung oleh spa-server / Vite proxy
    return ''
  }
  return (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
}

export const API_BASE = getApiBase()

// ── Dummy auth (dev-only) ────────────────────────────────────
// Aktifkan lewat VITE_MOCK_AUTH=true di .env lokal saat backend/DB belum bisa
// dipakai. Login tidak menghubungi server: sesi `ppdb_user` diisi user dummy.
// Username yang mengandung "pendaftar"/"applicant"/"siswa" memberi user
// bertipe applicant (agar portal pendaftar bisa dibuka); selain itu admin.
// Wajib `false` di produksi (default mati).
export const MOCK_AUTH = !import.meta.env.PROD && (import.meta.env.VITE_MOCK_AUTH || '').trim().toLowerCase() === 'true'

const APPLICANT_HINT = /pendaftar|applicant|siswa|murid/i

export function buildMockUser(username = 'admin') {
  if (APPLICANT_HINT.test(username)) {
    return {
      id: 'mock-applicant-0001',
      username: username || 'pendaftar',
      email: 'pendaftar@localhost',
      full_name: 'Pendaftar (Dummy)',
      role_id: 'mock-role-applicant',
      role_name: 'Pendaftar',
      user_type: 'applicant',
      is_active: true,
      avatar_url: '',
      permissions: { ppdb: 'read' },
      is_superadmin: false,
      page_permissions: [] as string[],
      payment_status: 'paid',
      payment_deadline: '',
    }
  }
  return {
    id: 'mock-admin-0001',
    username: username || 'admin',
    email: 'admin@localhost',
    full_name: 'Admin PPDB (Dummy)',
    role_id: 'mock-role-superadmin',
    role_name: 'Superadmin',
    user_type: 'superadmin',
    is_active: true,
    avatar_url: '',
    permissions: { ppdb: 'crud', companyprofile: 'crud' },
    is_superadmin: true,
    page_permissions: [] as string[],
  }
}

/** Sesi dummy yang cocok dengan hint peran, atau buat+simpan baru. */
export function getMockUser(username = 'admin') {
  const wantApplicant = APPLICANT_HINT.test(username)
  const stored = getStoredUser()
  if (stored && (stored.user_type === 'applicant') === wantApplicant) return stored
  const user = buildMockUser(username)
  setUser(user)
  return user
}
/**
 * Error HTTP dengan status code. Tetap turunan `Error` sehingga kode yang
 * membaca `err.message` tidak terpengaruh; `status` dipakai untuk membedakan
 * penolakan pasti (4xx) dari respons tidak pasti (5xx).
 */
export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError
}

const REQUEST_TIMEOUT_MS = 15_000

async function fetchWithFallback(url: string, opts?: RequestInit): Promise<Response> {
  const headers = new Headers(opts?.headers)
  if (!headers.has('X-Client-App')) headers.set('X-Client-App', 'ppdb')
  if (opts?.signal) {
    return fetch(url, { ...opts, headers, credentials: 'include' as RequestCredentials })
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    return await fetch(url, {
      ...opts,
      headers,
      credentials: 'include' as RequestCredentials,
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Parse JSON dengan aman. Kalau server mengembalikan HTML (mis. index.html
 * karena URL API nyasar ke dev server / proxy salah), lempar error yang
 * jelas alih-alih `Unexpected token '<'`.
 */
async function parseJsonSafe<T>(res: Response, label: string): Promise<T> {
  const ct = res.headers.get('content-type') || ''
  if (!ct.includes('application/json')) {
    const text = await res.text().catch(() => '')
    throw new Error(
      `${label} mengembalikan non-JSON (status ${res.status}). ` +
        `Kemungkinan URL API salah atau backend tidak jalan. Cuplikan: ${text.slice(0, 120)}`
    )
  }
  try {
    return (await res.json()) as T
  } catch {
    throw new Error(`${label} gagal dibaca sebagai JSON (status ${res.status}).`)
  }
}

type RefreshOutcome = 'ok' | 'unauthorized' | 'transient'

let refreshPromise: Promise<RefreshOutcome> | null = null

export function getStoredUser() { try { const u = localStorage.getItem(USER_KEY); return u ? JSON.parse(u) : null } catch { return null } }
export function clearAuth() { localStorage.removeItem(USER_KEY) }
export function setUser(user: unknown) { localStorage.setItem(USER_KEY, JSON.stringify(user)) }

async function tryRefresh(): Promise<RefreshOutcome> {
  if (refreshPromise) return refreshPromise
  refreshPromise = (async (): Promise<RefreshOutcome> => {
    try {
      const res = await fetchWithFallback(`${API_BASE}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Client-App': 'ppdb' }, body: JSON.stringify({}) })
      if (res.ok) return 'ok'
      if (res.status === 401 || res.status === 403) return 'unauthorized'
      return 'transient'
    } catch { return 'transient' } finally { refreshPromise = null }
  })()
  return refreshPromise
}

function isAuthCredentialEndpoint(endpoint: string): boolean {
  const path = endpoint.split('?')[0]
  return path === '/auth/login' || path === '/auth/refresh'
}

export async function apiFetch<T>(endpoint: string, opts: RequestInit & { silent?: boolean } = {}): Promise<T> {
  const { silent = false, ...fetchOpts } = opts
  const headers: Record<string, string> = { ...(fetchOpts.headers as Record<string, string>) }
  if (!(fetchOpts.body instanceof FormData)) headers['Content-Type'] = 'application/json'

  let res = await fetchWithFallback(`${API_BASE}${endpoint}`, { ...fetchOpts, headers })
  if (res.status === 401) {
    // Simpan detail respon pertama: untuk login 401 artinya kredensial salah
    // atau akun tidak ada — tampilkan pesan backend, bukan "Unauthorized".
    const firstBody = await parseJsonSafe<Record<string, string>>(res, `API ${endpoint}`).catch(() => ({ detail: res.statusText }))
    const firstMsg = firstBody?.detail || `API ${res.status}`

    if (!isAuthCredentialEndpoint(endpoint)) {
      const outcome = await tryRefresh()
      if (outcome === 'ok') {
        res = await fetchWithFallback(`${API_BASE}${endpoint}`, { ...fetchOpts, headers })
      } else if (outcome === 'transient') {
        // Jangan logout saat gangguan jaringan/5xx/timeout sementara!
        throw new ApiError('Koneksi ke server sedang terganggu. Coba lagi sebentar.', 503)
      }
    }
    if (res.status === 401) {
      clearAuth();
      if (!silent && window.location.pathname !== '/auth/login') {
        sessionStorage.setItem('ppdb_session_expired', '1')
        window.location.href = '/auth/login';
      }
      throw new ApiError(firstMsg, 401)
    }
  }
  if (!res.ok) { const body = await parseJsonSafe<Record<string, string>>(res, `API ${endpoint}`).catch(() => ({ detail: res.statusText })); throw new ApiError(body.detail || `API ${res.status}`, res.status) }
  if (res.status === 204) return undefined as T
  return parseJsonSafe<T>(res, `API ${endpoint}`)
}

export async function apiFetchBlob(endpoint: string, opts: RequestInit = {}): Promise<Blob> {
  const headers: Record<string, string> = { ...(opts.headers as Record<string, string>) }
  let res = await fetchWithFallback(`${API_BASE}${endpoint}`, { ...opts, headers })
  if (res.status === 401) {
    const outcome = await tryRefresh()
    if (outcome === 'ok') {
      res = await fetchWithFallback(`${API_BASE}${endpoint}`, { ...opts, headers })
    } else if (outcome === 'transient') {
      throw new ApiError('Koneksi ke server sedang terganggu. Coba lagi sebentar.', 503)
    }
    if (res.status === 401) {
      clearAuth()
      if (window.location.pathname !== '/auth/login') {
        sessionStorage.setItem('ppdb_session_expired', '1')
        window.location.href = '/auth/login'
      }
      throw new ApiError('Unauthorized', 401)
    }
  }
  if (!res.ok) {
    const body = await parseJsonSafe<Record<string, string>>(res, `API ${endpoint}`).catch(() => ({ detail: res.statusText }))
    throw new ApiError(body.detail || `API ${res.status}`, res.status)
  }
  return res.blob()
}

export async function login(username: string, password: string) {
  if (MOCK_AUTH) {
    const user = buildMockUser(username)
    setUser(user)
    return user
  }
  const data = await apiFetch<{ user: any }>('/auth/login', { method: 'POST', headers: { 'X-Client-App': 'ppdb' }, body: JSON.stringify({ username, password }) })
  if (data.user) {
    setUser(data.user); return data.user
  }
  return data
}

export async function getMe(opts?: { silent?: boolean }) {
  if (MOCK_AUTH) {
    const stored = getStoredUser()
    if (stored) return stored
    const user = buildMockUser('admin')
    setUser(user)
    return user
  }
  const data = await apiFetch<any>('/auth/me', { silent: opts?.silent }); setUser(data); return data
}

export async function logout() {
  try { await fetchWithFallback(`${API_BASE}/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Client-App': 'ppdb' }, body: JSON.stringify({}) }) } catch (e) { void e }
  clearAuth()
}
