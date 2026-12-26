import { cache } from 'react'

import type {
  Achievement,
  AboutContent,
  ContactInfo,
  Facility,
  FaqItem,
  GalleryItem,
  HeroSlide,
  LeadershipBoard,
  LeadershipMember,
  NewsArticle,
  Program,
  SettingsItem,
  SocialLink,
  Staff,
  Testimonial,
} from './types'
import { groupLeadership } from '../data/leadership'
import { convertToWebP } from './image-file'

export const PRIMARY_API = (
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:8000'
).replace(/\/+$/, '')
// Fallback API opsional (mis. darurat ke server kedua). Kosongkan untuk
// menonaktifkan mekanisme fallback; JANGAN fallback ke localhost di produksi.
export const FALLBACK_API = (process.env.NEXT_PUBLIC_FALLBACK_API_URL || '').replace(/\/+$/, '')

/** Resolusi URL API dinamis: di browser, sesuaikan otomatis ke same-origin relative URL */
export function getApiBase(): string {
  if (typeof window !== 'undefined') {
    // Jika halaman dibuka via HTTPS, browser akan memblokir request ke HTTP (Mixed Content).
    // Kembalikan relative URL ('') agar request otomatis diproxy oleh Next.js via HTTPS same-origin.
    if (window.location.protocol === 'https:') {
      const envApi = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '')
      if (envApi && envApi.startsWith('https://') && !envApi.includes('localhost') && !envApi.includes('127.0.0.1')) {
        return envApi
      }
      return ''
    }

    const envApi = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '')
    // Jika env API adalah URL eksternal/publik yang valid (bukan localhost/127.0.0.1/internal docker), gunakan itu
    if (envApi && !envApi.includes('localhost') && !envApi.includes('127.0.0.1') && !envApi.includes('http://api:')) {
      return envApi
    }
    // Di browser di production atau remote device (mis. mobile/laptop lain), SELALU gunakan
    // relative URL ('') agar semua request diproxy oleh Next.js rewrites.
    // JANGAN PERNAH fallback ke hostname:8000 karena port 8000 tidak terbuka untuk publik
    // dan menyebabkan timeout 2-3 menit pada device luar (failed to fetch).
    return ''
  }
  return PRIMARY_API
}

export const API_BASE = PRIMARY_API
const USER_KEY = 'admin_user'

// ── Dummy auth (dev-only) ────────────────────────────────────
// Aktifkan lewat NEXT_PUBLIC_MOCK_AUTH=true di .env lokal saat backend/DB belum
// bisa dipakai. Login tidak menghubungi server: cukup mengisi sesi `admin_user`
// dengan user dummy, sehingga chrome dashboard bisa dibuka untuk inspeksi.
// Wajib `false` di produksi (default mati).
export const MOCK_AUTH = process.env.NODE_ENV !== 'production' && (process.env.NEXT_PUBLIC_MOCK_AUTH || '').trim().toLowerCase() === 'true'

export interface AuthMe {
  id: string; username: string; email: string; phone?: string; full_name: string
  avatar_url: string; user_type: string; is_active: boolean
  role_id: string; role_name: string; is_superadmin: boolean
  permissions: Record<string, string>
  page_permissions: string[]
  crud_permissions?: string[]
  created_at?: string
  last_login_at?: string
}

function buildMockUser(username = 'admin'): AuthMe {
  return {
    id: 'mock-admin-0001',
    username: username || 'admin',
    email: 'admin@localhost',
    full_name: 'Admin CMS (Dummy)',
    avatar_url: '',
    user_type: 'superadmin',
    is_active: true,
    role_id: 'mock-role-superadmin',
    role_name: 'Superadmin',
    is_superadmin: true,
    permissions: { companyprofile: 'crud', ppdb: 'crud' },
    page_permissions: [],
    crud_permissions: ['news', 'programs', 'facilities', 'staff', 'about', 'leadership', 'achievements', 'gallery', 'testimonials', 'faq', 'social', 'contact', 'settings', 'ppdb'],
  }
}

