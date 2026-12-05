import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { ArrowLeft, BookOpen, Calendar, GraduationCap, Quote, User } from 'lucide-react'
import { getAchievements } from '@/app/lib/api'
import { FALLBACK_IMAGES, resolveImageSrc } from '@/app/lib/image-file'

interface PageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const list = await getAchievements().catch(() => [])
  const item = list.find((a) => String(a.id) === id)
  if (!item) {
    return { title: 'Prestasi Tidak Ditemukan | PTDARRAHMAN' }
  }
  const title = item.content?.title || "Prestasi Tasmi' Santri"
  return {
    title: `${title} | PTDARRAHMAN`,
    description: item.content?.desc || `Catatan prestasi santri PTDARRAHMAN tahun ${item.year}.`,
  }
}

export default async function AchievementDetailPage({ params }: PageProps) {
  const { id } = await params
  const list = await getAchievements().catch(() => [])
  const item = list.find((a) => String(a.id) === id)

  if (!item) {
    notFound()
  }

  const info = item.content ?? {}
  const isTasmi = info.type === 'tasmi'
  const imgSrc = resolveImageSrc(item.image) || FALLBACK_IMAGES.achievement

  return (
    <main className="min-h-screen bg-[var(--bg)] pt-24 pb-16 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto">
        <Link
          href="/achievements"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent)] hover:underline mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Daftar Prestasi
        </Link>

        <article className="glass-card rounded-3xl overflow-hidden border border-[#D4A853]/35 shadow-xl">
          <div className="aspect-[16/10] w-full relative bg-[var(--bg-secondary)] overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imgSrc}
              alt={info.title || 'Prestasi Santri'}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/25 pointer-events-none" />
            <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-[var(--accent)] text-white shadow">
                <Calendar className="w-3.5 h-3.5" />
                {item.year}
              </span>
              {isTasmi && info.juz_count && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-[#D4A853] to-[#E5BE64] text-emerald-950 shadow">
                  <BookOpen className="w-3.5 h-3.5" />
                  Tasmi&apos; {info.juz_count}
                </span>
              )}
              {isTasmi && info.predikat && (
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-950/80 text-amber-200 border border-[#D4A853]/40 backdrop-blur-sm">
                  {info.predikat}
                </span>
              )}
              {!isTasmi && info.scope && (
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-black/55 text-white border border-white/20 backdrop-blur-sm">
                  {info.scope}
                </span>
              )}
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            <h1 className="font-[var(--font-heading)] text-2xl sm:text-3xl font-bold text-[var(--text)] leading-snug break-words">
              {info.title}
            </h1>

            {isTasmi && (info.santri_name || info.angkatan || info.tasmi_mode) && (
              <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                {info.santri_name && (
                  <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text)]">
                    <User className="w-4 h-4 text-[#B8892E]" />
                    {info.santri_name}
                  </span>
                )}
                {info.angkatan && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-secondary)] px-3 py-1 text-xs font-semibold">
                    <GraduationCap className="w-3.5 h-3.5" />
                    {info.angkatan}
                  </span>
                )}
                {info.tasmi_mode && (
                  <span className="rounded-md bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                    {info.tasmi_mode}
                  </span>
                )}
              </div>
            )}

            {info.desc && (
              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed whitespace-pre-line break-words">
                {info.desc}
              </p>
            )}

            {info.quote && (
              <blockquote className="rounded-2xl border-l-4 border-[#D4A853] bg-amber-500/[0.07] p-5 sm:p-6 text-sm sm:text-base italic leading-relaxed text-[var(--text)]">
                <div className="flex items-start gap-3">
                  <Quote className="w-5 h-5 text-[#B8892E] shrink-0 mt-1" />
                  <div className="whitespace-pre-line break-words">
                    &ldquo;{info.quote}&rdquo;
                  </div>
                </div>
                {info.santri_name && (
                  <footer className="mt-4 text-xs sm:text-sm font-semibold not-italic text-emerald-800">
                    — {info.santri_name}
                    {info.angkatan ? ` (${info.angkatan})` : ''}
                  </footer>
                )}
              </blockquote>
            )}

            {(info.muhaffidz || info.tasmi_date) && (
              <div className="pt-4 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[var(--text-muted)]">
                {info.muhaffidz && <span>Penguji: {info.muhaffidz}</span>}
                {info.tasmi_date && <span>{info.tasmi_date}</span>}
              </div>
            )}
          </div>
        </article>
      </div>
    </main>
  )
}
