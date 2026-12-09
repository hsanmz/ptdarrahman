export interface InfoSourceOption {
  value: string
  label: string
}

export const INFO_SOURCE_OPTIONS: InfoSourceOption[] = [
  { value: 'social_media', label: 'Media Sosial (Instagram / TikTok / Facebook / YouTube)' },
  { value: 'website_google', label: 'Website / Pencarian Google' },
  { value: 'referral', label: 'Rekomendasi Keluarga / Teman / Alumni' },
  { value: 'school_visit', label: 'Sosialisasi / Kunjungan Sekolah' },
  { value: 'banner_brochure', label: 'Spanduk / Brosur' },
  { value: 'other', label: 'Lainnya' },
]

export const INFO_SOURCE_SHORT_LABELS: Record<string, string> = {
  social_media: 'Media Sosial',
  website_google: 'Website / Google',
  referral: 'Rekomendasi Keluarga/Teman/Alumni',
  school_visit: 'Sosialisasi Sekolah',
  banner_brochure: 'Spanduk / Brosur',
  other: 'Lainnya',
}

export function formatInfoSource(source?: string | null, detail?: string | null): string {
  if (!source) return '-'
  const found = INFO_SOURCE_OPTIONS.find((opt) => opt.value === source)
  const baseLabel = found ? found.label : source
  if (source === 'other' && detail?.trim()) {
    return `${baseLabel} (${detail.trim()})`
  }
  return baseLabel
}
