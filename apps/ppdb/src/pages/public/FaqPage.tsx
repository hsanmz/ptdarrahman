import { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui'
import { apiFetch } from '@/api/client'
import { fetchPublicFees, FALLBACK_FEES_SUMMARY, type FeesSummary } from '@/services/feeService'
import {
  HelpCircle,
  Search,
  ChevronDown,
  MessageCircle,
  Mail,
  UserPlus,
  LogIn,
  Clock,
  Laptop,
  CreditCard,
  Home,
  ShieldCheck,
  QrCode,
  FileCheck2,
  ClipboardList,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface FaqItem {
  id: string
  question: string
  answer: string
  category: 'admission' | 'daily' | 'curriculum' | 'exam' | 'finance' | 'dormitory'
}

function formatRupiah(val: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(val)
}

export default function FaqPage() {
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-adm-1')
  const [contactEmail, setContactEmail] = useState('')
  const [fees, setFees] = useState<FeesSummary>(FALLBACK_FEES_SUMMARY)
  const [verifyType, setVerifyType] = useState<'loa' | 'receipt'>('loa')
  const [verifyCode, setVerifyCode] = useState('')

  useEffect(() => {
    apiFetch<Record<string, any>>('/companyprofile/contact-info')
      .then((info) => {
        if (info?.email_admission || info?.email_primary) {
          setContactEmail(info.email_admission || info.email_primary)
        }
      })
      .catch(() => {})

    fetchPublicFees()
      .then((data) => {
        if (data && data.items && data.items.length > 0) setFees(data)
      })
      .catch(() => {})
  }, [])

  const faqsData: FaqItem[] = useMemo(
    () => [
      {
        id: 'faq-adm-1',
        category: 'admission',
        question: 'Apakah membuat akun di PANDA sudah mengunci kuota gelombang?',
        answer:
          'Belum. Kuota gelombang dan kuota diskon Pendaftar Awal (Early Bird) baru berkurang secara atomik setelah pembayaran biaya formulir via QRIS berhasil dikonfirmasi oleh sistem. Jika gelombang penuh sebelum pembayaran dilakukan, tagihan pending otomatis dibatalkan.',
      },
      {
        id: 'faq-adm-2',
        category: 'admission',
        question: 'Apakah ada pilihan jenjang atau jalur masuk yang berbeda saat mendaftar?',
        answer:
          'Tidak. PANDA menerapkan sistem penerimaan satu pintu tanpa pemisahan jenjang atau jalur pendaftaran. Seluruh calon santri mengikuti alur registrasi 6 bagian, pengumpulan 6 berkas wajib, serta rangkaian seleksi terpadu yang seragam.',
      },
      {
        id: 'faq-adm-3',
        category: 'admission',
        question: 'Apa saja 6 dokumen wajib yang harus disiapkan setelah bayar formulir?',
        answer:
          'Dokumen yang wajib diunggah di menu Upload Dokumen adalah: (1) NISN, (2) Kartu Keluarga, (3) Akta Kelahiran, (4) Pas Foto terbaru, (5) KTP Orang Tua/Wali, dan (6) Rapor 4 Semester Terakhir dalam format PDF (maksimal 5 MB).',
      },
      {
        id: 'faq-adm-4',
        category: 'admission',
        question: 'Bagaimana cara mengubah data profil atau kuesioner kesehatan jika ada kekeliruan?',
        answer:
          'Pendaftar dapat memperbarui biodata dan 10 poin kuesioner kesehatan melalui menu Profil di portal santri selama status pendaftaran belum terkunci permanen (is_locked = false). Setelah LoA resmi ditandatangani, seluruh data dikunci permanen.',
      },
      {
        id: 'faq-exam-1',
        category: 'exam',
        question: 'Bagaimana sistem batching dan aturan batas waktu H-1 ujian seleksi?',
        answer:
          'Jadwal CBT, Uji Tahfidz, dan Wawancara dikelompokkan per batch/kloter. Batas masuk suatu batch ditutup tepat 24 jam sebelum ujian batch dimulai (cutoff H-1). Pendaftar yang baru menyelesaikan verifikasi setelah cutoff otomatis dijadwalkan ke batch berikutnya, dengan pengingat WhatsApp pada H-2, H-1, dan 1 jam sebelum mulai.',
      },
      {
        id: 'faq-exam-2',
        category: 'exam',
        question: 'Bagaimana mekanisme pengawasan CBT Akademik dan Psikologi?',
        answer:
          'Peserta masuk ke lembar CBT memakai password akun PANDA ditambah PIN sesi ujian. Jawaban tersimpan otomatis di setiap klik, timer dikontrol server (auto-submit saat waktu habis), dan perpindahan tab browser lebih dari 5 detik tercatat otomatis sebagai pelanggaran.',
      },
      {
        id: 'faq-exam-3',
        category: 'exam',
        question: 'Apakah orang tua/wali wajib ikut saat sesi wawancara?',
        answer:
          'Ya, wajib. Wawancara dilaksanakan secara terpadu dalam satu jadwal bersamaan untuk calon santri dan orang tua/wali guna membahas kesiapan santri tinggal di asrama penuh, kesepakatan tata tertib, dan komitmen pembiayaan.',
      },
      {
        id: 'faq-fin-1',
        category: 'finance',
        question: 'Apakah biaya formulir QRIS bisa dikembalikan jika mengundurkan diri?',
        answer:
          'Tidak. Biaya formulir pendaftaran yang dibayarkan melalui QRIS dinamis bersifat non-refundable (tidak dapat ditarik kembali atau dialihkan).',
      },
      {
        id: 'faq-fin-2',
        category: 'finance',
        question: 'Bagaimana rincian biaya dan di mana penyetoran biaya pendidikan dilakukan?',
        answer: `Untuk gelombang aktif saat ini (${fees.waveName}), biaya formulir QRIS sebesar ${formatRupiah(fees.formFee)}, total biaya standar ${formatRupiah(fees.totalOriginal)} (atau ${formatRupiah(fees.totalRegularFinal)} setelah diskon reguler / ${formatRupiah(fees.totalEarlyFinal)} dengan diskon Early Bird), dengan minimal DP ${formatRupiah(fees.minimumDp)}. Portal PANDA hanya memproses pembayaran formulir QRIS; penyetoran DP dan biaya pendidikan dilakukan di luar aplikasi via rekening resmi PTDARRAHMAN atau kantor bendahara setelah LoA ditandatangani.`,
      },
      {
        id: 'faq-fin-3',
        category: 'finance',
        question: 'Apakah tersedia program beasiswa untuk santri baru?',
        answer:
          'Ya. Tersedia Beasiswa Tahfidz (hafalan minimal 10–30 juz mutqin), Beasiswa Prestasi Sains/Robotika/IT Digital, dan Beasiswa Afirmasi Yatim & Dhuafa Berprestasi dengan kuota terbatas per angkatan.',
      },
      {
        id: 'faq-dor-1',
        category: 'dormitory',
        question: 'Apakah santri boleh membawa smartphone atau laptop pribadi ke asrama?',
        answer:
          'Tidak diperbolehkan. Demi menjaga fokus hafalan dan adab asrama, santri dilarang membawa smartphone atau laptop pribadi. Perangkat komputasi dan akses internet terfilter telah disediakan di Lab Komputer Lantai 3.',
      },
      {
        id: 'faq-dor-2',
        category: 'dormitory',
        question: 'Bagaimana komunikasi orang tua dengan santri dan jadwal sambangan?',
        answer:
          'Komunikasi telepon dijadwalkan setiap akhir pekan (Sabtu/Ahad) melalui telepon asrama bersama musyrif. Kunjungan orang tua (sambangan) dijadwalkan berkala pada pekan ke-2 dan pekan ke-4 setiap bulan.',
      },
      {
        id: 'faq-daily-1',
        category: 'daily',
        question: 'Apakah ada layanan antar-jemput harian dan bagaimana jadwal kegiatan santri?',
        answer:
          'Pesantren menerapkan sistem asrama penuh (full boarding), sehingga tidak ada antar-jemput harian (penjemputan hanya tersedia di titik koordinasi Stasiun Bekasi/LRT saat kedatangan santri baru atau kepulangan libur). Aktivitas harian berjalan pukul 03.30–21.30 WIB mencakup Tahajud, Halaqah Tahfidz, Dirosah, Bahasa Arab/Inggris, Lab IT, olahraga, Muhadhoroh, dan Muthola’ah.',
      },
      {
        id: 'faq-cur-1',
        category: 'curriculum',
        question: 'Bagaimana pembagian porsi belajar Tahfidz 30 Juz dan Teknologi Digital?',
        answer:
          'Waktu pagi dan sore difokuskan untuk halaqah ziyadah dan muroja’ah Al-Qur’an bersama Muhaffidz mukim. Siang hari santri mendalami algoritma, pemrograman web (React/Next.js), basis data SQL, dan perakitan IoT di Lab Komputer.',
      },
    ],
    [fees]
  )

  const categories = [
    { id: 'all', label: 'Semua Topik', icon: HelpCircle },
    { id: 'admission', label: 'Registrasi & Berkas', icon: ClipboardList },
    { id: 'exam', label: 'CBT, Tahfidz & Wawancara', icon: ShieldCheck },
    { id: 'finance', label: 'Biaya, QRIS & Beasiswa', icon: CreditCard },
    { id: 'dormitory', label: 'Asrama & Gadget', icon: Home },
    { id: 'daily', label: 'Jadwal Harian & Transport', icon: Clock },
    { id: 'curriculum', label: 'Kurikulum Tahfidz & IT', icon: Laptop },
  ]

  const filteredFaqs = useMemo(() => {
    return faqsData.filter((faq) => {
      const matchCat = selectedCategory === 'all' || faq.category === selectedCategory
      const q = searchQuery.trim().toLowerCase()
      const matchQuery =
        q === '' ||
        faq.question.toLowerCase().includes(q) ||
        faq.answer.toLowerCase().includes(q)
      return matchCat && matchQuery
    })
  }, [faqsData, searchQuery, selectedCategory])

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

  return (
    <div className="pt-20 md:pt-24 pb-20">
      {/* ── Page Header ── */}
      <section className="relative overflow-hidden px-4 py-10 sm:py-12 bg-gradient-to-b from-purple-50/50 via-white to-background border-b border-slate-100">
        <div className="container mx-auto max-w-5xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3.5 py-1 text-xs font-bold text-purple-900 border border-purple-200">
            <HelpCircle className="h-3.5 w-3.5 text-purple-700" />
            <span>PANDA · Pusat Bantuan &amp; Verifikasi Dokumen</span>
          </span>

          <h1 className="mt-3 font-heading text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
            Pertanyaan yang Sering Diajukan (FAQ)
          </h1>

          <p className="mt-3 max-w-2xl mx-auto text-sm sm:text-base text-slate-600 leading-relaxed">
            Jawaban teknis seputar pendaftaran PANDA, aturan QRIS &amp; kuota, ujian CBT &amp; Tahfidz, wawancara orang tua, hingga cek keaslian Kuitansi dan LoA.
          </p>

          {/* Search Bar */}
          <div className="mt-7 max-w-xl mx-auto relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari pertanyaan... (misal: kuota, QRIS, CBT, rapor, laptop)"
              className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white py-3 pl-12 pr-16 text-sm font-medium text-slate-900 shadow-sm focus:border-emerald-primary focus:outline-none focus:ring-2 focus:ring-emerald-primary/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-slate-600"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="container mx-auto max-w-4xl px-4 py-10 space-y-10">
        {/* Category Filters */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {categories.map((cat) => {
            const Icon = cat.icon
            const isSelected = selectedCategory === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                  'min-h-[40px] flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-all',
                  isSelected
                    ? 'bg-emerald-primary text-white shadow-2xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:border-emerald-300'
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{cat.label}</span>
              </button>
            )
          })}
        </div>

        {/* FAQs Accordion List */}
        <div className="space-y-3.5">
          {filteredFaqs.length > 0 ? (
            filteredFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id
              return (
                <div
                  key={faq.id}
                  className={cn(
                    'rounded-2xl border transition-all duration-200 overflow-hidden bg-white shadow-2xs',
                    isOpen ? 'border-emerald-300 ring-2 ring-emerald-500/10' : 'border-slate-200/90 hover:border-slate-300'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqId((prev) => (prev === faq.id ? null : faq.id))}
                    className="min-h-[56px] flex w-full items-center justify-between p-4 sm:p-5 text-left transition-colors hover:bg-slate-50/50"
                    aria-expanded={isOpen}
                  >
                    <span className="font-heading text-sm sm:text-base font-bold text-slate-900 pr-4">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-5 w-5 shrink-0 text-slate-400 transition-transform duration-300',
                        isOpen && 'rotate-180 text-emerald-primary'
                      )}
                    />
                  </button>

                  {isOpen && (
                    <div className="px-4 sm:px-5 pb-5 pt-2 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100 bg-slate-50/30">
                      {faq.answer}
                    </div>
                  )}
                </div>
              )
            })
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-10 text-center">
              <HelpCircle className="h-10 w-10 text-slate-400 mx-auto mb-2" />
              <div className="font-bold text-slate-800">Pertanyaan Tidak Ditemukan</div>
              <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                Coba ubah kata kunci pencarian atau hubungi tim panitia admisi PANDA melalui WhatsApp.
              </p>
            </div>
          )}
        </div>

        {/* ── Verification Center (#verifikasi) ── */}
        <section id="verifikasi" className="rounded-3xl border border-emerald-200 bg-white p-5 sm:p-8 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-md">
              <div className="flex items-center gap-2 text-emerald-800 mb-1.5">
                <QrCode className="h-5 w-5" />
                <span className="text-xs font-bold uppercase tracking-wider">Verifikasi Dokumen Publik</span>
              </div>
              <h2 className="font-heading text-xl font-extrabold text-slate-900">
                Cek Keaslian LoA &amp; Kuitansi PANDA
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Masukkan Nomor Registrasi LoA (`REG-...`) atau ID Kuitansi pembayaran formulir untuk memvalidasi keabsahan dokumen resmi PTDARRAHMAN.
              </p>
            </div>

            <form onSubmit={handleVerifySubmit} className="w-full md:max-w-sm space-y-3">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setVerifyType('loa')}
                  className={cn(
                    'min-h-[38px] rounded-lg text-xs font-bold transition-all',
                    verifyType === 'loa' ? 'bg-white text-emerald-primary shadow-2xs' : 'text-slate-600'
                  )}
                >
                  Nomor LoA
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyType('receipt')}
                  className={cn(
                    'min-h-[38px] rounded-lg text-xs font-bold transition-all',
                    verifyType === 'receipt' ? 'bg-white text-emerald-primary shadow-2xs' : 'text-slate-600'
                  )}
                >
                  ID Kuitansi
                </button>
              </div>
              <input
                type="text"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                placeholder={verifyType === 'loa' ? 'Contoh: REG-20260601-0001' : 'Masukkan ID kuitansi'}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 focus:border-emerald-primary focus:outline-none focus:ring-2 focus:ring-emerald-primary/20"
              />
              <Button
                type="submit"
                disabled={!verifyCode.trim()}
                className="min-h-[44px] w-full rounded-xl bg-emerald-primary text-white text-xs sm:text-sm font-bold hover:bg-emerald-dark"
              >
                <FileCheck2 className="h-4 w-4 mr-2" />
                Cek Keaslian Dokumen
              </Button>
            </form>
          </div>
        </section>

        {/* ── Contact Helpdesk Box ── */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="text-center sm:text-left">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-primary">
                Butuh Bantuan Teknis?
              </span>
              <h3 className="font-heading text-xl font-extrabold text-slate-900 mt-1">
                Hubungi Panitia PANDA
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md">
                Panitia membantu kendala pendaftaran akun, verifikasi berkas, hingga penjadwalan ulang sesi seleksi.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
              <a
                href="https://wa.me/6281283612352?text=Assalamu'alaikum%20Panitia%20Admisi%20PANDA%20PTDARRAHMAN,%20saya%20ingin%20bertanya%20mengenai%20pendaftaran%20santri%20baru."
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl sm:rounded-full bg-emerald-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-emerald-700 transition-all"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Chat WhatsApp</span>
              </a>

              <a
                href={`mailto:${contactEmail || 'info@ptdarrahman.sch.id'}`}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl sm:rounded-full border border-slate-200 bg-slate-50 px-5 py-2.5 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-100 transition-all"
              >
                <Mail className="h-4 w-4" />
                <span>Email Panitia</span>
              </a>
            </div>
          </div>
        </div>

        {/* ── CTA Banner ── */}
        <div className="rounded-3xl bg-gradient-to-r from-emerald-primary to-emerald-dark p-6 sm:p-8 text-white text-center shadow-xl">
          <h3 className="font-heading text-xl sm:text-2xl font-extrabold">
            Siap Melanjutkan ke Portal PANDA?
          </h3>
          <p className="mt-2 text-xs sm:text-sm text-emerald-100 max-w-lg mx-auto">
            Buat akun pendaftaran baru atau masuk ke portal santri untuk melanjutkan tahapan seleksi.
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