/** Sesi dummy yang sudah tersimpan, atau buat+simpan baru. */
export function getMockUser(username = 'admin'): AuthMe {
  if (typeof window !== 'undefined') {
    const raw = localStorage.getItem(USER_KEY)
    if (raw) {
      try { return JSON.parse(raw) as AuthMe } catch { /* simpan ulang di bawah */ }
    }
  }
  const user = buildMockUser(username)
  if (typeof window !== 'undefined') localStorage.setItem(USER_KEY, JSON.stringify(user))
  return user
}

function isRetryableStatus(status: number): boolean {
  // Hanya 5xx yang boleh fallback. 404 berarti "tidak ada" — fallback ke
  // server lain hanya menyia-nyiakan request dan menutupi error asli.
  return status >= 500
}

async function fetchWithFallback(url: string, opts?: RequestInit): Promise<Response> {
  const currentBase = getApiBase()
  
  // Timeout pelindung 15 detik agar koneksi macet/timeout tidak membuat browser gantung 2-3 menit
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)

  // Gabungkan signal jika caller sudah menyediakan AbortSignal
  const signal = controller.signal
  if (opts?.signal) {
    const parentSignal = opts.signal
    if (parentSignal.aborted) {
      clearTimeout(timer)
      controller.abort()
    } else {
      parentSignal.addEventListener('abort', () => {
        clearTimeout(timer)
        controller.abort()
      }, { once: true })
    }
  }

  const finalOpts: RequestInit = {
    ...opts,
    signal,
  }

  try {
    if (!FALLBACK_API || !currentBase || currentBase === FALLBACK_API) {
      const res = await fetch(url, finalOpts)
      clearTimeout(timer)
      return res
    }

    const fallbackUrl = url.replace(currentBase, FALLBACK_API)

    let res: Response
    try {
      res = await fetch(url, finalOpts)
    } catch {
      // API lokal/primer gagal atau timeout -> coba API fallback jika ada
      const fallbackRes = await fetch(fallbackUrl, finalOpts)
      clearTimeout(timer)
      return fallbackRes
    }

    if (isRetryableStatus(res.status)) {
      try {
        const fallbackRes = await fetch(fallbackUrl, finalOpts)
        clearTimeout(timer)
        return fallbackRes
      } catch {
        clearTimeout(timer)
        return res
      }
    }
    clearTimeout(timer)
    return res
  } catch (err) {
    clearTimeout(timer)
    throw err
  }
}

function _redirectLogin() {
  if (typeof window !== 'undefined') {
    const hadSession = Boolean(localStorage.getItem(USER_KEY))
    localStorage.removeItem(USER_KEY)
    if (hadSession && window.location.pathname !== '/auth/login') {
      sessionStorage.setItem('cp_session_expired', '1')
    }
    window.location.href = '/auth/login'
  }
}

