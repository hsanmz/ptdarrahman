/**
 * Konten statis fallback landing PPDB halaman `/ppdb` (copy hero 3D + seksi PPDB).
 *
 * Hanya berisi informasi penerimaan santri baru: persyaratan pendaftaran,
 * alur pendaftaran, FAQ PPDB, dan kontak konsultasi panitia.
 * Data dinamis jadwal gelombang aktif (jika tersedia) diambil dari backend PPDB (`fetchActivePpdbWave`).
 */

import type {
  PpdbCopyContent,
  PpdbRequirementCard,
  PpdbStep,
  PpdbFaqItem,
} from './types'
import { resolvePortalUrl } from '@repo/ui'

export interface PpdbContent {
  requirements: PpdbRequirementCard[]
  steps: PpdbStep[]
  copy: PpdbCopyContent
  faqs: PpdbFaqItem[]
}

/**
 * Mengambil URL absolut portal PPDB (Vite app), mis. 'http://localhost:5174/register'.
 * Mencegah broken link 404 jika tombol pendaftaran diarahkan ke route internal Next.js.
 */
export function getPortalUrl(path = ''): string {
  const base = resolvePortalUrl(process.env.NEXT_PUBLIC_PORTAL_URL)
  const cleanPath = path ? (path.startsWith('/') ? path : `/${path}`) : ''
  return `${base}${cleanPath}`
}

// ── Ikon & warna aksen ───────────────────────────────────────────────────

/** Nama ikon lucide yang dipetakan halaman publik. Di luar daftar ini → Sparkles. */
export const PPDB_ICON_NAMES = [
  'Award',
  'GraduationCap',
  'BookOpen',
  'Laptop',
  'Users',
  'ShieldCheck',
  'Sparkles',
  'Target',
  'Rocket',
  'Globe',
] as const

export type PpdbIconName = (typeof PPDB_ICON_NAMES)[number]

/** Cocokkan nama ikon tanpa peduli huruf besar/kecil. */
export function resolveIconName(value: unknown): PpdbIconName {
  if (typeof value === 'string') {
    const wanted = value.trim().toLowerCase()
    const found = PPDB_ICON_NAMES.find((name) => name.toLowerCase() === wanted)
    if (found) return found
  }
  return 'Sparkles'
}

export const ACCENT_KEYS = ['emerald', 'amber', 'sky', 'violet', 'rose', 'teal'] as const

export type AccentKey = (typeof ACCENT_KEYS)[number]

export function pickAccent(value: unknown): AccentKey {
  if (typeof value === 'string') {
    const wanted = value.trim().toLowerCase()
    const found = ACCENT_KEYS.find((key) => key === wanted)
    if (found) return found
  }
  return 'emerald'
}

// ── Konten statis ────────────────────────────────────────────────────────

export const STATIC_PPDB_COPY: PpdbCopyContent = {
  hero_title: `Hafidz 30 Juz\nAhli Teknologi`,
  hero_desc:
    "Penerimaan Peserta Didik Baru (PPDB) Pesantren Tahfidz Qur'an dan Digital Ar-Rahman: pendidikan pesantren putra terpadu yang memadukan hafalan Al-Qur'an mutqin 30 juz bersanad dengan keahlian rekayasa teknologi digital modern.",
  hero_proof: '30 Juz Bersanad | IT & Coding | Asrama Putra',
  hero_cta_label: 'Pelajari Info PPDB',
  hero_cta_href: '#info-section',
  hero_register_label: 'Daftar PPDB Online',
  hero_register_href: '/register',
  requirements_title: 'Persyaratan Pendaftaran Santri Baru',
  requirements_desc:
    'Pastikan calon santri memenuhi ketentuan umum dan menyiapkan dokumen wajib berikut sebelum melakukan pendaftaran online.',
  alur_kicker: 'Langkah Terpadu',
  alur_title: 'Alur Pendaftaran PPDB Resmi',
  cta_title: 'Konsultasi Pendaftaran Santri Baru?',
  cta_desc:
    'Tim panitia PPDB siap melayani pertanyaan mengenai alur pendaftaran, persyaratan berkas, biaya pendidikan, dan jadwal seleksi.',
  cta_primary_label: 'Hubungi Panitia (WhatsApp)',
  cta_primary_href: '/contact',
}

const STATIC_REQUIREMENTS: PpdbRequirementCard[] = [
  {
    id: 'static-req-1',
    icon: 'ShieldCheck',
    content: {
      order: 1,
      accent: 'emerald',
      kicker: 'Kriteria Pendaftar',
      title: 'Persyaratan Umum Calon Santri',
      desc: 'Ketentuan dasar bagi calon santri putra yang akan mengikuti proses seleksi penerimaan santri baru.',
      items: [
        'Lulusan SMP / MTs / sederajat',
        'Berkomitmen mukim penuh di asrama pesantren',
        'Memiliki motivasi kuat menghafal Al-Qur\'an & belajar teknologi digital',
        'Sehat jasmani dan rohani (mengisi 10 kuesioner kesehatan mandiri)',
        'Menyetujui aturan asrama tanpa membawa smartphone/laptop pribadi',
      ],
    },
  },
  {
    id: 'static-req-2',
    icon: 'GraduationCap',
    content: {
      order: 2,
      accent: 'amber',
      kicker: 'Berkas Unggahan',
      title: '6 Dokumen Persyaratan Wajib',
      desc: 'Dokumen yang diunggah secara mandiri melalui portal pendaftaran setelah pelunasan biaya formulir.',
      items: [
        'Nomor Induk Siswa Nasional (NISN) resmi',
        'Kartu Keluarga (KK) terbaru yang terbaca jelas',
        'Akta Kelahiran calon santri',
        'Pas Foto resmi berwarna terbaru',
        'KTP Orang Tua / Wali santri',
        'Scan Rapor 4 semester terakhir',
      ],
    },
  },
]

