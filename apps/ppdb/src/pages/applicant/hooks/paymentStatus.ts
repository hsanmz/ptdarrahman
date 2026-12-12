/**
 * Logika status pembayaran formulir (dipakai hook `useCheckoutPayment` dan
 * `CheckoutPage`). Fungsi murni agar mudah diuji tanpa render.
 */

export type LocalPaymentState =
  | 'none'
  | 'loading'
  | 'awaiting_payment'
  | 'verifying'
  | 'paid'
  | 'cancelled'
  | 'expired'
  | 'failed'
  | 'exception'

export const OPEN_TX_STATUSES = ['pending', 'pending_verification'] as const
export const PAID_TX_STATUSES = ['success', 'paid'] as const

export function isPaidTransaction(tx: any): boolean {
  return Boolean(tx) && (PAID_TX_STATUSES as readonly string[]).includes(tx.status)
}

export function isOpenTransaction(tx: any): boolean {
  return Boolean(tx) && (OPEN_TX_STATUSES as readonly string[]).includes(tx.status)
}

export function getInvoiceUrl(tx: any): string | null {
  if (!tx) return null
  if (typeof tx.invoice_url === 'string' && /^https?:\/\//i.test(tx.invoice_url)) {
    return tx.invoice_url.trim()
  }
  if (typeof tx.payment_link === 'string' && /^https?:\/\//i.test(tx.payment_link)) {
    return tx.payment_link.trim()
  }
  if (typeof tx.qr_string === 'string' && /^https?:\/\//i.test(tx.qr_string)) {
    return tx.qr_string.trim()
  }
  return null
}

/** Invoice siap dibuka bila statusnya masih pending dan URL checkout valid. */
export function canOpenInvoice(tx: any): boolean {
  return Boolean(tx) && tx.status === 'pending' && Boolean(getInvoiceUrl(tx))
}

/** Polling berjalan selama transaksi masih terbuka (`pending` / `pending_verification`). */
export function shouldPollTransaction(tx: any): boolean {
  return isOpenTransaction(tx)
}

export function resolveLocalPaymentState(tx: any): LocalPaymentState {
  if (!tx) return 'none'
  if (isPaidTransaction(tx)) return 'paid'
  switch (tx.status) {
    case 'pending':
      return 'awaiting_payment'
    case 'pending_verification':
      return 'verifying'
    case 'cancelled':
      return 'cancelled'
    case 'expired':
      return 'expired'
    case 'failed':
      return 'failed'
    case 'exception':
      return 'exception'
    default:
      return 'verifying'
  }
}

export function formatRegistrationDeadline(dateStr?: string | null): string {
  if (!dateStr) return 'Selama pendaftaran gelombang masih dibuka'
  try {
    const [y, m, d] = dateStr.split('-').map(Number)
    if (!y || !m || !d) return dateStr
    const dt = new Date(Date.UTC(y, m - 1, d))
    const formatted = dt.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
    return `${formatted}, 23:59 WIB`
  } catch {
    return dateStr
  }
}

export interface SyncOutcome {
  kind:
    | 'paid'
    | 'cancelled'
    | 'expired'
    | 'failed'
    | 'exception'
    | 'pending'
    | 'verifying'
    | 'error'
  terminal: boolean
  message: string
}

export function mapSyncResponse(res: any): SyncOutcome {
  const status = String(res?.status ?? '').toLowerCase()
  switch (status) {
    case 'success':
    case 'paid':
      return { kind: 'paid', terminal: true, message: 'Pembayaran berhasil diverifikasi.' }
    case 'cancelled':
      return { kind: 'cancelled', terminal: true, message: 'Tagihan telah ditutup/dibatalkan.' }
    case 'expired':
      return {
        kind: 'expired',
        terminal: true,
        message: 'Tagihan sebelumnya telah kedaluwarsa. Klik Bayar Sekarang untuk membuat tagihan baru.',
      }
    case 'failed':
      return { kind: 'failed', terminal: true, message: 'Pembayaran dinyatakan gagal oleh gateway.' }
    case 'exception':
      return {
        kind: 'exception',
        terminal: true,
        message: 'Pembayaran diterima setelah pendaftaran ditutup. Menunggu pemeriksaan admin.',
      }
    case 'pending_verification':
      return {
        kind: 'verifying',
        terminal: false,
        message: 'Pembayaran sedang diperiksa. Mohon tunggu atau cek ulang beberapa saat lagi.',
      }
    case 'pending':
      return {
        kind: 'pending',
        terminal: false,
        message: 'Pembayaran belum diterima. Silakan klik Bayar Sekarang untuk melanjutkan pembayaran.',
      }
    default:
      return {
        kind: 'verifying',
        terminal: false,
        message: 'Status pembayaran sedang diperiksa ulang oleh sistem.',
      }
  }
}

export interface CreateErrorInfo {
  kind: 'reconciling' | 'rejected' | 'network'
  message: string
}

export function describeCreateError(err: any): CreateErrorInfo {
  const message = err?.message || 'Gagal menyiapkan halaman pembayaran.'
  const status = typeof err?.status === 'number' ? err.status : undefined
  const explicitlyUncertain =
    /belum dapat dipastikan|ditandai untuk rekonsiliasi|tidak lengkap|hasil tidak pasti|sedang diverifikasi/i.test(
      message,
    )
  if (explicitlyUncertain || status === 504 || status === 409) {
    return {
      kind: 'reconciling',
      message:
        'Tagihan Anda sedang dipastikan oleh sistem. Mohon klik Cek Status beberapa saat lagi sebelum mencoba ulang.',
    }
  }
  if (status && status >= 400 && status < 500) {
    return { kind: 'rejected', message }
  }
  return { kind: 'network', message }
}