/**
 * Parse JSON dengan aman. Kalau server mengembalikan HTML (mis. halaman
 * error Next / URL API salah), lempar error yang jelas alih-alih
 * `Unexpected token '<'`.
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

let _pendingRefresh: Promise<RefreshOutcome> | null = null

async function tryRefresh(): Promise<RefreshOutcome> {
  if (_pendingRefresh) return _pendingRefresh
  _pendingRefresh = (async (): Promise<RefreshOutcome> => {
    try {
      const res = await fetchWithFallback(`${getApiBase()}/companyprofile/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Client-App': 'companyprofile' },
        body: JSON.stringify({}),
        credentials: 'include' as RequestCredentials,
      })
      if (res.ok) return 'ok'
      if (res.status === 401 || res.status === 403) return 'unauthorized'
      return 'transient'
    } catch {
      return 'transient'
    } finally {
      _pendingRefresh = null
    }
  })()
  return _pendingRefresh
}

async function fetchApi<T>(endpoint: string, opts?: RequestInit): Promise<T> {
  const finalOpts: RequestInit = { cache: 'no-store', ...opts }
  if (opts?.next) delete finalOpts.cache

  const res = await fetchWithFallback(`${getApiBase()}/companyprofile${endpoint}`, finalOpts)
  if (!res.ok) throw new Error(`API ${res.status}: ${res.statusText}`)
  return parseJsonSafe<T>(res, `API ${endpoint}`)
}

export async function safeFetch<T>(endpoint: string, fallback?: T): Promise<T> {
  try { return await fetchApi<T>('/' + endpoint) }
  catch { return (fallback ?? []) as T }
}

type JsonValue = Record<string, unknown>

function mapContent(data: JsonValue | null): JsonValue | null {
  if (!data) return data
  let content = data.content
  if (typeof content === 'string') {
    try { content = JSON.parse(content) } catch { content = null }
  }
  let gallery = data.gallery
  if (typeof gallery === 'string') {
    try { gallery = JSON.parse(gallery) } catch { gallery = null }
  }
  if (content && typeof content === 'object') {
    const obj = content as Record<string, unknown>
    const bodyVal = typeof obj.content === 'string' && obj.content
      ? obj.content
      : typeof obj.body === 'string'
      ? obj.body
      : ''
    if (bodyVal) {
      if (!obj.content) obj.content = bodyVal
      if (!obj.body) obj.body = bodyVal
    }
    if (!obj.excerpt && bodyVal) {
      obj.excerpt = bodyVal
        .replace(/<[^>]*>/g, '')
        .replace(/\r?\n+/g, ' ')
        .trim()
        .slice(0, 160) + '...'
    }
  }
  return { ...data, content: content ?? null, gallery: gallery ?? null }
}

export async function getNews(): Promise<NewsArticle[]> {
  const items = await fetchApi<JsonValue[]>('/news')
  return items.map((item) => mapContent(item) as unknown as NewsArticle)
}

export async function getNewsBySlug(slug: string): Promise<NewsArticle> {
  const item = await fetchApi<JsonValue>(`/news/${slug}`)
  return mapContent(item) as unknown as NewsArticle
}

export async function getPrograms(): Promise<Program[]> {
  const items = await fetchApi<JsonValue[]>('/programs')
  return items.map((item) => mapContent(item) as unknown as Program)
}

// Dedupe fetch dalam satu alur render (React `cache`): `generateMetadata` dan
// page memanggil getNews/getPrograms → tanpa wrapper ini terjadi double-fetch.
export const getNewsCached = cache(getNews)
export const getProgramsCached = cache(getPrograms)

export async function getProgramBySlug(slug: string): Promise<Program> {
  const item = await fetchApi<JsonValue>(`/programs/${slug}`)
  return mapContent(item) as unknown as Program
}

export async function getFacilities(): Promise<Facility[]> {
  const items = await fetchApi<JsonValue[]>('/facilities')
  return items.map((item) => mapContent(item) as unknown as Facility)
}

export async function getStaff(): Promise<Staff[]> {
  const items = await fetchApi<JsonValue[]>('/staff')
  return items.map((item) => mapContent(item) as unknown as Staff)
}

export async function getLeadershipRows(): Promise<LeadershipMember[]> {
  const items = await fetchApi<JsonValue[]>('/leadership')
  return items.map((item) => mapContent(item) as unknown as LeadershipMember)
}

export async function getAboutContentRows(): Promise<AboutContent[]> {
  const items = await fetchApi<JsonValue[]>('/about')
  return items.map((item) => mapContent(item) as unknown as AboutContent)
}

export async function getFaqs(): Promise<FaqItem[]> {
  const items = await fetchApi<JsonValue[]>('/faq', { cache: 'no-store' })
  return items.map((item) => mapContent(item) as unknown as FaqItem)
}

// Baris CMS dikelompokkan per lembaga (Yayasan dulu, lalu Islamic Center)
// sebelum dipakai halaman About; tanpa grouping halaman harus sort sendiri.
export async function getLeadership(): Promise<LeadershipBoard[]> {
  return groupLeadership(await getLeadershipRows())
}

// ── Auth ────────────────────────────────────────────────────

export async function login(username: string, password: string) {
  if (MOCK_AUTH) {
    getMockUser(username)
    return { access_token: 'mock', refresh_token: 'mock', token_type: 'bearer' } as unknown as {
      access_token: string; refresh_token: string; token_type: string
    }
  }
  const res = await fetchWithFallback(`${getApiBase()}/companyprofile/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-App': 'companyprofile' },
    body: JSON.stringify({ username, password }),
    credentials: 'include' as RequestCredentials,
  })
  if (!res.ok) {
    const text = await res.text()
    let msg: string
    try { const j = JSON.parse(text); msg = j.detail || j.message || j.error || text } catch { msg = text }
    throw new Error(msg || 'Login failed')
  }
  const data = await parseJsonSafe<{ user?: unknown }>(res, 'Login')
  if (data.user) {
    localStorage.setItem(USER_KEY, JSON.stringify(data.user))
  }
  return data as unknown as { access_token: string; refresh_token: string; token_type: string }
}

// ── Logout ────────────────────────────────────────────────────

export async function logout() {
  try {
    await fetchWithFallback(`${getApiBase()}/companyprofile/auth/logout`, {
      method: 'POST',
      // Wajib: tanpa Content-Type, fetch kirim `text/plain` dan FastAPI
      // menolak body sebagai JSON → 422 (cookie tetap aktif di server).
      headers: { 'Content-Type': 'application/json', 'X-Client-App': 'companyprofile' },
      body: JSON.stringify({}),
      credentials: 'include' as RequestCredentials,
    })
  } catch {
    // Best-effort; proceed with local cleanup
  }
  if (typeof window !== 'undefined') {
    localStorage.removeItem(USER_KEY)
  }
}

// ── Mutations (protected) ───────────────────────────────────

async function fetchApiWithAuth<T>(endpoint: string, opts: RequestInit): Promise<T> {
  let res = await fetchWithFallback(`${getApiBase()}/companyprofile${endpoint}`, {
    cache: 'no-store',
    ...opts,
    credentials: 'include' as RequestCredentials,
    headers: {
      'Content-Type': 'application/json',
      'X-Client-App': 'companyprofile',
      ...(opts.headers as Record<string, string>),
    },
  })
  if (res.status === 401) {
    const outcome = await tryRefresh()
    if (outcome === 'ok') {
      res = await fetchWithFallback(`${getApiBase()}/companyprofile${endpoint}`, {
        ...opts,
        credentials: 'include' as RequestCredentials,
        headers: {
          'Content-Type': 'application/json',
          'X-Client-App': 'companyprofile',
          ...(opts.headers as Record<string, string>),
        },
      })
    } else if (outcome === 'transient') {
      throw new Error('Koneksi ke server sedang terganggu. Coba lagi sebentar.')
    }
    if (res.status === 401) {
      _redirectLogin()
      throw new Error('Unauthorized')
    }
  }
  if (!res.ok) {
    const body = await res.text()
    let msg: string
    try { const j = JSON.parse(body); msg = j.detail || j.message || j.error || body } catch { msg = body }
    throw new Error(msg || `API ${res.status}`)
  }
  if (res.status === 204) return undefined as T
  return parseJsonSafe<T>(res, `API ${endpoint}`)
}

/**
 * Fetch a single row with its FULL payload for the admin edit form.
 *
 * The list endpoint deliberately strips the heavy `content` body and nulls
 * `gallery` to keep public list responses small. The admin edit form must
 * never be seeded from that stripped row — saving it back would wipe the
 * article text and the gallery. Always go through this function before
 * opening the edit dialog.
 */
