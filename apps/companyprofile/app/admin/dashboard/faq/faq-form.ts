import type { FormState, RowRecord } from '../_types'

export const FAQ_CATEGORY_MAX_LENGTH = 100

export interface FaqFormValues {
  question: string
  answer: string
  category: string
  order: string
}

/**
 * Kumpulkan peta urutan yang sudah dipakai FAQ lain (selain `excludeId`).
 * Nilai map berisi cuplikan pertanyaan pemilik urutan agar admin langsung tahu.
 */
export function getUsedFaqOrders(
  faqList: RowRecord[],
  excludeId?: string | null,
): Map<number, string> {
  const used = new Map<number, string>()
  for (const row of faqList) {
    if (excludeId && row.id === excludeId) continue
    const n = Number(row.order)
    if (Number.isInteger(n) && n >= 0) {
      const q = String(row.question ?? '').trim()
      used.set(n, q.length > 36 ? `${q.slice(0, 36)}…` : q || 'FAQ lain')
    }
  }
  return used
}

/** Cari angka urutan terkecil (>= 1) yang belum dipakai FAQ mana pun. */
export function getNextAvailableFaqOrder(
  faqList: RowRecord[],
  excludeId?: string | null,
): number {
  const used = getUsedFaqOrders(faqList, excludeId)
  let candidate = 1
  while (used.has(candidate)) {
    candidate += 1
  }
  return candidate
}

export function readFaqForm(formData: FormState): FaqFormValues {
  return {
    question: String(formData.question ?? ''),
    answer: String(formData.answer ?? ''),
    category: String(formData.category ?? '').trim(),
    order:
      formData.order === undefined || formData.order === null
        ? ''
        : String(formData.order).trim(),
  }
}

export function validateFaqForm(
  values: FaqFormValues,
  usedOrders: Map<number, string>,
): Record<string, string> {
  const errors: Record<string, string> = {}

  if (!values.question.trim()) {
    errors.question = 'Pertanyaan wajib diisi.'
  }
  if (!values.answer.trim()) {
    errors.answer = 'Jawaban wajib diisi.'
  }

  const category = values.category.trim()
  if (category.length > FAQ_CATEGORY_MAX_LENGTH) {
    errors.category = `Kategori maksimal ${FAQ_CATEGORY_MAX_LENGTH} karakter.`
  }

  const orderNum = Number(values.order)
  if (!values.order.trim() || !Number.isInteger(orderNum) || orderNum < 0) {
    errors.order = 'Pilih urutan tampilan yang valid.'
  } else if (usedOrders.has(orderNum)) {
    errors.order = `Urutan ${orderNum} sudah dipakai oleh FAQ lain.`
  }

  return errors
}

export function buildFaqPayload(formData: FormState): Record<string, unknown> {
  const values = readFaqForm(formData)
  const orderNum = Number(values.order)
  return {
    question: values.question.trim(),
    answer: values.answer.trim(),
    category: values.category.trim() || null,
    order: Number.isInteger(orderNum) && orderNum >= 0 ? orderNum : 1,
  }
}
