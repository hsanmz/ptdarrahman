import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiFetch } from '@/api/client'
import { Button } from '@/components/ui'
import {
  CalendarCheck,
  Clock,
  UserPlus,
  QrCode,
  FileUp,
  Laptop,
  Users,
  Award,
  MessageSquare,
  CheckCircle2,
  BellRing,
  LogIn,
  ShieldAlert,
  BookOpen,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ADMISSION_STAGES } from '@/data/admissionData'

interface ActiveWaveInfo {
  active: boolean
  registration_open?: boolean
  name?: string
  period_name?: string
  academic_year?: string
  quota?: number
  paid_count?: number
  registration_start_date?: string | null
  registration_end_date?: string | null
}

const STAGE_ICONS = [
  UserPlus,
  QrCode,
  FileUp,
  Clock,
  Laptop,
  Users,
  Award,
  MessageSquare,
]

export default function AlurJadwalPage() {
  const navigate = useNavigate()
  const [wave, setWave] = useState<ActiveWaveInfo | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiFetch<ActiveWaveInfo>('/ppdb/waves/active-public')
      .then((data) => setWave(data))
      .catch(() => setWave({ active: false }))
      .finally(() => setLoading(false))
  }, [])

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'Sesuai pengumuman panitia'
    const d = new Date(dateStr)
    if (Number.isNaN(d.getTime())) return 'Sesuai pengumuman panitia'
    return d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  }

  const selectionDetails = [
    {
      icon: Laptop,
      title: '1. CBT Akademik & CBT Psikologi',
      subtitle: 'Online (Zoom) atau Offline (Lab CBT Pesantren)',
      specs: [
        'Autentikasi ganda: peserta login memakai password akun PANDA ditambah PIN sesi ujian yang diberikan panitia.',
        'Jawaban pilihan ganda (A–E) tersimpan otomatis (autosave) di setiap klik pilihan.',
        'Timer berjalan di sisi server; sistem melakukan auto-submit otomatis ketika durasi ujian berakhir.',
        'Pengawasan live: perpindahan tab/jendela browser lebih dari 5 detik dicatat sistem sebagai pelanggaran dan peserta dapat dikunci sementara (unfreeze oleh pengawas).',
      ],
    },
    {
      icon: BookOpen,
      title: '2. Uji Tahfidz Al-Qur’an',
      subtitle: 'Penjadwalan Massal per Batch (Online / Tatap Muka)',
      specs: [
        'Dinilai langsung oleh penguji tahfidz berdasarkan rubrik resmi berbobot.',
        'Aspek evaluasi meliputi makharijul huruf, ketepatan tajwid, fashahah, kelancaran tilawah, dan hafalan yang sudah dimiliki.',
        'Calon santri yang belum memiliki banyak hafalan tetap dinilai dari ketepatan bacaan dan daya tangkap setoran.',
      ],
    },
    {
      icon: Users,
      title: '3. Wawancara Terpadu (Santri & Orang Tua/Wali)',
      subtitle: 'Wajib Hadir Bersamaan dalam Satu Jadwal Sesi',
      specs: [
        'Sesi wawancara menyatukan calon santri dan orang tua/wali dalam satu jadwal terpadu.',
        'Untuk calon santri: evaluasi kesiapan kemandirian hidup berasrama penuh, motivasi belajar, dan adab.',
        'Untuk orang tua/wali: konfirmasi komitmen pendampingan pendidikan, kepatuhan terhadap larangan smartphone pribadi, serta kesepakatan rincian biaya pendidikan.',
      ],
    },
  ]

  const batchRules = [
    {
      title: 'Penjadwalan Batch / Kloter Otomatis',
      desc: 'Peserta yang berkasnya telah disetujui otomatis dijadwalkan masuk ke batch CBT, Tahfidz, dan Wawancara yang aktif tanpa perlu memilih jadwal manual.',
    },
    {
      title: 'Cutoff Pendaftaran Batch H-1 (24 Jam)',
      desc: 'Pendaftaran dan kelengkapan verifikasi untuk mengikuti suatu batch ditutup 24 jam sebelum jadwal ujian batch dimulai. Pendaftar setelah cutoff masuk ke batch berikutnya.',
    },
    {
      title: 'Pengingat WhatsApp Otomatis (H-2, H-1, 1 Jam)',
      desc: 'Sistem PANDA mengirim notifikasi jadwal baru, pengingat H-2, H-1, dan 1 jam sebelum ujian dimulai ke nomor WhatsApp aktif pendaftar/orang tua.',
    },
  ]

  return (
    <div className="pt-20 md:pt-24 pb-20">
      {/* ── Page Header ── */}
      <section className="relative overflow-hidden px-4 py-10 sm:py-12 bg-gradient-to-b from-teal-50/50 via-white to-background border-b border-slate-100">
        <div className="container mx-auto max-w-5xl text-center">
          <div className="flex flex-wrap items-center justify-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-3.5 py-1 text-xs font-bold text-teal-900 border border-teal-200">
              <CalendarCheck className="h-3.5 w-3.5 text-teal-700" />
              <span>PANDA · Alur &amp; Jadwal Seleksi</span>
            </span>
          </div>

          <h1 className="mt-3 font-heading text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
            Alur Pendaftaran &amp; Mekanisme Seleksi
          </h1>

          <p className="mt-3 max-w-2xl mx-auto text-sm sm:text-base text-slate-600 leading-relaxed">
            Panduan lengkap 8 tahap admisi PANDA di Pesantren Tahfidz Qur&apos;an dan Digital Ar-Rahman: mulai dari pembuatan akun, penguncian kuota via QRIS, mekanisme CBT &amp; Tahfidz, hingga tanda tangan LoA.
          </p>

          {/* Active Wave Schedule Banner */}
          <div className="mt-8 max-w-2xl mx-auto rounded-3xl border border-teal-200 bg-white p-5 shadow-sm text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 border-b border-slate-100 pb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
                Jadwal Gelombang Berjalan
              </span>
              <span className="rounded-full bg-teal-50 text-teal-700 border border-teal-200 px-2.5 py-0.5 text-xs font-bold">
                {wave?.academic_year || 'TA 2026/2027'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {loading ? (
                <div className="sm:col-span-3 py-2 text-xs font-medium text-slate-400 animate-pulse">
                  Memuat jadwal gelombang aktif...
                </div>
              ) : (
                <>
                  <div>
                    <div className="text-xs text-slate-500 font-medium">Gelombang Aktif</div>
                    <div className="text-sm sm:text-base font-extrabold text-slate-900 mt-0.5">
                      {wave?.name || 'Menunggu Aktivasi'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 font-medium">Periode Pendaftaran</div>
                    <div className="text-xs sm:text-sm font-bold text-emerald-primary mt-0.5">
                      {formatDate(wave?.registration_start_date)} — {formatDate(wave?.registration_end_date)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 font-medium">Kuota Terisi</div>
                    <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                      {typeof wave?.quota === 'number' && wave.quota > 0
                        ? `${wave.paid_count ?? 0} / ${wave.quota} santri`
                        : 'Sesuai gelombang aktif'}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto max-w-5xl px-4 py-10 sm:py-12 space-y-14">
        {/* ── 8 Tahap Prosedur Rinci Admisi PANDA ── */}
        <section>
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-primary">
              Prosedur Resmi End-to-End
            </span>
            <h2 className="mt-1 font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
              8 Tahap Pendaftaran PANDA
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-slate-500">
              Setiap perubahan status dikonfirmasi langsung di portal pendaftar dan notifikasi WhatsApp resmi.
            </p>
          </div>

          {/* Mobile Timeline View (Proper left-rail vertical timeline) */}
          <div className="md:hidden relative pl-8 space-y-5 before:content-[''] before:absolute before:left-3.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-emerald-200">
            {ADMISSION_STAGES.map((st, idx) => {
              const Icon = STAGE_ICONS[idx] || CheckCircle2
              return (
                <div key={st.step} className="relative">
                  <div className="absolute -left-8 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-primary text-white shadow-xs">
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                        {st.badge}
                      </span>
                      <span className="text-[10.5px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                        {st.actor}
                      </span>
                    </div>
                    <h3 className="font-heading text-base font-bold text-slate-900">
                      {st.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{st.summary}</p>
                    <ul className="space-y-1.5 pt-1">
                      {st.details.map((d, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-slate-700">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{d}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="rounded-xl bg-emerald-50/80 border border-emerald-100 px-3 py-2 text-[11px] text-emerald-900">
                      <strong>Output:</strong> {st.output}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop Timeline View (Alternating 2-column timeline) */}
          <div className="hidden md:block relative">
            <div className="absolute left-1/2 top-4 bottom-4 w-0.5 -translate-x-1/2 bg-slate-200" />
            <div className="space-y-10">
              {ADMISSION_STAGES.map((st, idx) => {
                const Icon = STAGE_ICONS[idx] || CheckCircle2
                const isEven = idx % 2 === 1
                return (
                  <div
                    key={st.step}
                    className={cn(
                      'relative flex items-start gap-6',
                      isEven ? 'flex-row-reverse' : ''
                    )}
                  >
                    <div className="w-1/2">
                      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm hover:shadow-md hover:border-emerald-200 transition-all">
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span className="text-xs font-bold text-emerald-primary uppercase tracking-wider">
                            {st.badge}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                            {st.actor}
                          </span>
                        </div>
                        <h3 className="font-heading text-lg font-bold text-slate-900">
                          {st.title}
                        </h3>
                        <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                          {st.summary}
                        </p>
                        <ul className="mt-3 space-y-1.5">
                          {st.details.map((d, i) => (
                            <li key={i} className="flex items-start gap-2 text-xs text-slate-700">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{d}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="mt-3.5 rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2 text-xs text-emerald-900">
                          <strong>Output:</strong> {st.output}
                        </div>
                      </div>
                    </div>

                    <div className="relative z-10 mt-5 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-primary to-emerald-dark text-white shadow-md">
                      <Icon className="h-5 w-5" />
                    </div>

                    <div className="w-1/2" />
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* ── Detail Teknis 3 Komponen Seleksi ── */}
        <section>
          <div className="mb-6">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-primary">
              Teknis Pelaksanaan Ujian &amp; Wawancara
            </span>
            <h2 className="mt-1 font-heading text-2xl sm:text-3xl font-extrabold text-slate-900">
              Ketentuan Seleksi CBT, Tahfidz &amp; Wawancara
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Seluruh calon santri mengikuti tiga komponen penilaian yang sama sebelum keputusan kelulusan ditetapkan.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {selectionDetails.map((comp) => {
              const Icon = comp.icon
              return (
                <div
                  key={comp.title}
                  className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 mb-4">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-heading text-base sm:text-lg font-extrabold text-slate-900">
                      {comp.title}
                    </h3>
                    <p className="mt-1 text-xs font-semibold text-emerald-700">{comp.subtitle}</p>
                    <ul className="mt-4 space-y-2.5">
                      {comp.specs.map((sp, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{sp}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* ── Aturan Batching & Cutoff H-1 ── */}
        <section className="rounded-3xl border border-teal-200 bg-teal-50/40 p-5 sm:p-8">
          <div className="flex items-start gap-3.5 sm:gap-4 mb-6">
            <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-100 text-teal-800">
              <Clock className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div>
              <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900">
                Sistem Batching &amp; Cutoff Ujian Seleksi
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Jadwal seleksi peserta dikelompokkan ke dalam kloter/batch agar pengawasan CBT, sesi tahfidz, dan wawancara orang tua berjalan tepat waktu.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {batchRules.map((rule, i) => (
              <div key={i} className="rounded-2xl border border-teal-100 bg-white p-5 shadow-2xs">
                <div className="flex items-start gap-2 mb-2 font-bold text-sm text-slate-900">
                  <CheckCircle2 className="h-4 w-4 text-teal-600 shrink-0 mt-0.5" />
                  <span>{rule.title}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{rule.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 pt-4 border-t border-teal-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-teal-900">
            <div className="flex items-start sm:items-center gap-2">
              <BellRing className="h-4 w-4 text-teal-700 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                Pastikan nomor WhatsApp yang didaftarkan aktif untuk menerima PIN sesi CBT, tautan Zoom/lokasi, dan pengingat jadwal otomatis.
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-semibold text-amber-800 shrink-0">
              <ShieldAlert className="h-4 w-4" />
              <span>Reschedule sesi hanya melalui panitia</span>
            </div>
          </div>
        </section>

        {/* ── CTA Banner ── */}
        <div className="rounded-3xl bg-gradient-to-r from-emerald-primary to-emerald-dark p-6 sm:p-10 text-white text-center shadow-xl">
          <h3 className="font-heading text-xl sm:text-3xl font-extrabold">
            Siap Memulai Pendaftaran di PANDA?
          </h3>
          <p className="mt-2 text-xs sm:text-base text-emerald-100 max-w-xl mx-auto">
            Buat akun calon santri sekarang, selesaikan pembayaran formulir QRIS, dan unggah 6 berkas wajib agar masuk batch seleksi terdekat.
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
