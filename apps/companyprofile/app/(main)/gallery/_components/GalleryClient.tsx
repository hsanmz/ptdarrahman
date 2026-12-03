'use client'

import Image from 'next/image'
import { motion, AnimatePresence } from 'framer-motion'
import { useState, useRef, useEffect, useMemo } from 'react'
import PageHeader from '@/app/components/layout/PageHeader'
import { useScrollReveal } from '@/app/hooks/useScrollAnimations'
import type { GalleryItem } from '@/app/lib/types'
import { X, Play, ChevronLeft, ChevronRight } from 'lucide-react'
import { CoverflowCarousel } from '@/app/components/ui/CoverflowCarousel'
import EmptyState from '@/app/components/ui/EmptyState'
import GalleryPhotoGrid, { resolveGalleryYear } from './GalleryPhotoGrid'
import GalleryAlbumModal from './GalleryAlbumModal'
import { getGallery } from '@/app/lib/api'
import { galleryCategoryLabel, galleryFilterOptions } from '@/app/lib/gallery-categories'
import { resolveImageSrc, FALLBACK_IMAGES, handleImageFallback } from '@/app/lib/image-file'

function BodyLock({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const scrollY = window.scrollY
    document.documentElement.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    document.body.style.position = 'fixed'
    document.body.style.top = `-${scrollY}px`
    document.body.style.width = '100%'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => {
      document.documentElement.style.overflow = ''
      document.body.style.overflow = ''
      document.body.style.position = ''
      document.body.style.top = ''
      document.body.style.width = ''
      window.scrollTo(0, scrollY)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  return null
}

function VideoModal({ videoId, onClose }: { videoId: string; onClose: () => void }) {
  return (
    <>
      <BodyLock onClose={onClose} />
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center p-4"
        onClick={onClose}
        style={{
          background: 'linear-gradient(135deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.85) 50%, rgba(0,0,0,0.92) 100%)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }}
      >
        <div className="relative w-full max-w-4xl flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
          <div className="flex justify-end">
            <button
              className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center text-white hover:bg-white/25 transition-all"
              onClick={onClose}
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="w-full aspect-video">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
              title="YouTube video"
              className="w-full h-full rounded-xl shadow-2xl"
              allow="autoplay; accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      </div>
    </>
  )
}

function ModalOverlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-3 sm:p-6 cursor-pointer"
      onClick={onClose}
      style={{
        background: 'rgba(0, 0, 0, 0.93)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
    >
      <BodyLock onClose={onClose} />
      {children}
    </motion.div>
  )
}

const API_BATCH_SIZE = 100

export default function GalleryClient({ gallery }: { gallery: GalleryItem[] }) {
  const [items, setItems] = useState<GalleryItem[]>(gallery)
  const [hasMoreFromApi, setHasMoreFromApi] = useState(gallery.length >= API_BATCH_SIZE)
  const [prevGallery, setPrevGallery] = useState(gallery)
  if (gallery !== prevGallery) {
    setPrevGallery(gallery)
    setItems(gallery)
    setHasMoreFromApi(gallery.length >= API_BATCH_SIZE)
  }
  const [loadingMoreFromApi, setLoadingMoreFromApi] = useState(false)
  const [filter, setFilter] = useState('all')
  const [yearFilter, setYearFilter] = useState<string>('all')
  const [selected, setSelected] = useState<GalleryItem | null>(null)
  const [activeAlbum, setActiveAlbum] = useState<GalleryItem | null>(null)
  const [videoModal, setVideoModal] = useState<string | null>(null)
  const sectionRef = useRef<HTMLElement>(null)

  const loadMoreFromApi = async () => {
    if (loadingMoreFromApi || !hasMoreFromApi) return
    setLoadingMoreFromApi(true)
    try {
      const nextBatch = await getGallery(items.length, API_BATCH_SIZE)
      setItems((prev) => {
        const seen = new Set(prev.map((x) => x.id))
        return [...prev, ...nextBatch.filter((x) => !seen.has(x.id))]
      })
      setHasMoreFromApi(nextBatch.length >= API_BATCH_SIZE)
    } catch {
      setHasMoreFromApi(false)
    } finally {
      setLoadingMoreFromApi(false)
    }
  }

  const handleSelectItem = (item: GalleryItem) => {
    const isAlbum =
      item.content?.type === 'album' ||
      (Array.isArray(item.content?.images) && item.content.images.length > 0)
    if (isAlbum) {
      setActiveAlbum(item)
    } else {
      setSelected(item)
    }
  }

  const categoryOptions = useMemo(
    () => [
      { value: 'all', label: 'Semua' },
      ...galleryFilterOptions(items.map((item) => item.category)),
    ],
    [items],
  )

  const yearOptions = useMemo(() => {
    const years = new Set<number>()
    for (const item of items) {
      const y = resolveGalleryYear(item)
      if (y !== null) years.add(y)
    }
    return Array.from(years).sort((a, b) => b - a)
  }, [items])

  const filtered = useMemo(
    () =>
      items.filter((g) => {
        if (filter !== 'all' && g.category !== filter) return false
        if (yearFilter !== 'all') {
          const y = resolveGalleryYear(g)
          if (String(y ?? '') !== yearFilter) return false
        }
        return true
      }),
    [items, filter, yearFilter],
  )

  const slides = useMemo(
    () =>
      filtered.slice(0, 5).map((item) => ({
        id: item.id,
        src: item.image,
        alt: item.content?.title ?? 'Galeri',
        title: item.content?.title,
        subtitle: galleryCategoryLabel(item.category),
      })),
    [filtered],
  )

  const closeAll = () => {
    setSelected(null)
    setActiveAlbum(null)
    setVideoModal(null)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll()
      if (e.key === 'ArrowRight' && selected) {
        const idx = filtered.findIndex((g) => g.id === selected.id)
        if (idx < filtered.length - 1) setSelected(filtered[idx + 1])
      }
      if (e.key === 'ArrowLeft' && selected) {
        const idx = filtered.findIndex((g) => g.id === selected.id)
        if (idx > 0) setSelected(filtered[idx - 1])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, filtered])

  useEffect(() => {
    document.title = 'Galeri | PTDARRAHMAN'
  }, [])

  useScrollReveal(sectionRef, { start: 'top 80%', stagger: 0.06 })

  const selectedIndex = selected ? filtered.findIndex((g) => g.id === selected.id) : -1

  return (
    <>
      <PageHeader
        variant="clean-blur"
        title="Galeri"
        subtitle="Jelajahi momen dan kenangan dari seluruh pesantren dan komunitas kami"
        badge="MOMEN"
        align="center"
      />

      <section ref={sectionRef} className="py-16 sm:py-20 bg-[var(--bg)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col items-center gap-3 mb-12">
            <div className="flex flex-wrap justify-center gap-2">
              {categoryOptions.map((cat) => (
                <button
                  key={cat.value}
                  onClick={() => setFilter(cat.value)}
                  className={`px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                    filter === cat.value
                      ? 'bg-[var(--accent)] text-white shadow-md'
                      : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--color-border)] hover:text-[var(--accent)]'
                  }`}
                  aria-label={`Filter ${cat.label}`}
                  aria-pressed={filter === cat.value}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {yearOptions.length > 0 && (
              <div className="flex flex-wrap justify-center items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setYearFilter('all')}
                  aria-pressed={yearFilter === 'all'}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                    yearFilter === 'all'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--color-border)] hover:text-[var(--accent)]'
                  }`}
                >
                  Semua Tahun
                </button>
                {yearOptions.map((year) => {
                  const val = String(year)
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setYearFilter(val)}
                      aria-pressed={yearFilter === val}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-medium tabular-nums transition-all cursor-pointer ${
                        yearFilter === val
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--color-border)] hover:text-[var(--accent)]'
                      }`}
                    >
                      {val}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {filtered.length > 0 ? (
            <CoverflowCarousel
              key={`${filter}-${yearFilter}`}
              slides={slides}
              showCaption
              showPagination
              showNavigation
              onSlideClick={(index) => {
                handleSelectItem(filtered[index])
              }}
              label="Galeri Pesantren"
            />
          ) : (
            <EmptyState
              title="Belum ada foto pada filter ini"
              description="Foto pada kategori atau tahun tersebut belum tersedia. Silakan pilih filter lain."
            />
          )}

          {filtered.length > 0 && (
            <GalleryPhotoGrid
              key={`grid-${filter}-${yearFilter}`}
              items={filtered}
              onSelect={(item) => {
                handleSelectItem(item)
              }}
              hasMoreFromApi={hasMoreFromApi}
              loadingMoreFromApi={loadingMoreFromApi}
              onLoadMoreFromApi={loadMoreFromApi}
            />
          )}

          <div className="mt-12 sm:mt-16 bg-[var(--bg-secondary)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
            <div className="p-6 sm:p-10">
              <div className="flex items-center gap-3 mb-6">
                <Play className="w-6 sm:w-8 h-6 sm:h-8 text-[var(--accent)]" />
                <h3 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold">
                  Video Kehidupan Pesantren
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mb-6 max-w-lg">
                Ikuti tur virtual dan lihat pesantren, fasilitas, dan kehidupan santri kami.
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { id: 'D0ylXygFwbc', title: 'Sorotan Kampus' },
                  { id: 'CthN0Nj8eZ4', title: 'Kehidupan Santri' },
                  { id: 'taEXb6Rzy_8', title: 'Marhaban Ya Ramadhan' },
                  { id: 'FKuNibcjM48', title: 'Sumpah Pemuda' },
                  { id: 'y0MtIjq5vUo', title: 'Progress PTD Arrahman' },
                  { id: 'Uy6D5AyCdWo', title: 'Hafidz Quran' },
                ].map((video) => (
                  <button
                    key={video.id}
                    onClick={() => setVideoModal(video.id)}
                    className="rounded-xl overflow-hidden shadow-md bg-[var(--bg)] text-left w-full group cursor-pointer"
                  >
                    <div className="aspect-[16/9] relative">
                      <Image
                        src={`https://img.youtube.com/vi/${video.id}/hqdefault.jpg`}
                        alt={video.title}
                        fill
                        className="object-cover"
                        sizes="(max-width: 768px) 100vw, 33vw"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-black/30 flex items-center justify-center group-hover:bg-black/40 transition-all">
                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/90 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                          <Play className="w-5 h-5 text-[var(--accent)] ml-0.5" />
                        </div>
                      </div>
                    </div>
                    <div className="p-3">
                      <p className="text-xs font-semibold font-[var(--font-heading)] truncate">{video.title}</p>
                      <p className="text-[10px] sm:text-xs text-[var(--text-muted)] mt-0.5">YouTube</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {videoModal && (
        <VideoModal videoId={videoModal} onClose={() => setVideoModal(null)} />
      )}

      <AnimatePresence>
        {selected && (
          <ModalOverlay key="gallery-lightbox" onClose={() => setSelected(null)}>
            <div
              className="relative w-full max-w-5xl h-[92dvh] max-h-[92dvh] flex flex-col rounded-2xl overflow-hidden shadow-2xl border border-white/15 bg-slate-950 cursor-default"
              role="dialog"
              aria-modal="true"
              aria-label={selected.content?.title || 'Pratinjau galeri'}
              onClick={(event) => event.stopPropagation()}
            >
              {/* Header Atas (terpisah dari area foto agar tidak menutupi gambar) */}
              <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3 border-b border-white/10 bg-slate-950/95">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-semibold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-400/25 truncate">
                    {galleryCategoryLabel(selected.category)}
                  </span>
                  <span className="text-[11px] sm:text-xs font-mono text-zinc-400 tabular-nums shrink-0">
                    {selectedIndex + 1} / {filtered.length}
                  </span>
                </div>
                <button
                  type="button"
                  className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors cursor-pointer shrink-0"
                  onClick={() => setSelected(null)}
                  aria-label="Tutup Pratinjau"
                  title="Tutup (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Area Foto Utama (object-contain penuh tanpa crop & tanpa tertutup tombol) */}
              <div className="relative flex-1 min-h-0 flex items-center justify-center gap-2 sm:gap-3 bg-black/50 p-2 sm:p-4">
                <button
                  type="button"
                  disabled={selectedIndex <= 0}
                  className="hidden sm:inline-flex shrink-0 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-20 disabled:pointer-events-none text-white border border-white/15 items-center justify-center transition-colors cursor-pointer"
                  onClick={() => setSelected(filtered[selectedIndex - 1])}
                  aria-label="Foto Sebelumnya"
                  title="Sebelumnya (←)"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <div className="relative flex-1 h-full min-w-0 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveImageSrc(selected.image) || FALLBACK_IMAGES.gallery}
                    alt={selected.content?.title || ''}
                    className="max-h-full max-w-full w-auto h-auto object-contain rounded-lg select-none"
                    onError={(e) => handleImageFallback(e, FALLBACK_IMAGES.gallery)}
                  />
                </div>

                <button
                  type="button"
                  disabled={selectedIndex >= filtered.length - 1}
                  className="hidden sm:inline-flex shrink-0 w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-20 disabled:pointer-events-none text-white border border-white/15 items-center justify-center transition-colors cursor-pointer"
                  onClick={() => setSelected(filtered[selectedIndex + 1])}
                  aria-label="Foto Selanjutnya"
                  title="Selanjutnya (→)"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              {/* Footer Keterangan & Navigasi Mobile (terpisah dari area foto) */}
              <div className="shrink-0 border-t border-white/10 bg-slate-950/95 px-3 py-2.5 sm:px-5 sm:py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 text-left">
                    <h3 className="text-sm sm:text-base font-bold text-white leading-snug font-[var(--font-heading)] truncate">
                      {selected.content?.title || 'Dokumentasi Galeri'}
                    </h3>
                    {Boolean(selected.content?.desc?.trim()) && (
                      <p className="mt-0.5 text-[11px] sm:text-xs text-zinc-300 leading-relaxed line-clamp-2">
                        {selected.content?.desc?.trim()}
                      </p>
                    )}
                  </div>

                  {/* Navigasi Prev/Next khusus mobile agar tidak menutupi foto */}
                  <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={selectedIndex <= 0}
                      onClick={() => setSelected(filtered[selectedIndex - 1])}
                      className="inline-flex w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-25 disabled:pointer-events-none text-white border border-white/15 items-center justify-center transition-colors"
                      aria-label="Foto Sebelumnya"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={selectedIndex >= filtered.length - 1}
                      onClick={() => setSelected(filtered[selectedIndex + 1])}
                      className="inline-flex w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-25 disabled:pointer-events-none text-white border border-white/15 items-center justify-center transition-colors"
                      aria-label="Foto Selanjutnya"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </ModalOverlay>
        )}
      </AnimatePresence>

      {/* Album Full View Modal */}
      <AnimatePresence>
        {activeAlbum && (
          <GalleryAlbumModal
            album={activeAlbum}
            onClose={() => setActiveAlbum(null)}
          />
        )}
      </AnimatePresence>
    </>
  )
}
