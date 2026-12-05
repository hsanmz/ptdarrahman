/**
 * Utility untuk resolusi URL dan Host/Origin dinamis across monorepo
 * (Company Profile, PPDB Portal, Superadmin).
 *
 * Mencegah hardcode static domain (misal ptdarrahman.sch.id).
 * Menyesuaikan otomatis jika dibuka via:
 * 1. IP VPS / Local LAN (misal: 103.55.37.77:3000, 103.55.37.77:5174, 103.55.37.77:5173)
 * 2. Localhost dev (localhost:3000, localhost:5174, localhost:5173)
 * 3. Custom domain via port (misal: youtsasf.xyz:3000, youtsasf.xyz:5174, youtsasf.xyz:5173)
 * 4. Custom domain atau domain resmi via subdomain reverse proxy (misal: youtsasf.xyz, ppdb.youtsasf.xyz, admin.youtsasf.xyz)
 */

function getEnvVar(name: string): string | undefined {
  try {
    return (globalThis as Record<string, any>).process?.env?.[name]
  } catch {
    return undefined
  }
}

export function isIpAddress(hostname: string): boolean {
  if (!hostname) return false
  // IPv4: 4 blok angka 0-255 dipisah titik
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname)) return true
  // IPv6: mengandung setidaknya 2 titik dua atau dibungkus bracket
  if (hostname.includes(':') && (hostname.split(':').length >= 3 || /^\[?[a-fA-F0-9:]+\]?$/.test(hostname))) return true
  return false
}

export function isLocalOrIp(hostname: string): boolean {
  if (!hostname) return false
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || isIpAddress(hostname)
}

/**
 * Cek apakah sebuah URL menunjuk ke alamat lokal (localhost) atau IP literal.
 */
export function isLocalOrIpUrl(url?: string | null): boolean {
  if (!url) return false
  const trimmed = url.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    return isLocalOrIp(parsed.hostname.replace(/^\[|\]$/g, ''))
  } catch {
    return /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]|(?:\d{1,3}\.){3}\d{1,3})(?::\d+)?(?:\/|$)/i.test(trimmed)
  }
}

function resolveFromHost(
  target: 'company' | 'portal' | 'superadmin',
  hostHeader: string,
  protocolHeader?: string | null,
): string {
  const rawHost = hostHeader.trim()
  const [hostnamePart, portPartRaw] = rawHost.split(':')
  const hostname = hostnamePart || ''
  const port = portPartRaw || ''
  const protocol = protocolHeader
    ? `${protocolHeader.replace(/:$/, '')}:`
    : isLocalOrIp(hostname)
      ? 'http:'
      : 'https:'

  if (isLocalOrIp(hostname)) {
    const targetPort = target === 'company' ? '3000' : target === 'portal' ? '5174' : '5173'
    return `${protocol}//${hostname}:${targetPort}`
  }

  const portPart = port && port !== '80' && port !== '443' ? `:${port}` : ''
  if (hostname.includes('arrahmanic.org')) {
    const sub =
      target === 'company'
        ? 'ptd.arrahmanic.org'
        : target === 'portal'
          ? 'ppdbptd.arrahmanic.org'
          : 'adminppdb.arrahmanic.org'
    return `${protocol}//${sub}${portPart}`
  }

  const rootHost = hostname.replace(/^(?:ppdbptd|adminppdb|ppdb|superadmin|admin|portal|www)\./i, '')
  if (port === '3000' || port === '5173' || port === '5174') {
    const targetPort = target === 'company' ? '3000' : target === 'portal' ? '5174' : '5173'
    return `${protocol}//${rootHost}:${targetPort}`
  }

  if (target === 'company') {
    return `${protocol}//${rootHost}${portPart}`
  }
  if (target === 'portal') {
    if (/^ppdb\./i.test(hostname)) {
      return `${protocol}//${hostname}${portPart}`
    }
    return `${protocol}//ppdb.${rootHost}${portPart}`
  }
  if (/^(?:superadmin|admin)\./i.test(hostname)) {
    return `${protocol}//${hostname}${portPart}`
  }
  return `${protocol}//admin.${rootHost}${portPart}`
}

