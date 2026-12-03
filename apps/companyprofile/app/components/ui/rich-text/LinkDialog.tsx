'use client'

import { useState } from 'react'
import { Link2, Trash2, X } from 'lucide-react'
import { isSafeUrl } from '@/app/lib/rich-text'

export interface LinkDialogInitial {
  text: string
  url: string
  isEditing: boolean
}

interface LinkDialogProps {
  initial: LinkDialogInitial
  onSubmit: (data: { text: string; url: string }) => void
  onUnlink?: () => void
  onClose: () => void
}

/**
 * Dialog sisipkan / sunting tautan pada RichTextEditor.
 * Menggantikan `window.prompt` agar penulis dapat mengatur teks tautan custom,
 * menyunting URL, atau menghapus tautan dengan aman.
 */
export function LinkDialog({ initial, onSubmit, onUnlink, onClose }: LinkDialogProps) {
  const [text, setText] = useState(initial.text)
  const [url, setUrl] = useState(initial.url || 'https://')
  const [error, setError] = useState('')

  function handleSave() {
    const cleanUrl = url.trim()
    if (!isSafeUrl(cleanUrl)) {
      setError('URL tidak valid. Gunakan https://, http://, mailto:, atau tautan internal (/...).')
      return
    }
    const cleanText = text.trim() || cleanUrl
    onSubmit({ text: cleanText, url: cleanUrl })
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={initial.isEditing ? 'Sunting Tautan' : 'Sisipkan Tautan'}
        className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-white p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-subtle)] text-[var(--accent)]">
              <Link2 className="h-4 w-4" />
            </span>
            {initial.isEditing ? 'Sunting Tautan' : 'Sisipkan Tautan'}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog tautan"
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-secondary)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          <div>
            <label htmlFor="rte-link-text" className="mb-1 block text-xs font-semibold text-[var(--text)]">
              Teks yang Ditampilkan
            </label>
            <input
              id="rte-link-text"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Contoh: Baca informasi selengkapnya di sini"
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-white px-3 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="rte-link-url" className="mb-1 block text-xs font-semibold text-[var(--text)]">
              URL Tujuan
            </label>
            <input
              id="rte-link-url"
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value)
                if (error) setError('')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleSave()
                }
              }}
              placeholder="https://example.com"
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-white px-3 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 focus:outline-none"
              autoFocus
            />
            {error && <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <div>
            {initial.isEditing && onUnlink && (
              <button
                type="button"
                onClick={onUnlink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Tautan
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-secondary)]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
            >
              {initial.isEditing ? 'Simpan Perubahan' : 'Sisipkan Tautan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
