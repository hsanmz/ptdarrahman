'use client'

import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  AlertTriangle,
  FileText,
  HelpCircle,
  ListOrdered,
  Save,
  ShieldCheck,
  Tag,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import * as api from '@/app/lib/api'
import { cn } from '@/app/lib/utils'
import { isFormDirty, UNSAVED_CHANGES_CONFIRM } from '@/app/lib/form-dirty'
import { toast } from '@/app/components/ui/AdminToast'
import { confirm } from '@/app/components/ui/AdminConfirm'
import { Button } from '@/app/components/ui/Button'
import { Label } from '@/app/components/ui/Label'
import { Textarea } from '@/app/components/ui/Textarea'
import { Dialog, DialogContent, DialogTitle } from '@/app/components/ui/Dialog'
import { TABS } from '../_constants'
import { errorMessage } from '../_types'
import type { FormState, RowRecord } from '../_types'
import {
  buildFaqPayload,
  getUsedFaqOrders,
  readFaqForm,
  validateFaqForm,
  type FaqFormValues,
} from './faq-form'
import { FaqCategoryPicker } from './FaqCategoryPicker'

interface Props {
  mode: 'create' | 'edit'
  activeTab: string
  editingItem: RowRecord | null
  formData: FormState
  setFormData: (fd: FormState) => void
  onClose: () => void
  onSaved: () => void
  faqList: RowRecord[]
}

const FIELD_CLASS =
  'h-11 w-full rounded-xl border border-[var(--border)] bg-white/90 px-3 text-sm text-[var(--text)] transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 focus:outline-none'

const TEXTAREA_CLASS =
  'resize-y rounded-xl border-[var(--border)] bg-white/90 leading-relaxed placeholder:text-[var(--text-muted)] focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/20 focus-visible:ring-offset-0'

const FIELD_IDS: Record<string, string> = {
  question: 'faq-question',
  answer: 'faq-answer',
  category: 'faq-category',
  order: 'faq-order',
}

function FormBlock({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-white/80 bg-white/75 p-4 shadow-2xs sm:p-5 space-y-4">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)]/10 text-[var(--accent)]">
          <Icon className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[var(--text)]">{title}</h3>
          <p className="text-[11px] text-[var(--text-muted)]">{description}</p>
        </div>
      </div>
      <div className="space-y-3.5">{children}</div>
    </section>
  )
}

