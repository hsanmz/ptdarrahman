import { headers } from 'next/headers'
import { resolvePortalUrlFromHost } from '@repo/ui/url'

/**
 * Resolves the PPDB portal URL on the server using the incoming request `host` header.
 * Prevents SSR from baking an internal/IP `NEXT_PUBLIC_PORTAL_URL` (e.g. `103.55.37.77:5174`)
 * when the site is accessed through a public domain (`https://ptd.arrahmanic.org`).
 */
export async function getServerPortalUrl(): Promise<string> {
  let reqHost: string | null = null
  let reqProto: string | null = null
  try {
    const h = await headers()
    reqHost = h.get('x-forwarded-host') || h.get('host')
    const isLocalOrIp =
      reqHost && (/^localhost(:\d+)?$/i.test(reqHost) || /^(?:\d{1,3}\.){3}\d{1,3}(:\d+)?$/.test(reqHost))
    reqProto = h.get('x-forwarded-proto') || (isLocalOrIp ? 'http' : 'https')
  } catch {
    // Fallback when called outside a request context (e.g., static build)
  }
  return resolvePortalUrlFromHost(reqHost, reqProto, process.env.NEXT_PUBLIC_PORTAL_URL)
}
