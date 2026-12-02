'use client'

import React from 'react'
import {
  Calendar,
  ArrowRight,
  QrCode,
  MessageCircle,
  FileCheck2,
} from 'lucide-react'
import type { ActivePpdbWave } from '@/app/lib/ppdb'
import { formatTanggalIndo, parseApiDate } from '@/app/lib/ppdb'

interface LiveWaveStatusBarProps {
  wave: ActivePpdbWave | null
  portalUrl?: string
  whatsappNumber?: string
  contactPhone?: string
}

export default function LiveWaveStatusBar({
  wave,
  portalUrl = 'http://localhost:5174',
  whatsappNumber,
  contactPhone,
}: LiveWaveStatusBarProps) {
  const isOpen = Boolean(wave?.active || wave?.registration_open)

  const startDate = formatTanggalIndo(parseApiDate(wave?.registration_start_date))
  const endDate = formatTanggalIndo(parseApiDate(wave?.registration_end_date))
  const hasSchedule = Boolean(startDate && endDate)

  const formFeeText = wave?.form_fee
    ? new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
      }).format(wave.form_fee)
    : 'Rp 250.000'

  const cleanWa = (whatsappNumber || contactPhone || '').replace(/\D/g, '')
  const waTarget = cleanWa.startsWith('0') ? `62${cleanWa.slice(1)}` : cleanWa
  const waUrl = waTarget
    ? `https://wa.me/${waTarget}?text=${encodeURIComponent(
        'Assalamu’alaikum Panitia PPDB PTDARRAHMAN, saya ingin berkonsultasi mengenai pendaftaran santri baru.'
      )}`
    : '/contact'

  const registerUrl = `${portalUrl.replace(/\/+$/, '')}/register`

  return (
    <div className="relative mx-auto max-w-7xl px-4 sm:px-6 md:px-12 -mt-6 sm:-mt-10 md:-mt-14 z-20">
      <div className="overflow-hidden rounded-3xl border border-emerald-600/20 bg-[var(--bg-elevated)] shadow-2xl shadow-emerald-950/10 backdrop-blur-xl">
        {/* Top Accent Ribbon */}
        <div className="h-1.5 w-full bg-gradient-to-r from-emerald-600 via-[#D4A853] to-emerald-700" />

        <div className="p-5 sm:p-8 md:p-10">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            {/* Informasi Jadwal (hanya tampil jika tersedia) & Biaya Formulir */}
            <div className="space-y-2 min-w-0">
              {isOpen && (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-700 border border-emerald-500/20">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
                    </span>
                    Pendaftaran Dibuka
                  </span>
                  {wave?.academic_year && (
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Tahun Ajaran {wave.academic_year}
                    </span>
                  )}
                </div>
              )}

              <h3 className="font-heading! text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-emerald-950">
                {hasSchedule && wave?.name ? wave.name : 'Informasi Pendaftaran Santri Baru'}
              </h3>

              {hasSchedule ? (
                <p className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                  <Calendar className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    Periode Pendaftaran: <strong>{startDate} – {endDate}</strong>
                  </span>
                </p>
              ) : (
                <p className="flex items-start gap-2 text-sm text-[var(--text-secondary)]">
                  <FileCheck2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    Pendaftaran dilakukan secara online melalui portal resmi PPDB PTDARRAHMAN.
                  </span>
                </p>
              )}
            </div>

            {/* Biaya Formulir & CTA */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 shrink-0">
              <div className="flex flex-wrap items-center gap-4 bg-[var(--bg-secondary)] rounded-2xl px-5 py-4 border border-[var(--color-border)]">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
                    Biaya Formulir Pendaftaran
                  </span>
                  <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
                    <span className="font-heading! text-xl sm:text-2xl font-bold text-emerald-800">
                      {formFeeText}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold px-1.5 py-0.5">
                      <QrCode className="h-3 w-3" /> QRIS Instan
                    </span>
                  </div>
                  <span className="block text-[11px] text-[var(--text-muted)] mt-1">
                    Non-refundable
                  </span>
                </div>
              </div>

              {isOpen ? (
                <a
                  href={registerUrl}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-7 py-3.5 text-sm transition-all shadow-md shadow-emerald-900/15 hover:shadow-lg hover:-translate-y-0.5 whitespace-nowrap"
                >
                  Daftar Sekarang
                  <ArrowRight className="h-4 w-4" />
                </a>
              ) : (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-6 py-3.5 text-sm transition-all shadow-md hover:shadow-lg whitespace-nowrap"
                >
                  <MessageCircle className="h-4 w-4" />
                  Hubungi Panitia
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
