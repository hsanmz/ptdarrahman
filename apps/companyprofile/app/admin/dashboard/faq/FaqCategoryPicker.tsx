'use client'

import { useMemo } from 'react'
import { CategoryPicker, type CategoryPickerOption } from '@/app/components/ui/CategoryPicker'
import { FAQ_CATEGORY_SUGGESTIONS, FAQ_CATEGORY_OTHER } from '@/app/lib/faq-categories'
import type { RowRecord } from '../_types'
import { FAQ_CATEGORY_MAX_LENGTH } from './faq-form'

interface Props {
  id: string
  value: string
  onChange: (value: string) => void
  error?: string
  faqList?: RowRecord[]
}

/**
 * Pemilih kategori FAQ bergaya Galeri: tidak ada kategori default bawaan,
 * daftar hanya berisi saran (termasuk kategori yang sudah pernah dibuat admin)
 * serta opsi "Buat Kategori Baru…" untuk menulis kategori sendiri secara bebas.
 */
export function FaqCategoryPicker({ id, value, onChange, error, faqList = [] }: Props) {
  const options = useMemo<CategoryPickerOption[]>(() => {
    const seen = new Set<string>()
    const merged: CategoryPickerOption[] = []

    // Masukkan kategori yang sudah pernah dibuat admin terlebih dahulu sebagai saran
    for (const row of faqList) {
      const cat = String(row.category ?? '').trim()
      if (!cat || cat === FAQ_CATEGORY_OTHER || seen.has(cat.toLowerCase())) continue
      seen.add(cat.toLowerCase())
      merged.push({ value: cat, label: cat })
    }

    // Tambahkan saran standar (yang belum ada) lalu opsi "Buat Kategori Baru…" di akhir
    for (const opt of FAQ_CATEGORY_SUGGESTIONS) {
      if (opt.value === FAQ_CATEGORY_OTHER) continue
      if (seen.has(opt.value.toLowerCase())) continue
      seen.add(opt.value.toLowerCase())
      merged.push(opt)
    }

    merged.push({ value: FAQ_CATEGORY_OTHER, label: 'Buat Kategori Baru…' })
    return merged
  }, [faqList])

  return (
    <CategoryPicker
      id={id}
      value={value}
      onChange={onChange}
      error={error}
      options={options}
      otherValue={FAQ_CATEGORY_OTHER}
      maxLength={FAQ_CATEGORY_MAX_LENGTH}
      required={false}
      label="Kategori (Opsional)"
      triggerPlaceholder="Pilih saran atau buat kategori baru"
      listboxAriaLabel="Saran kategori FAQ"
      searchAriaLabel="Cari saran kategori"
      searchPlaceholder="Cari saran kategori…"
      helpText="Tidak ada kategori default — pilih saran di atas atau buat kategori sendiri."
      customLabel="Nama Kategori Baru"
      customPlaceholder="Contoh: Beasiswa & Prestasi"
      customHelpText="Kategori buatan sendiri langsung tersimpan dan otomatis muncul sebagai saran berikutnya."
      paneClassName="faq-form-pane"
    />
  )
}
