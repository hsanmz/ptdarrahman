import type { CategoryPickerOption } from '@/app/components/ui/CategoryPicker'

export const FAQ_CATEGORY_OTHER = 'Lainnya'

/**
 * Saran kategori awal (opsional, bukan pilihan wajib/default).
 * Admin bebas membuat kategori sendiri atau memilih dari daftar saran ini.
 */
export const FAQ_CATEGORY_SUGGESTIONS: CategoryPickerOption[] = [
  { value: 'Umum', label: 'Umum' },
  { value: 'Pendaftaran', label: 'Pendaftaran' },
  { value: "Tahfidz & Syar'i", label: "Tahfidz & Syar'i" },
  { value: 'Kurikulum Digital', label: 'Kurikulum Digital' },
  { value: 'Biaya & Pembayaran', label: 'Biaya & Pembayaran' },
  { value: 'Kehidupan Santri', label: 'Kehidupan Santri' },
  { value: 'Fasilitas', label: 'Fasilitas' },
  { value: FAQ_CATEGORY_OTHER, label: 'Buat Kategori Baru…' },
]
