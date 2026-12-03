import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Button } from '@/components/ui'
import { apiFetch } from '@/api/client'
import { fetchPublicFees, FALLBACK_FEES_SUMMARY, type FeesSummary } from '@/services/feeService'
import {
  ArrowRight,
  Waves,
  DollarSign,
  ShieldCheck,
  Award,
  Sparkles,
  LogIn,
  UserPlus,
  Users,
  CheckCircle2,
  Laptop,
  ChevronDown,
  FileCheck2,
  Clock,
  QrCode,
  Search,
  MessageCircle,
  AlertCircle,
  BookOpen,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ArabesquePattern } from '@/components/landing/HeroDecorations'
import {
  ADMISSION_STAGES,
  ADMISSION_DOCUMENTS,
  PRESTASI_SANTRI,
  PROGRAM_HARIAN,
} from '@/data/admissionData'

interface ActiveWaveData {
  active: boolean
  registration_open?: boolean
  registration_status?: string
  id?: string
  name?: string
  period_name?: string
  academic_year?: string
  quota?: number
  paid_count?: number
  remaining_quota?: number
  form_fee?: number
  minimum_dp?: number
  early_discount_quota?: number
  registration_start_date?: string | null
  registration_end_date?: string | null
}

function formatRupiah(val: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(val)
}

