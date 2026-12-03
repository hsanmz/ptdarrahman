'use client'

import { useMemo } from 'react'
import { cn } from '@/app/lib/utils'
import type { RowRecord } from './_types'

export interface UsedOrderOptions {
  excludeId?: string | null
  source?: 'column' | 'content'
  getLabel?: (row: RowRecord) => string
  filter?: (row: RowRecord) => boolean
}

function defaultRowLabel(row: RowRecord): string {
  const c = row.content ?? {}
  const raw =
    c.title ??
    c.name ??
    c.question ??
    c.eyebrow ??
    row.name ??
    row.question ??
    row.slug ??
    ''
  return String(raw).trim()
}

/**
 * Kumpulkan peta nomor urut yang sudah dipakai item lain (selain `excludeId`).
 * Nilai map berisi cuplikan judul/nama pemilik urutan agar admin langsung tahu.
 */
export function getUsedOrders(
  rows: RowRecord[],
  opts: UsedOrderOptions = {},
): Map<number, string> {
  const { excludeId, source = 'column', getLabel = defaultRowLabel, filter } = opts
  const used = new Map<number, string>()

  for (const row of rows) {
    if (excludeId && row.id === excludeId) continue
    if (filter && !filter(row)) continue

    const rawOrder = source === 'content' ? row.content?.order : row.order
    if (rawOrder === undefined || rawOrder === null || rawOrder === '') continue
    const n = Number(rawOrder)
    if (Number.isInteger(n) && n >= 0) {
      const label = getLabel(row).trim()
      const short = label.length > 32 ? `${label.slice(0, 32)}…` : label || 'Item lain'
      used.set(n, short)
    }
  }

  return used
}

/** Cari angka urutan terkecil (>= 1) yang belum dipakai item mana pun. */
export function getNextAvailableOrder(
  rows: RowRecord[],
  opts: UsedOrderOptions = {},
): number {
  const used = getUsedOrders(rows, opts)
  let candidate = 1
  while (used.has(candidate)) {
    candidate += 1
  }
  return candidate
}

/** Bangun daftar pilihan nomor urut 1..N (termasuk 0 jika sedang dipakai). */
export function buildOrderOptions(
  listLength: number,
  usedOrders: Map<number, string>,
  currentValue?: string | number | null,
): number[] {
  let maxUsed = 0
  for (const k of usedOrders.keys()) {
    if (k > maxUsed) maxUsed = k
  }
  const currentStr = currentValue === undefined || currentValue === null ? '' : String(currentValue).trim()
  const currentNum = currentStr === '' ? Number.NaN : Number(currentStr)
  const upper = Math.max(
    listLength + 5,
    maxUsed + 3,
    Number.isInteger(currentNum) ? currentNum + 2 : 1,
    10,
  )

  const list: number[] = []
  if (currentNum === 0 || usedOrders.has(0)) {
    list.push(0)
  }
  for (let i = 1; i <= upper; i += 1) {
    list.push(i)
  }
  return list
}

export interface OrderSelectFieldProps {
  id: string
  value: string
  onChange: (value: string) => void
  rows?: RowRecord[]
  excludeId?: string | null
  source?: 'column' | 'content'
  getLabel?: (row: RowRecord) => string
  filter?: (row: RowRecord) => boolean
  error?: string
  className?: string
  disabled?: boolean
  allowEmpty?: boolean
  'aria-describedby'?: string
}

export function OrderSelectField({
  id,
  value,
  onChange,
  rows = [],
  excludeId,
  source = 'column',
  getLabel,
  filter,
  error,
  className,
  disabled,
  allowEmpty = false,
  'aria-describedby': ariaDescribedBy,
}: OrderSelectFieldProps) {
  const usedOrders = useMemo(
    () => getUsedOrders(rows, { excludeId, source, getLabel, filter }),
    [rows, excludeId, source, getLabel, filter],
  )

  const options = useMemo(
    () => buildOrderOptions(rows.length, usedOrders, value),
    [rows.length, usedOrders, value],
  )

  return (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      aria-invalid={Boolean(error)}
      aria-describedby={ariaDescribedBy}
      className={cn(
        'h-11 w-full cursor-pointer rounded-xl border border-[var(--border)] bg-white/95 px-3 text-sm text-[var(--text)] transition-colors focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60',
        error && 'border-destructive focus:border-destructive focus:ring-destructive/20',
        className,
      )}
    >
      <option value="" disabled={!allowEmpty}>
        {allowEmpty ? '— Otomatis / tanpa urutan —' : '— Pilih nomor urutan —'}
      </option>
      {options.map((num) => {
        const takenBy = usedOrders.get(num)
        const isTaken = Boolean(takenBy)
        return (
          <option key={num} value={String(num)} disabled={isTaken}>
            {isTaken
              ? `Urutan ${num} (Sudah dipakai: ${takenBy})`
              : `Urutan ${num} — Tersedia`}
          </option>
        )
      })}
    </select>
  )
}
