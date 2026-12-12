import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import React from 'react'
import { useCheckoutPayment } from './useCheckoutPayment'

const mockApiFetch = vi.fn()
const mockToast = vi.fn()

vi.mock('@/api/client', () => ({
  apiFetch: (...args: any[]) => mockApiFetch(...args),
}))

vi.mock('@/components/Toast', () => ({
  useToast: () => ({ toast: (...args: any[]) => mockToast(...args) }),
}))

const APPLICANT = {
  id: 'app-1',
  full_name: 'Calon Santri',
  form_fee: 350000,
  wave_name: 'Gelombang 1',
  wave_registration_end_date: '2026-12-31',
}

const PENDING_TX = {
  id: 'tx-1',
  order_id: 'PPDB-FORM-001',
  txn_id: 'inv_xendit_1',
  status: 'pending',
  amount: 350000,
  invoice_url: 'https://checkout.xendit.co/web/inv_xendit_1',
}

function wrapperFactory() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children)
}

describe('useCheckoutPayment — alur pembayaran on-demand', () => {
  beforeEach(() => {
    mockApiFetch.mockReset()
    mockToast.mockReset()
  })

  it('tidak membuat invoice otomatis saat mount jika belum ada transaksi (Opsi B)', async () => {
    mockApiFetch.mockResolvedValueOnce({
      applicant: APPLICANT,
      transaction: null,
      active_transaction: null,
      recent_transactions: [],
    })

    const { result } = renderHook(() => useCheckoutPayment({ pollEnabled: false }), {
      wrapper: wrapperFactory(),
    })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(mockApiFetch).toHaveBeenCalledTimes(1)
    expect(mockApiFetch).toHaveBeenCalledWith('/payment/my-transaction')
    expect(result.current.viewState).toBe('none')
  })

  it('membuat invoice dan mengarahkan ke invoice_url saat Bayar Sekarang diklik', async () => {
    const onRedirect = vi.fn()
    mockApiFetch.mockImplementation(async (url: string) => {
      if (url === '/payment/my-transaction') {
        return { applicant: APPLICANT, transaction: null, active_transaction: null }
      }
      if (url === '/payment/checkout') {
        return PENDING_TX
      }
      throw new Error(`Unexpected call: ${url}`)
    })

    const { result } = renderHook(
      () => useCheckoutPayment({ pollEnabled: false, onRedirect }),
      { wrapper: wrapperFactory() },
    )

    await waitFor(() => expect(result.current.isLoading).toBe(false))

    await act(async () => {
      result.current.handlePayNow()
    })

    await waitFor(() => expect(onRedirect).toHaveBeenCalledWith(PENDING_TX.invoice_url))
    expect(mockApiFetch).toHaveBeenCalledWith('/payment/checkout', { method: 'POST' })
  })

  it('langsung redirect ke invoice aktif jika tagihan sudah ada tanpa memanggil POST /payment/checkout', async () => {
    const onRedirect = vi.fn()
    mockApiFetch.mockResolvedValue({
      applicant: APPLICANT,
      transaction: PENDING_TX,
      active_transaction: PENDING_TX,
    })

    const { result } = renderHook(
      () => useCheckoutPayment({ pollEnabled: false, onRedirect }),
      { wrapper: wrapperFactory() },
    )

    await waitFor(() => expect(result.current.invoiceReady).toBe(true))

    act(() => {
      result.current.handlePayNow()
    })

    expect(onRedirect).toHaveBeenCalledWith(PENDING_TX.invoice_url)
    expect(mockApiFetch).not.toHaveBeenCalledWith('/payment/checkout', expect.anything())
  })

  it('menangani sync-status saat user klik Cek Status dan menjadi paid', async () => {
    mockApiFetch.mockImplementation(async (url: string) => {
      if (url === '/payment/my-transaction') {
        return { applicant: APPLICANT, transaction: PENDING_TX, active_transaction: PENDING_TX }
      }
      if (url === `/payment/transactions/${PENDING_TX.id}/sync-status`) {
        return { status: 'success', message: 'Pembayaran berhasil diverifikasi' }
      }
      return {}
    })

    const { result } = renderHook(() => useCheckoutPayment({ pollEnabled: false }), {
      wrapper: wrapperFactory(),
    })

    await waitFor(() => expect(result.current.activeTx?.id).toBe(PENDING_TX.id))

    await act(async () => {
      await result.current.handleCheckStatus(PENDING_TX.id)
    })

    expect(result.current.syncOutcome?.kind).toBe('paid')
    expect(mockToast).toHaveBeenCalledWith(
      'success',
      'Alhamdulillah! Pembayaran Anda berhasil diverifikasi.',
    )
  })
})
