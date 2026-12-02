import { describe, it, expect } from 'vitest'

import {
  ACCENT_KEYS,
  STATIC_PPDB_CONTENT,
  STATIC_PPDB_COPY,
  pickAccent,
  resolveIconName,
} from '../lib/ppdbContent'

describe('resolveIconName — nama ikon lucide', () => {
  it('cocok tanpa peduli huruf besar/kecil dan spasi', () => {
    expect(resolveIconName('award')).toBe('Award')
    expect(resolveIconName('  BOOKOPEN ')).toBe('BookOpen')
  })

  it('jatuh ke Sparkles untuk nama tak dikenal / kosong', () => {
    expect(resolveIconName('IkonAjaib')).toBe('Sparkles')
    expect(resolveIconName('')).toBe('Sparkles')
    expect(resolveIconName(null)).toBe('Sparkles')
  })
})

describe('pickAccent — warna aksen kartu persyaratan', () => {
  it('mengembalikan aksen yang dikenal', () => {
    for (const key of ACCENT_KEYS) {
      expect(pickAccent(key)).toBe(key)
    }
    expect(pickAccent('AMBER')).toBe('amber')
  })

  it('jatuh ke emerald untuk aksen tak dikenal', () => {
    expect(pickAccent('merah-neon')).toBe('emerald')
    expect(pickAccent(undefined)).toBe('emerald')
  })
})

describe('STATIC_PPDB_CONTENT — konten statis halaman /ppdb', () => {
  it('memuat persyaratan, alur pendaftaran, dan FAQ tanpa bergantung pada CMS/API', () => {
    expect(STATIC_PPDB_CONTENT.requirements).toHaveLength(2)
    expect(STATIC_PPDB_CONTENT.steps).toHaveLength(5)
    expect(STATIC_PPDB_CONTENT.faqs.length).toBeGreaterThan(0)
    for (const step of STATIC_PPDB_CONTENT.steps) {
      expect(step.content?.title).toBeTruthy()
      expect(step.content?.desc).toBeTruthy()
    }
    for (const req of STATIC_PPDB_CONTENT.requirements) {
      expect(req.content?.title).toBeTruthy()
      expect(req.content?.items?.length).toBeGreaterThan(0)
    }
  })

  it('urutan item statis sudah naik dan konsisten', () => {
    for (const group of [STATIC_PPDB_CONTENT.requirements, STATIC_PPDB_CONTENT.steps]) {
      for (let i = 0; i < group.length; i += 1) {
        expect(group[i].content?.order).toBe(i + 1)
      }
    }
  })

  it('tidak lagi mengandung entitas HTML &apos; yang bocor', () => {
    const serialized = JSON.stringify(STATIC_PPDB_CONTENT)
    expect(serialized).not.toContain('&apos;')
  })
})

describe('STATIC_PPDB_COPY — teks seksi & CTA', () => {
  it('memuat copy hero 3D lengkap tanpa CTA portal login yang tidak jelas', () => {
    expect(STATIC_PPDB_COPY.hero_title).toContain('Ahli Teknologi')
    expect(STATIC_PPDB_COPY.hero_desc).toBeTruthy()
    expect(STATIC_PPDB_COPY.hero_cta_href).toBe('#info-section')
    expect(STATIC_PPDB_COPY.hero_register_href).toBe('/register')
  })
})
