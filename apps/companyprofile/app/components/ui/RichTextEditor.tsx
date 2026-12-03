'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  ChangeEvent,
  ClipboardEvent,
  DragEvent,
  KeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, Highlighter,
  ImagePlus, Italic, Link2, List, ListOrdered, Minus, Quote, Redo2,
  RemoveFormatting, Strikethrough, Underline, Undo2,
} from 'lucide-react'
import * as api from '@/app/lib/api'
import { validateImageFile } from '@/app/lib/image-file'
import { cn } from '@/app/lib/utils'
import { toast } from '@/app/components/ui/AdminToast'
import {
  buildImageFigureHtml,
  escapeAttr,
  isSafeUrl,
  looksLikeHtml,
  plainTextToHtml,
  sanitizeRichHtml,
  type ImageAlign,
  type ImageSize,
  type ImageSpace,
} from '@/app/lib/rich-text'
import { LinkDialog, type LinkDialogInitial } from './rich-text/LinkDialog'
import { ImageDialog, type ImageDialogData } from './rich-text/ImageDialog'
import {
  ImageFloatingBar,
  type SelectedFigureMeta,
  type SelectedFigureRect,
} from './rich-text/ImageFloatingBar'

interface Props {
  id?: string
  value: string
  onChange: (html: string) => void
  disabled?: boolean
  placeholder?: string
  className?: string
}

interface ToolbarState {
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
  bullets: boolean
  ordered: boolean
  align: 'left' | 'center' | 'right' | 'justify' | null
  block: string
  linkActive: boolean
}

const EMPTY_TOOLBAR: ToolbarState = {
  bold: false, italic: false, underline: false, strike: false,
  bullets: false, ordered: false, align: null, block: 'p', linkActive: false,
}

const BLOCK_OPTIONS: { value: string; label: string }[] = [
  { value: 'p', label: 'Paragraf' },
  { value: 'h1', label: 'Heading 1' },
  { value: 'h2', label: 'Heading 2' },
  { value: 'h3', label: 'Heading 3' },
  { value: 'h4', label: 'Heading 4' },
  { value: 'blockquote', label: 'Kutipan' },
]

const TEXT_COLORS = [
  { label: 'Bawaan', value: '' },
  { label: 'Hitam', value: '#111827' },
  { label: 'Hijau Utama', value: '#0f5132' },
  { label: 'Biru', value: '#1d4ed8' },
  { label: 'Merah', value: '#b91c1c' },
  { label: 'Oranye', value: '#c2410c' },
  { label: 'Abu-abu', value: '#4b5563' },
]

const HIGHLIGHT_COLORS = [
  { label: 'Tanpa Sorotan', value: '' },
  { label: 'Kuning', value: '#fef08a' },
  { label: 'Hijau Lembut', value: '#bbf7d0' },
  { label: 'Biru Lembut', value: '#bfdbfe' },
  { label: 'Merah Muda', value: '#fecdd3' },
]

const SPACING_PRESETS: Record<'compact' | 'normal' | 'relaxed', { lineHeight: string; marginBottom: string }> = {
  compact: { lineHeight: '1.5', marginBottom: '0.6em' },
  normal: { lineHeight: '1.8', marginBottom: '1em' },
  relaxed: { lineHeight: '2.0', marginBottom: '1.4em' },
}

/**
 * Editor teks kaya (WYSIWYG) berbasis `contentEditable` dengan ekstensi
 * gambar artikel (`<figure>`), dialog tautan, warna teks/sorotan, spasi baris,
 * drag-and-drop gambar, serta sanitasi HTML aman.
 */
