'use client'

import { useState } from 'react'
import type { ChangeEvent } from 'react'
import {
  AlignCenter, AlignLeft, AlignRight, ImagePlus, Link2, Loader2, Upload, X,
} from 'lucide-react'
import * as api from '@/app/lib/api'
import { IMAGE_ACCEPT, resolveImageSrc, validateImageFile } from '@/app/lib/image-file'
import {
  isSafeImageUrl,
  type ImageAlign,
  type ImageSize,
  type ImageSpace,
} from '@/app/lib/rich-text'
import { cn } from '@/app/lib/utils'

export interface ImageDialogData {
  src: string
  alt: string
  caption: string
  align: ImageAlign
  size: ImageSize
  space: ImageSpace
  widthPercent?: string
}

interface ImageDialogProps {
  initial?: Partial<ImageDialogData>
  isEditing?: boolean
  onSubmit: (data: ImageDialogData) => void
  onClose: () => void
}

const SIZE_OPTIONS: { value: ImageSize; label: string; hint: string }[] = [
  { value: 'small', label: 'Small', hint: '35%' },
  { value: 'medium', label: 'Medium', hint: '60%' },
  { value: 'large', label: 'Large', hint: '80%' },
  { value: 'full', label: 'Full Width', hint: '100%' },
]

const ALIGN_OPTIONS: { value: ImageAlign; label: string; icon: typeof AlignLeft }[] = [
  { value: 'left', label: 'Kiri', icon: AlignLeft },
  { value: 'center', label: 'Tengah', icon: AlignCenter },
  { value: 'right', label: 'Kanan', icon: AlignRight },
]

const SPACE_OPTIONS: { value: ImageSpace; label: string }[] = [
  { value: 'compact', label: 'Rapat' },
  { value: 'normal', label: 'Normal' },
  { value: 'relaxed', label: 'Lega' },
]

/**
 * Dialog sisipkan / sunting gambar artikel pada RichTextEditor.
 * Mendukung upload ke server (`/companyprofile/upload`), URL gambar,
 * preview, alt text, caption, alignment, ukuran preset, dan jarak ke teks.
 */