const STATIC_STEPS: PpdbStep[] = [
  {
    id: 'static-step-1',
    content: {
      order: 1,
      title: 'Pendaftaran',
      desc: 'Pengisian biodata santri & data orang tua/wali lengkap, 10 kuesioner kesehatan mandiri, dan pembayaran biaya formulir via QRIS resmi.',
    },
  },
  {
    id: 'static-step-2',
    content: {
      order: 2,
      title: 'Verifikasi Berkas',
      desc: 'Pemeriksaan 6 berkas persyaratan wajib (NISN, KK, Akta Kelahiran, Pas Foto, KTP Wali, dan 4 rapor semester terakhir) oleh panitia.',
    },
  },
  {
    id: 'static-step-3',
    content: {
      order: 3,
      title: 'Seleksi Penerimaan Santri Baru',
      desc: 'Pelaksanaan ujian seleksi terpadu CBT (Akademik & Psikologi), tes hafalan Al-Qur’an (Tahfidz & Tahsin), dan wawancara santri & wali.',
    },
  },
  {
    id: 'static-step-4',
    content: {
      order: 4,
      title: 'Pengumuman',
      desc: 'Penerbitan hasil kelulusan resmi, pengunduhan Letter of Acceptance (LoA) digital resmi ber-QR verifikasi HMAC.',
    },
  },
  {
    id: 'static-step-5',
    content: {
      order: 5,
      title: 'Daftar Ulang',
      desc: 'Penandatanganan digital LoA resmi bersama orang tua/wali, penyetoran biaya pendidikan masuk resmi, dan terbit Nomor Registrasi santri baru.',
    },
  },
]

export const STATIC_PPDB_FAQS: PpdbFaqItem[] = [
  {
    id: 'faq-1',
    question: 'Apa saja materi ujian seleksi masuk santri baru?',
    answer:
      'Seleksi terpadu terdiri dari 3 tahapan utama: (1) CBT Akademik (Penalaran Matematika & Literasi), (2) CBT Psikologi (Karakter & Potensi Belajar), serta (3) Uji Tahfidz Al-Qur’an (Tahsin, kelancaran tajwid, dan daya tangkap hafalan baru).',
    category: 'Seleksi',
  },
  {
    id: 'faq-2',
    question: 'Apakah santri diperbolehkan membawa gadget / smartphone pribadi?',
    answer:
      'Santri tidak diperkenankan membawa smartphone pribadi demi menjaga kekhusyukan ibadah, hafalan Al-Qur’an, dan interaksi sosial asrama. Seluruh pembelajaran teknologi, coding, dan riset digital difasilitasi penuh di Ruang Programming Lab dengan pengawasan asatidz.',
    category: 'Kehidupan Santri',
  },
  {
    id: 'faq-3',
    question: 'Bagaimana jika calon santri belum memiliki banyak hafalan Al-Qur’an?',
    answer:
      'Santri dengan hafalan awal sedikit tetap dapat mendaftar. Penilaian utama tahap tahfidz adalah kelancaran membaca Al-Qur’an sesuai kaidah tajwid (tahsin) serta tekad belajar. Terdapat program matrikulasi dan bimbingan halaqah intensif untuk mengejar target hafalan.',
    category: 'Tahfidz',
  },
  {
    id: 'faq-4',
    question: 'Bagaimana mekanisme ujian seleksi (Online atau Offline)?',
    answer:
      'Pesantren menyediakan opsi ujian CBT & wawancara secara daring (Zoom) untuk calon santri luar daerah/pulau, serta luring langsung di Lab CBT Pesantren Tahfidz Qur’an dan Digital Ar-Rahman.',
    category: 'Seleksi',
  },
  {
    id: 'faq-5',
    question: 'Kapan batas penutupan pendaftaran tiap batch ujian seleksi?',
    answer:
      'Jadwal seleksi dibagi per batch/kloter. Batas akhir pendaftaran kloter (cutoff) ditutup otomatis oleh sistem 24 jam (H-1) sebelum pelaksanaan ujian kloter tersebut dimulai, disertai automated reminder WhatsApp.',
    category: 'Pendaftaran',
  },
  {
    id: 'faq-6',
    question: 'Bagaimana ketentuan pembayaran biaya pendidikan?',
    answer:
      'Di dalam portal PPDB, pendaftar hanya menyelesaikan biaya formulir pendaftaran via QRIS. Biaya pendidikan resmi (uang pangkal, SPP, dll.) disetorkan di luar sistem via transfer ke rekening resmi PTDARRAHMAN setelah calon santri dinyatakan lulus dan menandatangani LoA.',
    category: 'Biaya',
  },
]

export const STATIC_PPDB_CONTENT: PpdbContent = {
  requirements: STATIC_REQUIREMENTS,
  steps: STATIC_STEPS,
  copy: STATIC_PPDB_COPY,
  faqs: STATIC_PPDB_FAQS,
}