export async function getEntityDetail(endpoint: string, key: string): Promise<JsonValue> {
  const clean = endpoint.replace(/^\/+/, '')
  const item = await fetchApiWithAuth<JsonValue>(
    `/${clean}/${encodeURIComponent(key)}`,
    { method: 'GET' },
  )
  return mapContent(item) as JsonValue
}

export async function createItem(endpoint: string, data: JsonValue) {
  return fetchApiWithAuth(endpoint, { method: 'POST', body: JSON.stringify(data) })
}

export async function updateItem(endpoint: string, data: JsonValue) {
  return fetchApiWithAuth(endpoint, { method: 'PUT', body: JSON.stringify(data) })
}

export async function deleteItem(endpoint: string) {
  return fetchApiWithAuth(endpoint, { method: 'DELETE' })
}

export async function getAchievements(): Promise<Achievement[]> {
  const items = await fetchApi<JsonValue[]>('/achievements')
  return items.map((item) => mapContent(item) as unknown as Achievement)
}

export async function getGallery(skip = 0, limit = 100): Promise<GalleryItem[]> {
  const params = new URLSearchParams({
    skip: String(Math.max(0, skip)),
    limit: String(Math.max(1, limit)),
  })
  const items = await fetchApi<JsonValue[]>(`/gallery?${params.toString()}`)
  return items.map((item) => mapContent(item) as unknown as GalleryItem)
}

