import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  buildImageFigureHtml,
  isSafeImageUrl,
  isSafeUrl,
  looksLikeHtml,
  plainTextToHtml,
  sanitizeRichHtml,
} from '@/app/lib/rich-text'
import { validateImageFile, IMAGE_MAX_BYTES } from '@/app/lib/image-file'
import RichContent from '@/app/components/ui/RichContent'
import { RichTextEditor } from '@/app/components/ui/RichTextEditor'
import * as api from '@/app/lib/api'

vi.mock('@/app/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/lib/api')>()
  return {
    ...actual,
    uploadImage: vi.fn(),
  }
})

describe('rich-text utilities & security sanitization', () => {
  it('mempertahankan heading H1-H4, span warna, mark sorotan, dan figure gambar', () => {
    const html = [
      '<h1>Judul Utama</h1>',
      '<h2>Subjudul 2</h2>',
      '<h3>Subjudul 3</h3>',
      '<h4>Subjudul 4</h4>',
      '<p style="text-align:center;line-height:1.8;margin-bottom:1em">Paragraf <span style="color:#0f5132">hijau</span> dan <mark style="background-color:#fef08a">sorot</mark>.</p>',
      buildImageFigureHtml({
        src: 'https://res.cloudinary.com/demo/image/upload/sample.webp',
        alt: 'Kegiatan Santri',
        caption: 'Dokumentasi kegiatan bersama',
        align: 'center',
        size: 'medium',
        space: 'relaxed',
      }),
    ].join('')

    const clean = sanitizeRichHtml(html)
    expect(clean).toContain('<h1>Judul Utama</h1>')
    expect(clean).toContain('<h2>Subjudul 2</h2>')
    expect(clean).toContain('<h3>Subjudul 3</h3>')
    expect(clean).toContain('<h4>Subjudul 4</h4>')
    expect(clean).toContain('style="color:#0f5132"')
    expect(clean).toContain('style="background-color:#fef08a"')
    expect(clean).toContain('<figure class="rte-figure rte-align-center rte-size-medium rte-space-relaxed" data-align="center" data-size="medium" data-space="relaxed">')
    expect(clean).toContain('<img src="https://res.cloudinary.com/demo/image/upload/sample.webp" alt="Kegiatan Santri" data-size="medium" loading="lazy">')
    expect(clean).toContain('<figcaption class="rte-figcaption">Dokumentasi kegiatan bersama</figcaption>')
  })

  it('menolak XSS, script, iframe, svg, event handler, dan URL berbahaya', () => {
    const dirty = [
      '<script>alert(1)</script>',
      '<iframe src="https://evil.com/embed"></iframe>',
      '<svg onload="alert(9)"><circle /></svg>',
      '<p onclick="alert(2)">Teks <a href="javascript:alert(3)">Klik</a></p>',
      '<img src="data:image/svg+xml,<svg onload=alert(4)>" onerror="alert(5)" />',
      '<img src="javascript:alert(6)" />',
      '<span style="color:expression(alert(7));position:fixed">Bahaya</span>',
    ].join('')

    const clean = sanitizeRichHtml(dirty)
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('<iframe')
    expect(clean).not.toContain('<svg')
    expect(clean).not.toContain('alert(')
    expect(clean).not.toContain('onclick')
    expect(clean).not.toContain('onerror')
    expect(clean).not.toContain('onload')
    expect(clean).not.toContain('javascript:')
    expect(clean).not.toContain('data:image')
    expect(clean).not.toContain('position:fixed')
  })

  it('membersihkan paste dari Microsoft Word (<o:p>, MsoNormal, komentar kondisional, style tag)', () => {
    const wordHtml =
      '<!--[if gte mso 9]><xml><w:WordDocument></w:WordDocument></xml><![endif]-->' +
      '<style>.MsoNormal{margin:0;}</style>' +
      '<p class="MsoNormal" style="mso-margin-top-alt:auto">Halo<o:p></o:p> <strong>Dunia</strong></p>'
    const clean = sanitizeRichHtml(wordHtml)
    expect(clean).toBe('<p>Halo <strong>Dunia</strong></p>')
  })

  it('validasi URL aman, URL gambar aman, serta batas MIME/ukuran file upload', () => {
    expect(isSafeUrl('https://example.com')).toBe(true)
    expect(isSafeUrl('/news/terbaru')).toBe(true)
    expect(isSafeUrl('javascript:alert(1)')).toBe(false)

    expect(isSafeImageUrl('https://cdn.example.com/a.webp')).toBe(true)
    expect(isSafeImageUrl('/uploads/img.webp')).toBe(true)
    expect(isSafeImageUrl('data:image/png;base64,abc')).toBe(false)
    expect(isSafeImageUrl('//evil.com/a.png')).toBe(false)

    const svgFile = new File(['<svg></svg>'], 'bad.svg', { type: 'image/svg+xml' })
    expect(validateImageFile(svgFile)).toContain('Format gambar tidak didukung')

    const pdfFile = new File(['%PDF'], 'doc.pdf', { type: 'application/pdf' })
    expect(validateImageFile(pdfFile)).toContain('Format gambar tidak didukung')

    const hugeFile = new File(['x'], 'huge.png', { type: 'image/png' })
    Object.defineProperty(hugeFile, 'size', { value: IMAGE_MAX_BYTES + 1 })
    expect(validateImageFile(hugeFile)).toContain('Maksimal 10 MB')
  })

  it('mendeteksi HTML termasuk artikel yang memiliki figure/img', () => {
    expect(looksLikeHtml('<figure><img src="/uploads/a.webp"></figure>')).toBe(true)
    expect(looksLikeHtml('Teks polos biasa')).toBe(false)
    expect(plainTextToHtml('Baris satu\n\nBaris dua')).toBe('<p>Baris satu</p><p>Baris dua</p>')
  })
})

