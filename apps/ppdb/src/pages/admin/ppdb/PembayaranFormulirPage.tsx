import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import * as api from '@/api/client'
import {
  Card,
  CardContent,
  Button,
  Badge,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Textarea,
} from '@/components/ui'
import {
  ArrowRight,
  Activity,
  CreditCard,
  CheckCircle2,
  Clock,
  XCircle,
  RefreshCw,
  Banknote,
  TrendingUp,
  ShieldAlert,
} from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/components/Toast'
import NoActiveWaveBanner from '@/components/shared/NoActiveWaveBanner'
import PaginationControls from '@/components/shared/PaginationControls'
import PageHeaderCard from '@/components/shared/PageHeaderCard'
import PaymentStatusBadge from '@/components/shared/PaymentStatusBadge'

const formatRp = (n: number) => 'Rp ' + Number(n || 0).toLocaleString('id-ID')

interface TransactionItem {
  id: string
  invoice_no: string
  order_id?: string | null
  amount: number
  status: string
  payment_method?: string
  payment_channel?: string | null
  created_at: string
  paid_at?: string | null
  notes?: string | null
  applicant_name?: string
  applicant_email?: string
  wave_name?: string | null
}

export default function PembayaranFormulirPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const statusFilter = searchParams.get('status') || ''
  const [page, setPage] = useState(1)
  const limit = 20

  const [syncingId, setSyncingId] = useState<string | null>(null)
  const [exceptionTx, setExceptionTx] = useState<TransactionItem | null>(null)
  const [exceptionNotes, setExceptionNotes] = useState('')

  const { data, isLoading: loading, refetch, isFetching } = useQuery({
    queryKey: ['form-payments', statusFilter, page, limit],
    queryFn: async () => {
      const qs = new URLSearchParams()
      if (statusFilter) qs.append('status', statusFilter)
      qs.append('page', page.toString())
      qs.append('perPage', limit.toString())

      return api.apiFetch<{
        data: TransactionItem[]
        total: number
        period_revenue?: number
        wave_revenue?: number
        active_wave?: any
        active_period: any
      }>(`/payment/transactions?${qs.toString()}`)
    },
  })

  const syncMutation = useMutation({
    mutationFn: (txId: string) =>
      api.apiFetch<any>(`/payment/transactions/${txId}/sync-status`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      toast('info', res?.message || 'Status transaksi disinkronkan dari gateway.')
      void queryClient.invalidateQueries({ queryKey: ['form-payments'] })
    },
    onError: (err: any) => {
      toast('error', err?.message || 'Gagal menyinkronkan status transaksi.')
    },
    onSettled: () => setSyncingId(null),
  })

  const resolveMutation = useMutation({
    mutationFn: ({
      txId,
      action,
      notes,
    }: {
      txId: string
      action: 'accept' | 'refund'
      notes: string
    }) =>
      api.apiFetch<any>(`/payment/transactions/${txId}/resolve-exception`, {
        method: 'POST',
        body: JSON.stringify({ action, notes }),
      }),
    onSuccess: (res) => {
      toast('success', res?.message || 'Transaksi exception berhasil ditindaklanjuti.')
      setExceptionTx(null)
      setExceptionNotes('')
      void queryClient.invalidateQueries({ queryKey: ['form-payments'] })
    },
    onError: (err: any) => {
      toast('error', err?.message || 'Gagal memproses tindakan exception.')
    },
  })

  const transactions = data?.data || []
  const activePeriodData =
    data?.active_period && typeof data.active_period === 'object' ? data.active_period : null
  const activeWaveData =
    data?.active_wave && typeof data.active_wave === 'object' ? data.active_wave : null
  const hasActivePeriod = !!activePeriodData
  const totalPages = data?.total ? Math.ceil(data.total / limit) : 1

  const handleFilterChange = (status: string) => {
    if (status) {
      setSearchParams({ status })
    } else {
      setSearchParams({})
    }
    setPage(1)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeaderCard
        title="Pembayaran Formulir"
        description="Monitoring transaksi pembayaran formulir pendaftaran (1 pintu otomatis). Klik transaksi lunas untuk melihat kuitansi resmi, atau sinkronkan status tagihan pending."
        loading={loading}
        docKey="ppdb-pembayaran-formulir"
        action={
          <Button asChild variant="outline" size="sm" className="h-10 w-fit rounded-full px-4">
            <Link to="/admin/periods" className="gap-1.5">
              Kelola Gelombang <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        }
        blocks={[
          { icon: Activity, label: 'Periode Aktif', value: activePeriodData?.name || 'Tidak ada', active: hasActivePeriod, pulse: hasActivePeriod },
          { icon: Banknote, label: 'Omset Periode Aktif', value: formatRp(data?.period_revenue ?? 0), active: hasActivePeriod },
          { icon: TrendingUp, label: `Omset ${activeWaveData?.name || 'Gelombang'}`, value: formatRp(data?.wave_revenue ?? 0), active: !!activeWaveData },
          { icon: CreditCard, label: 'Total Transaksi', value: data?.total != null ? `${data.total} transaksi` : '—', active: true },
        ]}
      />

      {!loading && hasActivePeriod === false && (
        <NoActiveWaveBanner message="Tidak ada periode yang aktif saat ini. Aktifkan periode terlebih dahulu untuk memantau pembayaran formulir." />
      )}

      {/* Filter and Refresh Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card p-3 rounded-xl border border-slate-200/80">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-muted-foreground mr-1">Status:</span>
          <Button
            variant={statusFilter === '' ? 'default' : 'outline'}
            size="sm"
            className="h-7 text-xs rounded-full px-3"
            onClick={() => handleFilterChange('')}
          >
            Semua
          </Button>
          <Button
            variant={statusFilter === 'success' || statusFilter === 'paid' ? 'default' : 'outline'}
            size="sm"
            className="h-7 text-xs rounded-full px-3 gap-1"
            onClick={() => handleFilterChange('success')}
          >
            <CheckCircle2 className="h-3 w-3" /> Lunas
          </Button>
          <Button
            variant={statusFilter === 'pending' ? 'default' : 'outline'}
            size="sm"
            className="h-7 text-xs rounded-full px-3 gap-1"
            onClick={() => handleFilterChange('pending')}
          >
            <Clock className="h-3 w-3" /> Menunggu Bayar
          </Button>
          <Button
            variant={statusFilter === 'exception' ? 'default' : 'outline'}
            size="sm"
            className="h-7 text-xs rounded-full px-3 gap-1"
            onClick={() => handleFilterChange('exception')}
          >
            <ShieldAlert className="h-3 w-3" /> Perlu Tindakan
          </Button>
          <Button
            variant={statusFilter === 'expired' ? 'default' : 'outline'}
            size="sm"
            className="h-7 text-xs rounded-full px-3 gap-1"
            onClick={() => handleFilterChange('expired')}
          >
            <XCircle className="h-3 w-3" /> Kedaluwarsa
          </Button>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs px-3 rounded-lg gap-1.5 w-full sm:w-auto ml-0 sm:ml-auto justify-center"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Segarkan
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm min-w-[760px]">
              <thead className="bg-emerald-primary/5 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-4 text-left whitespace-nowrap">No. Tagihan</th>
                  <th className="py-3 px-4 text-left whitespace-nowrap">Nama Pendaftar</th>
                  <th className="py-3 px-4 text-left whitespace-nowrap">Nominal</th>
                  <th className="py-3 px-4 text-left whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-left whitespace-nowrap">Channel</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Waktu / Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <tr key={idx} className="animate-pulse">
                      <td colSpan={6} className="py-4 px-4 h-12 bg-slate-50/50" />
                    </tr>
                  ))
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-muted-foreground text-sm">
                      Belum ada transaksi pembayaran formulir pada filter ini.
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx) => {
                    const isPaid = tx.status === 'success' || tx.status === 'paid'
                    const isOpen = tx.status === 'pending' || tx.status === 'pending_verification'
                    const isException = tx.status === 'exception'

                    return (
                      <tr
                        key={tx.id}
                        onClick={() => {
                          if (isPaid) navigate(`/admin/kuitansi/${tx.id}`)
                        }}
                        title={isPaid ? 'Klik untuk melihat kuitansi resmi' : undefined}
                        className={`transition-colors group ${
                          isPaid
                            ? 'hover:bg-slate-50/80 dark:hover:bg-muted/40 cursor-pointer'
                            : 'hover:bg-slate-50/40'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {tx.invoice_no || tx.order_id || tx.id.slice(0, 8)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-100 group-hover:text-emerald-700 transition-colors">
                            {tx.applicant_name || '-'}
                          </div>
                          <div className="text-xs text-muted-foreground">{tx.applicant_email || '-'}</div>
                          {tx.wave_name && (
                            <div className="text-[11px] text-emerald-700/80">{tx.wave_name}</div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-700 dark:text-slate-300">
                          {formatRp(tx.amount)}
                        </td>
                        <td className="py-3 px-4">
                          <PaymentStatusBadge status={tx.status} />
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="outline" className="text-[10px] uppercase">
                            {tx.payment_channel || tx.payment_method || 'Checkout'}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right text-xs text-muted-foreground">
                          <div className="flex items-center justify-end gap-2">
                            {isOpen && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-[11px] gap-1"
                                disabled={syncingId === tx.id}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setSyncingId(tx.id)
                                  syncMutation.mutate(tx.id)
                                }}
                              >
                                <RefreshCw className={`h-3 w-3 ${syncingId === tx.id ? 'animate-spin' : ''}`} />
                                Sinkronkan
                              </Button>
                            )}
                            {isException && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-[11px] border-orange-300 text-orange-800 hover:bg-orange-50 gap-1"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setExceptionTx(tx)
                                  setExceptionNotes('')
                                }}
                              >
                                <ShieldAlert className="h-3 w-3" />
                                Tindak Lanjuti
                              </Button>
                            )}
                            <div>
                              {tx.paid_at ? (
                                <div>
                                  <span className="text-emerald-700 font-medium">
                                    Lunas: {new Date(tx.paid_at).toLocaleDateString('id-ID')}
                                  </span>
                                  <div className="text-[10px]">
                                    {new Date(tx.paid_at).toLocaleTimeString('id-ID', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}{' '}
                                    WIB
                                  </div>
                                </div>
                              ) : tx.created_at ? (
                                <div>
                                  <span>{new Date(tx.created_at).toLocaleDateString('id-ID')}</span>
                                  <div className="text-[10px]">
                                    {new Date(tx.created_at).toLocaleTimeString('id-ID', {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}{' '}
                                    WIB
                                  </div>
                                </div>
                              ) : (
                                '-'
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {loading ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-24 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : transactions.length === 0 ? (
              <div className="py-12 px-4 text-center text-muted-foreground text-sm">
                Belum ada transaksi pembayaran formulir pada filter ini.
              </div>
            ) : (
              transactions.map((tx) => {
                const isPaid = tx.status === 'success' || tx.status === 'paid'
                const isOpen = tx.status === 'pending' || tx.status === 'pending_verification'
                const isException = tx.status === 'exception'

                return (
                  <div
                    key={tx.id}
                    onClick={() => {
                      if (isPaid) navigate(`/admin/kuitansi/${tx.id}`)
                    }}
                    className={`p-4 space-y-2.5 transition-colors ${
                      isPaid ? 'cursor-pointer hover:bg-slate-50/80 active:bg-slate-100/70' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs font-semibold text-slate-600 truncate">
                          {tx.invoice_no || tx.order_id || tx.id.slice(0, 8)}
                        </p>
                        <p className="font-semibold text-sm text-slate-900 truncate mt-0.5">
                          {tx.applicant_name || '-'}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {tx.applicant_email || '-'}
                        </p>
                        {tx.wave_name && (
                          <p className="text-[11px] text-emerald-700/80 truncate">{tx.wave_name}</p>
                        )}
                      </div>
                      <div className="shrink-0">
                        <PaymentStatusBadge status={tx.status} />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-800">{formatRp(tx.amount)}</span>
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {tx.payment_channel || tx.payment_method || 'Checkout'}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-muted-foreground">
                      <span>
                        {tx.paid_at
                          ? `Lunas: ${new Date(tx.paid_at).toLocaleDateString('id-ID')} ${new Date(tx.paid_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`
                          : tx.created_at
                          ? `${new Date(tx.created_at).toLocaleDateString('id-ID')} ${new Date(tx.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`
                          : '-'}
                      </span>
                      <div className="flex items-center gap-2">
                        {isOpen && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-[11px] gap-1"
                            disabled={syncingId === tx.id}
                            onClick={(e) => {
                              e.stopPropagation()
                              setSyncingId(tx.id)
                              syncMutation.mutate(tx.id)
                            }}
                          >
                            <RefreshCw className={`h-3 w-3 ${syncingId === tx.id ? 'animate-spin' : ''}`} />
                            Sinkronkan
                          </Button>
                        )}
                        {isException && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-[11px] border-orange-300 text-orange-800 hover:bg-orange-50 gap-1"
                            onClick={(e) => {
                              e.stopPropagation()
                              setExceptionTx(tx)
                              setExceptionNotes('')
                            }}
                          >
                            <ShieldAlert className="h-3 w-3" />
                            Tindak Lanjuti
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          <PaginationControls page={page} totalPages={totalPages} onPageChange={setPage} />
        </CardContent>
      </Card>

      {/* Dialog Tindak Lanjut Exception (Pembayaran Terlambat Setelah Tutup Gelombang) */}
      <Dialog open={!!exceptionTx} onOpenChange={(open) => !open && setExceptionTx(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-orange-800">
              <ShieldAlert className="h-5 w-5 text-orange-600" />
              <span>Tindak Lanjut Pembayaran Terlambat</span>
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Dana atas nama <strong>{exceptionTx?.applicant_name}</strong> ({formatRp(exceptionTx?.amount || 0)}) masuk setelah gelombang ditutup/kuota penuh. Pilih tindakan resmi panitia.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            {exceptionTx?.notes && (
              <div className="text-xs bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-900">
                {exceptionTx.notes}
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">Catatan Panitia (opsional)</label>
              <Textarea
                rows={3}
                value={exceptionNotes}
                onChange={(e) => setExceptionNotes(e.target.value)}
                placeholder="Misal: Diterima sebagai kuota tambahan / Dana dikembalikan via transfer..."
              />
            </div>
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={resolveMutation.isPending}
              onClick={() =>
                exceptionTx &&
                resolveMutation.mutate({
                  txId: exceptionTx.id,
                  action: 'refund',
                  notes: exceptionNotes,
                })
              }
            >
              Tandai Refund / Tutup
            </Button>
            <Button
              type="button"
              className="bg-emerald-700 hover:bg-emerald-800 text-white"
              disabled={resolveMutation.isPending}
              onClick={() =>
                exceptionTx &&
                resolveMutation.mutate({
                  txId: exceptionTx.id,
                  action: 'accept',
                  notes: exceptionNotes,
                })
              }
            >
              Terima & Aktifkan Pendaftar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
