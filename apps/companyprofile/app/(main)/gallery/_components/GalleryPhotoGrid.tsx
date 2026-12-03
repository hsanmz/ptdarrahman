'use client'

import { motion } from 'framer-motion'
import { useState, useRef } from 'react'
import { Images, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import type { GalleryItem } from '@/app/lib/types'
import { galleryCategoryLabel } from '@/app/lib/gallery-categories'
import { resolveImageSrc, FALLBACK_IMAGES, handleImageFallback } from '@/app/lib/image-file'

const PAGE_SIZE = 12

export function resolveGalleryYear(item: GalleryItem): number | null {
  const raw = item.content?.year
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 2000 && raw <= 2100) {
    return raw
  }
  if (item.created_at) {
    const parsed = new Date(item.created_at)
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.getFullYear()
    }
  }
  return null
}

interface GalleryPhotoGridProps {
  items: GalleryItem[]
  onSelect: (item: GalleryItem) => void
  hasMoreFromApi?: boolean
  loadingMoreFromApi?: boolean
  onLoadMoreFromApi?: () => void
}

/**
 * Grid dokumentasi dengan pagination per halaman (12 item/halaman) serta
 * dukungan muat batch lanjutan dari API bila total data melebihi 100 item.
 */
export default function GalleryPhotoGrid({
  items,
  onSelect,
  hasMoreFromApi = false,
  loadingMoreFromApi = false,
  onLoadMoreFromApi,
}: GalleryPhotoGridProps) {
  const [page, setPage] = useState(1)
  const sectionRef = useRef<HTMLElement>(null)

  if (items.length === 0) return null

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const startIndex = (safePage - 1) * PAGE_SIZE
  const visible = items.slice(startIndex, startIndex + PAGE_SIZE)

  const goToPage = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage))
    setPage(clamped)
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section ref={sectionRef} aria-labelledby="galeri-dokumentasi" className="mt-14 sm:mt-20 scroll-mt-24">
      <div className="mb-6 sm:mb-8 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            id="galeri-dokumentasi"
            className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-[var(--text)]"
          >
            Dokumentasi Kegiatan
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[var(--text-secondary)]">
            Menampilkan {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, items.length)} dari {items.length} dokumentasi
            {hasMoreFromApi ? '+' : ''}
          </p>
        </div>
        {totalPages > 1 && (
          <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
            Halaman {safePage} / {totalPages}
          </span>
        )}
      </div>

      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
        {visible.map((item) => {
          const title = item.content?.title?.trim() || 'Galeri'
          const description = item.content?.desc?.trim() || `Dokumentasi ${title.toLowerCase()}.`
          const category = galleryCategoryLabel(item.category)
          const year = resolveGalleryYear(item)
          const isAlbum =
            item.content?.type === 'album' ||
            (Array.isArray(item.content?.images) && item.content.images.length > 0)
          const albumPhotoCount = isAlbum
            ? (item.image ? 1 : 0) + (item.content?.images?.length || 0)
            : 1

          return (
            <li key={item.id} className="relative">
              {/* Stacked cards effect for albums */}
              {isAlbum && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute -top-1.5 -right-1.5 h-full w-full rounded-xl sm:rounded-2xl border border-emerald-600/30 bg-emerald-800/20 transform rotate-1 pointer-events-none"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -top-3 -right-3 h-full w-full rounded-xl sm:rounded-2xl border border-[#D4A853]/30 bg-[#D4A853]/10 transform rotate-2 pointer-events-none"
                  />
                </>
              )}

              <button
                type="button"
                onClick={() => onSelect(item)}
                aria-label={isAlbum ? `Buka album ${title} (${albumPhotoCount} foto)` : `Buka foto ${title}${category ? ` (${category})` : ''}`}
                className="group relative block w-full aspect-[4/3] overflow-hidden rounded-xl sm:rounded-2xl border border-[var(--color-border)] bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] cursor-pointer shadow-xs transition-all hover:shadow-md"
              >
                <motion.div layoutId={`gallery-grid-image-${item.id}`} className="absolute inset-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveImageSrc(item.image) || FALLBACK_IMAGES.gallery}
                    alt={title}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    onError={(e) => handleImageFallback(e, FALLBACK_IMAGES.gallery)}
                  />
                </motion.div>

                {/* Album Badge */}
                {isAlbum && (
                  <span className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1.5 rounded-full bg-slate-950/85 backdrop-blur-md px-2.5 py-1 text-[10px] font-bold text-white border border-white/20 shadow-lg">
                    <Images className="h-3 w-3 text-[#D4A853]" />
                    <span>Album · {albumPhotoCount}</span>
                  </span>
                )}

                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent transition-opacity duration-300 group-hover:from-black/90"
                />

                <span className="pointer-events-none absolute inset-x-0 bottom-0 p-3 text-left">
                  <span className="block truncate text-xs sm:text-sm font-semibold text-white">
                    {title}
                  </span>
                  {(category || year) && (
                    <span className="mt-0.5 block truncate text-[10px] sm:text-xs uppercase tracking-wide text-white/75">
                      {[category, year].filter(Boolean).join(' · ')}
                    </span>
                  )}
                  {description && (
                    <span className="mt-1 hidden sm:block line-clamp-2 text-[10px] leading-snug text-white/80">
                      {description}
                    </span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {(totalPages > 1 || hasMoreFromApi) && (
        <div className="mt-8 flex flex-col items-center gap-3">
          {totalPages > 1 && (
            <nav aria-label="Navigasi halaman galeri" className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => goToPage(safePage - 1)}
                disabled={safePage <= 1}
                aria-label="Halaman sebelumnya"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                .reduce<(number | 'ellipsis')[]>((acc, p, idx, arr) => {
                  if (idx > 0 && p - arr[idx - 1] > 1) acc.push('ellipsis')
                  acc.push(p)
                  return acc
                }, [])
                .map((entry, idx) =>
                  entry === 'ellipsis' ? (
                    <span key={`e-${idx}`} className="px-1.5 text-xs text-[var(--text-muted)]">
                      …
                    </span>
                  ) : (
                    <button
                      key={entry}
                      type="button"
                      onClick={() => goToPage(entry)}
                      aria-current={entry === safePage ? 'page' : undefined}
                      className={`h-9 min-w-9 px-3 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                        entry === safePage
                          ? 'bg-[var(--accent)] text-white shadow-sm'
                          : 'border border-[var(--color-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)]'
                      }`}
                    >
                      {entry}
                    </button>
                  ),
                )}

              <button
                type="button"
                onClick={() => goToPage(safePage + 1)}
                disabled={safePage >= totalPages}
                aria-label="Halaman berikutnya"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)] disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}

          {hasMoreFromApi && onLoadMoreFromApi && (
            <button
              type="button"
              onClick={onLoadMoreFromApi}
              disabled={loadingMoreFromApi}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs sm:text-sm font-medium border border-[var(--color-border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loadingMoreFromApi && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{loadingMoreFromApi ? 'Memuat arsip galeri...' : 'Muat dokumentasi lebih lama'}</span>
            </button>
          )}
        </div>
      )}
    </section>
  )
}