describe('RichContent public rendering', () => {
  it('merender artikel HTML lengkap dengan figure, caption, alignment, list, blockquote, dan link aman', () => {
    const content = [
      '<h1>Laporan Kegiatan</h1>',
      '<p>Paragraf pembuka dengan <a href="https://example.com">tautan resmi</a>.</p>',
      '<blockquote>Kutipan penting kegiatan</blockquote>',
      '<ul><li>Poin pertama</li><li>Poin kedua</li></ul>',
      '<hr>',
      buildImageFigureHtml({
        src: '/uploads/kegiatan.webp',
        alt: 'Foto Kegiatan',
        caption: 'Suasana acara',
        align: 'left',
        size: 'small',
        space: 'compact',
      }),
    ].join('')

    const { container } = render(<RichContent content={content} />)
    expect(container.querySelector('h1')?.textContent).toBe('Laporan Kegiatan')
    expect(container.querySelector('blockquote')?.textContent).toBe('Kutipan penting kegiatan')
    expect(container.querySelectorAll('ul li').length).toBe(2)
    expect(container.querySelector('hr')).toBeTruthy()

    const link = container.querySelector('a')
    expect(link?.getAttribute('href')).toBe('https://example.com')
    expect(link?.getAttribute('target')).toBe('_blank')
    expect(link?.getAttribute('rel')).toContain('noopener')

    const figure = container.querySelector('figure.rte-figure')
    const img = container.querySelector('img')
    const caption = container.querySelector('figcaption.rte-figcaption')
    expect(figure?.className).toContain('rte-align-left')
    expect(figure?.className).toContain('rte-size-small')
    expect(figure?.className).toContain('rte-space-compact')
    expect(img?.getAttribute('src')).toBe('/uploads/kegiatan.webp')
    expect(img?.getAttribute('alt')).toBe('Foto Kegiatan')
    expect(caption?.textContent).toBe('Suasana acara')
  })

  it('tetap merender artikel teks polos legacy dengan aman', () => {
    const { container } = render(<RichContent content={'Paragraf pertama.\n\nParagraf kedua.'} />)
    const paragraphs = container.querySelectorAll('p')
    expect(paragraphs.length).toBe(2)
    expect(paragraphs[0].textContent).toBe('Paragraf pertama.')
  })
})

