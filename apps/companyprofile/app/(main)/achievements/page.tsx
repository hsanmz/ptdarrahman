import type { Metadata } from 'next'
import { Suspense } from 'react'
import AchievementsClient from './_components/AchievementsClient'
import { getAchievements } from '@/app/lib/api'
import type { Achievement } from '@/app/lib/types'

export const metadata: Metadata = {
  title: 'Prestasi',
  description:
    'Prestasi santri PTDARRAHMAN di tingkat provinsi, nasional, dan internasional. Juara olimpiade sains, kompetisi tahfidz, robotik, dan bidang akademik lainnya.',
  openGraph: {
    title: 'Prestasi | PTDARRAHMAN',
    description:
      'Prestasi santri PTDARRAHMAN di tingkat provinsi, nasional, dan internasional.',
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
    title: 'Prestasi | PTDARRAHMAN',
    description:
      'Prestasi santri PTDARRAHMAN di tingkat provinsi, nasional, dan internasional.',
    images: ['https://res.cloudinary.com/dunynusuh/image/upload/v1755771459/Logo-Ar-Rahman_fm4mgg.png'],
  },
}

export default async function AchievementsPage() {
  let achievements: Achievement[] | null = null
  try { achievements = await getAchievements() } catch { achievements = null }
  return (
    <Suspense>
      <AchievementsClient achievements={achievements ?? []} />
    </Suspense>
  )
}