export function ImageDialog({ initial, isEditing = false, onSubmit, onClose }: ImageDialogProps) {
  const [mode, setMode] = useState<'upload' | 'url'>(initial?.src ? 'url' : 'upload')
  const [src, setSrc] = useState(initial?.src ?? '')
  const [alt, setAlt] = useState(initial?.alt ?? '')
  const [caption, setCaption] = useState(initial?.caption ?? '')
  const [align, setAlign] = useState<ImageAlign>(initial?.align ?? 'center')
  const [size, setSize] = useState<ImageSize>(initial?.size === 'custom' ? 'medium' : (initial?.size ?? 'large'))
  const [space, setSpace] = useState<ImageSpace>(initial?.space ?? 'normal')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    const validationError = validateImageFile(file)
    if (validationError) {
      setError(validationError)
      return
    }

    setError('')
    setUploading(true)
    try {
      const uploadedUrl = await api.uploadImage(file, 'news')
      setSrc(uploadedUrl)
      if (!alt.trim()) {
        const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim()
        if (baseName) setAlt(baseName)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah gambar.')
    } finally {
      setUploading(false)
    }
  }

  function handleSave() {
    const cleanSrc = src.trim()
    if (!isSafeImageUrl(cleanSrc)) {
      setError('Masukkan atau unggah gambar yang valid (https://, http://, atau /uploads/...).')
      return
    }
    onSubmit({
      src: cleanSrc,
      alt: alt.trim(),
      caption: caption.trim(),
      align,
      size,
      space,
    })
  }

  const previewUrl = src ? resolveImageSrc(src) : ''

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !uploading) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? 'Sunting Gambar Artikel' : 'Sisipkan Gambar Artikel'}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border)] bg-white p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-subtle)] text-[var(--accent)]">
              <ImagePlus className="h-4 w-4" />
            </span>
            {isEditing ? 'Sunting & Atur Gambar' : 'Sisipkan Gambar Artikel'}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            aria-label="Tutup dialog gambar"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-secondary)] hover:text-[var(--text)] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Upload / URL */}
        <div className="mb-4 inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] p-1">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
              mode === 'upload' ? 'bg-white text-[var(--text)] shadow-sm' : 'text-[var(--text-secondary)]',
            )}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Gambar
          </button>
          <button
            type="button"
            onClick={() => setMode('url')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
              mode === 'url' ? 'bg-white text-[var(--text)] shadow-sm' : 'text-[var(--text-secondary)]',
            )}
          >
            <Link2 className="h-3.5 w-3.5" />
            URL Gambar
          </button>
        </div>

        <div className="space-y-4">
          {mode === 'upload' ? (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--border)] bg-[var(--bg-secondary)]/50 px-4 py-5 text-center transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-subtle)]/30">
              {uploading ? (
                <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
              ) : (
                <Upload className="h-6 w-6 text-[var(--accent)]" />
              )}
              <div className="text-xs font-semibold text-[var(--text)]">
                {uploading ? 'Mengompresi & mengunggah gambar…' : 'Pilih gambar dari komputer'}
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                JPG, PNG, WEBP, atau GIF · Maksimal 10 MB
              </p>
              <input
                type="file"
                accept={IMAGE_ACCEPT}
                onChange={handleFileSelect}
                disabled={uploading}
                className="hidden"
              />
            </label>
          ) : (
            <div>
              <label htmlFor="rte-image-url" className="mb-1 block text-xs font-semibold text-[var(--text)]">
                URL Gambar
              </label>
              <input
                id="rte-image-url"
                type="url"
                value={src}
                onChange={(e) => {
                  setSrc(e.target.value)
                  if (error) setError('')
                }}
                placeholder="https://... atau /uploads/..."
                className="h-10 w-full rounded-xl border border-[var(--border)] bg-white px-3 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 focus:outline-none"
              />
            </div>
          )}

          {previewUrl && (
            <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)]/40 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt={alt || 'Preview gambar'}
                className="mx-auto max-h-48 w-auto rounded-lg object-contain"
              />
            </div>
          )}

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rte-image-alt" className="mb-1 block text-xs font-semibold text-[var(--text)]">
                Alternative Text (Alt Text)
              </label>
              <input
                id="rte-image-alt"
                type="text"
                value={alt}
                onChange={(e) => setAlt(e.target.value)}
                placeholder="Deskripsi singkat gambar untuk aksesibilitas"
                className="h-9 w-full rounded-xl border border-[var(--border)] bg-white px-3 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rte-image-caption" className="mb-1 block text-xs font-semibold text-[var(--text)]">
                Caption Gambar
              </label>
              <input
                id="rte-image-caption"
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Keterangan di bawah gambar (opsional)"
                className="h-9 w-full rounded-xl border border-[var(--border)] bg-white px-3 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text)]">Posisi</span>
              <div className="flex gap-1">
                {ALIGN_OPTIONS.map((opt) => {
                  const Icon = opt.icon
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setAlign(opt.value)}
                      title={opt.label}
                      className={cn(
                        'flex flex-1 items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-medium transition-colors',
                        align === opt.value
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                          : 'border-[var(--border)] bg-white text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="sm:col-span-2">
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text)]">Ukuran</span>
              <div className="grid grid-cols-4 gap-1">
                {SIZE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSize(opt.value)}
                    className={cn(
                      'rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors',
                      size === opt.value
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : 'border-[var(--border)] bg-white text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[var(--text)]">Jarak terhadap Teks</span>
            <div className="grid grid-cols-3 gap-1.5">
              {SPACE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSpace(opt.value)}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                    space === opt.value
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)] bg-white text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="rounded-xl border border-[var(--border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-secondary)] disabled:opacity-40"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={uploading || !src.trim()}
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {isEditing ? 'Simpan Gambar' : 'Sisipkan ke Artikel'}
          </button>
        </div>
      </div>
    </div>
  )
}
