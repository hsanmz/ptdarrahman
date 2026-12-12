import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'
import { useToast } from '@/components/Toast'
import {
  canOpenInvoice,
  describeCreateError,
  getInvoiceUrl,
  isOpenTransaction,
  mapSyncResponse,
  resolveLocalPaymentState,
  shouldPollTransaction,
  type LocalPaymentState,
  type SyncOutcome,
} from './paymentStatus'

const DEFAULT_POLL_MS = 8000

export interface UseCheckoutPaymentOptions {
  pollEnabled?: boolean
  pollIntervalMs?: number
  onRedirect?: (invoiceUrl: string) => void
}

/**
 * Sumber tunggal state pembayaran formulir PPDB (on-demand hosted checkout).
 *
 * - `GET /payment/my-transaction`: membaca tagihan/status pendaftar tanpa membuat invoice otomatis.
 * - `POST /payment/checkout`: membuat (atau mengembalikan) invoice aktif lalu mengarahkan ke URL checkout.
 * - `POST /payment/transactions/{id}/sync-status`: sinkronisasi status real-time.
 */
export function useCheckoutPayment(options: UseCheckoutPaymentOptions = {}) {
  const {
    pollEnabled = true,
    pollIntervalMs = DEFAULT_POLL_MS,
    onRedirect,
  } = options

  const queryClient = useQueryClient()
  const { toast } = useToast()

  const [checkingStatus, setCheckingStatus] = useState(false)
  const [syncOutcome, setSyncOutcome] = useState<SyncOutcome | null>(null)
  const [createUncertain, setCreateUncertain] = useState(false)

  const inFlightRef = useRef(false)

  const myTxQuery = useQuery({
    queryKey: ['my-transaction'],
    queryFn: () => apiFetch<any>('/payment/my-transaction'),
  })

  const activeTx: any = myTxQuery.data?.active_transaction
  const latestTx: any = myTxQuery.data?.transaction
  const applicant: any = myTxQuery.data?.applicant

  const hasOpenTransaction = isOpenTransaction(activeTx)
  const invoiceReady = canOpenInvoice(activeTx)
  const activeInvoiceUrl = getInvoiceUrl(activeTx)

  const viewState: LocalPaymentState = useMemo(() => {
    const resolved = resolveLocalPaymentState(activeTx || latestTx)
    if (resolved !== 'none') return resolved
    if (createUncertain) return 'verifying'
    return 'none'
  }, [activeTx, latestTx, createUncertain])

  const redirectToCheckout = useCallback(
    (url: string) => {
      if (onRedirect) {
        onRedirect(url)
      } else {
        window.location.assign(url)
      }
    },
    [onRedirect],
  )

  const runSync = useCallback(
    async (txId: string): Promise<SyncOutcome | null> => {
      if (inFlightRef.current) return null
      inFlightRef.current = true
      try {
        const res = await apiFetch<any>(`/payment/transactions/${txId}/sync-status`, {
          method: 'POST',
        })
        const outcome = mapSyncResponse(res)
        setSyncOutcome(outcome)
        setCreateUncertain(false)
        await queryClient.invalidateQueries({ queryKey: ['my-transaction'] })
        return outcome
      } catch {
        const outcome: SyncOutcome = {
          kind: 'error',
          terminal: false,
          message: 'Koneksi bermasalah. Status belum dapat diperiksa — silakan coba lagi.',
        }
        setSyncOutcome(outcome)
        return outcome
      } finally {
        inFlightRef.current = false
      }
    },
    [queryClient],
  )

  const handleCheckStatus = useCallback(
    async (txId?: string) => {
      const targetId = txId || activeTx?.id || latestTx?.id
      if (!targetId) {
        toast('info', 'Belum ada tagihan pembayaran yang dibuat.')
        return
      }
      setCheckingStatus(true)
      try {
        const outcome = await runSync(targetId)
        if (!outcome) return
        switch (outcome.kind) {
          case 'paid':
            toast('success', 'Alhamdulillah! Pembayaran Anda berhasil diverifikasi.')
            break
          case 'cancelled':
          case 'pending':
          case 'verifying':
            toast('info', outcome.message)
            break
          case 'expired':
          case 'exception':
            toast('warning', outcome.message)
            break
          case 'failed':
          case 'error':
            toast('error', outcome.message)
            break
        }
      } finally {
        setCheckingStatus(false)
      }
    },
    [activeTx?.id, latestTx?.id, runSync, toast],
  )

  const checkoutMutation = useMutation({
    mutationFn: () =>
      apiFetch<any>('/payment/checkout', {
        method: 'POST',
      }),
    onSuccess: async (data: any) => {
      setSyncOutcome(null)
      setCreateUncertain(false)
      const state = resolveLocalPaymentState(data)
      await queryClient.invalidateQueries({ queryKey: ['my-transaction'] })
      if (state === 'paid') {
        toast('success', 'Pembayaran Anda sudah terverifikasi lunas.')
        return
      }
      const url = getInvoiceUrl(data)
      if (url) {
        redirectToCheckout(url)
        return
      }
      setCreateUncertain(true)
      toast('info', 'Tagihan ditemukan. Sistem sedang memeriksa status pembayaran.')
    },
    onError: async (err: any) => {
      const info = describeCreateError(err)
      await queryClient.invalidateQueries({ queryKey: ['my-transaction'] })
      if (info.kind === 'reconciling') {
        setCreateUncertain(true)
        toast('info', info.message)
      } else {
        toast('error', info.message)
      }
    },
  })

  const handlePayNow = useCallback(() => {
    if (invoiceReady && activeInvoiceUrl) {
      redirectToCheckout(activeInvoiceUrl)
      return
    }
    checkoutMutation.mutate()
  }, [activeInvoiceUrl, checkoutMutation, invoiceReady, redirectToCheckout])

  // Polling ringan selama ada transaksi terbuka
  const pollingActive = shouldPollTransaction(activeTx) && pollEnabled
  const pollTxId: string | undefined = activeTx?.id

  useEffect(() => {
    if (!pollingActive || !pollTxId) return
    let stopped = false
    const tick = () => {
      if (stopped) return
      void runSync(pollTxId)
    }
    const timer = setInterval(tick, pollIntervalMs)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [pollingActive, pollTxId, pollIntervalMs, runSync])

  return {
    myTransaction: myTxQuery.data,
    applicant,
    activeTx,
    latestTx,
    viewState,
    syncOutcome,
    hasOpenTransaction,
    invoiceReady,
    activeInvoiceUrl,
    isLoading: myTxQuery.isLoading,
    checkingStatus,
    checkoutMutation,
    isCreating: checkoutMutation.isPending,
    createErrorMsg:
      checkoutMutation.isError && (checkoutMutation.error as any)?.message
        ? String((checkoutMutation.error as any).message)
        : null,
    handlePayNow,
    handleCheckStatus,
  }
}
