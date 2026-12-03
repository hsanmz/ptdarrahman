'use client'

import {
  AlignCenter, AlignLeft, AlignRight, Pencil, Trash2,
} from 'lucide-react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { ImageAlign, ImageSize, ImageSpace } from '@/app/lib/rich-text'
import { cn } from '@/app/lib/utils'

export interface SelectedFigureRect {
  top: number
  left: number
  width: number
  height: number
}

export interface SelectedFigureMeta {
  align: ImageAlign
  size: ImageSize
  space: ImageSpace
  widthPercent?: string
}

interface ImageFloatingBarProps {
  rect: SelectedFigureRect
  meta: SelectedFigureMeta
  onAlign: (align: ImageAlign) => void
  onSize: (size: ImageSize) => void
  onSpace: (space: ImageSpace) => void
  onEdit: () => void
  onDelete: () => void
  onResizeStart: (e: ReactPointerEvent<HTMLButtonElement>) => void
}

/**
 * Overlay seleksi, resize handle, dan floating toolbar untuk gambar terpilih
 * di dalam RichTextEditor. Dirender di luar DOM `contentEditable` agar HTML
 * artikel yang tersimpan tetap bersih tanpa elemen kontrol editor.
 */
export function ImageFloatingBar({
  rect,
  meta,
  onAlign,
  onSize,
  onSpace,
  onEdit,
  onDelete,
  onResizeStart,
}: ImageFloatingBarProps) {
  const toolbarTop = rect.top > 56 ? rect.top - 46 : rect.top + rect.height + 8

  return (
    <>
      {/* Kotak seleksi + handle ubah ukuran */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-20 rounded-xl ring-2 ring-[var(--accent)] ring-offset-1"
        style={{
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        }}
      >
        <button
          type="button"
          title="Tarik untuk mengubah ukuran gambar"
          aria-label="Ubah ukuran gambar"
          onPointerDown={onResizeStart}
          className="pointer-events-auto absolute -right-2 -bottom-2 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-[var(--accent)] shadow-md transition-transform hover:scale-125"
        />
      </div>

      {/* Floating toolbar aksi cepat */}
      <div
        role="toolbar"
        aria-label="Pengaturan gambar terpilih"
        onMouseDown={(e) => e.preventDefault()}
        className="absolute z-30 flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border)] bg-white/95 px-2 py-1.5 shadow-lg backdrop-blur-sm"
        style={{
          top: Math.max(8, toolbarTop),
          left: Math.max(8, rect.left),
          maxWidth: 'calc(100% - 16px)',
        }}
      >
        <div className="flex items-center gap-0.5 border-r border-[var(--border)] pr-1.5">
          {([
            { v: 'left', icon: AlignLeft, label: 'Rata kiri' },
            { v: 'center', icon: AlignCenter, label: 'Rata tengah' },
            { v: 'right', icon: AlignRight, label: 'Rata kanan' },
          ] as const).map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.v}
                type="button"
                title={item.label}
                aria-label={item.label}
                onClick={() => onAlign(item.v)}
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-secondary)]',
                  meta.align === item.v && 'bg-[var(--accent)] text-white hover:bg-[var(--accent)]',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-0.5 border-r border-[var(--border)] pr-1.5">
          {([
            { v: 'small', label: 'S', title: 'Small (35%)' },
            { v: 'medium', label: 'M', title: 'Medium (60%)' },
            { v: 'large', label: 'L', title: 'Large (80%)' },
            { v: 'full', label: 'Full', title: 'Full Width (100%)' },
          ] as const).map((item) => (
            <button
              key={item.v}
              type="button"
              title={item.title}
              onClick={() => onSize(item.v)}
              className={cn(
                'h-7 rounded-lg px-2 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-secondary)]',
                meta.size === item.v && 'bg-[var(--accent)] text-white hover:bg-[var(--accent)]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Jarak gambar"
          title="Jarak gambar terhadap teks"
          value={meta.space}
          onChange={(e) => onSpace(e.target.value as ImageSpace)}
          className="h-7 rounded-lg border border-[var(--border)] bg-white px-1.5 text-[11px] font-medium text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
        >
          <option value="compact">Rapat</option>
          <option value="normal">Normal</option>
          <option value="relaxed">Lega</option>
        </select>

        <button
          type="button"
          title="Sunting caption, alt text, atau ganti gambar"
          aria-label="Sunting gambar"
          onClick={onEdit}
          className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] bg-white px-2 text-[11px] font-semibold text-[var(--text)] transition-colors hover:bg-[var(--bg-secondary)]"
        >
          <Pencil className="h-3 w-3" />
          Edit
        </button>

        <button
          type="button"
          title="Hapus gambar"
          aria-label="Hapus gambar"
          onClick={onDelete}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-red-600 transition-colors hover:bg-red-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </>
  )
}