export async function getTestimonials(): Promise<Testimonial[]> {
  const items = await fetchApi<JsonValue[]>('/testimonials')
  return items.map((item) => mapContent(item) as unknown as Testimonial)
}

export async function getSocialLinks(): Promise<SocialLink[]> {
  return fetchApi<JsonValue[]>('/social-links').then(
    (items) => items as unknown as SocialLink[]
  )
}

// ── Hero beranda (tab Hero Beranda di dashboard) ──

export async function getHeroSlides(): Promise<HeroSlide[]> {
  const items = await fetchApi<JsonValue[]>('/hero-slides')
  return items.map((item) => mapContent(item) as unknown as HeroSlide)
}

export async function getPpdbContentRows(): Promise<JsonValue[]> {
  const items = await fetchApi<JsonValue[]>('/ppdb')
  return items.map((item) => mapContent(item) as JsonValue)
}

// Paginated variant used by the admin dashboard list views. Each page holds up
// to `perPage` rows; the backend applies the same `mapContent` normalization.
const ADMIN_PAGE_SIZE = 25

export async function getEntityPage(
  endpoint: string,
  page: number,
  perPage: number = ADMIN_PAGE_SIZE
): Promise<JsonValue[]> {
  const skip = (page - 1) * perPage
  const clean = endpoint.replace(/^\/+/, '')
  const items = await fetchApi<JsonValue[]>(
    `/${clean}?skip=${skip}&limit=${perPage}`,
    { cache: 'no-store' }
  )
  return items.map((item) => mapContent(item) as JsonValue)
}

export async function getContactInfo(): Promise<ContactInfo | null> {
  // Backend membalas 404 saat tabel contact_info masih kosong (database baru).
  // Itu bukan error — perlakukan sebagai "belum ada data" agar editor Info
  // Kontak bisa membuat baris pertama lewat PUT /contact-info. Error lain
  // (500, koneksi, dsb.) tetap dilempar.
  try {
    const item = await fetchApi<JsonValue | null>('/contact-info')
    return (item ?? null) as unknown as ContactInfo | null
  } catch (e) {
    if (e instanceof Error && e.message.includes('404')) return null
    throw e
  }
}

