'use client'

import React, { useMemo } from 'react'
import dynamic from 'next/dynamic'
import { motion } from 'framer-motion'
import {
  GraduationCap,
  BookOpen,
  Globe,
  Sparkles,
  Rocket,
  ShieldCheck,
  Target,
  Award,
  CheckCircle2,
  Laptop,
  Users,
  MessageCircle,
  ArrowRight,
  type LucideIcon,
} from 'lucide-react'

import type { ActivePpdbWave } from '@/app/lib/ppdb'
import { buildSchedule } from '@/app/lib/ppdb'
import {
  STATIC_PPDB_CONTENT,
  pickAccent,
  resolveIconName,
  type AccentKey,
  type PpdbIconName,
} from '@/app/lib/ppdbContent'
import ShapeDividerDiagonal from '@/app/components/ui/ShapeDividerDiagonal'
import LiveWaveStatusBar from '@/app/components/ppdb/LiveWaveStatusBar'
import FeeTransparencySection from '@/app/components/ppdb/FeeTransparencySection'
import PpdbFaqSection from '@/app/components/ppdb/PpdbFaqSection'
import { resolvePortalUrl } from '@repo/ui'

const ICON_MAP: Record<PpdbIconName, LucideIcon> = {
  Award,
  GraduationCap,
  BookOpen,
  Laptop,
  Users,
  ShieldCheck,
  Sparkles,
  Target,
  Rocket,
  Globe,
}

const ACCENT_STYLES: Record<
  AccentKey,
  { chip: string; kicker: string; check: string }
> = {
  emerald: {
    chip: 'bg-emerald-600/10 text-emerald-700',
    kicker: 'text-emerald-700',
    check: 'text-emerald-600',
  },
  amber: {
    chip: 'bg-[#D4A853]/15 text-[#A8791F]',
    kicker: 'text-[#A8791F]',
    check: 'text-[#C5963B]',
  },
  sky: {
    chip: 'bg-emerald-600/10 text-emerald-700',
    kicker: 'text-emerald-700',
    check: 'text-emerald-600',
  },
  violet: {
    chip: 'bg-amber-500/10 text-[#A8791F]',
    kicker: 'text-[#A8791F]',
    check: 'text-[#C5963B]',
  },
  rose: {
    chip: 'bg-emerald-600/10 text-emerald-700',
    kicker: 'text-emerald-700',
    check: 'text-emerald-600',
  },
  teal: {
    chip: 'bg-amber-500/10 text-[#A8791F]',
    kicker: 'text-[#A8791F]',
    check: 'text-[#C5963B]',
  },
}

// Dynamic 3D Hero
const PPDBHero = dynamic(
  () => import('@/components/ui/orbit-delivery-hero'),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-[80vh] flex flex-col items-center justify-center bg-[var(--bg)] text-emerald-900">
        <div className="w-12 h-12 border-3 border-emerald-600 border-t-[#D4A853] rounded-full animate-spin mb-4" />
        <p className="font-medium text-sm tracking-widest uppercase text-emerald-800/80 animate-pulse">
          Menyiapkan Dunia 3D Ar-Rahman…
        </p>
      </div>
    ),
  }
)

interface PpdbRowRecord {
  id?: string
  section?: string
  order?: number
  content?: Record<string, unknown> | null
}

interface PpdbClientViewProps {
  wave: ActivePpdbWave | null
  settings: Record<string, string>
  portalUrl?: string
  ppdbRows?: PpdbRowRecord[]
}

