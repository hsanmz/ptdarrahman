import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
  Button,
  Badge,
} from '@/components/ui'
import {
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Loader2,
  ShieldAlert,
  ArrowRight,
  Wallet,
  Building2,
  QrCode,
  Store,
} from 'lucide-react'
import { useCheckoutPayment } from './hooks/useCheckoutPayment'
import { formatRegistrationDeadline } from './hooks/paymentStatus'

const FORMATTER = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

const PAYMENT_CHANNELS = [
  { icon: QrCode, label: 'QRIS', desc: 'Semua e-wallet & m-banking' },
  { icon: Building2, label: 'Virtual Account', desc: 'BCA, BRI, BNI, Mandiri, BSI' },
  { icon: Wallet, label: 'E-Wallet', desc: 'OVO, DANA, ShopeePay' },
  { icon: Store, label: 'Gerai Retail', desc: 'Alfamart & Indomaret' },
]

export default function CheckoutPage() {
  const { user, refreshUser, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const {
    applicant,
    activeTx,
    latestTx,
    viewState,
    syncOutcome,
    hasOpenTransaction,
    isLoading,
    checkingStatus,
    isCreating,
    createErrorMsg,
    handlePayNow,
    handleCheckStatus,
  } = useCheckoutPayment({ pollEnabled: true })

  const currentTx = activeTx || latestTx
  const amount = applicant?.form_fee ?? currentTx?.amount ?? 250000

  const isWaveClosed =
    user?.payment_status === 'expired' ||
    user?.payment_status === 'failed' ||
    (applicant?.wave_status && applicant.wave_status !== 'active' && user?.payment_status !== 'paid')

  const formPaid =
    (latestTx?.status === 'success' || latestTx?.status === 'paid') &&
    (latestTx?.payment_type || 'form') === 'form'
  const isPaid = user?.payment_status === 'paid' || formPaid

  const refreshedAuthRef = useRef(false)
  useEffect(() => {
    if (user?.payment_status === 'paid') {
      navigate('/applicant', { replace: true })
      return
    }
    if (formPaid && !refreshedAuthRef.current) {
      refreshedAuthRef.current = true
      void refreshUser()
    }
  }, [user?.payment_status, formPaid, navigate, refreshUser])

  // Jika pendaftar kembali dari halaman pembayaran (?payment=success|failed), langsung cek status
  const checkedRedirectRef = useRef(false)
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const payState = params.get('payment')
    if (!payState || checkedRedirectRef.current || !currentTx?.id) return
    checkedRedirectRef.current = true
    void handleCheckStatus(currentTx.id)
  }, [location.search, currentTx?.id, handleCheckStatus])

  const isVerifying = viewState === 'verifying'
  const isException = viewState === 'exception'
  const deadlineLabel = formatRegistrationDeadline(applicant?.wave_registration_end_date)

  const headerBadge = (() => {
    if (isPaid || viewState === 'paid') return { variant: 'success' as const, label: 'LUNAS' }
    if (isException) return { variant: 'warning' as const, label: 'Pemeriksaan Admin' }
    if (isVerifying) return { variant: 'info' as const, label: 'Memeriksa Status' }
    if (hasOpenTransaction) return { variant: 'warning' as const, label: 'Menunggu Pembayaran' }
    return { variant: 'secondary' as const, label: 'Belum Dibayar' }
  })()

  return (
    <div className="min-h-screen bg-muted/30 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-2xl space-y-5 sm:space-y-6">
        <div className="text-center space-y-2 mb-4 sm:mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-primary leading-tight">
            Selesaikan Pembayaran Formulir
          </h1>
          <p className="text-muted-foreground text-xs sm:text-sm max-w-lg mx-auto leading-relaxed">
            Selamat datang <strong>{user?.full_name}</strong>! Selesaikan pembayaran biaya formulir pendaftaran untuk membuka tahapan seleksi berikutnya.
          </p>
        </div>

        {isWaveClosed ? (
          <Card className="border-red-200 bg-red-50/40 shadow-lg">
            <CardHeader className="bg-red-50 border-b border-red-100 p-4 sm:p-6">
              <CardTitle className="flex items-center gap-2 text-red-800 text-base sm:text-lg">
                <AlertCircle className="h-5 w-5 text-red-600 shrink-0" />
                <span>Masa Pembayaran Telah Berakhir</span>
              </CardTitle>
              <CardDescription className="text-red-700 text-xs sm:text-sm mt-1">
                Gelombang pendaftaran telah resmi ditutup atau kuota pendaftar telah terpenuhi.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                Mohon maaf, tagihan formulir Anda telah ditutup karena pendaftaran gelombang ini telah berakhir. Hubungi panitia PPDB jika membutuhkan bantuan lebih lanjut.
              </p>
            </CardContent>
            <CardFooter className="p-4 sm:p-6 border-t flex justify-end">
              <Button
                variant="outline"
                className="w-full sm:w-auto h-10"
                onClick={() => logout().then(() => navigate('/auth/login'))}
              >
                Keluar
              </Button>
            </CardFooter>
          </Card>
        ) : (
          <Card className="border-primary/20 shadow-lg">
            <CardHeader className="bg-primary/5 rounded-t-lg border-b border-primary/10 p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                <div className="min-w-0 flex-1">
                  <CardTitle className="text-base sm:text-lg">
                    Tagihan Formulir Pendaftaran
                  </CardTitle>
                  <CardDescription className="text-xs sm:text-sm">
                    {applicant?.wave_name || 'Gelombang Aktif'} · Terverifikasi Otomatis
                  </CardDescription>
                </div>
                <Badge variant={headerBadge.variant} className="self-start sm:self-auto px-3 py-1 text-xs shrink-0">
                  {headerBadge.label}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-6 space-y-5">
              {/* Total Tagihan */}
              <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-5 text-center space-y-1.5">
                <p className="text-emerald-800 text-xs font-semibold uppercase tracking-wider">
                  Total Biaya Formulir
                </p>
                <div className="text-3xl sm:text-4xl font-bold text-emerald-700 font-heading">
                  {isLoading ? 'Memuat...' : FORMATTER.format(amount)}
                </div>
                <p className="text-[11px] text-emerald-700/90 flex items-center justify-center gap-1.5 pt-1">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>Berlaku hingga: <strong>{deadlineLabel}</strong></span>
                </p>
              </div>

              {/* Status Verifikasi / Exception / Error */}
              {isException && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex gap-3 items-start text-xs text-amber-900">
                  <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">Menunggu Pemeriksaan Panitia</p>
                    <p className="leading-relaxed">
                      Pembayaran Anda terdeteksi masuk setelah pendaftaran gelombang ditutup. Tim panitia akan memeriksa dan menindaklanjuti transaksi Anda.
                    </p>
                  </div>
                </div>
              )}

              {isVerifying && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 flex gap-3 items-start text-xs text-blue-900">
                  <Loader2 className="h-5 w-5 text-blue-600 animate-spin shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">Memastikan Status Pembayaran</p>
                    <p className="leading-relaxed">
                      {syncOutcome?.message ||
                        'Sistem sedang memastikan status pembayaran Anda. Mohon tunggu atau klik Cek Status beberapa saat lagi.'}
                    </p>
                  </div>
                </div>
              )}

              {syncOutcome && !isVerifying && !isException && syncOutcome.kind !== 'paid' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  {syncOutcome.message}
                </div>
              )}

              {createErrorMsg && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{createErrorMsg}</span>
                </div>
              )}

              {/* Metode Pembayaran yang Didukung */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-800">
                    Pilih Metode Pembayaran Lengkap di Halaman Checkout
                  </p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 shrink-0">
                    <ShieldCheck className="h-3.5 w-3.5" /> Otomatis
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PAYMENT_CHANNELS.map((ch) => (
                    <div
                      key={ch.label}
                      className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                    >
                      <div className="h-8 w-8 rounded-lg bg-emerald-100/80 text-emerald-700 flex items-center justify-center shrink-0">
                        <ch.icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800">{ch.label}</p>
                        <p className="text-[11px] text-slate-500 truncate">{ch.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Informasi penting bagi pendaftar */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Tagihan Tetap Aktif Selama Pendaftaran Dibuka</span>
                </p>
                <p className="leading-relaxed">
                  Klik <strong>Bayar Sekarang</strong> untuk memilih metode pembayaran yang Anda inginkan. Setelah pembayaran berhasil, akun Anda akan terbuka secara otomatis menuju tahap unggah berkas.
                </p>
              </div>

              {currentTx?.order_id && (
                <p className="text-[11px] font-mono text-slate-400 text-center">
                  No. Tagihan: {currentTx.order_id}
                </p>
              )}

              {/* Tombol Aksi */}
              {!isException && (
                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <Button
                    className="flex-1 h-11 text-sm font-semibold bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm cursor-pointer"
                    onClick={handlePayNow}
                    disabled={isLoading || isCreating || isPaid}
                  >
                    {isCreating ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Menyiapkan Pembayaran...
                      </>
                    ) : (
                      <>
                        <span>Bayar Sekarang</span>
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </>
                    )}
                  </Button>

                  {currentTx?.id && (
                    <Button
                      variant="outline"
                      className="h-11 text-xs sm:text-sm font-semibold border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      onClick={() => handleCheckStatus(currentTx.id)}
                      disabled={checkingStatus || isLoading}
                    >
                      <RefreshCw className={`mr-2 h-4 w-4 ${checkingStatus ? 'animate-spin' : ''}`} />
                      {checkingStatus ? 'Memeriksa...' : 'Cek Status Pembayaran'}
                    </Button>
                  )}
                </div>
              )}
            </CardContent>

            <CardFooter className="flex justify-between items-center p-4 sm:p-6 border-t bg-muted/20 text-xs text-muted-foreground">
              <span>PPDB Pesantren Tahfidz Qur&apos;an dan Digital Ar-Rahman</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => logout().then(() => navigate('/auth/login'))}
              >
                Keluar
              </Button>
            </CardFooter>
          </Card>
        )}
      </div>
    </div>
  )
}