function shouldPreferWindowDomain(candidate?: string): boolean {
  if (typeof window === 'undefined') return false
  if (!candidate) return true
  return !isLocalOrIp(window.location.hostname) && isLocalOrIpUrl(candidate)
}

/**
 * Resolusi URL portal PPDB di sisi server (SSR) berdasarkan request `host` header.
 * Jika `configured` adalah IP/localhost namun request masuk lewat domain publik,
 * gunakan domain portal yang sesuai agar HTML SSR tidak membocorkan URL IP.
 */
export function resolvePortalUrlFromHost(
  hostHeader?: string | null,
  protocolHeader?: string | null,
  configured?: string,
): string {
  const trimmedConfigured = configured?.trim().replace(/\/+$/, '') || ''
  if (hostHeader) {
    const [hostname] = hostHeader.trim().split(':')
    if (!trimmedConfigured || (!isLocalOrIp(hostname) && isLocalOrIpUrl(trimmedConfigured))) {
      return resolveFromHost('portal', hostHeader, protocolHeader)
    }
  }
  if (trimmedConfigured) return trimmedConfigured
  return resolvePortalUrl()
}

/**
 * Base URL situs publik (company profile), untuk action "Lihat Situs" di dashboard
 * atau navigasi antar-modul.
 */
export function resolveCompanyProfileUrl(configured?: string): string {
  const candidate = configured?.trim().replace(/\/+$/, '') || getEnvVar('NEXT_PUBLIC_COMPANY_URL')?.trim().replace(/\/+$/, '')
  if (candidate && !shouldPreferWindowDomain(candidate)) {
    return candidate
  }

  if (typeof window !== 'undefined') {
    return resolveFromHost('company', window.location.host, window.location.protocol)
  }

  if (getEnvVar('NODE_ENV') === 'production') {
    return 'https://ptd.arrahmanic.org'
  }
  return 'http://localhost:3000'
}

/**
 * Dynamic PPDB portal URL resolver based on current active domain/host.
 */
export function resolvePortalUrl(configured?: string): string {
  const candidate = configured?.trim().replace(/\/+$/, '') || getEnvVar('NEXT_PUBLIC_PORTAL_URL')?.trim().replace(/\/+$/, '')
  if (candidate && !shouldPreferWindowDomain(candidate)) {
    return candidate
  }

  if (typeof window !== 'undefined') {
    return resolveFromHost('portal', window.location.host, window.location.protocol)
  }

  if (getEnvVar('NODE_ENV') === 'production') {
    return 'https://ppdbptd.arrahmanic.org'
  }
  return 'http://localhost:5174'
}

/**
 * Dynamic Superadmin panel URL resolver based on current active domain/host.
 */
export function resolveSuperadminUrl(configured?: string): string {
  const candidate = configured?.trim().replace(/\/+$/, '') || getEnvVar('NEXT_PUBLIC_SUPERADMIN_URL')?.trim().replace(/\/+$/, '')
  if (candidate && !shouldPreferWindowDomain(candidate)) {
    return candidate
  }

  if (typeof window !== 'undefined') {
    return resolveFromHost('superadmin', window.location.host, window.location.protocol)
  }

  if (getEnvVar('NODE_ENV') === 'production') {
    return 'https://adminppdb.arrahmanic.org'
  }
  return 'http://localhost:5173'
}

/**
 * Ambil host aktif (misal: 'localhost:5174', '103.55.37.77:5174', 'ppdb.youtsasf.xyz')
 */
export function resolveActiveHost(fallback: string = 'localhost:5174'): string {
  if (typeof window !== 'undefined' && window.location.host) {
    return window.location.host
  }
  return fallback
}

/**
 * Ambil origin aktif (misal: 'http://localhost:5174', 'http://103.55.37.77:5174', 'https://youtsasf.xyz')
 */
export function resolveActiveOrigin(fallback: string = 'http://localhost:5174'): string {
  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin
  }
  return fallback
}
