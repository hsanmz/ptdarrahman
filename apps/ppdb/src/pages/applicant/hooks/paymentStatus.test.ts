import { describe, expect, it } from 'vitest'
import {
  canOpenInvoice,
  describeCreateError,
  formatRegistrationDeadline,
  getInvoiceUrl,
  isOpenTransaction,
  isPaidTransaction,
  mapSyncResponse,
  resolveLocalPaymentState,
  shouldPollTransaction,
} from './paymentStatus'

describe('paymentStatus — kontrak status pembayaran Xendit Checkout', () => {
  it('membedakan status terbuka dan status lunas dengan tegas', () => {
    expect(isOpenTransaction({ status: 'pending' })).toBe(true)
    expect(isOpenTransaction({ status: 'pending_verification' })).toBe(true)
    expect(isOpenTransaction({ status: 'success' })).toBe(false)
    expect(isOpenTransaction({ status: 'expired' })).toBe(false)
    expect(isOpenTransaction({ status: 'exception' })).toBe(false)

    expect(isPaidTransaction({ status: 'success' })).toBe(true)
    expect(isPaidTransaction({ status: 'paid' })).toBe(true)
    expect(isPaidTransaction({ status: 'pending' })).toBe(false)
  })

  it('mengekstrak URL checkout dari invoice_url atau fallback payment_link', () => {
    expect(getInvoiceUrl({ invoice_url: 'https://checkout.xendit.co/web/123' })).toBe(
      'https://checkout.xendit.co/web/123',
    )
    expect(getInvoiceUrl({ payment_link: 'https://checkout.xendit.co/web/456' })).toBe(
      'https://checkout.xendit.co/web/456',
    )
    expect(getInvoiceUrl({ invoice_url: '' })).toBeNull()
  })

  it('canOpenInvoice hanya bernilai true saat pending dan punya URL checkout valid', () => {
    expect(
      canOpenInvoice({ status: 'pending', invoice_url: 'https://checkout.xendit.co/web/123' }),
    ).toBe(true)
    expect(canOpenInvoice({ status: 'pending', invoice_url: null })).toBe(false)
    expect(
      canOpenInvoice({
        status: 'pending_verification',
        invoice_url: 'https://checkout.xendit.co/web/123',
      }),
    ).toBe(false)
    expect(
      canOpenInvoice({ status: 'success', invoice_url: 'https://checkout.xendit.co/web/123' }),
    ).toBe(false)
  })

  it('memetakan status lokal termasuk status tak dikenal sebagai verifying', () => {
    expect(resolveLocalPaymentState(null)).toBe('none')
    expect(resolveLocalPaymentState({ status: 'pending' })).toBe('awaiting_payment')
    expect(resolveLocalPaymentState({ status: 'pending_verification' })).toBe('verifying')
    expect(resolveLocalPaymentState({ status: 'success' })).toBe('paid')
    expect(resolveLocalPaymentState({ status: 'paid' })).toBe('paid')
    expect(resolveLocalPaymentState({ status: 'cancelled' })).toBe('cancelled')
    expect(resolveLocalPaymentState({ status: 'expired' })).toBe('expired')
    expect(resolveLocalPaymentState({ status: 'failed' })).toBe('failed')
    expect(resolveLocalPaymentState({ status: 'exception' })).toBe('exception')
    expect(resolveLocalPaymentState({ status: 'weird_status' })).toBe('verifying')
  })

  it('polling aktif hanya saat transaksi masih terbuka', () => {
    expect(shouldPollTransaction({ status: 'pending' })).toBe(true)
    expect(shouldPollTransaction({ status: 'pending_verification' })).toBe(true)
    expect(shouldPollTransaction({ status: 'success' })).toBe(false)
    expect(shouldPollTransaction({ status: 'expired' })).toBe(false)
    expect(shouldPollTransaction(null)).toBe(false)
  })

  it('memformat tanggal tutup gelombang ke WIB dengan rapi', () => {
    expect(formatRegistrationDeadline(null)).toBe('Selama pendaftaran gelombang masih dibuka')
    expect(formatRegistrationDeadline('2026-12-31')).toContain('2026')
    expect(formatRegistrationDeadline('2026-12-31')).toContain('23:59 WIB')
  })

  it('mapSyncResponse memetakan hasil sinkronisasi backend secara akurat', () => {
    expect(mapSyncResponse({ status: 'success' })).toMatchObject({ kind: 'paid', terminal: true })
    expect(mapSyncResponse({ status: 'pending' })).toMatchObject({ kind: 'pending', terminal: false })
    expect(mapSyncResponse({ status: 'expired' })).toMatchObject({ kind: 'expired', terminal: true })
    expect(mapSyncResponse({ status: 'exception' })).toMatchObject({ kind: 'exception', terminal: true })
  })

  it('describeCreateError mengklasifikasikan 409/502 tidak pasti sebagai reconciling', () => {
    expect(describeCreateError({ status: 409, message: 'Sedang diverifikasi' }).kind).toBe('reconciling')
    expect(describeCreateError({ status: 400, message: 'Kuota penuh' }).kind).toBe('rejected')
    expect(describeCreateError({ status: 502, message: 'Gateway down' }).kind).toBe('network')
  })
})
