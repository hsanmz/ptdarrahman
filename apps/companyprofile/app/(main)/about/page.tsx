import type { Metadata } from 'next'
import AboutClient from './AboutClient'
import { getAboutContentRows, getLeadership } from '@/app/lib/api'
import { fallbackAboutContent } from '@/app/data/aboutContent'
import { fallbackLeadershipBoards } from '@/app/data/leadership'
import type { AboutContent, LeadershipBoard } from '@/app/lib/types'

export const metadata: Metadata = {
  title: 'Tentang Kami',
  description:
    'Temukan kisah, visi, dan misi Pesantren Tahfidz Qur\'an dan Digital Ar-Rahman. Berdiri sejak 2021, kami membentuk generasi pemimpin yang unggul dalam nilai-nilai Al-Quran dan inovasi digital.',
  openGraph: {
    title: 'Tentang Kami | PTDARRAHMAN',
    description:
      'Temukan kisah, visi, dan misi Pesantren Tahfidz Qur\'an dan Digital Ar-Rahman.',
    images: [
      {
        url: 'https://res.cloudinary.com/dunynusuh/image/upload/v1755771459/Logo-Ar-Rahman_fm4mgg.png',
        width: 1280,
        height: 490,
        alt: 'Logo Ar-Rahman',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Tentang Kami | PTDARRAHMAN',
    description:
      'Temukan kisah, visi, dan misi Pesantren Tahfidz Qur\'an dan Digital Ar-Rahman.',
    images: ['https://res.cloudinary.com/dunynusuh/image/upload/v1755771459/Logo-Ar-Rahman_fm4mgg.png'],
  },
}

export default async function AboutPage() {
  // Struktur organisasi: CMS tab "Struktur Organisasi"; fallback ke data resmi
  // statis saat CMS kosong/gagal agar halaman tidak pernah tampil tanpa pengurus.
  let leadership: LeadershipBoard[] | null = null
  try { leadership = await getLeadership() } catch { leadership = null }
  let aboutContent: AboutContent[] | null = null
  try { aboutContent = await getAboutContentRows() } catch { aboutContent = null }
  return <AboutClient leadership={leadership ?? fallbackLeadershipBoards} aboutContent={aboutContent ?? fallbackAboutContent} />
}
