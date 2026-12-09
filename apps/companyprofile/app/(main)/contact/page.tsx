import type { Metadata } from 'next'
import { Suspense } from 'react'
import ContactClient from './_components/ContactClient'
import { getContactInfo, getFaqs, getSocialLinks } from '@/app/lib/api'
import { fetchActivePpdbWave } from '@/app/lib/ppdb'
import type { ContactInfo, FaqItem, SocialLink } from '@/app/lib/types'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export const metadata: Metadata = {
  title: 'Hubungi Kami',
  description:
    'Hubungi Pesantren Tahfidz Qur\'an dan Digital Arrahman untuk informasi pendaftaran, kunjungan sekolah, atau pertanyaan lainnya. Alamat: Rukan Hexa Green Kalimalang, Bekasi. Telepon: (021) 812-8361-2352.',
  openGraph: {
    title: 'Hubungi Kami | PTDARRAHMAN',
    description:
      'Hubungi Pesantren Tahfidz Qur\'an dan Digital Arrahman untuk informasi pendaftaran dan kunjungan sekolah.',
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
    title: 'Hubungi Kami | PTDARRAHMAN',
    description:
      'Hubungi Pesantren Tahfidz Qur\'an dan Digital Arrahman untuk informasi pendaftaran dan kunjungan sekolah.',
    images: ['https://res.cloudinary.com/dunynusuh/image/upload/v1755771459/Logo-Ar-Rahman_fm4mgg.png'],
  },
}

export default async function ContactPage() {
  let contactInfo: ContactInfo | null = null
  let socialLinks: SocialLink[] | null = null
  let faqs: FaqItem[] = []
  try { contactInfo = await getContactInfo() } catch { contactInfo = null }
  try { socialLinks = await getSocialLinks() } catch { socialLinks = null }
  try { faqs = await getFaqs() } catch { faqs = [] }
  const wave = await fetchActivePpdbWave()
  return (
    <Suspense>
      <ContactClient contactInfo={contactInfo} socialLinks={socialLinks ?? []} faqs={faqs} wave={wave} />
    </Suspense>
  )
}
