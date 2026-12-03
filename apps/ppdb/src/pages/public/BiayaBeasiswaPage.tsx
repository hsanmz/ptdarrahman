import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchPublicFees, FALLBACK_FEES_SUMMARY, type FeesSummary } from '@/services/feeService'
import { Button } from '@/components/ui'
import {
  CheckCircle2,
  QrCode,
  CreditCard,
  GraduationCap,
  UserPlus,
  LogIn,
  Coins,
  Tag,
  Info,
  Calculator,
} from 'lucide-react'
import { cn } from '@/lib/utils'

export default function BiayaBeasiswaPage() {
  const navigate = useNavigate()
  const [fees, setFees] = useState<FeesSummary>(FALLBACK_FEES_SUMMARY)
  const [selectedDiscountView, setSelectedDiscountView] = useState<'regular' | 'early'>('regular')
  const [paymentScheme, setPaymentScheme] = useState<'dp' | 'full'>('dp')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setLoading(true)
    fetchPublicFees()
      .then((data) => {
        if (data && data.items && data.items.length > 0) {
          setFees(data)
        }
      })
      .catch((err) => console.error('Failed to load public fees', err))
      .finally(() => setLoading(false))
  }, [])

  const formatRupiah = (val: number) =>
    new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(val)

  const totalDiscount =
    selectedDiscountView === 'regular' ? fees.totalRegularDiscount : fees.totalEarlyDiscount
  const totalFinal =
    selectedDiscountView === 'regular' ? fees.totalRegularFinal : fees.totalEarlyFinal
  const minDp = Math.min(fees.minimumDp, totalFinal)
  const remainingAfterDp = Math.max(0, totalFinal - minDp)

  const scholarships = [
    {
      id: 'sch-1',
      title: "Beasiswa Tahfidz Al-Qur'an 30 Juz",
      target: "Calon Santri Penghafal Al-Qur'an (Minimal 10–30 Juz Mutqin)",
      benefit: 'Potongan Biaya Masuk & Uang Pangkal hingga 100% serta subsidi SPP',
      desc: "Diberikan kepada calon santri yang memiliki hafalan Al-Qur'an bersanad dan lulus sidang Tasmi' terbuka oleh dewan penguji pesantren.",
      requirements: [
        'Memiliki syahadah / sertifikat hafalan minimal 10 juz dari lembaga asal',
        "Lulus uji petik hafalan (Tasmi' kelancaran, fashahah, dan tajwid) saat seleksi",
        'Menandatangani pakta komitmen menjaga hafalan hingga 30 juz mutqin',
      ],
      quota: 'Kuota Terbatas (3 Santri / Angkatan)',
      tag: 'Tahfidz Mutqin',
      badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    },
    {
      id: 'sch-2',
      title: 'Beasiswa Prestasi Sains, Robotika & IT Digital',
      target: 'Peraih Medali / Juara Lomba Sains, Coding, atau Robotika',
      benefit: 'Potongan Uang Pangkal hingga 50% dan pembinaan intensif Lab IT',
      desc: 'Apresiasi bagi calon santri yang memiliki rekam jejak juara dalam olimpiade matematika, sains, pemrograman, atau kejuaraan robotika.',
      requirements: [
        'Piagam / sertifikat kejuaraan resmi (maksimal 2 tahun terakhir)',
        'Menunjukkan portofolio karya digital atau unjuk keterampilan saat wawancara',
        'Lulus seleksi akademik dasar CBT PANDA PTDARRAHMAN',
      ],
      quota: 'Kuota Terbatas (2 Santri / Angkatan)',
      tag: 'Prestasi Digital',
      badgeColor: 'bg-blue-100 text-blue-800 border-blue-200',
    },
    {
      id: 'sch-3',
      title: 'Beasiswa Afirmasi Yatim & Dhuafa Berprestasi',
      target: 'Santri Berprestasi dari Keluarga Kurang Mampu / Yatim',
      benefit: 'Bantuan Biaya Pendidikan & Pemenuhan Perlengkapan Asrama',
      desc: 'Komitmen akses pendidikan pesantren bagi calon santri yatim/dhuafa yang memiliki kesungguhan menghafal Al-Qur’an dan belajar teknologi.',
      requirements: [
        'Surat Keterangan Kematian Orang Tua (untuk calon santri yatim)',
        'Surat Keterangan Tidak Mampu (SKTM) dari kelurahan / desa setempat',
        'Rapor 4 semester dengan nilai baik serta lolos wawancara komitmen orang tua/wali',
      ],
      quota: 'Kuota Terbatas (2 Santri / Angkatan)',
      tag: 'Afirmasi Sosial',
      badgeColor: 'bg-purple-100 text-purple-800 border-purple-200',
    },
  ]

  return (
    <div className="pt-20 md:pt-24 pb-20">
      {/* ── Page Header ── */}
      <section className="relative overflow-hidden px-4 py-10 sm:py-12 bg-gradient-to-b from-amber-50/50 via-white to-background border-b border-slate-100">
        <div className="container mx-auto max-w-5xl text-center">
          <div className="flex flex-wrap items-center justify-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1 text-xs font-bold text-amber-900 border border-amber-200">
              <Coins className="h-3.5 w-3.5 text-amber-700" />
              <span>PANDA · Rincian Biaya &amp; Beasiswa</span>
            </span>
          </div>

          <h1 className="mt-3 font-heading text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
            Rincian Biaya Pendidikan &amp; Beasiswa
          </h1>

          <p className="mt-3 max-w-2xl mx-auto text-sm sm:text-base text-slate-600 leading-relaxed">
            Seluruh komponen biaya periode aktif {fees.academicYear || '2026/2027'} disajikan terbuka, lengkap dengan perbandingan diskon reguler, diskon pendaftar awal (Early Bird), minimal DP, dan skema beasiswa.
          </p>

          {/* Quick Summary Pill Cards */}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs text-left">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase">
                <QrCode className="h-4 w-4 text-emerald-600" />
                <span>Biaya Formulir (QRIS)</span>
              </div>
              <div className="mt-2 text-xl font-extrabold text-emerald-primary">
                {formatRupiah(fees.formFee)}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Dibayar via QRIS saat daftar (Non-Refundable).
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs text-left">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase">
                <CreditCard className="h-4 w-4 text-amber-600" />
                <span>Minimal Uang Muka (DP)</span>
              </div>
              <div className="mt-2 text-xl font-extrabold text-slate-900">
                {formatRupiah(fees.minimumDp)}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Disetor di luar portal pasca tanda tangan LoA.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs text-left">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 uppercase">
                <Tag className="h-4 w-4 text-blue-600" />
                <span>Kuota Early Bird</span>
              </div>
              <div className="mt-2 text-xl font-extrabold text-blue-600">
                {fees.earlyDiscountQuota} Santri Awal
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Untuk {fees.earlyDiscountQuota} pembayar formulir QRIS pertama.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Table / Breakdown Biaya Masuk + Simulasi Interaktif ── */}
      <section className="container mx-auto max-w-5xl px-4 py-10 sm:py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-primary">
              Tahun Ajaran {fees.academicYear || '2026/2027'} • {fees.waveName || 'Gelombang Aktif'}
            </span>
            <h2 className="mt-1 font-heading text-2xl font-extrabold text-slate-900">
              Rincian Komponen Biaya Masuk
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Komponen biaya standar periode aktif beserta potongan diskon gelombang.
            </p>
          </div>

          {/* Toggle View: Reguler vs Early Bird */}
          <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-2xl bg-slate-100 border border-slate-200 w-full md:w-auto">
            <button
              type="button"
              onClick={() => setSelectedDiscountView('regular')}
              className={cn(
                'min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold transition-all',
                selectedDiscountView === 'regular'
                  ? 'bg-white text-emerald-primary shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Diskon Reguler
            </button>
            <button
              type="button"
              onClick={() => setSelectedDiscountView('early')}
              className={cn(
                'min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold transition-all',
                selectedDiscountView === 'early'
                  ? 'bg-white text-blue-600 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              )}
            >
              Diskon Early Bird
            </button>
          </div>
        </div>

        {/* Mobile Fee Cards (Proper Mobile Layout, no horizontal scroll) */}
        <div className="space-y-3 md:hidden">
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400 animate-pulse">
              Memuat rincian biaya...
            </div>
          ) : (
            fees.items.map((item, idx) => {
              const discountAmt =
                selectedDiscountView === 'regular'
                  ? item.regularDiscountAmount
                  : item.earlyDiscountAmount
              const finalPrice =
                selectedDiscountView === 'regular'
                  ? item.regularFinalPrice
                  : item.earlyFinalPrice

              return (
                <div key={item.id || idx} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-mono text-slate-400 mr-1.5">#{idx + 1}</span>
                      <span className="font-heading text-sm font-bold text-slate-900">{item.name}</span>
                    </div>
                    <span className="font-heading text-sm font-extrabold text-emerald-primary whitespace-nowrap">
                      {formatRupiah(finalPrice)}
                    </span>
                  </div>
                  {item.description && (
                    <p className="text-xs text-slate-500 leading-relaxed">{item.description}</p>
                  )}
                  <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100">
                    <span className="text-slate-500">Standar: {formatRupiah(item.nominal)}</span>
                    {discountAmt > 0 ? (
                      <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                        Hemat {formatRupiah(discountAmt)}
                      </span>
                    ) : (
                      <span className="text-slate-400">Tanpa diskon</span>
                    )}
                  </div>
                </div>
              )
            })
          )}

          {/* Mobile Total Card */}
          <div className="rounded-2xl bg-emerald-950 text-white p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-emerald-200">
              <span>Total Biaya Standar</span>
              <span className="line-through">{formatRupiah(fees.totalOriginal)}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-emerald-300">
              <span>Total Potongan Diskon</span>
              <span>-{formatRupiah(totalDiscount)}</span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-white/15">
              <span className="font-bold text-sm">Estimasi Biaya Akhir</span>
              <span className="font-heading text-xl font-extrabold text-gold-accent">
                {formatRupiah(totalFinal)}
              </span>
            </div>
          </div>
        </div>

        {/* Desktop Fees Table */}
        <div className="hidden md:block overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold uppercase tracking-wider text-slate-600">
                <th className="py-4 px-6">No</th>
                <th className="py-4 px-6">Komponen Biaya</th>
                <th className="py-4 px-6 text-right">Biaya Standar</th>
                <th className="py-4 px-6 text-right">
                  {selectedDiscountView === 'regular' ? 'Diskon Reguler' : 'Diskon Early Bird'}
                </th>
                <th className="py-4 px-6 text-right">Nominal Akhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 px-6 text-center text-xs text-slate-400 animate-pulse">
                    Memuat rincian biaya...
                  </td>
                </tr>
              ) : (
                fees.items.map((item, idx) => {
                  const discountAmt =
                    selectedDiscountView === 'regular'
                      ? item.regularDiscountAmount
                      : item.earlyDiscountAmount
                  const finalPrice =
                    selectedDiscountView === 'regular'
                      ? item.regularFinalPrice
                      : item.earlyFinalPrice

                  return (
                    <tr key={item.id || idx} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-4 px-6 font-semibold text-slate-400 text-xs">{idx + 1}</td>
                      <td className="py-4 px-6">
                        <div className="font-bold text-slate-900">{item.name}</div>
                        {item.description && (
                          <div className="text-xs text-slate-500 mt-0.5">{item.description}</div>
                        )}
                      </td>
                      <td className="py-4 px-6 text-right font-medium text-slate-600 whitespace-nowrap">
                        {formatRupiah(item.nominal)}
                      </td>
                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        {discountAmt > 0 ? (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-600 text-xs bg-emerald-50 px-2 py-0.5 rounded-md">
                            -{formatRupiah(discountAmt)}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-xs">-</span>
                        )}
                      </td>
                      <td className="py-4 px-6 text-right font-extrabold text-slate-900 whitespace-nowrap">
                        {formatRupiah(finalPrice)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50/90 border-t-2 border-slate-200 font-bold text-slate-900">
                <td colSpan={2} className="py-5 px-6 font-heading text-base">
                  Total Estimasi Biaya Pendidikan
                </td>
                <td className="py-5 px-6 text-right font-medium text-slate-400 line-through">
                  {formatRupiah(fees.totalOriginal)}
                </td>
                <td className="py-5 px-6 text-right text-emerald-600 font-extrabold">
                  -{formatRupiah(totalDiscount)}
                </td>
                <td className="py-5 px-6 text-right font-heading text-xl font-extrabold text-emerald-primary whitespace-nowrap">
                  {formatRupiah(totalFinal)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Simulasi Penyetoran DP vs Lunas Pasca-LoA */}
        <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <Calculator className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-heading text-base font-bold text-slate-900">
                  Simulasi Penyetoran Setelah LoA Ditandatangani
                </h3>
                <p className="text-xs text-slate-500">
                  Pilih skema pelunasan untuk melihat rincian nominal yang disiapkan pasca-kelulusan.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => setPaymentScheme('dp')}
                className={cn(
                  'min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all',
                  paymentScheme === 'dp' ? 'bg-white text-emerald-primary shadow-2xs' : 'text-slate-600'
                )}
              >
                Skema DP Minimal
              </button>
              <button
                type="button"
                onClick={() => setPaymentScheme('full')}
                className={cn(
                  'min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all',
                  paymentScheme === 'full' ? 'bg-white text-emerald-primary shadow-2xs' : 'text-slate-600'
                )}
              >
                Lunas Sekaligus
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100">
              <div className="text-xs text-slate-500">Total Biaya ({selectedDiscountView === 'regular' ? 'Reguler' : 'Early Bird'})</div>
              <div className="mt-1 font-heading text-lg font-extrabold text-slate-900">
                {formatRupiah(totalFinal)}
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-50/70 p-4 border border-emerald-100">
              <div className="text-xs text-emerald-800">
                {paymentScheme === 'dp' ? 'Setoran Awal (Minimal DP)' : 'Setoran Pelunasan Awal'}
              </div>
              <div className="mt-1 font-heading text-lg font-extrabold text-emerald-primary">
                {formatRupiah(paymentScheme === 'dp' ? minDp : totalFinal)}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4 border border-slate-100">
              <div className="text-xs text-slate-500">Sisa Pelunasan Bertahap</div>
              <div className="mt-1 font-heading text-lg font-extrabold text-slate-900">
                {formatRupiah(paymentScheme === 'dp' ? remainingAfterDp : 0)}
              </div>
            </div>
          </div>
        </div>

        {/* Kebijakan Penyetoran Di Luar Aplikasi (Aturan Kritis) */}
        <div className="mt-6 rounded-3xl border border-amber-200 bg-amber-50/60 p-5 sm:p-7">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <Info className="h-5 w-5" />
            </div>
            <div>
              <h4 className="font-heading text-base font-bold text-amber-950">
                Mekanisme Penyetoran Biaya Pendidikan (Di Luar Aplikasi)
              </h4>
              <p className="mt-1 text-xs sm:text-sm text-amber-900/85 leading-relaxed">
                Di dalam portal PANDA pendaftar <strong>hanya melunasi biaya formulir via QRIS resmi</strong>. Penyetoran Uang Muka (DP) maupun pelunasan biaya pendidikan santri yang lulus <strong>dilakukan di luar aplikasi</strong> (transfer ke Rekening Resmi PTDARRAHMAN atau tunai ke Kantor Bendahara Pesantren) setelah Letter of Acceptance (LoA) ditandatangani.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section Beasiswa ── */}
      <section className="bg-slate-50/70 py-14 border-t border-slate-200/80">
        <div className="container mx-auto max-w-5xl px-4">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold text-emerald-800">
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Program Beasiswa Santri</span>
            </span>
            <h2 className="mt-2 font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
              Peluang Beasiswa Prestasi &amp; Afirmasi
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-600">
              Pesantren Tahfidz Qur&apos;an dan Digital Ar-Rahman menyediakan kuota beasiswa bagi calon santri yang memenuhi syarat hafalan, prestasi IT/sains, atau afirmasi sosial.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {scholarships.map((sch) => (
              <div
                key={sch.id}
                className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs hover:shadow-md hover:border-emerald-200 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-bold', sch.badgeColor)}>
                      {sch.tag}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">{sch.quota}</span>
                  </div>

                  <h3 className="font-heading text-lg font-extrabold text-slate-900">
                    {sch.title}
                  </h3>
                  <div className="mt-1 text-xs font-semibold text-emerald-primary">{sch.benefit}</div>
                  <p className="mt-3 text-xs text-slate-600 leading-relaxed">{sch.desc}</p>

                  <div className="mt-4 pt-4 border-t border-slate-100">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                      Persyaratan Khusus:
                    </div>
                    <ul className="space-y-1.5">
                      {sch.requirements.map((req, idx) => (
                        <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{req}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100">
                  <Button
                    onClick={() => navigate('/register')}
                    variant="outline"
                    className="min-h-[42px] w-full rounded-xl border-emerald-200 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                  >
                    Daftar &amp; Ajukan saat Wawancara
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA Banner ── */}
      <div className="container mx-auto max-w-5xl px-4 mt-12">
        <div className="rounded-3xl bg-gradient-to-r from-emerald-primary to-emerald-dark p-6 sm:p-10 text-white text-center shadow-xl">
          <h3 className="font-heading text-xl sm:text-3xl font-extrabold">
            Siap Melanjutkan Pendaftaran di PANDA?
          </h3>
          <p className="mt-2 text-xs sm:text-base text-emerald-100 max-w-xl mx-auto">
            Segera buat akun pendaftaran dan selesaikan pembayaran formulir QRIS untuk mengunci kuota gelombang &amp; kesempatan diskon Early Bird.
          </p>

          <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <Button
              onClick={() => navigate('/register')}
              className="min-h-[46px] rounded-xl sm:rounded-full bg-gold-accent px-8 py-3 text-sm font-bold text-emerald-950 shadow-md hover:bg-gold-light justify-center"
            >
              <UserPlus className="h-4 w-4 mr-2" />
              Daftar Santri Baru
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate('/auth/login')}
              className="min-h-[46px] rounded-xl sm:rounded-full border-white/30 bg-white/10 px-7 py-3 text-sm font-bold text-white hover:bg-white/20 justify-center"
            >
              <LogIn className="h-4 w-4 mr-2" />
              Masuk Portal PANDA
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