export async function updateContactInfo(data: JsonValue) {
  return fetchApiWithAuth<JsonValue>('/contact-info', {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

async function fetchAuthApi<T>(endpoint: string, opts?: RequestInit & { silent?: boolean }): Promise<T> {
  const { silent = false, ...fetchOpts } = opts ?? {}
  let res = await fetchWithFallback(`${getApiBase()}${endpoint}`, {
    ...fetchOpts,
    credentials: 'include' as RequestCredentials,
    headers: {
      'Content-Type': 'application/json',
      'X-Client-App': 'companyprofile',
      ...(fetchOpts?.headers as Record<string, string>),
    },
  })
  if (res.status === 401) {
    const outcome = await tryRefresh()
    if (outcome === 'ok') {
      res = await fetchWithFallback(`${getApiBase()}${endpoint}`, {
        ...fetchOpts,
        credentials: 'include' as RequestCredentials,
        headers: {
          'Content-Type': 'application/json',
          'X-Client-App': 'companyprofile',
          ...(fetchOpts?.headers as Record<string, string>),
        },
      })
    } else if (outcome === 'transient') {
      throw new Error('Koneksi ke server sedang terganggu. Coba lagi sebentar.')
    }
    if (res.status === 401) {
      if (!silent) _redirectLogin()
      throw new Error('Unauthorized')
    }
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    let msg = `API ${res.status}`
    try {
      const body = JSON.parse(text)
      msg = body.detail || body.error || msg
    } catch { if (text) msg = text.slice(0, 200) }
    throw new Error(msg)
  }
  if (res.status === 204) return undefined as T
  return parseJsonSafe<T>(res, `API ${endpoint}`)
}

export async function getMe(opts?: { silent?: boolean }): Promise<AuthMe> {
  if (MOCK_AUTH) return getMockUser()
  return fetchAuthApi<AuthMe>('/companyprofile/auth/me', { silent: opts?.silent })
}

export async function updateProfile(data: {
  username?: string; email?: string; phone?: string; full_name?: string; avatar_url?: string
  old_password?: string; new_password?: string
}) {
  return fetchAuthApi<JsonValue>('/companyprofile/auth/profile', { method: 'PUT', body: JSON.stringify(data) })
}

export async function uploadImage(file: File, purpose = 'general') {
  const fileToUpload = await convertToWebP(file).catch(() => file)
  const form = new FormData()
  form.append('file', fileToUpload)
  form.append('purpose', purpose)
  const uploadUrl = `${getApiBase()}/companyprofile/upload`
  let res = await fetchWithFallback(uploadUrl, {
    method: 'POST',
    body: form,
    headers: { 'X-Client-App': 'companyprofile' },
    credentials: 'include' as RequestCredentials,
  })
  if (res.status === 401) {
    const outcome = await tryRefresh()
    if (outcome === 'ok') {
      res = await fetchWithFallback(uploadUrl, {
        method: 'POST',
        body: form,
        headers: { 'X-Client-App': 'companyprofile' },
        credentials: 'include' as RequestCredentials,
      })
    } else if (outcome === 'transient') {
      throw new Error('Koneksi ke server sedang terganggu. Coba lagi sebentar.')
    }
    if (res.status === 401) {
      _redirectLogin(); throw new Error('Unauthorized')
    }
  }
  if (!res.ok) {
    let msg = `Upload failed: ${res.status}`
    const text = await res.text()
    try {
      const body = JSON.parse(text)
      const detail = body?.detail ?? body?.message ?? body?.error
      if (typeof detail === 'string' && detail) {
        msg = detail
      } else if (Array.isArray(detail) && detail.length > 0) {
        const first = detail[0]
        if (typeof first?.msg === 'string' && first.msg) msg = first.msg
      }
    } catch {
      if (text) msg = text.slice(0, 200)
    }
    throw new Error(msg)
  }
  const data = await parseJsonSafe<{ url: string }>(res, 'Upload')
  return data.url as string
}

export async function getSessions(): Promise<{ sessions: unknown[] }> {
  return fetchAuthApi<{ sessions: unknown[] }>('/companyprofile/auth/sessions')
}

export async function revokeSession(id: string): Promise<void> {
  await fetchAuthApi(`/companyprofile/auth/sessions/${id}`, { method: 'DELETE' })
}

/**
 * Ambil ringkasan jumlah konten semua modul dalam satu request.
 * Jauh lebih cepat dari memanggil 10+ endpoint list terpisah hanya untuk count.
 * Jika endpoint /stats belum tersedia (mis. backend lama), fallback ke 0 semua.
 */
export async function getCmsStats(): Promise<Record<string, number>> {
  try {
    const res = await fetchWithFallback(`${getApiBase()}/companyprofile/stats`, {
      cache: 'no-store',
      headers: { 'X-Client-App': 'companyprofile' },
      credentials: 'include' as RequestCredentials,
    })
    if (!res.ok) return {}
    return parseJsonSafe<Record<string, number>>(res, 'Stats')
  } catch {
    return {}
  }
}

export interface SiteSetting {
  key: string
  value: string
}

export async function getSettings(): Promise<SettingsItem[]> {
  return fetchApi<SettingsItem[]>('/settings')
}

export async function getAdminSettings(): Promise<SettingsItem[]> {
  return fetchApiWithAuth<SettingsItem[]>('/settings-admin', { method: 'GET' })
}

export async function updateSetting(key: string, value: string) {
  return fetchApiWithAuth<SiteSetting>(`/settings/${encodeURIComponent(key)}`, {
    method: 'PUT',
    body: JSON.stringify({ value }),
  })
}
