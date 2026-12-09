import type { Metadata } from 'next'
import NewsClient from './_components/NewsClient'
import { getNews } from '@/app/lib/api'
import { fallbackNews } from '@/app/lib/news'
import type { NewsArticle } from '@/app/lib/types'

export const metadata: Metadata = {
  title: 'Berita & Blog',
  description:
    'Ikuti berita terbaru, prestasi, dan acara di Pesantren Tahfidz Qur\'an dan Digital Ar-Rahman. Update kegiatan santri, lomba, dan kegiatan pesantren.',
  openGraph: {
    title: 'Berita & Blog | PTDARRAHMAN',
    description:
      'Ikuti berita terbaru, prestasi, dan acara di Pesantren Tahfidz Qur\'an dan Digital Ar-Rahman.',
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
    title: 'Berita & Acara | PTDARRAHMAN',
    description:
      'Ikuti berita terbaru, prestasi, dan acara di Pesantren Tahfidz Qur\'an dan Digital Ar-Rahman.',
    images: ['https://res.cloudinary.com/dunynusuh/image/upload/v1755771459/Logo-Ar-Rahman_fm4mgg.png'],
  },
}

export default async function NewsPage() {
  let news: NewsArticle[] | null = null
  try {
    news = await getNews()
  } catch {
    news = null
  }
  const displayNews = news && news.length > 0 ? news : fallbackNews()
  return <NewsClient news={displayNews} />
}