export function RichTextEditor({
  id, value, onChange, disabled = false, placeholder = 'Tulis isi berita di sini…', className,
}: Props) {
  const editorRef = useRef<HTMLDivElement>(null)
  const areaWrapperRef = useRef<HTMLDivElement>(null)
  const lastEmitted = useRef<string>(value ?? '')
  const savedRange = useRef<Range | null>(null)
  const activeAnchorRef = useRef<HTMLAnchorElement | null>(null)
  const selectedFigureRef = useRef<HTMLElement | null>(null)

  const [toolbar, setToolbar] = useState<ToolbarState>(EMPTY_TOOLBAR)
  const [openMenu, setOpenMenu] = useState<'color' | 'highlight' | null>(null)
  const [linkDialog, setLinkDialog] = useState<LinkDialogInitial | null>(null)
  const [imageDialog, setImageDialog] = useState<{
    isEditing: boolean
    initial?: Partial<ImageDialogData>
  } | null>(null)
  const [selectedFigureRect, setSelectedFigureRect] = useState<SelectedFigureRect | null>(null)
  const [selectedFigureMeta, setSelectedFigureMeta] = useState<SelectedFigureMeta | null>(null)
  const [isDragOver, setIsDragOver] = useState(false)

  const markEmpty = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    const hasText =
      (el.textContent || '').trim().length > 0 ||
      !!el.querySelector('li, hr, img, figure')
    el.dataset.empty = hasText ? 'false' : 'true'
  }, [])

  const emit = useCallback(() => {
    const el = editorRef.current
    if (!el) return
    markEmpty()
    const html = el.innerHTML
    lastEmitted.current = html
    onChange(html)
  }, [markEmpty, onChange])

  const clearSelectedFigure = useCallback(() => {
    selectedFigureRef.current = null
    setSelectedFigureRect(null)
    setSelectedFigureMeta(null)
  }, [])

  const syncSelectedFigureOverlay = useCallback(() => {
    const figure = selectedFigureRef.current
    const wrapper = areaWrapperRef.current
    if (!figure || !wrapper || !wrapper.contains(figure)) {
      clearSelectedFigure()
      return
    }
    const wrapperRect = wrapper.getBoundingClientRect()
    const figRect = figure.getBoundingClientRect()
    setSelectedFigureRect({
      top: figRect.top - wrapperRect.top,
      left: figRect.left - wrapperRect.left,
      width: figRect.width,
      height: figRect.height,
    })
    setSelectedFigureMeta({
      align: (figure.dataset.align as ImageAlign) || 'center',
      size: (figure.dataset.size as ImageSize) || 'large',
      space: (figure.dataset.space as ImageSpace) || 'normal',
      widthPercent: figure.dataset.width,
    })
  }, [clearSelectedFigure])

  const getAnchorFromSelection = useCallback((): HTMLAnchorElement | null => {
    const el = editorRef.current
    const selection = window.getSelection()
    if (!el || !selection || selection.rangeCount === 0) return null
    const node = selection.anchorNode
    if (!node || !el.contains(node)) return null
    const targetEl = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
    return targetEl?.closest('a') ?? null
  }, [])

  const refreshToolbar = useCallback(() => {
    if (typeof document.queryCommandState !== 'function') return
    let block = ''
    try {
      block = String(document.queryCommandValue('formatBlock') || '').toLowerCase()
    } catch {
      block = ''
    }
    block = block.replace(/[<>]/g, '')
    if (!BLOCK_OPTIONS.some((opt) => opt.value === block)) block = 'p'

    const align =
      document.queryCommandState('justifyCenter') ? 'center'
      : document.queryCommandState('justifyRight') ? 'right'
      : document.queryCommandState('justifyFull') ? 'justify'
      : document.queryCommandState('justifyLeft') ? 'left'
      : null

    setToolbar({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strike: document.queryCommandState('strikeThrough'),
      bullets: document.queryCommandState('insertUnorderedList'),
      ordered: document.queryCommandState('insertOrderedList'),
      align,
      block,
      linkActive: !!getAnchorFromSelection(),
    })
  }, [getAnchorFromSelection])

  // Isi awal saat mount.
  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    const incoming = value ?? ''
    el.innerHTML = looksLikeHtml(incoming)
      ? sanitizeRichHtml(incoming)
      : plainTextToHtml(incoming)
    lastEmitted.current = incoming
    markEmpty()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sinkronisasi saat nilai berubah dari luar (mis. detail baris selesai dimuat).
  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    const incoming = value ?? ''
    if (incoming === lastEmitted.current) return
    const html = looksLikeHtml(incoming)
      ? sanitizeRichHtml(incoming)
      : plainTextToHtml(incoming)
    if (el.innerHTML !== html) el.innerHTML = html
    lastEmitted.current = incoming
    clearSelectedFigure()
    markEmpty()
  }, [clearSelectedFigure, markEmpty, value])

  // Simpan selection terakhir di dalam editor.
  useEffect(() => {
    const handler = () => {
      const el = editorRef.current
      const selection = window.getSelection()
      if (!el || !selection || selection.rangeCount === 0) return
      const range = selection.getRangeAt(0)
      if (!el.contains(range.commonAncestorContainer)) return
      savedRange.current = range.cloneRange()
      refreshToolbar()
    }
    document.addEventListener('selectionchange', handler)
    return () => document.removeEventListener('selectionchange', handler)
  }, [refreshToolbar])

  // Tutup dropdown warna bila klik di luar.
  useEffect(() => {
    if (!openMenu) return
    const close = () => setOpenMenu(null)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [openMenu])

  // Perbarui overlay gambar saat window resize.
  useEffect(() => {
    if (!selectedFigureRect) return
    const onResize = () => syncSelectedFigureOverlay()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [selectedFigureRect, syncSelectedFigureOverlay])

  function restoreSelection() {
    const el = editorRef.current
    const selection = window.getSelection()
    if (!el || !selection) return
    el.focus()
    if (savedRange.current && el.contains(savedRange.current.commonAncestorContainer)) {
      selection.removeAllRanges()
      selection.addRange(savedRange.current)
    }
  }

  function insertHtmlAtCursor(html: string, ensureParagraphAfter = false) {
    const el = editorRef.current
    if (!el) return
    restoreSelection()
    const selection = window.getSelection()

    const template = document.createElement('template')
    template.innerHTML = html
    const frag = template.content
    const lastNode = frag.lastChild

    if (selection && selection.rangeCount > 0 && el.contains(selection.anchorNode)) {
      const range = selection.getRangeAt(0)
      range.deleteContents()
      range.insertNode(frag)

      if (ensureParagraphAfter && lastNode) {
        let nextNode: Node | null = lastNode.nextSibling
        if (!nextNode || (nextNode.nodeType === Node.TEXT_NODE && !(nextNode.textContent || '').trim())) {
          const p = document.createElement('p')
          p.innerHTML = '<br>'
          if (lastNode.parentNode) {
            lastNode.parentNode.insertBefore(p, lastNode.nextSibling)
            nextNode = p
          }
        }
        const newRange = document.createRange()
        if (nextNode instanceof HTMLElement) {
          newRange.selectNodeContents(nextNode)
          newRange.collapse(true)
        } else {
          newRange.setStartAfter(lastNode)
          newRange.collapse(true)
        }
        selection.removeAllRanges()
        selection.addRange(newRange)
        savedRange.current = newRange.cloneRange()
      } else if (lastNode) {
        const newRange = document.createRange()
        newRange.setStartAfter(lastNode)
        newRange.collapse(true)
        selection.removeAllRanges()
        selection.addRange(newRange)
        savedRange.current = newRange.cloneRange()
      }
    } else {
      el.innerHTML = (el.innerHTML || '') + html + (ensureParagraphAfter ? '<p><br></p>' : '')
    }
  }

  function run(command: string, arg?: string) {
    if (disabled) return
    clearSelectedFigure()
    restoreSelection()
    document.execCommand(command, false, arg)
    refreshToolbar()
    emit()
  }

  function openLinkDialog() {
    if (disabled) return
    restoreSelection()
    const existingAnchor = getAnchorFromSelection()
    activeAnchorRef.current = existingAnchor

    if (existingAnchor) {
      setLinkDialog({
        text: existingAnchor.textContent || '',
        url: existingAnchor.getAttribute('href') || 'https://',
        isEditing: true,
      })
      return
    }

    const selection = window.getSelection()
    const selectedText = selection && !selection.isCollapsed ? selection.toString() : ''
    setLinkDialog({
      text: selectedText,
      url: 'https://',
      isEditing: false,
    })
  }

  function handleLinkSubmit({ text, url }: { text: string; url: string }) {
    if (!isSafeUrl(url)) return
    const existing = activeAnchorRef.current
    if (existing && editorRef.current?.contains(existing)) {
      existing.setAttribute('href', url)
      existing.textContent = text
      if (/^https?:/i.test(url)) {
        existing.setAttribute('target', '_blank')
        existing.setAttribute('rel', 'noopener noreferrer nofollow')
      } else {
        existing.removeAttribute('target')
        existing.removeAttribute('rel')
      }
    } else {
      const safeHref = escapeAttr(url)
      const safeText = text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
      const targetAttr = /^https?:/i.test(url) ? ' target="_blank" rel="noopener noreferrer nofollow"' : ''
      insertHtmlAtCursor(`<a href="${safeHref}"${targetAttr}>${safeText}</a>`)
    }
    activeAnchorRef.current = null
    setLinkDialog(null)
    refreshToolbar()
    emit()
  }

  function handleUnlink() {
    const existing = activeAnchorRef.current
    if (existing && editorRef.current?.contains(existing)) {
      const textNode = document.createTextNode(existing.textContent || '')
      existing.replaceWith(textNode)
    } else {
      restoreSelection()
      document.execCommand('unlink')
    }
    activeAnchorRef.current = null
    setLinkDialog(null)
    refreshToolbar()
    emit()
  }

  function openInsertImageDialog() {
    if (disabled) return
    clearSelectedFigure()
    setImageDialog({ isEditing: false })
  }

  function openEditImageDialog() {
    const fig = selectedFigureRef.current
    if (!fig) return
    const img = fig.querySelector('img')
    const figcaption = fig.querySelector('figcaption')
    setImageDialog({
      isEditing: true,
      initial: {
        src: img?.getAttribute('src') || '',
        alt: img?.getAttribute('alt') || '',
        caption: figcaption?.textContent || '',
        align: (fig.dataset.align as ImageAlign) || 'center',
        size: (fig.dataset.size as ImageSize) || 'large',
        space: (fig.dataset.space as ImageSpace) || 'normal',
        widthPercent: fig.dataset.width,
      },
    })
  }

  function handleImageSubmit(data: ImageDialogData) {
    const figureHtml = buildImageFigureHtml(data)
    if (!figureHtml) {
      toast('error', 'URL gambar tidak valid.')
      return
    }

    if (imageDialog?.isEditing && selectedFigureRef.current && editorRef.current?.contains(selectedFigureRef.current)) {
      const template = document.createElement('template')
      template.innerHTML = figureHtml
      const nextFigure = template.content.firstElementChild as HTMLElement | null
      if (nextFigure) {
        selectedFigureRef.current.replaceWith(nextFigure)
        selectedFigureRef.current = nextFigure
        requestAnimationFrame(() => syncSelectedFigureOverlay())
      }
    } else {
      insertHtmlAtCursor(figureHtml, true)
    }

    setImageDialog(null)
    emit()
  }

  function updateSelectedFigureStyle(updates: Partial<SelectedFigureMeta>) {
    const fig = selectedFigureRef.current
    if (!fig) return

    const align = updates.align ?? ((fig.dataset.align as ImageAlign) || 'center')
    const size = updates.size ?? ((fig.dataset.size as ImageSize) || 'large')
    const space = updates.space ?? ((fig.dataset.space as ImageSpace) || 'normal')

    fig.dataset.align = align
    fig.dataset.size = size
    fig.dataset.space = space

    if (size !== 'custom') {
      delete fig.dataset.width
      fig.style.removeProperty('width')
    } else if (updates.widthPercent) {
      fig.dataset.width = updates.widthPercent
      fig.style.width = updates.widthPercent
    }

    fig.className = [
      'rte-figure',
      `rte-align-${align}`,
      `rte-size-${size}`,
      `rte-space-${space}`,
    ].join(' ')

    const img = fig.querySelector('img')
    if (img) img.setAttribute('data-size', size)

    emit()
    requestAnimationFrame(() => syncSelectedFigureOverlay())
  }

  function deleteSelectedFigure() {
    const fig = selectedFigureRef.current
    if (!fig) return
    fig.remove()
    clearSelectedFigure()
    emit()
  }

  function handleResizeStart(e: ReactPointerEvent<HTMLButtonElement>) {
    e.preventDefault()
    e.stopPropagation()
    const fig = selectedFigureRef.current
    const editor = editorRef.current
    if (!fig || !editor) return

    const startX = e.clientX
    const startWidth = fig.getBoundingClientRect().width
    const maxWidth = Math.max(200, editor.clientWidth - 40)

    const onMove = (moveEvent: PointerEvent) => {
      const deltaX = moveEvent.clientX - startX
      const nextWidthPx = Math.min(maxWidth, Math.max(120, startWidth + deltaX))
      const pct = Math.min(100, Math.max(25, Math.round((nextWidthPx / maxWidth) * 100)))
      const widthPercent = `${pct}%`
      fig.dataset.size = 'custom'
      fig.dataset.width = widthPercent
      fig.style.width = widthPercent
      fig.className = [
        'rte-figure',
        `rte-align-${fig.dataset.align || 'center'}`,
        'rte-size-custom',
        `rte-space-${fig.dataset.space || 'normal'}`,
      ].join(' ')
      syncSelectedFigureOverlay()
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      emit()
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  async function uploadAndInsertImageFiles(files: File[]) {
    for (const file of files) {
      const err = validateImageFile(file)
      if (err) {
        toast('error', err)
        continue
      }
      try {
        const url = await api.uploadImage(file, 'news')
        const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim()
        const figureHtml = buildImageFigureHtml({
          src: url,
          alt: baseName,
          align: 'center',
          size: 'large',
          space: 'normal',
        })
        insertHtmlAtCursor(figureHtml, true)
        emit()
        toast('success', 'Gambar berhasil disisipkan ke artikel.')
      } catch (uploadErr) {
        toast('error', uploadErr instanceof Error ? uploadErr.message : 'Gagal mengunggah gambar.')
      }
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    if (disabled) return

    const imageFiles = Array.from(event.clipboardData.files || []).filter((f) =>
      f.type.startsWith('image/'),
    )
    if (imageFiles.length > 0) {
      event.preventDefault()
      void uploadAndInsertImageFiles(imageFiles)
      return
    }

    const html = event.clipboardData.getData('text/html')
    const text = event.clipboardData.getData('text/plain')
    if (!html && !text) return
    event.preventDefault()

    const clean = html ? sanitizeRichHtml(html) : plainTextToHtml(text)
    insertHtmlAtCursor(clean)
    emit()
    refreshToolbar()
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    setIsDragOver(false)
    if (disabled) return
    const files = Array.from(event.dataTransfer?.files || []).filter((f) =>
      f.type.startsWith('image/'),
    )
    if (files.length === 0) return
    event.preventDefault()

    // Tempatkan kursor pada posisi drop bila browser mendukung.
    if (typeof document.caretRangeFromPoint === 'function') {
      const dropRange = document.caretRangeFromPoint(event.clientX, event.clientY)
      if (dropRange && editorRef.current?.contains(dropRange.commonAncestorContainer)) {
        savedRange.current = dropRange
      }
    }
    void uploadAndInsertImageFiles(files)
  }

  function applyBlockSpacing(preset: 'compact' | 'normal' | 'relaxed') {
    if (disabled) return
    restoreSelection()
    const selection = window.getSelection()
    const el = editorRef.current
    if (!el || !selection || selection.rangeCount === 0) return
    const node = selection.anchorNode
    const targetEl = node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : node?.parentElement
    const block = targetEl?.closest('p, h1, h2, h3, h4, blockquote, li, div') as HTMLElement | null
    if (block && el.contains(block) && block !== el) {
      const cfg = SPACING_PRESETS[preset]
      block.style.lineHeight = cfg.lineHeight
      block.style.marginBottom = cfg.marginBottom
      emit()
    }
  }

  function applyColor(type: 'foreColor' | 'hiliteColor', color: string) {
    if (disabled) return
    restoreSelection()
    if (!color) {
      document.execCommand(type === 'foreColor' ? 'removeFormat' : 'hiliteColor', false, 'transparent')
    } else {
      document.execCommand(type, false, color)
    }
    setOpenMenu(null)
    emit()
  }

  function handleToolbarClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (disabled) return
    const button = (event.target as HTMLElement).closest<HTMLElement>(
      'button[data-command], button[data-action]',
    )
    if (!button || button.hasAttribute('disabled')) return
    const action = button.dataset.action
    if (action === 'link') {
      openLinkDialog()
      return
    }
    if (action === 'image') {
      openInsertImageDialog()
      return
    }
    if (action === 'toggle-color') {
      setOpenMenu((prev) => (prev === 'color' ? null : 'color'))
      return
    }
    if (action === 'toggle-highlight') {
      setOpenMenu((prev) => (prev === 'highlight' ? null : 'highlight'))
      return
    }
    const command = button.dataset.command
    if (command) run(command, button.dataset.commandArg || undefined)
  }

  function handleBlockChange(event: ChangeEvent<HTMLSelectElement>) {
    run('formatBlock', `<${event.target.value}>`)
  }

  function handleEditorClick(event: ReactMouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    const figcaption = target.closest('figcaption')
    if (figcaption) {
      clearSelectedFigure()
      return
    }
    const figure = target.closest<HTMLElement>('figure.rte-figure')
    if (figure && editorRef.current?.contains(figure)) {
      selectedFigureRef.current = figure
      syncSelectedFigureOverlay()
      return
    }
    clearSelectedFigure()
  }

  function handleEditorDoubleClick(event: ReactMouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    if (target.closest('figcaption')) return
    const figure = target.closest<HTMLElement>('figure.rte-figure')
    if (figure && editorRef.current?.contains(figure)) {
      selectedFigureRef.current = figure
      openEditImageDialog()
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      openLinkDialog()
      return
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && selectedFigureRef.current) {
      event.preventDefault()
      deleteSelectedFigure()
    }
  }

  return (
    <div
      className={cn(
        'flex flex-col min-h-0 overflow-hidden rounded-2xl border border-[var(--border)]/80 bg-white shadow-[0_1px_3px_rgba(15,60,40,0.05)]',
        disabled && 'opacity-70',
        className,
      )}
    >
      {/* ── Toolbar ── */}
      <div
        onClick={handleToolbarClick}
        className="shrink-0 flex flex-wrap items-center gap-1 border-b border-[var(--border)]/70 bg-[var(--bg-secondary)]/60 px-2.5 py-2"
      >
        <ToolbarButton label="Urungkan (Ctrl+Z)" icon={Undo2} command="undo" disabled={disabled} />
        <ToolbarButton label="Ulangi (Ctrl+Y)" icon={Redo2} command="redo" disabled={disabled} />

        <span className="mx-1 h-5 w-px bg-[var(--border)]" aria-hidden="true" />

        <select
          aria-label="Format blok"
          title="Format blok / Heading"
          value={toolbar.block}
          disabled={disabled}
          onChange={handleBlockChange}
          className="h-8 rounded-lg border border-[var(--border)] bg-white px-2 text-xs font-medium text-[var(--text)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 focus:outline-none disabled:opacity-50"
        >
          {BLOCK_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>

        <span className="mx-1 h-5 w-px bg-[var(--border)]" aria-hidden="true" />

        <ToolbarButton label="Tebal (Ctrl+B)" icon={Bold} command="bold" active={toolbar.bold} disabled={disabled} />
        <ToolbarButton label="Miring (Ctrl+I)" icon={Italic} command="italic" active={toolbar.italic} disabled={disabled} />
        <ToolbarButton label="Garis bawah (Ctrl+U)" icon={Underline} command="underline" active={toolbar.underline} disabled={disabled} />
        <ToolbarButton label="Coret" icon={Strikethrough} command="strikeThrough" active={toolbar.strike} disabled={disabled} />

        {/* Text Color */}
        <div className="relative" onMouseDown={(e) => e.stopPropagation()}>
          <ToolbarButton
            label="Warna teks"
            icon={Baseline}
            action="toggle-color"
            active={openMenu === 'color'}
            disabled={disabled}
          />
          {openMenu === 'color' && (
            <div className="absolute top-full left-0 z-40 mt-1 flex items-center gap-1 rounded-xl border border-[var(--border)] bg-white p-1.5 shadow-lg">
              {TEXT_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  title={c.label}
                  aria-label={`Warna teks ${c.label}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyColor('foreColor', c.value)}
                  className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border)] text-[10px] font-bold hover:scale-110"
                  style={{ backgroundColor: c.value || '#ffffff', color: c.value ? '#ffffff' : '#111827' }}
                >
                  {!c.value && '×'}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Highlight */}
        <div className="relative" onMouseDown={(e) => e.stopPropagation()}>
          <ToolbarButton
            label="Sorot teks"
            icon={Highlighter}
            action="toggle-highlight"
            active={openMenu === 'highlight'}
            disabled={disabled}
          />
          {openMenu === 'highlight' && (
            <div className="absolute top-full left-0 z-40 mt-1 flex items-center gap-1 rounded-xl border border-[var(--border)] bg-white p-1.5 shadow-lg">
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  title={c.label}
                  aria-label={`Sorotan ${c.label}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyColor('hiliteColor', c.value)}
                  className="flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border)] text-[10px] font-bold hover:scale-110"
                  style={{ backgroundColor: c.value || '#ffffff' }}
                >
                  {!c.value && '×'}
                </button>
              ))}
            </div>
          )}
        </div>

        <span className="mx-1 h-5 w-px bg-[var(--border)]" aria-hidden="true" />

        <ToolbarButton label="Daftar poin" icon={List} command="insertUnorderedList" active={toolbar.bullets} disabled={disabled} />
        <ToolbarButton label="Daftar bernomor" icon={ListOrdered} command="insertOrderedList" active={toolbar.ordered} disabled={disabled} />
        <ToolbarButton label="Kutipan" icon={Quote} command="formatBlock" commandArg="<blockquote>" active={toolbar.block === 'blockquote'} disabled={disabled} />

        <span className="mx-1 h-5 w-px bg-[var(--border)]" aria-hidden="true" />

        <ToolbarButton label="Rata kiri" icon={AlignLeft} command="justifyLeft" active={toolbar.align === 'left'} disabled={disabled} />
        <ToolbarButton label="Rata tengah" icon={AlignCenter} command="justifyCenter" active={toolbar.align === 'center'} disabled={disabled} />
        <ToolbarButton label="Rata kanan" icon={AlignRight} command="justifyRight" active={toolbar.align === 'right'} disabled={disabled} />
        <ToolbarButton label="Rata kanan-kiri" icon={AlignJustify} command="justifyFull" active={toolbar.align === 'justify'} disabled={disabled} />

        <select
          aria-label="Spasi baris"
          title="Spasi baris & jarak paragraf"
          defaultValue="normal"
          disabled={disabled}
          onChange={(e) => applyBlockSpacing(e.target.value as 'compact' | 'normal' | 'relaxed')}
          className="h-8 rounded-lg border border-[var(--border)] bg-white px-2 text-xs font-medium text-[var(--text)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 focus:outline-none disabled:opacity-50"
        >
          <option value="compact">Spasi Rapat</option>
          <option value="normal">Spasi Normal</option>
          <option value="relaxed">Spasi Lega</option>
        </select>

        <span className="mx-1 h-5 w-px bg-[var(--border)]" aria-hidden="true" />

        <ToolbarButton label="Sisipkan / sunting tautan (Ctrl+K)" icon={Link2} action="link" active={toolbar.linkActive} disabled={disabled} />
        <ToolbarButton label="Sisipkan gambar" icon={ImagePlus} action="image" disabled={disabled} />
        <ToolbarButton label="Garis pemisah" icon={Minus} command="insertHorizontalRule" disabled={disabled} />
        <ToolbarButton label="Hapus format" icon={RemoveFormatting} command="removeFormat" disabled={disabled} />
      </div>

      {/* ── Area tulis + overlay seleksi gambar ── */}
      <div
        ref={areaWrapperRef}
        className={cn(
          'relative flex-1 min-h-0 flex flex-col overflow-hidden',
          isDragOver && 'ring-2 ring-inset ring-[var(--accent)] bg-[var(--accent-subtle)]/20',
        )}
      >
        <div
          ref={editorRef}
          id={id}
          role="textbox"
          aria-multiline="true"
          aria-label="Isi berita"
          aria-disabled={disabled}
          contentEditable={!disabled}
          suppressContentEditableWarning
          data-placeholder={placeholder}
          onInput={() => {
            emit()
            if (selectedFigureRef.current) syncSelectedFigureOverlay()
          }}
          onScroll={() => {
            if (selectedFigureRef.current) syncSelectedFigureOverlay()
          }}
          onPaste={handlePaste}
          onDrop={handleDrop}
          onDragOver={(e) => {
            if (disabled) return
            if (e.dataTransfer?.types?.includes('Files')) {
              e.preventDefault()
              setIsDragOver(true)
            }
          }}
          onDragLeave={() => setIsDragOver(false)}
          onClick={handleEditorClick}
          onDoubleClick={handleEditorDoubleClick}
          onKeyDown={handleKeyDown}
          onBlur={emit}
          className="rte-content rich-content news-editor-content flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 text-sm outline-none"
        />

        {selectedFigureRect && selectedFigureMeta && !disabled && (
          <ImageFloatingBar
            rect={selectedFigureRect}
            meta={selectedFigureMeta}
            onAlign={(align) => updateSelectedFigureStyle({ align })}
            onSize={(size) => updateSelectedFigureStyle({ size })}
            onSpace={(space) => updateSelectedFigureStyle({ space })}
            onEdit={openEditImageDialog}
            onDelete={deleteSelectedFigure}
            onResizeStart={handleResizeStart}
          />
        )}
      </div>

      <div className="shrink-0 flex items-center justify-between gap-3 border-t border-[var(--border)]/70 bg-[var(--bg-secondary)]/40 px-4 py-2">
        <p className="text-[11px] text-[var(--text-muted)]">
          Pintasan: Ctrl/⌘ + B tebal · I miring · U garis bawah · K tautan · Z urungkan
        </p>
        <p className="hidden text-[11px] text-[var(--text-muted)] sm:block">
          Seret &amp; lepas atau tempel gambar langsung ke editor
        </p>
      </div>

      {linkDialog && (
        <LinkDialog
          initial={linkDialog}
          onSubmit={handleLinkSubmit}
          onUnlink={linkDialog.isEditing ? handleUnlink : undefined}
          onClose={() => {
            activeAnchorRef.current = null
            setLinkDialog(null)
          }}
        />
      )}

      {imageDialog && (
        <ImageDialog
          isEditing={imageDialog.isEditing}
          initial={imageDialog.initial}
          onSubmit={handleImageSubmit}
          onClose={() => setImageDialog(null)}
        />
      )}
    </div>
  )
}

function ToolbarButton({
  label, icon: Icon, command, commandArg, action, active = false, disabled = false,
}: {
  label: string
  icon: typeof Bold
  command?: string
  commandArg?: string
  action?: string
  active?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      data-command={command}
      data-command-arg={commandArg}
      data-action={action}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      className={cn(
        'flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors',
        'hover:bg-white hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-40',
        active && 'bg-[var(--accent)] text-white shadow-sm hover:bg-[var(--accent)] hover:text-white',
      )}
    >
      <Icon className="h-4 w-4" />
    </button>
  )
}