export function FaqFormDialog({
  mode,
  activeTab,
  editingItem,
  formData,
  setFormData,
  onClose,
  onSaved,
  faqList,
}: Props) {
  const [saving, setSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [serverError, setServerError] = useState('')
  const [initialFormData] = useState<FormState>(formData)

  const isDirty = isFormDirty(formData, initialFormData)
  const values = readFaqForm(formData)
  const endpoint = TABS.find((tab) => tab.key === activeTab)?.endpoint ?? '/faq'

  const usedOrders = useMemo(
    () => getUsedFaqOrders(faqList, editingItem?.id ?? null),
    [faqList, editingItem?.id],
  )

  const orderOptions = useMemo(() => {
    let maxUsed = 0
    for (const k of usedOrders.keys()) {
      if (k > maxUsed) maxUsed = k
    }
    const currentNum = Number(values.order)
    const upper = Math.max(
      faqList.length + 5,
      maxUsed + 3,
      Number.isInteger(currentNum) ? currentNum + 2 : 1,
      10,
    )
    const list: number[] = []
    // Pertahankan 0 hanya jika data yang sedang diedit atau data lama memakai 0
    if (currentNum === 0 || usedOrders.has(0)) {
      list.push(0)
    }
    for (let i = 1; i <= upper; i += 1) {
      list.push(i)
    }
    return list
  }, [faqList.length, usedOrders, values.order])

  function update(patch: Partial<FormState>) {
    setFormData({ ...formData, ...patch })
    if (serverError) setServerError('')
  }

  function clearFieldError(name: string) {
    setFieldErrors((prev) => {
      if (!(name in prev)) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  function updateValues(patch: Partial<FaqFormValues>) {
    const next: Partial<FormState> = {}
    if (patch.question !== undefined) {
      next.question = patch.question
      clearFieldError('question')
    }
    if (patch.answer !== undefined) {
      next.answer = patch.answer
      clearFieldError('answer')
    }
    if (patch.category !== undefined) {
      next.category = patch.category
      clearFieldError('category')
    }
    if (patch.order !== undefined) {
      next.order = patch.order
      clearFieldError('order')
    }
    update(next)
  }

  function focusField(name: string) {
    const id = FIELD_IDS[name]
    if (id) document.getElementById(id)?.focus()
  }

  async function requestClose() {
    if (saving) return
    if (!isDirty) {
      onClose()
      return
    }
    const discard = await confirm(UNSAVED_CHANGES_CONFIRM)
    if (discard) onClose()
  }

  async function handleSave() {
    if (saving) return

    const errors = validateFaqForm(values, usedOrders)
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setServerError('')
      focusField(Object.keys(errors)[0])
      toast('error', 'Periksa lagi kolom yang ditandai merah.')
      return
    }

    setFieldErrors({})
    setServerError('')
    setSaving(true)

    try {
      const payload = buildFaqPayload(formData)
      if (mode === 'create') {
        await api.createItem(endpoint, payload)
      } else if (editingItem) {
        await api.updateItem(`${endpoint}/${editingItem.id}`, payload)
      }
      toast('success', mode === 'create' ? 'FAQ berhasil ditambahkan' : 'FAQ berhasil diperbarui')
      onSaved()
      onClose()
    } catch (err: unknown) {
      const message = errorMessage(err, 'Gagal menyimpan FAQ.')
      setServerError(message)
      toast('error', message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) void requestClose() }}>
      <DialogContent
        className="flex h-[min(90dvh,880px)] max-h-[90dvh] w-[calc(100vw-1rem)] max-w-5xl flex-col gap-0 overflow-hidden rounded-2xl border-white/70 bg-[var(--bg-elevated)]/95 p-0 shadow-[0_24px_80px_-24px_rgba(15,60,40,0.45)] backdrop-blur-xl sm:w-[calc(100vw-1.5rem)] sm:rounded-2xl"
        aria-describedby="faq-form-description"
      >
        {/* ── Header tetap ── */}
        <div className="relative shrink-0 overflow-hidden border-b border-[var(--border)]/70 bg-gradient-to-r from-[var(--accent-subtle)] via-white/50 to-[var(--accent-gold)]/10 px-5 py-4 pr-14 sm:px-6">
          <div className="pointer-events-none absolute -top-10 -right-8 h-28 w-28 rounded-full bg-[var(--accent-gold)]/20 blur-2xl" />
          <div className="relative flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[var(--accent)] to-[#145337] text-white shadow-[0_10px_24px_-8px_rgba(26,107,71,0.55)]">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.18em] text-[var(--accent)]/75 uppercase">
                {mode === 'create' ? 'Konten Baru' : 'Perbarui Konten'}
              </p>
              <DialogTitle className="mt-0.5 truncate font-heading text-lg font-bold leading-snug text-[var(--text)]">
                {mode === 'create' ? 'Tambah FAQ Pesantren' : 'Edit FAQ Pesantren'}
              </DialogTitle>
              <p id="faq-form-description" className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                {mode === 'create'
                  ? 'Kelola pertanyaan dan jawaban umum seputar Pesantren Tahfidz Qur\'an dan Digital Ar-Rahman.'
                  : 'Perbarui pertanyaan, jawaban, kategori, dan urutan tampilan FAQ.'}
              </p>
            </div>
          </div>
        </div>

        {/* ── Body ── */}
        <div className="faq-form-pane min-h-0 flex-1 overflow-y-auto bg-[var(--bg-secondary)]/35 lg:overflow-hidden">
          <div className="grid min-h-0 grid-cols-1 lg:h-full lg:grid-cols-[minmax(0,1fr)_22rem]">
            {/* Kolom kiri: Pertanyaan & Jawaban */}
            <div className="faq-form-pane min-w-0 space-y-5 px-5 py-5 sm:px-6 lg:min-h-0 lg:overflow-y-auto lg:py-6">
              <FormBlock
                icon={FileText}
                title="Pertanyaan & Jawaban"
                description="Gunakan bahasa yang jelas untuk calon santri dan orang tua/wali."
              >
                <div className="space-y-1.5">
                  <Label
                    htmlFor={FIELD_IDS.question}
                    className="text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase"
                  >
                    Pertanyaan <span className="text-destructive">*</span>
                  </Label>
                  <input
                    id={FIELD_IDS.question}
                    type="text"
                    autoComplete="off"
                    value={values.question}
                    onChange={(event) => updateValues({ question: event.target.value })}
                    placeholder="Contoh: Bagaimana tahapan pendaftaran santri baru di PTDARRAHMAN?"
                    className={cn(
                      FIELD_CLASS,
                      fieldErrors.question && 'border-destructive focus:border-destructive focus:ring-destructive/20',
                    )}
                  />
                  {fieldErrors.question && (
                    <p role="alert" className="text-[11px] font-medium text-destructive">
                      {fieldErrors.question}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor={FIELD_IDS.answer}
                    className="text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase"
                  >
                    Jawaban <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    id={FIELD_IDS.answer}
                    rows={8}
                    value={values.answer}
                    onChange={(event) => updateValues({ answer: event.target.value })}
                    placeholder="Tuliskan penjelasan lengkap yang menjawab pertanyaan wali santri..."
                    className={cn(
                      TEXTAREA_CLASS,
                      'min-h-[13rem]',
                      fieldErrors.answer && 'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
                    )}
                  />
                  {fieldErrors.answer ? (
                    <p role="alert" className="text-[11px] font-medium text-destructive">
                      {fieldErrors.answer}
                    </p>
                  ) : (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Baris baru dipertahankan saat ditampilkan di halaman FAQ publik.
                    </p>
                  )}
                </div>
              </FormBlock>
            </div>

            {/* Kolom kanan: Kategori & Urutan Tampilan */}
            <aside className="faq-form-pane h-auto min-w-0 border-t border-[var(--border)]/60 bg-white/55 px-5 py-5 sm:px-6 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:border-t-0 lg:border-l lg:py-6">
              <div className="space-y-5">
                <FormBlock
                  icon={Tag}
                  title="Pengelompokan FAQ"
                  description="Batasi topik FAQ agar rapi dan mudah ditelusuri."
                >
                  <FaqCategoryPicker
                    id={FIELD_IDS.category}
                    value={values.category}
                    onChange={(category) => updateValues({ category })}
                    error={fieldErrors.category}
                    faqList={faqList}
                  />
                </FormBlock>

                <FormBlock
                  icon={ListOrdered}
                  title="Urutan Tampilan"
                  description="Setiap FAQ memiliki nomor urut unik agar tidak saling bertabrakan."
                >
                  <div className="space-y-1.5">
                    <Label
                      htmlFor={FIELD_IDS.order}
                      className="text-xs font-semibold tracking-wider text-[var(--text-secondary)] uppercase"
                    >
                      Pilih Nomor Urut <span className="text-destructive">*</span>
                    </Label>
                    <select
                      id={FIELD_IDS.order}
                      value={values.order}
                      onChange={(event) => updateValues({ order: event.target.value })}
                      className={cn(
                        FIELD_CLASS,
                        'cursor-pointer',
                        fieldErrors.order && 'border-destructive focus:border-destructive focus:ring-destructive/20',
                      )}
                    >
                      <option value="" disabled>
                        — Pilih nomor urutan —
                      </option>
                      {orderOptions.map((num) => {
                        const takenBy = usedOrders.get(num)
                        const isTaken = Boolean(takenBy)
                        return (
                          <option key={num} value={String(num)} disabled={isTaken}>
                            {isTaken ? `Urutan ${num} (Sudah dipakai: ${takenBy})` : `Urutan ${num} — Tersedia`}
                          </option>
                        )
                      })}
                    </select>
                    {fieldErrors.order ? (
                      <p role="alert" className="text-[11px] font-medium text-destructive">
                        {fieldErrors.order}
                      </p>
                    ) : (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Nomor yang sudah dipakai FAQ lain otomatis dinonaktifkan agar tidak ada urutan ganda.
                      </p>
                    )}
                  </div>
                </FormBlock>
              </div>
            </aside>
          </div>
        </div>

        {/* ── Footer tetap ── */}
        <div className="shrink-0 border-t border-[var(--border)]/70 bg-white/95 px-5 py-3.5 sm:px-6">
          {serverError && (
            <p
              role="alert"
              className="mb-2.5 flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-600"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{serverError}</span>
            </p>
          )}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            {isDirty ? (
              <p className="flex items-center gap-1.5 text-xs font-medium text-amber-600">
                <AlertTriangle className="h-3.5 w-3.5" />
                Perubahan belum disimpan
              </p>
            ) : (
              <p className="hidden items-center gap-1.5 text-xs text-[var(--text-muted)] sm:flex">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
                FAQ tersinkron otomatis ke halaman publik.
              </p>
            )}
            <div className="flex w-full justify-end gap-2.5 sm:w-auto">
              <Button
                type="button"
                variant="ghost"
                onClick={() => void requestClose()}
                disabled={saving}
                className="h-10 rounded-xl"
              >
                Batal
              </Button>
              <Button
                type="button"
                onClick={() => void handleSave()}
                loading={saving}
                disabled={saving}
                className="h-10 min-w-[140px] gap-2 rounded-xl"
              >
                {!saving && <Save className="h-4 w-4" />}
                {saving ? 'Menyimpan...' : mode === 'create' ? 'Simpan FAQ' : 'Simpan Perubahan'}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
