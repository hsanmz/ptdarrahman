import type { Metadata } from 'next'
import dynamic from 'next/dynamic'
import HeroSection from '@/app/components/sections/HeroSection'
import AboutPreview from '@/app/components/sections/AboutPreview'
import ProgramsPreview from '@/app/components/sections/ProgramsPreview'
import CTASection from '@/app/components/sections/CTASection'
import { getAboutContentRows, getHeroSlides, getTestimonials, getPrograms, getSettings } from '@/app/lib/api'
import { getTestimonialsDummyFallback } from '@/app/lib/dummyTestimonials'
import { fetchActivePpdbWave } from '@/app/lib/ppdb'
import { getServerPortalUrl } from '@/app/lib/server-portal-url'
import type { AboutContent, HeroSlide, Program, SettingsItem, HomeCtaContent } from '@/app/lib/types'

const TestimonialsCarousel = dynamic(() => import('@/app/components/sections/TestimonialsCarousel'))

export const metadata: Metadata = {
  description:
    "Pesantren Tahfidz Qur\'an dan Digital Arrahman — Pesantren yang menggabungkan hafalan Al-Quran dengan pendidikan teknologi digital mutakhir di Bekasi, Jawa Barat.",
  openGraph: {
    title: 'Pesantren Tahfidz Qur\'an dan Digital Arrahman',
    description:
      'Pesantren yang menggabungkan hafalan Al-Quran dengan pendidikan teknologi digital mutakhir di Bekasi.',
    images: [
      {
        url: 'https://res.cloudinary.com/dunynusuh/image/upload/v1771353749/82ed87dd-4f99-46ca-b481-775f19b6b7c9.png',
        width: 512,
        height: 512,
        alt: 'Logo Ar-Rahman',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Pesantren Tahfidz Qur\'an dan Digital Arrahman',
    description:
      'Pesantren yang menggabungkan hafalan Al-Quran dengan pendidikan teknologi digital mutakhir di Bekasi.',
    images: ['https://res.cloudinary.com/dunynusuh/image/upload/v1771353749/82ed87dd-4f99-46ca-b481-775f19b6b7c9.png'],
  },
}

export default async function Home() {
  const [wave, heroSlides, rawTestimonials, programs, settings, aboutRows, portalUrl] = await Promise.all([
    fetchActivePpdbWave().catch(() => null),
    getHeroSlides().catch(() => [] as HeroSlide[]),
    getTestimonials().catch(() => null),
    getPrograms().catch(() => [] as Program[]),
    getSettings().catch(() => [] as SettingsItem[]),
    getAboutContentRows().catch(() => [] as AboutContent[]),
    getServerPortalUrl(),
  ])

  const testimonials = getTestimonialsDummyFallback(rawTestimonials)

  // Map settings ke object dictionary
  const settingsMap = settings.reduce((acc, curr) => {
    acc[curr.key] = curr.value
    return acc
  }, {} as Record<string, string>)
  const homeAbout = aboutRows.find((row) => row.section === 'home-preview')?.content ?? null
  let homeCta: HomeCtaContent | null = null
  try {
    const parsed = JSON.parse(settingsMap.home_cta || 'null') as HomeCtaContent | null
    if (parsed?.enabled && parsed.title && parsed.description && parsed.button_text) {
      homeCta = parsed
    }
  } catch {
    homeCta = null
  }

  return (
    <>
      <HeroSection slides={heroSlides} portalUrl={portalUrl} />

      <div className="verse-divider" />
      <AboutPreview settings={settingsMap} content={homeAbout} />
      <ProgramsPreview programs={programs ?? []} />
      <TestimonialsCarousel testimonials={testimonials ?? []} />
      {homeCta ? <CTASection content={homeCta} wave={wave} portalUrl={portalUrl} /> : null}
    </>
  )
}