function formatTanggal(dateStr?: string | null): string {
  if (!dateStr) return 'Sesuai pengumuman panitia'
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return 'Sesuai pengumuman panitia'
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export default function LandingPage() {
  const navigate = useNavigate()
  const [wave, setWave] = useState<ActiveWaveData | null>(null)
  const [fees, setFees] = useState<FeesSummary>(FALLBACK_FEES_SUMMARY)
  const [loading, setLoading] = useState(true)
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [expandedStage, setExpandedStage] = useState<number | null>(1)
  const [verifyType, setVerifyType] = useState<'loa' | 'receipt'>('loa')
  const [verifyCode, setVerifyCode] = useState('')

  useEffect(() => {
    let mounted = true
    Promise.all([
      apiFetch<ActiveWaveData>('/ppdb/waves/active-public').catch(() => ({ active: false })),
      fetchPublicFees().catch(() => FALLBACK_FEES_SUMMARY),
    ])
      .then(([waveData, feeData]) => {
        if (!mounted) return
        setWave(waveData)
        if (feeData && feeData.items && feeData.items.length > 0) {
          setFees(feeData)
        }
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [])

  const isOpen = wave?.active === true || wave?.registration_open === true
  const quota = wave?.quota ?? 0
  const paidCount = wave?.paid_count ?? 0
  const remainingQuota =
    typeof wave?.remaining_quota === 'number'
      ? Math.max(0, wave.remaining_quota)
      : quota > 0
        ? Math.max(0, quota - paidCount)
        : null
  const quotaPercent = quota > 0 ? Math.min(100, Math.round((paidCount / quota) * 100)) : 0
  const formFeeDisplay = wave?.form_fee ?? fees.formFee ?? 350000
  const minDpDisplay = wave?.minimum_dp ?? fees.minimumDp ?? 3000000
  const earlyQuotaDisplay = wave?.early_discount_quota ?? fees.earlyDiscountQuota ?? 10

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = verifyCode.trim()
    if (!trimmed) return
    if (verifyType === 'loa') {
      navigate(`/loa/${encodeURIComponent(trimmed)}`)
    } else {
      navigate(`/kuitansi/${encodeURIComponent(trimmed)}`)
    }
  }

  const selectionPillars = [
    {
      icon: Laptop,
      tag: 'Ujian Berbasis Komputer',
      title: 'CBT Akademik & Psikologi',
      mode: 'Online (Zoom) atau Offline (Lab CBT)',
      points: [
        'Login memakai password akun peserta dan PIN sesi dari panitia.',
        'Jawaban tersimpan otomatis per klik, diawasi timer server & auto-submit saat waktu habis.',
        'Perpindahan tab/jendela > 5 detik tercatat otomatis sebagai pelanggaran.',
      ],
    },
    {
      icon: BookOpen,
      tag: 'Evaluasi Hafalan & Tilawah',
      title: 'Uji Tahfidz Al-Qur’an',
      mode: 'Online atau Tatap Muka Sesuai Jadwal Batch',
      points: [
        'Menguji makharijul huruf, ketepatan tajwid, fashahah, dan kelancaran hafalan.',
        'Calon santri tanpa hafalan banyak tetap dinilai dari kualitas bacaan & daya tangkap.',
        'Skor diinput langsung oleh penguji berdasarkan rubrik berbobot resmi.',
      ],
    },
    {
      icon: Users,
      tag: 'Wajib Santri + Orang Tua/Wali',
      title: 'Wawancara Terpadu',
      mode: 'Satu Sesi Bersamaan untuk Santri & Ortu/Wali',
      points: [
        'Menggali kesiapan kemandirian santri tinggal di asrama penuh tanpa smartphone pribadi.',
        'Memastikan kesepahaman orang tua terhadap tata tertib asrama & pembinaan 3 tahun.',
        'Konfirmasi kesanggupan pembiayaan resmi sesuai rincian komponen biaya pada LoA.',
      ],
    },
  ]

  const operationalFaqs = [
    {
      q: 'Apakah membuat akun sudah mengunci kuota gelombang?',
      a: 'Belum. Kuota gelombang dan slot diskon Pendaftar Awal (Early Bird) hanya berkurang secara atomik setelah pembayaran biaya formulir via QRIS berhasil dikonfirmasi oleh sistem.',
    },
    {
      q: 'Apakah biaya formulir bisa dikembalikan jika mengundurkan diri?',
      a: 'Tidak. Seluruh biaya formulir pendaftaran yang telah dibayarkan melalui QRIS bersifat non-refundable (tidak dapat dikembalikan atau dialihkan).',
    },
    {
      q: 'Bagaimana pembagian jadwal seleksi dan aturan batas waktu batch?',
      a: 'Jadwal CBT, Tahfidz, dan Wawancara dibagi per kloter/batch. Pendaftar yang menyelesaikan verifikasi melewati batas H-1 (24 jam sebelum ujian batch dimulai) otomatis masuk ke batch berikutnya. Pengingat dikirim via WhatsApp H-2, H-1, dan 1 jam sebelum ujian.',
    },
    {
      q: 'Apakah pelunasan DP atau SPP dibayar lewat aplikasi ini?',
      a: 'Tidak. Portal PANDA hanya memproses pembayaran biaya formulir via QRIS. Penyetoran DP dan biaya pendidikan santri yang dinyatakan lulus dilakukan di luar aplikasi melalui transfer ke Rekening Resmi PTDARRAHMAN atau Bendahara Pesantren setelah LoA ditandatangani.',
    },
    {
      q: 'Apakah santri boleh membawa HP atau laptop pribadi ke asrama?',
      a: 'Tidak diperbolehkan. Demi menjaga fokus hafalan dan adab asrama, santri dilarang membawa smartphone atau laptop pribadi. Kebutuhan belajar pemrograman & akses internet disediakan penuh di Lab Komputer Pesantren.',
    },
  ]

  return (
    <div className="pt-20 md:pt-24 pb-16 bg-[#F7F5F0]/70 selection:bg-emerald-primary selection:text-white">
      {/* ── 1. Admission Command Hero (Mobile Stacked, Desktop 2-Kolom) ── */}
      <section className="relative overflow-hidden px-4 pt-5 pb-12 sm:pb-16 md:pt-8">
        <div className="pointer-events-none absolute inset-0 opacity-[0.03] text-emerald-primary overflow-hidden">
          <ArabesquePattern />
        </div>
        <div className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 h-[420px] w-[95vw] max-w-5xl rounded-full bg-gradient-to-b from-emerald-100/50 via-emerald-50/20 to-transparent blur-3xl" />

        <div className="container relative z-10 mx-auto max-w-6xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* Left: Identitas PANDA & Aksi Utama */}
            <div className="lg:col-span-7 text-left">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-emerald-primary/20 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-slate-800 shadow-xs">
                {loading ? (
                  <>
                    <Waves className="h-3.5 w-3.5 text-slate-400 animate-pulse" />
                    <span className="text-slate-500">Memuat status gelombang aktif...</span>
                  </>
                ) : isOpen ? (
                  <>
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
                    </span>
                    <span>
                      Pendaftaran <strong className="text-emerald-primary font-bold">{wave?.name || 'Gelombang Aktif'}</strong> Dibuka · TA {wave?.academic_year || fees.academicYear || '2026/2027'}
                    </span>
                  </>
                ) : (
                  <>
                    <Waves className="h-3.5 w-3.5 text-slate-400" />
                    <span>Pendaftaran Gelombang Berikutnya Segera Dibuka</span>
                  </>
                )}
              </div>

              <div className="mt-4 inline-flex items-center gap-2 rounded-md bg-emerald-950 px-2.5 py-1 text-[11px] font-bold uppercase tracking-widest text-gold-light">
                <span>PANDA · Student Admission</span>
              </div>

              <h1 className="mt-3 font-heading text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl md:text-5xl leading-[1.12]">
                Pendaftaran Pesantren Tahfidz &amp; Digital Ar-Rahman
              </h1>

              <p className="mt-3.5 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                Portal admisi resmi calon santri mukim putra{' '}
                <strong className="text-slate-800">Pesantren Tahfidz Qur&apos;an dan Digital Ar-Rahman</strong>.
                Seluruh proses — pengisian biodata &amp; kuesioner kesehatan, pembayaran formulir QRIS, unggah berkas,
                seleksi terpadu (CBT, Tahfidz, Wawancara Orang Tua), hingga penandatanganan Letter of Acceptance (LoA) —
                berlangsung satu pintu dan seragam tanpa pemisahan jalur.
              </p>

              {/* CTA Buttons — Full-width friendly di mobile, inline di desktop */}
              <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Button
                  onClick={() => navigate('/register')}
                  disabled={!isOpen}
                  className={cn(
                    'min-h-[48px] h-auto gap-2.5 rounded-xl sm:rounded-full px-6 py-3.5 text-sm sm:text-base font-bold shadow-lg transition-all justify-center',
                    isOpen
                      ? 'bg-gradient-to-r from-emerald-primary to-emerald-dark text-white shadow-emerald-primary/25 hover:shadow-emerald-primary/40 hover:-translate-y-0.5'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  )}
                >
                  <UserPlus className="h-5 w-5" />
                  <span>Daftar Santri Baru</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>

                <Button
                  variant="outline"
                  onClick={() => navigate('/auth/login')}
                  className="min-h-[48px] h-auto gap-2 rounded-xl sm:rounded-full border-slate-300 bg-white px-6 py-3.5 text-sm sm:text-base font-bold text-slate-800 hover:bg-slate-50 shadow-xs justify-center"
                >
                  <LogIn className="h-4 w-4 text-emerald-primary" />
                  <span>Masuk Portal PANDA</span>
                </Button>
              </div>

              {/* Concrete Key Facts */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-slate-600">
                <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Kuota dikunci saat bayar QRIS</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>CBT + Tahfidz + Wawancara Ortu</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>LoA &amp; Kuitansi ber-QR HMAC</span>
                </div>
              </div>
            </div>

            {/* Right: Live Admission Status Card (Data Operasional Riil) */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-emerald-200/80 bg-white p-5 sm:p-6 shadow-md">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      Status Gelombang Aktif
                    </div>
                    <div className="font-heading text-lg font-extrabold text-slate-900 mt-0.5">
                      {wave?.period_name || `TA ${wave?.academic_year || fees.academicYear || '2026/2027'}`} · {wave?.name || fees.waveName || 'Gelombang Aktif'}
                    </div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold',
                      isOpen
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                    )}
                  >
                    {isOpen ? 'Buka' : 'Standby'}
                  </span>
                </div>

                <div className="mt-4 space-y-3.5 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500">Periode Pendaftaran</span>
                    <span className="text-xs sm:text-sm font-bold text-slate-900 text-right">
                      {formatTanggal(wave?.registration_start_date)} — {formatTanggal(wave?.registration_end_date)}
                    </span>
                  </div>

                  {quota > 0 && (
                    <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-100">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-slate-600">Kuota Gelombang Terisi</span>
                        <span className="font-bold text-slate-900">
                          {paidCount} / {quota} santri
                          {remainingQuota !== null ? ` (Sisa ${remainingQuota})` : ''}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all"
                          style={{ width: `${quotaPercent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
                      <div className="text-[11px] text-slate-500 font-medium">Biaya Formulir (QRIS)</div>
                      <div className="mt-1 font-heading text-base sm:text-lg font-extrabold text-emerald-primary">
                        {formatRupiah(formFeeDisplay)}
                      </div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5">Non-refundable</div>
                    </div>

                    <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3">
                      <div className="text-[11px] text-slate-500 font-medium">Kuota Early Bird</div>
                      <div className="mt-1 font-heading text-base sm:text-lg font-extrabold text-slate-900">
                        {earlyQuotaDisplay} Santri Awal
                      </div>
                      <div className="text-[10.5px] text-slate-500 mt-0.5">Saat formulir lunas</div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950 flex items-start gap-2.5">
                    <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      Minimal Uang Muka (DP) pasca-LoA: <strong>{formatRupiah(minDpDisplay)}</strong>. Penyetoran biaya pendidikan dilakukan di luar portal via rekening resmi PTDARRAHMAN.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. Checklist Persiapan Sebelum Klik Daftar ── */}
      <section className="px-4 py-10 sm:py-12 border-t border-slate-200/70 bg-white">
        <div className="container mx-auto max-w-6xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Persiapan Sebelum Mengisi Formulir
              </span>
              <h2 className="mt-1 font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
                Siapkan Data &amp; 6 Berkas Wajib Ini
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-2xl">
                Formulir pendaftaran terdiri dari 6 bagian termasuk 10 pertanyaan kuesioner kesehatan mandiri, dilanjutkan unggah 6 dokumen resmi setelah pembayaran formulir lunas.
              </p>
            </div>
            <Link
              to="/syarat-ketentuan"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-primary hover:underline self-start md:self-auto"
            >
              <span>Lihat spesifikasi format &amp; syarat lengkap</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {ADMISSION_DOCUMENTS.map((doc, idx) => (
              <div
                key={doc.id}
                className="rounded-2xl border border-slate-200/90 bg-[#FAFAF8] p-4 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-md">
                      Berkas #{idx + 1}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-slate-500">
                      {doc.acceptedFormats} · {doc.maxSize}
                    </span>
                  </div>
                  <h3 className="mt-2 font-heading text-sm sm:text-base font-bold text-slate-900">
                    {doc.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {doc.requirements}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-200/70 text-[11px] text-amber-800">
                  <strong>Catatan verifikasi:</strong> {doc.commonMistake}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 3. Alur Admisi Lengkap PANDA (8 Tahap Aktual) ── */}
      <section className="px-4 py-12 sm:py-16">
        <div className="container mx-auto max-w-6xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <span className="rounded-full bg-emerald-100/90 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-900">
                Alur Operasional PANDA (8 Tahap)
              </span>
              <h2 className="mt-2.5 font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
                Tahapan Pendaftaran Hingga Resmi Terdaftar
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 max-w-2xl">
                Urutan proses sistem dari registrasi akun, penguncian kuota saat QRIS lunas, penjadwalan batch H-1, hingga penerbitan Nomor Registrasi pasca-LoA.
              </p>
            </div>
            <Link
              to="/alur-jadwal"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-primary hover:underline self-start md:self-auto"
            >
              <span>Detail jadwal &amp; aturan cutoff batch H-1</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Mobile Proper View: Vertical Accordion Timeline */}
          <div className="space-y-3 md:hidden">
            {ADMISSION_STAGES.map((stage) => {
              const isExpanded = expandedStage === stage.step
              return (
                <div
                  key={stage.step}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedStage(isExpanded ? null : stage.step)}
                    className="flex w-full items-center justify-between gap-3 p-4 text-left min-h-[56px]"
                    aria-expanded={isExpanded}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-primary text-xs font-extrabold text-white">
                        {stage.step}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700">
                          {stage.badge}
                        </div>
                        <div className="font-heading text-sm font-bold text-slate-900 truncate">
                          {stage.title}
                        </div>
                      </div>
                    </div>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 text-slate-400 shrink-0 transition-transform',
                        isExpanded && 'rotate-180 text-emerald-primary'
                      )}
                    />
                  </button>
                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2.5 bg-slate-50/40">
                      <p className="text-xs text-slate-600 leading-relaxed">{stage.summary}</p>
                      <ul className="space-y-1.5">
                        {stage.details.map((d, i) => (
                          <li key={i} className="flex items-start gap-2 text-xs text-slate-700">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{d}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2 text-[11px] text-emerald-900">
                        <strong>Output:</strong> {stage.output}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Desktop Proper View: 4-Column Structured Grid */}
          <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            {ADMISSION_STAGES.map((stage) => (
              <div
                key={stage.step}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs hover:border-emerald-300 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 font-mono text-sm font-extrabold text-emerald-primary border border-emerald-200">
                      0{stage.step}
                    </span>
                    <span className="text-[10.5px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                      {stage.actor}
                    </span>
                  </div>
                  <h3 className="font-heading text-base font-bold text-slate-900 leading-snug">
                    {stage.title}
                  </h3>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                    {stage.summary}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-emerald-800 leading-snug">
                  <strong>Output:</strong> {stage.output}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 4. Mekanisme Seleksi Terpadu (CBT, Tahfidz, Wawancara) ── */}
      <section className="px-4 py-12 sm:py-14 bg-white border-y border-slate-200/70">
        <div className="container mx-auto max-w-6xl">
          <div className="max-w-2xl mb-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              <span>Sistem Seleksi Terpadu</span>
            </span>
            <h2 className="mt-2.5 font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
              3 Komponen Penilaian Seleksi Masuk
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-600">
              Seluruh calon santri mengikuti rangkaian seleksi yang sama tanpa pemisahan jalur. Jadwal dikelompokkan otomatis ke dalam batch dengan batas cutoff H-1 (24 jam sebelum ujian dimulai).
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {selectionPillars.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="rounded-3xl border border-slate-200 bg-[#FAFAF8] p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-[11px] font-bold text-slate-600 bg-white border border-slate-200 px-2.5 py-1 rounded-full">
                        {item.tag}
                      </span>
                    </div>
                    <h3 className="font-heading text-lg font-extrabold text-slate-900">
                      {item.title}
                    </h3>
                    <div className="mt-1 text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{item.mode}</span>
                    </div>
                    <ul className="mt-4 space-y-2">
                      {item.points.map((pt, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* ── 5. Ringkasan Biaya Pendidikan (Live dari API Periode & Gelombang) ── */}
      <section className="px-4 py-12 sm:py-16">
        <div className="container mx-auto max-w-6xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-800">
                <DollarSign className="h-3.5 w-3.5" />
                <span>Rincian Biaya Periode Aktif</span>
              </span>
              <h2 className="mt-2 font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
                Biaya Pendidikan Santri Baru
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Data komponen biaya standar periode {fees.academicYear || '2026/2027'} beserta potongan diskon reguler dan pendaftar awal ({fees.waveName || 'Gelombang Aktif'}).
              </p>
            </div>
            <Link
              to="/biaya-beasiswa"
              className="inline-flex items-center gap-2 rounded-full bg-emerald-primary px-5 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-emerald-dark transition-colors self-start md:self-auto"
            >
              <span>Simulasi Diskon &amp; Beasiswa</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            {/* Summary Banner */}
            <div className="p-5 sm:p-6 bg-gradient-to-r from-emerald-900 to-emerald-950 text-white grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
                  Total Biaya Standar
                </div>
                <div className="mt-0.5 font-heading text-xl sm:text-2xl font-extrabold">
                  {formatRupiah(fees.totalOriginal)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
                  Dengan Diskon Reguler
                </div>
                <div className="mt-0.5 font-heading text-xl sm:text-2xl font-extrabold text-emerald-200">
                  {formatRupiah(fees.totalRegularFinal)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-gold-light">
                  Dengan Diskon Early Bird
                </div>
                <div className="mt-0.5 font-heading text-xl sm:text-2xl font-extrabold text-gold-accent">
                  {formatRupiah(fees.totalEarlyFinal)}
                </div>
              </div>
            </div>

            {/* Mobile View: Stacked Cards (No Horizontal Table Scroll) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {fees.items.map((item, idx) => (
                <div key={item.id || idx} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono text-slate-400 mr-1.5">#{idx + 1}</span>
                      <span className="font-bold text-sm text-slate-900">{item.name}</span>
                    </div>
                    <span className="font-heading text-sm font-extrabold text-slate-900 whitespace-nowrap">
                      {formatRupiah(item.nominal)}
                    </span>
                  </div>
                  {item.description && (
                    <p className="text-xs text-slate-500 leading-relaxed">{item.description}</p>
                  )}
                  <div className="flex flex-wrap gap-2 text-[11px] pt-1">
                    <span className="rounded-md bg-emerald-50 text-emerald-800 px-2 py-0.5 font-semibold">
                      Reguler: {formatRupiah(item.regularFinalPrice)}
                    </span>
                    <span className="rounded-md bg-amber-50 text-amber-900 px-2 py-0.5 font-semibold">
                      Early Bird: {formatRupiah(item.earlyFinalPrice)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop View: Scannable Comparison Table */}
            <div className="hidden md:block">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-3.5 px-6">No</th>
                    <th className="py-3.5 px-6">Komponen Biaya</th>
                    <th className="py-3.5 px-6 text-right">Standar</th>
                    <th className="py-3.5 px-6 text-right">Setelah Diskon Reguler</th>
                    <th className="py-3.5 px-6 text-right">Setelah Early Bird</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fees.items.map((item, idx) => (
                    <tr key={item.id || idx} className="hover:bg-slate-50/60">
                      <td className="py-4 px-6 font-mono text-xs text-slate-400">{idx + 1}</td>
                      <td className="py-4 px-6">
                        <div className="font-bold text-slate-900">{item.name}</div>
                        {item.description && (
                          <div className="text-xs text-slate-500 mt-0.5 max-w-md">{item.description}</div>
                        )}
                      </td>
                      <td className="py-4 px-6 text-right text-slate-600 whitespace-nowrap">
                        {formatRupiah(item.nominal)}
                      </td>
                      <td className="py-4 px-6 text-right font-semibold text-emerald-700 whitespace-nowrap">
                        {formatRupiah(item.regularFinalPrice)}
                      </td>
                      <td className="py-4 px-6 text-right font-extrabold text-slate-900 whitespace-nowrap">
                        {formatRupiah(item.earlyFinalPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Biaya formulir QRIS: <strong>{formatRupiah(formFeeDisplay)}</strong> (Non-Refundable). Minimal DP pasca-LoA: <strong>{formatRupiah(minDpDisplay)}</strong>.
              </span>
              <span className="font-semibold text-emerald-800">
                Pembayaran biaya pendidikan disetor di luar aplikasi setelah LoA.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ── 6. Ringkasan Program Pendidikan & Kehidupan Asrama ── */}
      <section className="px-4 py-12 bg-white border-y border-slate-200/70">
        <div className="container mx-auto max-w-6xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Gambaran Pembinaan Santri Mukim
              </span>
              <h2 className="mt-1 font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
                Kurikulum Terpadu, Jadwal Harian &amp; Rekam Prestasi
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-2xl">
                Santri mukim menjalani {PROGRAM_HARIAN.length} aktivitas terjadwal dari pukul 03.30 WIB hingga 21.30 WIB: halaqah tahfidz bersanad, pemrograman Web &amp; IoT di Lab Komputer, dirosah islamiyah, dan pembiasaan bahasa Arab–Inggris.
              </p>
            </div>
            <Link
              to="/kurikulum-fasilitas"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-primary hover:underline self-start md:self-auto"
            >
              <span>Lihat jadwal harian &amp; fasilitas lengkap</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PRESTASI_SANTRI.map((pres) => (
              <div
                key={pres.id}
                className="rounded-2xl border border-slate-200 bg-[#FAFAF8] p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-bold', pres.badgeBg, pres.badgeText)}>
                      Medali {pres.medal}
                    </span>
                    <Award className={cn('h-4 w-4', pres.iconColor)} />
                  </div>
                  <h3 className="font-heading text-sm font-bold text-slate-900">
                    {pres.name}
                  </h3>
                  <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                    {pres.competitionField}
                  </div>
                  <p className="mt-2 text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {pres.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 7. Verifikasi Dokumen Resmi & FAQ Operasional ── */}
      <section className="px-4 py-12 sm:py-16">
        <div className="container mx-auto max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Verifikasi Dokumen Resmi (Kuitansi & LoA) */}
          <div className="lg:col-span-5 rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2.5 text-emerald-800 mb-2">
              <QrCode className="h-5 w-5" />
              <span className="text-xs font-bold uppercase tracking-wider">Verifikasi Publik Resmi</span>
            </div>
            <h2 className="font-heading text-xl font-extrabold text-slate-900">
              Cek Keaslian LoA &amp; Kuitansi
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
              Setiap Kuitansi Pembayaran Formulir dan Letter of Acceptance (LoA) yang diterbitkan PANDA dilengkapi tanda tangan HMAC &amp; kode QR verifikasi.
            </p>

            <form onSubmit={handleVerifySubmit} className="mt-5 space-y-3">
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setVerifyType('loa')}
                  className={cn(
                    'min-h-[40px] rounded-lg text-xs font-bold transition-all',
                    verifyType === 'loa' ? 'bg-white text-emerald-primary shadow-2xs' : 'text-slate-600'
                  )}
                >
                  Nomor Registrasi LoA
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyType('receipt')}
                  className={cn(
                    'min-h-[40px] rounded-lg text-xs font-bold transition-all',
                    verifyType === 'receipt' ? 'bg-white text-emerald-primary shadow-2xs' : 'text-slate-600'
                  )}
                >
                  ID Kuitansi Formulir
                </button>
              </div>

              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder={verifyType === 'loa' ? 'Contoh: REG-20260601-0001' : 'Masukkan ID kuitansi'}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 focus:border-emerald-primary focus:outline-none focus:ring-2 focus:ring-emerald-primary/20"
                />
              </div>

              <Button
                type="submit"
                disabled={!verifyCode.trim()}
                className="min-h-[44px] w-full rounded-xl bg-emerald-primary text-white text-xs sm:text-sm font-bold hover:bg-emerald-dark"
              >
                <FileCheck2 className="h-4 w-4 mr-2" />
                Periksa Keaslian Dokumen
              </Button>
            </form>
          </div>

          {/* FAQ Operasional PANDA */}
          <div className="lg:col-span-7">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  Pertanyaan Kritis Orang Tua
                </span>
                <h2 className="mt-1 font-heading text-2xl font-extrabold text-slate-900">
                  FAQ Teknis PANDA
                </h2>
              </div>
              <Link to="/faq" className="text-xs sm:text-sm font-bold text-emerald-primary hover:underline">
                Semua pertanyaan →
              </Link>
            </div>

            <div className="space-y-3">
              {operationalFaqs.map((faq, index) => {
                const isExpanded = openFaq === index
                return (
                  <div
                    key={index}
                    className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isExpanded ? null : index)}
                      className="flex w-full items-center justify-between gap-3 p-4 sm:p-5 text-left text-sm font-bold text-slate-800 hover:text-emerald-primary min-h-[52px]"
                      aria-expanded={isExpanded}
                    >
                      <span>{faq.q}</span>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 text-slate-400 shrink-0 transition-transform duration-200',
                          isExpanded && 'rotate-180 text-emerald-primary'
                        )}
                      />
                    </button>
                    {isExpanded && (
                      <div className="px-4 sm:px-5 pb-4 pt-1 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100">
                        {faq.a}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ── 8. Bottom Admission CTA Band ── */}
      <section className="px-4 pt-4 pb-6">
        <div className="container mx-auto max-w-6xl">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-obsidian via-emerald-dark to-emerald-primary px-6 py-10 sm:px-12 sm:py-12 text-white shadow-xl">
            <div className="pointer-events-none absolute inset-0 opacity-[0.05] text-white">
              <ArabesquePattern />
            </div>

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-accent/20 px-3 py-1 text-xs font-bold text-gold-accent border border-gold-accent/30">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>PANDA · Pendaftaran Pesantren Tahfidz &amp; Digital Ar-Rahman</span>
                </span>
                <h2 className="mt-3 font-heading text-2xl sm:text-3xl font-extrabold tracking-tight">
                  Siap Memulai Pendaftaran Calon Santri?
                </h2>
                <p className="mt-2 text-xs sm:text-sm text-white/85 leading-relaxed">
                  Pastikan seluruh data identitas, kontak WhatsApp aktif, dan 10 informasi kesehatan santri siap sebelum mengisi formulir 6 bagian di portal PANDA.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                <Button
                  onClick={() => navigate('/register')}
                  disabled={!isOpen}
                  className="min-h-[48px] h-auto gap-2 rounded-xl sm:rounded-full bg-gold-accent px-6 py-3 text-sm font-bold text-emerald-dark shadow-lg hover:bg-gold-light justify-center"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Buat Akun Pendaftaran</span>
                </Button>

                <a
                  href="https://wa.me/6281283612352?text=Assalamu'alaikum%20Panitia%20Admisi%20PANDA%20PTDARRAHMAN,%20saya%20ingin%20bertanya%20terkait%20pendaftaran%20santri%20baru."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl sm:rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-bold text-white hover:bg-white/20 transition-colors"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Tanya Panitia (WA)</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