describe('RichTextEditor interaction', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('menyisipkan hyperlink dengan teks custom melalui LinkDialog', async () => {
    const handleChange = vi.fn()
    render(<RichTextEditor value="<p>Pembuka</p>" onChange={handleChange} />)

    fireEvent.click(screen.getByRole('button', { name: /Sisipkan \/ sunting tautan/i }))
    fireEvent.change(screen.getByLabelText('Teks yang Ditampilkan'), {
      target: { value: 'Baca informasi selengkapnya di sini' },
    })
    fireEvent.change(screen.getByLabelText('URL Tujuan'), {
      target: { value: 'https://example.com/info' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sisipkan Tautan' }))

    await waitFor(() => {
      expect(handleChange).toHaveBeenCalled()
    })
    const lastHtml = handleChange.mock.calls.at(-1)?.[0] as string
    expect(lastHtml).toContain('href="https://example.com/info"')
    expect(lastHtml).toContain('Baca informasi selengkapnya di sini')
  })

  it('menyisipkan gambar melalui ImageDialog (upload & pengaturan caption/alt/align/size)', async () => {
    vi.mocked(api.uploadImage).mockResolvedValueOnce('/uploads/doc-kegiatan.webp')
    const handleChange = vi.fn()
    render(<RichTextEditor value="<p>Paragraf 1</p><p>Paragraf 2</p>" onChange={handleChange} />)

    fireEvent.click(screen.getByRole('button', { name: 'Sisipkan gambar' }))

    const fileInput = document.body.querySelector('input[type="file"]') as HTMLInputElement
    expect(fileInput).toBeTruthy()
    const file = new File(['dummy'], 'kegiatan.png', { type: 'image/png' })
    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(api.uploadImage).toHaveBeenCalledWith(file, 'news')
    })

    fireEvent.change(screen.getByLabelText('Alternative Text (Alt Text)'), {
      target: { value: 'Dokumentasi Santri' },
    })
    fireEvent.change(screen.getByLabelText('Caption Gambar'), {
      target: { value: 'Kegiatan tahfidz pagi' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Small' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sisipkan ke Artikel' }))

    await waitFor(() => {
      expect(handleChange).toHaveBeenCalled()
    })
    const lastHtml = handleChange.mock.calls.at(-1)?.[0] as string
    expect(lastHtml).toContain('src="/uploads/doc-kegiatan.webp"')
    expect(lastHtml).toContain('alt="Dokumentasi Santri"')
    expect(lastHtml).toContain('Kegiatan tahfidz pagi')
    expect(lastHtml).toContain('rte-size-small')
  })

  it('memilih gambar, mengubah alignment/size lewat floating bar, mengedit, dan menghapus gambar', async () => {
    const initialHtml =
      '<p>Awal</p>' +
      buildImageFigureHtml({
        src: '/uploads/awal.webp',
        alt: 'Awal',
        caption: 'Caption awal',
        align: 'center',
        size: 'large',
        space: 'normal',
      }) +
      '<p>Akhir</p>'

    const handleChange = vi.fn()
    const { container } = render(<RichTextEditor value={initialHtml} onChange={handleChange} />)

    const figure = container.querySelector('figure.rte-figure') as HTMLElement
    expect(figure).toBeTruthy()
    fireEvent.click(figure)

    const floatingBar = await screen.findByRole('toolbar', { name: 'Pengaturan gambar terpilih' })
    expect(floatingBar).toBeTruthy()

    // Ubah alignment ke kanan & size ke Medium lewat floating toolbar
    const rightBtn = floatingBar.querySelector('button[aria-label="Rata kanan"]') as HTMLButtonElement
    const mediumBtn = Array.from(floatingBar.querySelectorAll('button')).find((b) => b.textContent === 'M') as HTMLButtonElement
    fireEvent.click(rightBtn)
    fireEvent.click(mediumBtn)

    await waitFor(() => {
      const updated = handleChange.mock.calls.at(-1)?.[0] as string
      expect(updated).toContain('rte-align-right')
      expect(updated).toContain('rte-size-medium')
    })

    // Hapus gambar lewat tombol Hapus gambar di floating toolbar
    const deleteBtn = floatingBar.querySelector('button[aria-label="Hapus gambar"]') as HTMLButtonElement
    fireEvent.click(deleteBtn)

    await waitFor(() => {
      const afterDelete = handleChange.mock.calls.at(-1)?.[0] as string
      expect(afterDelete).not.toContain('/uploads/awal.webp')
      expect(afterDelete).toContain('<p>Awal</p>')
      expect(afterDelete).toContain('<p>Akhir</p>')
    })
  })

  it('membersihkan paste HTML berbahaya (Word + script + onerror) saat ditempel ke editor', async () => {
    const handleChange = vi.fn()
    render(<RichTextEditor value="<p>Pembuka</p>" onChange={handleChange} />)

    const textbox = screen.getByRole('textbox', { name: 'Isi berita' })
    fireEvent.paste(textbox, {
      clipboardData: {
        files: [],
        getData: (type: string) =>
          type === 'text/html'
            ? '<p class="MsoNormal">Teks Word<o:p></o:p></p><script>alert(1)</script><img src="javascript:alert(2)" onerror="alert(3)">'
            : '',
      },
    })

    await waitFor(() => {
      expect(handleChange).toHaveBeenCalled()
    })
    const lastHtml = handleChange.mock.calls.at(-1)?.[0] as string
    expect(lastHtml).toContain('Teks Word')
    expect(lastHtml).not.toContain('<script')
    expect(lastHtml).not.toContain('javascript:')
    expect(lastHtml).not.toContain('onerror')
  })
})
