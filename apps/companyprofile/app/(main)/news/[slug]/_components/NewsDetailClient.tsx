'use client'

import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import Link from 'next/link'
import {
  Calendar,
  User,
  ArrowLeft,
  ArrowRight,
  Images,
  ZoomIn,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import RichContent from '@/app/components/ui/RichContent'
import { useScrollReveal } from '@/app/hooks/useScrollAnimations'
import { resolveImageSrc, FALLBACK_IMAGES, handleImageFallback } from '@/app/lib/image-file'
import NewsSidebar from './NewsSidebar'
import type { NewsArticle } from '@/app/lib/types'
import type { ActivePpdbWave } from '@/app/lib/ppdb'

export default function NewsDetailClient({
  article,
  allNews,
  wave = null,
}: {
  article: NewsArticle
  allNews: NewsArticle[]
  wave?: ActivePpdbWave | null
}) {
  const info = article.content
  const [activePhotoIndex, setActivePhotoIndex] = useState<number | null>(null)

  const currentIndex = allNews.findIndex((a) => a.slug === article.slug)
  const prev = currentIndex > 0 ? allNews[currentIndex - 1] : null
  const next = currentIndex < allNews.length - 1 ? allNews[currentIndex + 1] : null

  const contentRef = useRef<HTMLDivElement>(null)
  useScrollReveal(contentRef, { start: 'top 85%', targets: 'children', stagger: 0.08 })

  useEffect(() => {
    document.title = info?.title ? `${info.title} | PTDARRAHMAN` : 'Berita | PTDARRAHMAN'
  }, [info])

  const formatDate = (dateStr: string) => {
    if (!dateStr) return ''
    const date = new Date(dateStr)
    if (Number.isNaN(date.getTime())) return ''
    return date.toLocaleDateString('id-ID', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  const dateText = formatDate(article.date)
  const author = info?.author ?? ''

  // Resolusi seluruh gambar galeri yang valid dari CMS
  const galleryList = useMemo(() => {
    if (!article.gallery || !Array.isArray(article.gallery)) return []
    return article.gallery
      .map((item) => resolveImageSrc(item))
      .filter((url): url is string => Boolean(url))
  }, [article.gallery])

  // Navigasi Lightbox Galeri
  const handleNextPhoto = useCallback(() => {
    setActivePhotoIndex((prevIdx) => {
      if (prevIdx === null) return null
      return (prevIdx + 1) % galleryList.length
    })
  }, [galleryList.length])

  const handlePrevPhoto = useCallback(() => {
    setActivePhotoIndex((prevIdx) => {
      if (prevIdx === null) return null
      return (prevIdx - 1 + galleryList.length) % galleryList.length
    })
  }, [galleryList.length])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (activePhotoIndex === null) return
      if (e.key === 'Escape') setActivePhotoIndex(null)
      if (e.key === 'ArrowRight') handleNextPhoto()
      if (e.key === 'ArrowLeft') handlePrevPhoto()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activePhotoIndex, handleNextPhoto, handlePrevPhoto])

  return (
    <>
      {/* Header Berita — Desain editorial bersih, bukan background hero */}
      <section className="relative pt-24 pb-8 sm:pt-28 sm:pb-10 md:pt-32 md:pb-12 bg-gradient-to-b from-[var(--accent-subtle)]/20 via-[var(--bg)] to-[var(--bg)] border-b border-[var(--border)]/60">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/news"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] bg-[var(--card)] border border-[var(--border)] shadow-xs hover:shadow-sm transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke Berita
            </Link>
            {article.category && (
              <span className="text-xs px-3 py-1 rounded-full bg-[var(--accent-subtle)] text-[var(--accent)] font-semibold uppercase tracking-wider">
                {article.category}
              </span>
            )}
          </div>

          <h1 className="font-[var(--font-display)] text-2xl sm:text-4xl md:text-5xl font-bold text-[var(--text)] leading-[1.15] mb-4 tracking-tight">
            {info?.title}
          </h1>

          {(dateText || author) && (
            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-[var(--text-muted)] pt-3 border-t border-[var(--border)]/60">
              {dateText && (
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
                  {dateText}
                </span>
              )}
              {author && (
                <span className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[var(--accent)]" />
                  {author}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Konten Utama Berita — split 70/30 di desktop */}
      <section className="py-10 sm:py-14 md:py-16 bg-[var(--bg)]">
        <div ref={contentRef} className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* ── 70%: Konten utama ── */}
            <div className="lg:col-span-7">
              {/* Gambar Utama Berita di bawah judul — Tidak di-crop */}
              <div className="relative w-full aspect-[16/10] sm:aspect-[16/9] max-h-[500px] rounded-2xl md:rounded-3xl overflow-hidden shadow-md border border-[var(--border)] bg-[var(--bg-secondary)] mb-8 flex items-center justify-center">
                {/* Ambient backdrop */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveImageSrc(article.image) || FALLBACK_IMAGES.news}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover blur-xl scale-110 opacity-30 pointer-events-none select-none"
                  onError={(e) => handleImageFallback(e, FALLBACK_IMAGES.news)}
                />
                {/* Gambar foreground utuh */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveImageSrc(article.image) || FALLBACK_IMAGES.news}
                  alt={info?.title || 'Gambar Berita'}
                  className="relative z-10 w-full h-full object-contain p-2"
                  onError={(e) => handleImageFallback(e, FALLBACK_IMAGES.news)}
                />
              </div>

              {/* Teks Isi Berita */}
              <div className="prose prose-gray max-w-none text-base sm:text-lg leading-relaxed text-[var(--text)]">
                <RichContent content={info?.content || info?.body || ''} />
              </div>

              {/* Galeri Foto Berita (Mendukung Multi-Gambar dari CMS) */}
              {galleryList.length > 0 && (
                <div className="mt-10 mb-8 pt-8 border-t border-[var(--border)]">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-[var(--font-heading)] font-bold text-lg sm:text-xl text-[var(--text)] flex items-center gap-2">
                      <Images className="w-5 h-5 text-[var(--accent)]" />
                      Galeri Foto Terkait
                    </h3>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--accent-subtle)] text-[var(--accent)]">
                      {galleryList.length} Foto
                    </span>
                  </div>

                  <div
                    className={`grid gap-4 ${
                      galleryList.length === 1
                        ? 'grid-cols-1'
                        : galleryList.length === 2
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
                    }`}
                  >
                    {galleryList.map((imgUrl, idx) => (
                      <div
                        key={idx}
                        onClick={() => setActivePhotoIndex(idx)}
                        className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--bg-secondary)] shadow-sm hover:shadow-md cursor-pointer flex items-center justify-center transition-all duration-300 hover:-translate-y-0.5"
                        role="button"
                        tabIndex={0}
                        aria-label={`Buka foto ${idx + 1}`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') setActivePhotoIndex(idx)
                        }}
                      >
                        {/* Ambient backdrop */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgUrl}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover blur-md scale-110 opacity-30 pointer-events-none select-none"
                          onError={(e) => handleImageFallback(e, FALLBACK_IMAGES.news)}
                        />
                        {/* Foreground uncropped image */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgUrl}
                          alt={`${info?.title || 'Galeri'} foto ${idx + 1}`}
                          className="relative z-10 w-full h-full object-contain p-1.5 transition-transform duration-500 group-hover:scale-105"
                          onError={(e) => handleImageFallback(e, FALLBACK_IMAGES.news)}
                          loading="lazy"
                        />
                        {/* Hover Overlay */}
                        <div className="absolute inset-0 z-20 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-sm text-xs font-medium">
                            <ZoomIn className="w-3.5 h-3.5" />
                            Perbesar
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="verse-divider my-12" />

              {/* Prev/Next Navigation */}
              <div className="flex flex-col sm:flex-row justify-between gap-4">
                {prev ? (() => {
                  const p = prev.content ?? {}
                  return (
                    <Link
                      href={`/news/${prev.slug}`}
                      className="group flex items-center gap-3 text-sm text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4 shrink-0" />
                      <div>
                        <div className="text-xs">Sebelumnya</div>
                        <div className="font-medium line-clamp-1">{p.title}</div>
                      </div>
                    </Link>
                  )
                })() : <div />}
                {next ? (() => {
                  const n = next.content ?? {}
                  return (
                    <Link
                      href={`/news/${next.slug}`}
                      className="group flex items-center gap-3 text-sm text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors text-right sm:text-left"
                    >
                      <div>
                        <div className="text-xs">Selanjutnya</div>
                        <div className="font-medium line-clamp-1">{n.title}</div>
                      </div>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </Link>
                  )
                })() : <div />}
              </div>
            </div>

            {/* ── 30%: Sidebar promosi ── */}
            <div className="lg:col-span-4 lg:col-start-9 xl:col-span-3 xl:col-start-10">
              <NewsSidebar article={article} allNews={allNews} wave={wave} />
            </div>
          </div>
        </div>
      </section>

      {/* Modal Lightbox untuk Galeri Multi-Gambar */}
      {activePhotoIndex !== null && galleryList[activePhotoIndex] && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          onClick={() => setActivePhotoIndex(null)}
        >
          {/* Top Bar: Counter & Close */}
          <div
            className="w-full max-w-5xl flex items-center justify-between py-3 text-white z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs sm:text-sm font-medium text-white/80">
              Foto {activePhotoIndex + 1} dari {galleryList.length}
            </span>
            <button
              onClick={() => setActivePhotoIndex(null)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              aria-label="Tutup pratinjau foto"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Central Image Container */}
          <div
            className="relative max-w-5xl max-h-[80vh] w-full h-full flex items-center justify-center p-2"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Prev Button */}
            {galleryList.length > 1 && (
              <button
                onClick={handlePrevPhoto}
                className="absolute left-2 sm:left-4 z-20 p-2.5 rounded-full bg-black/50 hover:bg-black/80 text-white transition-all backdrop-blur-sm"
                aria-label="Foto sebelumnya"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={galleryList[activePhotoIndex]}
              alt={`Galeri foto ${activePhotoIndex + 1}`}
              className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-2xl"
              onError={(e) => handleImageFallback(e, FALLBACK_IMAGES.news)}
            />

            {/* Next Button */}
            {galleryList.length > 1 && (
              <button
                onClick={handleNextPhoto}
                className="absolute right-2 sm:right-4 z-20 p-2.5 rounded-full bg-black/50 hover:bg-black/80 text-white transition-all backdrop-blur-sm"
                aria-label="Foto selanjutnya"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}
