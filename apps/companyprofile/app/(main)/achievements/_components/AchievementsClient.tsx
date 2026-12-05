'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import PageHeader from '@/app/components/layout/PageHeader'
import { useScrollReveal } from '@/app/hooks/useScrollAnimations'
import type { Achievement } from '@/app/lib/types'
import { ArrowRight, Award, BookOpen, GraduationCap, Quote, Sparkles, Trophy, User, X } from 'lucide-react'
import EmptyState from '@/app/components/ui/EmptyState'
import { resolveImageSrc, FALLBACK_IMAGES, handleImageFallback } from '@/app/lib/image-file'

export default function AchievementsClient({ achievements }: { achievements: Achievement[] }) {
  const router = useRouter()
  const sectionRef = useRef<HTMLElement>(null)
  const [yearFilter, setYearFilter] = useState<number | 'all'>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | 'tasmi' | 'regular'>('all')
  const [selectedTasmi, setSelectedTasmi] = useState<Achievement | null>(null)

  const handleOpenTasmiDetail = (achievement: Achievement) => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      router.push(`/achievements/${achievement.id}`)
      return
    }
    setSelectedTasmi(achievement)
  }

  useEffect(() => {
    document.title = 'Prestasi | PTDARRAHMAN'
  }, [])

  useEffect(() => {
    if (!selectedTasmi) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedTasmi(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [selectedTasmi])

  useScrollReveal(sectionRef, { start: 'top 80%', stagger: 0.08 })

  const years = Array.from(new Set(achievements.map((a) => a.year))).sort((a, b) => b - a)
  const sorted = [...achievements].sort((a, b) => b.year - a.year)
  const hasTasmi = sorted.some((a) => a.content?.type === 'tasmi')
  const filtered = sorted.filter((a) => {
    const matchesYear = yearFilter === 'all' || a.year === yearFilter
    const itemType = a.content?.type === 'tasmi' ? 'tasmi' : 'regular'
    const matchesType = typeFilter === 'all' || itemType === typeFilter
    return matchesYear && matchesType
  })

  return (
    <>
      <PageHeader
        variant="gold-shimmer"
        title="Prestasi Gemilang"
        subtitle="Perjalanan prestasi santri PTDARRAHMAN di tingkat provinsi, nasional, dan internasional"
        badge="TONGGAK PRESTASI"
      />

      <section ref={sectionRef} className="py-16 sm:py-20 bg-[var(--bg)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          {/* Category Filter (hanya tampil jika ada prestasi Tasmi' atau selalu untuk navigasi jelas) */}
          {hasTasmi && (
            <div className="flex flex-wrap justify-center gap-2 mb-5">
              {(
                [
                  { id: 'all', label: 'Semua Prestasi', icon: Sparkles },
                  { id: 'tasmi', label: "Tasmi' Al-Qur'an", icon: BookOpen },
                  { id: 'regular', label: 'Kompetisi & Umum', icon: Trophy },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon
                const active = typeFilter === tab.id
                return (
                  <button
                    key={tab.id}
                    onClick={() => setTypeFilter(tab.id)}
                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition-all cursor-pointer ${
                      active
                        ? tab.id === 'tasmi'
                          ? 'bg-gradient-to-r from-[#D4A853] to-[#B8892E] text-emerald-950 shadow-md'
                          : 'bg-[var(--accent)] text-white shadow-md'
                        : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--color-border)] hover:border-[var(--accent)]/40 hover:text-[var(--text)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                )
              })}
            </div>
          )}

          {/* Year Filter */}
          <div className="flex flex-wrap justify-center gap-2 mb-12">
            <button
              onClick={() => setYearFilter('all')}
              className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${
                yearFilter === 'all'
                  ? 'bg-[var(--accent)] text-white shadow-md'
                  : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--color-border)] hover:text-[var(--accent)]'
              }`}
            >
              Semua Tahun
            </button>
            {years.map((year) => (
              <button
                key={year}
                onClick={() => setYearFilter(year)}
                className={`px-5 py-2 rounded-full text-sm font-medium transition-all ${
                  yearFilter === year
                    ? 'bg-[var(--accent)] text-white shadow-md'
                    : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--color-border)] hover:text-[var(--accent)]'
                }`}
              >
                {year}
              </button>
            ))}
          </div>

          {/* Achievements Grid */}
          {filtered.length > 0 ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((a) => {
              const info = a.content ?? {}
              const isTasmi = info.type === 'tasmi'
              const scopeColors: Record<string, string> = {
                International: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
                Internasional: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
                National: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
                Nasional: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
                Regional: 'bg-teal-500/10 text-teal-500 border-teal-500/20',
                Provincial: 'bg-green-500/10 text-green-500 border-green-500/20',
                Provinsi: 'bg-green-500/10 text-green-500 border-green-500/20',
                Kabupaten: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
                Kota: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
                Kecamatan: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
                Institusi: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
                'Institusi / Sekolah / Pesantren': 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
              }

              if (isTasmi) {
                return (
                  <div
                    key={a.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOpenTasmiDetail(a)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handleOpenTasmiDetail(a)
                      }
                    }}
                    className="glass-card rounded-2xl overflow-hidden group border border-[#D4A853]/35 bg-gradient-to-b from-amber-500/[0.04] to-transparent flex flex-col cursor-pointer hover:border-[#D4A853]/70 transition-colors"
                  >
                    <div className="aspect-[16/10] overflow-hidden relative bg-[var(--bg-secondary)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveImageSrc(a.image) || FALLBACK_IMAGES.achievement}
                        alt={info.title || `Tasmi' ${info.santri_name || 'Santri'}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                        loading="lazy"
                        onError={(e) => handleImageFallback(e, FALLBACK_IMAGES.achievement)}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/25 pointer-events-none" />
                      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-[var(--accent)] text-white shadow-sm">
                          {a.year}
                        </span>
                        {info.juz_count && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-gradient-to-r from-[#D4A853] to-[#E5BE64] text-emerald-950 shadow-sm">
                            <BookOpen className="w-3 h-3" />
                            Tasmi&apos; {info.juz_count}
                          </span>
                        )}
                        {info.predikat && (
                          <span className="px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-semibold bg-emerald-950/80 text-amber-200 border border-[#D4A853]/40 backdrop-blur-sm">
                            {info.predikat}
                          </span>
                        )}
                      </div>
                      {info.santri_name && (
                        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-white">
                          <div className="flex items-center gap-1.5 text-xs font-bold drop-shadow">
                            <User className="w-3.5 h-3.5 text-[#E5BE64]" />
                            <span>{info.santri_name}</span>
                          </div>
                          {info.angkatan && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-black/50 backdrop-blur-sm px-2.5 py-0.5 text-[10px] font-semibold text-amber-200 border border-white/15">
                              <GraduationCap className="w-3 h-3" />
                              {info.angkatan}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="p-5 flex-1 flex flex-col">
                      <h3 className="font-[var(--font-heading)] text-base font-bold text-[var(--text)] group-hover:text-[var(--accent)] transition-colors duration-200 mb-2 leading-snug">
                        {info.title}
                      </h3>

                      {info.tasmi_mode && (
                        <div className="mb-2.5">
                          <span className="inline-block text-[11px] font-semibold text-emerald-800 bg-emerald-500/10 border border-emerald-500/20 rounded-md px-2 py-0.5">
                            {info.tasmi_mode}
                          </span>
                        </div>
                      )}

                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line break-words line-clamp-3">
                        {info.desc}
                      </p>

                      {info.quote && (
                        <blockquote className="mt-4 rounded-xl border-l-3 border-[#D4A853] bg-amber-500/[0.06] px-3.5 py-3 text-xs italic leading-relaxed text-[var(--text)]">
                          <div className="flex items-start gap-2">
                            <Quote className="w-3.5 h-3.5 text-[#B8892E] shrink-0 mt-0.5" />
                            <span className="whitespace-pre-line break-words line-clamp-3">
                              &ldquo;{info.quote}&rdquo;
                            </span>
                          </div>
                          {info.santri_name && (
                            <footer className="mt-2 text-[11px] font-semibold not-italic text-emerald-800">
                              — {info.santri_name}
                              {info.angkatan ? ` (${info.angkatan})` : ''}
                            </footer>
                          )}
                        </blockquote>
                      )}

                      <div className="mt-auto pt-4 border-t border-[var(--color-border)]/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>
                          {[info.muhaffidz ? `Penguji: ${info.muhaffidz}` : '', info.tasmi_date || '']
                            .filter(Boolean)
                            .join(' • ') || "Tasmi' Al-Qur'an"}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#9A6F1E] group-hover:text-emerald-800">
                          Lihat Detail
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  </div>
                )
              }

              return (
                <div key={a.id} className="glass-card rounded-2xl overflow-hidden group">
                  <div className="aspect-[16/10] overflow-hidden relative bg-[var(--bg-secondary)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveImageSrc(a.image) || FALLBACK_IMAGES.achievement}
                      alt={info.title || 'Prestasi Santri'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                      loading="lazy"
                      onError={(e) => handleImageFallback(e, FALLBACK_IMAGES.achievement)}
                    />
                    <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-bold bg-[var(--accent)] text-white shadow-sm">
                        {a.year}
                      </span>
                      <span className={`text-[10px] sm:text-xs px-2.5 py-1 rounded-full border font-medium ${(info.scope && scopeColors[info.scope]) || 'bg-gray-500/10 text-gray-500'}`}>
                        {info.scope}
                      </span>
                    </div>
                  </div>
                  <div className="p-5">
                    <h3 className="font-[var(--font-heading)] text-base font-bold text-[var(--text)] group-hover:text-[var(--accent)] transition-colors duration-200 mb-2 leading-snug">{info.title}</h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">{info.desc}</p>
                  </div>
                </div>
              )
            })}
          </div>
          ) : (
            <EmptyState
              icon={Award}
              title="Belum Ada Prestasi"
              description={yearFilter === 'all'
                ? 'Belum ada prestasi yang tercatat.'
                : `Tidak ada prestasi yang tercatat pada tahun ${yearFilter}.`}
              action={yearFilter !== 'all' ? (
                <button
                  onClick={() => setYearFilter('all')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold hover:bg-[var(--accent)]/90 shadow-md transition-all"
                >
                  <Award className="w-4 h-4" />
                  Lihat Semua Tahun
                </button>
              ) : undefined}
            />
          )}
        </div>
      </section>

      {/* Modal Detail Pesan Pentasmi (untuk kutipan panjang 2-4 paragraf) */}
      {selectedTasmi && (() => {
        const detail = selectedTasmi.content ?? {}
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tasmi-modal-title"
            onClick={() => setSelectedTasmi(null)}
          >
            <div
              className="relative w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden rounded-2xl border border-[#D4A853]/40 bg-[var(--bg-elevated)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-4 border-b border-[var(--color-border)] px-6 py-4 bg-gradient-to-r from-emerald-950/5 via-transparent to-amber-500/10">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[var(--accent)] text-white">
                    {selectedTasmi.year}
                  </span>
                  {detail.juz_count && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-gradient-to-r from-[#D4A853] to-[#E5BE64] text-emerald-950">
                      <BookOpen className="w-3.5 h-3.5" />
                      Tasmi&apos; {detail.juz_count}
                    </span>
                  )}
                  {detail.predikat && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-800 border border-emerald-500/20">
                      {detail.predikat}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTasmi(null)}
                  aria-label="Tutup modal"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--text)] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="overflow-y-auto p-6 space-y-4">
                <h3 id="tasmi-modal-title" className="font-[var(--font-heading)] text-xl font-bold text-[var(--text)] leading-snug">
                  {detail.title}
                </h3>

                {(detail.santri_name || detail.angkatan || detail.tasmi_mode) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                    {detail.santri_name && (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]">
                        <User className="w-3.5 h-3.5 text-[#B8892E]" />
                        {detail.santri_name}
                      </span>
                    )}
                    {detail.angkatan && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-secondary)] px-2.5 py-0.5 font-medium">
                        <GraduationCap className="w-3.5 h-3.5" />
                        {detail.angkatan}
                      </span>
                    )}
                    {detail.tasmi_mode && (
                      <span className="rounded-md bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-800">
                        {detail.tasmi_mode}
                      </span>
                    )}
                  </div>
                )}

                {detail.desc && (
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line break-words">
                    {detail.desc}
                  </p>
                )}

                {detail.quote && (
                  <blockquote className="rounded-xl border-l-4 border-[#D4A853] bg-amber-500/[0.07] p-4 sm:p-5 text-sm italic leading-relaxed text-[var(--text)]">
                    <div className="flex items-start gap-2.5">
                      <Quote className="w-4 h-4 text-[#B8892E] shrink-0 mt-1" />
                      <div className="whitespace-pre-line break-words">
                        &ldquo;{detail.quote}&rdquo;
                      </div>
                    </div>
                    {detail.santri_name && (
                      <footer className="mt-3 text-xs font-semibold not-italic text-emerald-800">
                        — {detail.santri_name}
                        {detail.angkatan ? ` (${detail.angkatan})` : ''}
                      </footer>
                    )}
                  </blockquote>
                )}

                {(detail.muhaffidz || detail.tasmi_date) && (
                  <div className="pt-3 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                    {detail.muhaffidz && <span>Penguji: {detail.muhaffidz}</span>}
                    {detail.tasmi_date && <span>{detail.tasmi_date}</span>}
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      })()}
    </>
  )
}