export default function PpdbClientView({
  wave,
  settings,
  portalUrl: propPortalUrl,
  ppdbRows = [],
}: PpdbClientViewProps) {
  const portalUrl = resolvePortalUrl(propPortalUrl || process.env.NEXT_PUBLIC_PORTAL_URL)
  const ppdb = buildSchedule(wave)

  const content = useMemo(() => {
    if (!ppdbRows || ppdbRows.length === 0) return STATIC_PPDB_CONTENT

    const heroRow = ppdbRows.find((r) => r.section === 'hero')
    const reqRows = ppdbRows
      .filter((r) => r.section === 'requirement')
      .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
    const stepRows = ppdbRows
      .filter((r) => r.section === 'step')
      .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
    const faqRows = ppdbRows
      .filter((r) => r.section === 'faq')
      .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
    const ctaRow = ppdbRows.find((r) => r.section === 'cta')

    const heroContent =
      heroRow?.content && typeof heroRow.content === 'object'
        ? (heroRow.content as Record<string, unknown>)
        : {}
    const ctaContent =
      ctaRow?.content && typeof ctaRow.content === 'object'
        ? (ctaRow.content as Record<string, unknown>)
        : {}

    const copy = {
      ...STATIC_PPDB_CONTENT.copy,
      ...(heroContent as Record<string, string>),
      ...(ctaContent as Record<string, string>),
    }

    const requirements =
      reqRows.length > 0
        ? reqRows.map((r, idx) => ({
            id: r.id || `req-${idx}`,
            icon: typeof r.content?.icon === 'string' ? r.content.icon : 'ShieldCheck',
            content: {
              order: r.order ?? idx + 1,
              accent: typeof r.content?.accent === 'string' ? r.content.accent : (idx % 2 === 0 ? 'emerald' : 'amber'),
              kicker: typeof r.content?.kicker === 'string' ? r.content.kicker : '',
              title: typeof r.content?.title === 'string' ? r.content.title : '',
              desc: typeof r.content?.desc === 'string' ? r.content.desc : '',
              items: Array.isArray(r.content?.items) ? (r.content.items as string[]) : [],
            },
          }))
        : STATIC_PPDB_CONTENT.requirements

    const steps =
      stepRows.length > 0
        ? stepRows.map((r, idx) => ({
            id: r.id || `step-${idx}`,
            content: {
              order: r.order ?? idx + 1,
              title: typeof r.content?.title === 'string' ? r.content.title : '',
              desc: typeof r.content?.desc === 'string' ? r.content.desc : '',
            },
          }))
        : STATIC_PPDB_CONTENT.steps

    const faqs =
      faqRows.length > 0
        ? faqRows.map((r, idx) => ({
            id: r.id || `faq-${idx}`,
            question: typeof r.content?.question === 'string' ? r.content.question : '',
            answer: typeof r.content?.answer === 'string' ? r.content.answer : '',
            category: typeof r.content?.category === 'string' ? r.content.category : '',
          }))
        : STATIC_PPDB_CONTENT.faqs

    return {
      copy,
      requirements,
      steps,
      faqs,
    }
  }, [ppdbRows])

  // General contact number from settings (fallback ke WhatsApp resmi Panitia PANDA/PPDB)
  const contactPhone = settings.phone || settings.contact_phone || '6289636219545'
  const whatsappNumber =
    settings.ppdb_whatsapp || settings.whatsapp || settings.whatsapp_number || contactPhone || '6289636219545'
  const cleanWa = whatsappNumber.replace(/\D/g, '')
  const waTarget = cleanWa.startsWith('0') ? `62${cleanWa.slice(1)}` : cleanWa
  const waConsultUrl = waTarget
    ? `https://wa.me/${waTarget}?text=${encodeURIComponent(
        'Assalamu’alaikum Panitia PPDB PTDARRAHMAN, saya ingin berkonsultasi mengenai pendaftaran santri baru.'
      )}`
    : '/contact'

  const registerPortalUrl = `${portalUrl.replace(/\/+$/, '')}/register`

  const heroCopy = {
    ...content.copy,
    hero_cta_href: '#info-section',
    hero_cta_label: content.copy.hero_cta_label || 'Pelajari Info PPDB',
    hero_register_href: registerPortalUrl,
    hero_register_label: content.copy.hero_register_label || 'Daftar Sekarang',
  }

  return (
    <div className="w-full min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* 3D Interactive Hero (offset for fixed Navbar) */}
      <section className="relative w-full pt-16 md:pt-20">
        <PPDBHero
          theme="auto"
          academicYear={ppdb.academicYear}
          copy={heroCopy}
          shirtColor={null}
          pantsColor={null}
          showBag={false}
          showStrap={false}
          showCap={true}
        />
      </section>

      {/* Visual Tear-off Divider */}
      <div className="relative" aria-hidden>
        <ShapeDividerDiagonal fill="var(--bg-secondary)" />
      </div>

      {/* Informasi Pendaftaran & Biaya Formulir (tanpa kuota/banner tutup palsu) */}
      <LiveWaveStatusBar
        wave={wave}
        portalUrl={portalUrl}
        whatsappNumber={whatsappNumber}
        contactPhone={contactPhone}
      />

      {/* Info PPDB Section */}
      <section
        id="info-section"
        className="pt-16 md:pt-24 pb-20 md:pb-28 px-4 sm:px-6 md:px-12 max-w-7xl mx-auto"
      >
        {/* 1. Persyaratan Pendaftaran */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false, amount: 0.2 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-3xl mx-auto mb-12 md:mb-14"
        >
          <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D4A853]" aria-hidden />
            {ppdb.academicYear ? `PPDB ${ppdb.academicYear}` : 'PPDB PTDARRAHMAN'}
          </span>
          <h2 className="mt-4 font-heading! text-2xl sm:text-3xl md:text-5xl font-bold tracking-tight text-emerald-950">
            {content.copy.requirements_title || 'Persyaratan Pendaftaran Santri Baru'}
          </h2>
          <p className="mt-4 text-[var(--text-secondary)] text-sm sm:text-base md:text-lg leading-relaxed whitespace-pre-line">
            {content.copy.requirements_desc}
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
          {content.requirements.map((card, idx) => {
            const Icon = ICON_MAP[resolveIconName(card.icon)]
            const accent = ACCENT_STYLES[pickAccent(card.content?.accent)]
            return (
              <motion.article
                key={card.id}
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: false, amount: 0.15 }}
                transition={{ duration: 0.6, delay: (idx % 2) * 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="group flex flex-col rounded-2xl border border-[var(--color-border)] bg-[var(--bg-elevated)] p-6 sm:p-7 md:p-9 transition-all duration-300 hover:border-emerald-700/30 hover:shadow-lg hover:shadow-emerald-950/5"
              >
                <div className="mb-5 flex items-center gap-3.5">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accent.chip}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  {card.content?.kicker && (
                    <span
                      className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${accent.kicker}`}
                    >
                      {card.content.kicker}
                    </span>
                  )}
                </div>

                <h3 className="font-heading! text-xl md:text-2xl font-bold text-[var(--text)]">
                  {card.content?.title}
                </h3>

                <p className="mt-3 text-sm md:text-[15px] leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">
                  {card.content?.desc}
                </p>

                {(card.content?.items?.length ?? 0) > 0 && (
                  <ul className="mt-6 space-y-3">
                    {(card.content?.items as string[])?.map((item: string) => (
                      <li
                        key={item}
                        className="flex items-start gap-3 text-sm text-[var(--text-secondary)]"
                      >
                        <CheckCircle2 className={`mt-0.5 h-4 w-4 shrink-0 ${accent.check}`} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </motion.article>
            )
          })}
        </div>

        {/* 2. Alur Pendaftaran PPDB Resmi */}
        <div className="mt-20 md:mt-28">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="text-center max-w-xl mx-auto mb-12 md:mb-14"
          >
            <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-700">
              {content.copy.alur_kicker}
            </span>
            <h3 className="mt-3 font-heading! text-2xl md:text-4xl font-bold tracking-tight text-emerald-950">
              {content.copy.alur_title}
            </h3>
            <p className="mt-2 text-xs md:text-sm text-[var(--text-secondary)]">
              Alur pendaftaran tuntas dan transparan, berakhir pada penandatanganan LoA digital resmi.
            </p>
          </motion.div>

          <ol className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {content.steps.map((step, idx) => (
              <motion.li
                key={step.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: false, amount: 0.15 }}
                transition={{ duration: 0.55, delay: (idx % 3) * 0.08, ease: [0.16, 1, 0.3, 1] }}
                className="relative rounded-2xl border border-[var(--color-border)] bg-[var(--bg-secondary)] p-6"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-700 text-white font-mono text-xs font-bold tracking-wider">
                    {idx + 1}
                  </span>
                  <span className="h-px flex-1 bg-[var(--color-border)]" aria-hidden />
                </div>
                <h4 className="mt-4 text-base font-bold text-[var(--text)]">
                  {step.content?.title}
                </h4>
                <p className="mt-2 text-xs md:text-sm leading-relaxed text-[var(--text-secondary)] whitespace-pre-line">
                  {step.content?.desc}
                </p>
              </motion.li>
            ))}
          </ol>
        </div>

        {/* 3. Struktur Biaya Pendidikan */}
        <FeeTransparencySection
          portalUrl={portalUrl}
          formFee={wave?.form_fee}
        />

        {/* 4. FAQ Accordion Section */}
        <PpdbFaqSection
          faqs={content.faqs}
          whatsappNumber={whatsappNumber}
          contactPhone={contactPhone}
        />

        {/* 5. Bottom CTA Banner (hanya CTA dengan fungsi & tujuan navigasi jelas) */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: false, amount: 0.2 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="mt-20 md:mt-28 rounded-3xl border border-emerald-400/20 bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-950 px-6 py-9 text-white sm:px-10 md:px-14 md:py-14 shadow-2xl"
        >
          <div className="flex flex-col items-center gap-8 lg:flex-row lg:justify-between">
            <div className="max-w-xl text-center lg:text-left">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4A853]/20 px-3 py-1 text-xs font-semibold text-[#E9C377] border border-[#D4A853]/30 mb-3">
                <Sparkles className="h-3.5 w-3.5" />
                Layanan Informasi Calon Santri
              </span>
              <h3 className="font-heading! text-2xl md:text-3xl font-bold tracking-tight">
                {content.copy.cta_title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-emerald-100/80 md:text-base whitespace-pre-line">
                {content.copy.cta_desc}
              </p>
            </div>

            <div className="flex w-full shrink-0 flex-col gap-3 sm:flex-row sm:justify-center lg:w-auto">
              <a
                href={waConsultUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-500 hover:bg-emerald-400 px-6 py-3.5 text-sm font-semibold text-emerald-950 transition-colors shadow-lg"
              >
                <MessageCircle className="h-4 w-4" />
                {content.copy.cta_primary_label || 'Hubungi Panitia (WhatsApp)'}
              </a>

              <a
                href={registerPortalUrl}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/30 px-6 py-3.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
              >
                Daftar Sekarang
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </motion.div>
      </section>
    </div>
  )
}
