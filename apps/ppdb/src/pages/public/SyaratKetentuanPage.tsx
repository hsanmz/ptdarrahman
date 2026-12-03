import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui'
import {
  FileCheck,
  ShieldAlert,
  HeartPulse,
  UserCheck,
  FileText,
  CheckCircle2,
  Lock,
  UserPlus,
  Scale,
  Info,
  AlertTriangle,
} from 'lucide-react'
import { ADMISSION_DOCUMENTS } from '@/data/admissionData'

export default function SyaratKetentuanPage() {
  const navigate = useNavigate()

  const generalRequirements = [
    {
      title: 'Calon Santri Mukim Lulusan SMP / MTs / Sederajat',
      desc: "Telah lulus atau duduk di kelas 9 SMP/MTs/sederajat dan siap mengikuti pendidikan terpadu Tahfidz Al-Qur'an dan Teknologi Digital di Pesantren Tahfidz Qur'an dan Digital Ar-Rahman.",
    },
    {
      title: 'Komitmen Tinggal di Asrama Penuh (Full Boarding)',
      desc: 'Bersedia mukim 24 jam di asrama pesantren serta mematuhi seluruh tata tertib ibadah, kedisiplinan harian, dan aturan perizinan pulang.',
    },
    {
      title: "Kesiapan Menghafal Al-Qur'an & Praktik Teknologi Digital",
      desc: "Memiliki kesungguhan pribadi untuk mengikuti halaqah tahfidz harian dan pembelajaran pemrograman web, basis data, serta IoT di lab komputer.",
    },
    {
      title: 'Mengisi 10 Pertanyaan Kuesioner Kesehatan Secara Jujur',
      desc: 'Wajib mengisi kondisi medis dan kontak darurat dengan benar pada saat pendaftaran akun agar tim asrama dapat memberi penanganan yang tepat.',
    },
    {
      title: 'Tanpa Smartphone & Laptop Pribadi di Asrama',
      desc: 'Menyetujui ketentuan larangan membawa smartphone atau laptop pribadi ke asrama. Seluruh kebutuhan belajar digital disediakan di Lab Komputer Pesantren.',
    },
    {
      title: 'Kehadiran Orang Tua/Wali pada Sesi Wawancara Terpadu',
      desc: 'Orang tua atau wali wajib hadir bersama calon santri pada jadwal wawancara terpadu sebagai syarat kelulusan dan penerbitan LoA.',
    },
  ]

  const healthQuestionsTen = [
    '1. Riwayat penyakit kronis (asma, diabetes, kelainan jantung, epilepsi, TBC, dll.)',
    '2. Diagnosis kondisi kesehatan khusus oleh dokter/tenaga medis',
    '3. Riwayat alergi makanan, obat-obatan tertentu, debu, atau cuaca',
    '4. Pengobatan rutin atau obat yang wajib dikonsumsi berkala',
    '5. Keterbatasan fisik yang memerlukan penyesuaian aktivitas harian/olahraga',
    '6. Riwayat rawat inap di rumah sakit dalam kurun 2 tahun terakhir',
    '7. Kebutuhan khusus dalam proses belajar atau pendampingan konseling',
    '8. Nama lengkap kontak darurat keluarga yang dapat dihubungi segera',
    '9. Hubungan kontak darurat dengan calon santri (Ayah/Ibu/Wali/Kerabat)',
    '10. Nomor telepon kontak darurat aktif 24 jam',
  ]

  const policies = [
    {
      icon: Scale,
      title: 'Kebijakan Dana Formulir (Non-Refundable)',
      desc: 'Biaya formulir pendaftaran yang telah dibayarkan melalui kanal QRIS resmi bersifat non-refundable (tidak dapat ditarik kembali atau dialihkan ke peserta lain) apabila calon santri mengundurkan diri atau gagal seleksi.',
    },
    {
      icon: Lock,
      title: 'Penguncian Kuota Atomik saat Pembayaran QRIS Sukses',
      desc: 'Membuat akun di portal PANDA belum mengurangi kuota gelombang atau slot diskon Early Bird. Kuota baru terkunci secara atomik saat webhook pembayaran formulir QRIS terkonfirmasi berhasil.',
    },
    {
      icon: Lock,
      title: 'Penguncian Permanen Pasca-LoA (is_locked = true)',
      desc: 'Setelah calon santri dinyatakan lulus dan menandatangani Letter of Acceptance (LoA) secara digital bersama orang tua, seluruh data biodata dan kuesioner kesehatan dikunci permanen untuk penerbitan Nomor Registrasi Resmi.',
    },
    {
      icon: ShieldAlert,
      title: 'Keabsahan Berkas & Pembayaran Biaya Pendidikan di Luar Aplikasi',
      desc: 'Pemalsuan dokumen membatalkan status kelulusan secara sepihak. Selain itu, seluruh penyetoran DP dan pelunasan biaya pendidikan dilakukan di luar portal melalui Rekening Resmi PTDARRAHMAN atau Bendahara Pesantren.',
    },
  ]

  return (
    <div className="pt-20 md:pt-24 pb-20">
      {/* ── Page Header ── */}
      <section className="relative overflow-hidden px-4 py-10 sm:py-12 bg-gradient-to-b from-blue-50/50 via-white to-background border-b border-slate-100">
        <div className="container mx-auto max-w-5xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3.5 py-1 text-xs font-bold text-blue-900 border border-blue-200">
            <FileCheck className="h-3.5 w-3.5 text-blue-700" />
            <span>PANDA · Syarat, Berkas &amp; Ketentuan</span>
          </span>

          <h1 className="mt-3 font-heading text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
            Syarat &amp; Ketentuan PANDA
          </h1>

          <p className="mt-3 max-w-2xl mx-auto text-sm sm:text-base text-slate-600 leading-relaxed">
            Spesifikasi teknis 6 dokumen wajib, cakupan 10 pertanyaan kuesioner kesehatan mandiri, serta aturan resmi pendaftaran santri baru Pesantren Tahfidz Qur&apos;an dan Digital Ar-Rahman.
          </p>
        </div>
      </section>

      <div className="container mx-auto max-w-5xl px-4 py-10 sm:py-12 space-y-14">
        {/* ── 1. Persyaratan Umum ── */}
        <section>
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 shrink-0">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900">
                1. Persyaratan Umum Calon Santri
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Kriteria kesiapan akademik, karakter, dan komitmen berasrama penuh.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {generalRequirements.map((req, i) => (
              <div
                key={i}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs hover:border-emerald-200 transition-all"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-slate-900">{req.title}</h3>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">{req.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── 2. 6 Dokumen Persyaratan Wajib (Mobile Cards + Desktop Table) ── */}
        <section>
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-100 text-blue-800 shrink-0">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900">
                2. 6 Dokumen Persyaratan Wajib
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Diunggah di menu Upload Dokumen setelah pembayaran formulir QRIS terkonfirmasi.
              </p>
            </div>
          </div>

          {/* Mobile Proper View: Structured Cards */}
          <div className="space-y-3 md:hidden">
            {ADMISSION_DOCUMENTS.map((doc, idx) => (
              <div key={doc.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-heading text-sm font-bold text-slate-900">
                    {idx + 1}. {doc.name}
                  </div>
                  <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-mono font-semibold text-slate-700">
                    {doc.acceptedFormats} · {doc.maxSize}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{doc.requirements}</p>
                <div className="rounded-xl bg-amber-50 border border-amber-100 p-2.5 text-[11px] text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Hindari penolakan:</strong> {doc.commonMistake}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Proper View: 4-Column Spec Table */}
          <div className="hidden md:block overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <th className="py-3.5 px-6">No</th>
                  <th className="py-3.5 px-6">Dokumen</th>
                  <th className="py-3.5 px-6">Ketentuan &amp; Penyebab Umum Ditolak</th>
                  <th className="py-3.5 px-6">Format &amp; Batas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ADMISSION_DOCUMENTS.map((doc, idx) => (
                  <tr key={doc.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-4 px-6 font-semibold text-slate-400 text-xs align-top">
                      {idx + 1}
                    </td>
                    <td className="py-4 px-6 align-top">
                      <div className="font-bold text-slate-900">{doc.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{doc.purpose}</div>
                    </td>
                    <td className="py-4 px-6 text-xs text-slate-600 align-top space-y-1.5">
                      <p>{doc.requirements}</p>
                      <p className="text-amber-800">
                        <strong>Hindari penolakan:</strong> {doc.commonMistake}
                      </p>
                    </td>
                    <td className="py-4 px-6 align-top whitespace-nowrap">
                      <span className="inline-block rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono font-semibold text-slate-700">
                        {doc.acceptedFormats} ({doc.maxSize})
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── 3. Kuesioner Kesehatan Mandiri (10 Pertanyaan Baku) ── */}
        <section className="rounded-3xl border border-emerald-100 bg-emerald-50/40 p-5 sm:p-8">
          <div className="flex items-start gap-3.5 sm:gap-4 mb-5">
            <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
              <HeartPulse className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div>
              <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900">
                3. Kuesioner Kesehatan Mandiri (10 Pertanyaan Baku)
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Diisi langsung oleh orang tua/wali pada bagian ke-5 formulir pendaftaran awal sebagai pengganti pemeriksaan fisik awal. Jawaban &ldquo;Ya&rdquo; membuka kolom keterangan detail.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200/60 bg-white p-5 shadow-2xs">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-800 mb-3">
              Daftar 10 Poin Kuesioner Kesehatan:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {healthQuestionsTen.map((q, i) => (
                <div key={i} className="flex items-start gap-2 text-xs sm:text-sm text-slate-700">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{q}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 text-[11.5px] text-slate-500 flex items-start sm:items-center gap-1.5">
              <Info className="h-4 w-4 text-slate-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                Data kesehatan bersifat rahasia (hanya dapat dibuka oleh panitia berwenang dengan catatan audit) dan masih dapat diperbarui melalui menu Profil selama LoA belum ditandatangani.
              </span>
            </div>
          </div>
        </section>

        {/* ── 4. Aturan Bisnis & Kebijakan PANDA ── */}
        <section>
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 shrink-0">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-heading text-xl sm:text-2xl font-extrabold text-slate-900">
                4. Aturan &amp; Kebijakan Resmi PANDA
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Ketentuan sistem yang berlaku bagi seluruh calon santri dan orang tua/wali.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {policies.map((pol, i) => {
              const Icon = pol.icon
              return (
                <div
                  key={i}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex items-start gap-4"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-slate-900">{pol.title}</h3>
                    <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">{pol.desc}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* ── CTA Banner ── */}
        <div className="rounded-3xl bg-gradient-to-r from-emerald-primary to-emerald-dark p-6 sm:p-10 text-white text-center shadow-xl">
          <h3 className="font-heading text-xl sm:text-3xl font-extrabold">
            Sudah Memenuhi Persyaratan &amp; Menyiapkan 6 Dokumen?
          </h3>
          <p className="mt-2 text-xs sm:text-base text-emerald-100 max-w-xl mx-auto">
            Mulai pengisian formulir pendaftaran 6 bagian di portal PANDA sekarang.
          </p>

          <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <Button
              onClick={() => navigate('/register')}
              className="min-h-[46px] rounded-xl sm:rounded-full bg-gold-accent px-8 py-3 text-sm font-bold text-emerald-950 shadow-md hover:bg-gold-light justify-center"
            >
              <UserPlus className="h-4 w-4 mr-2" />
              Mulai Pendaftaran Akun
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate('/alur-jadwal')}
              className="min-h-[46px] rounded-xl sm:rounded-full border-white/30 bg-white/10 px-7 py-3 text-sm font-bold text-white hover:bg-white/20 justify-center"
            >
              <span>Lihat Alur &amp; Jadwal Seleksi</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
