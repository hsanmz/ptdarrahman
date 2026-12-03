/**
 * Utilitas rich text untuk berita.
 *
 * Sejak editor berita memakai WYSIWYG (contentEditable), isi artikel disimpan
 * sebagai HTML. Dua hal yang harus dijamin:
 *
 * 1. **Konversi** — artikel lama tersimpan sebagai teks polos (dipisah baris
 *    kosong). Saat dibuka di editor, teks itu diubah menjadi paragraf HTML
 *    supaya tampil rapi, dan saat dibaca publik tetap dirender seperti dulu.
 * 2. **Sanitasi** — HTML yang masuk (dari paste Word/web atau payload API)
 *    dibersihkan dengan daftar putih tag/atribut. Fungsi ini murni string,
 *    jadi aman dipakai di server (SSR) maupun browser. Sanitasi dilakukan dua
 *    kali: saat menyimpan (admin) dan saat merender (halaman publik).
 */

/** Tag yang boleh muncul di artikel. */
const ALLOWED_TAGS = new Set([
  'p', 'div', 'br', 'h1', 'h2', 'h3', 'h4',
  'strong', 'b', 'em', 'i', 'u', 's', 'del',
  'span', 'mark',
  'ul', 'ol', 'li', 'blockquote',
  'a', 'code', 'pre', 'hr',
  'figure', 'figcaption', 'img',
])

/** Tag void (tidak punya pasangan penutup). */
const VOID_TAGS = new Set(['br', 'hr', 'img'])

/**
 * Tag yang isinya dibuang seluruhnya. Kalau hanya tag-nya dibuang, teks di
 * dalam `<script>`/`<style>` akan ikut tampil sebagai paragraf.
 */
const DROP_CONTENT_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'svg', 'math',
  'template', 'noscript', 'title', 'head', 'frameset', 'frame', 'applet',
  'xml',
])

/** Tag yang dibuang tag-nya saja (isi teks tetap dipertahankan). */
const DROP_TAG_ONLY = new Set([
  'picture', 'source', 'video', 'audio', 'canvas', 'map', 'area',
  'form', 'input', 'textarea', 'select', 'option', 'button', 'label',
  'fieldset', 'legend', 'link', 'meta', 'base', 'col', 'colgroup', 'table',
  'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'font',
])

/** Tag yang boleh menyimpan perataan teks & spasi baris lewat atribut `style`. */
const BLOCK_STYLE_TAGS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'li', 'blockquote'])

const TAG_RE =
  /<!--[\s\S]*?-->|<![^>]*>|<\?[\s\S]*?\?>|<\/?([a-zA-Z][a-zA-Z0-9:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g

const ATTR_RE =
  /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

const HTML_TAG_RE =
  /<(?:p|div|br|h[1-6]|ul|ol|li|strong|b|em|i|u|s|del|span|mark|blockquote|a|code|pre|hr|figure|figcaption|img)\b[^>]*>/i

const SAFE_COLOR_RE =
  /^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|[a-zA-Z]{3,20})$/

const SAFE_LINE_HEIGHT_RE = /^(?:1(?:\.\d{1,2})?|2(?:\.\d{1,2})?)$/
const SAFE_MARGIN_BOTTOM_RE = /^(?:0|0?\.\d{1,2}em|1(?:\.\d{1,2})?em|2(?:\.0)?em)$/
const SAFE_WIDTH_PERCENT_RE = /^(?:[2-9]\d|100)%$/

const FIGURE_ALIGN_VALUES = new Set(['left', 'center', 'right'])
const FIGURE_SIZE_VALUES = new Set(['small', 'medium', 'large', 'full', 'custom'])
const FIGURE_SPACE_VALUES = new Set(['compact', 'normal', 'relaxed'])

const ALLOWED_FIGURE_CLASSES = new Set([
  'rte-figure',
  'rte-align-left',
  'rte-align-center',
  'rte-align-right',
  'rte-size-small',
  'rte-size-medium',
  'rte-size-large',
  'rte-size-full',
  'rte-size-custom',
  'rte-space-compact',
  'rte-space-normal',
  'rte-space-relaxed',
])

type Attrs = Record<string, string>

/** Apakah `content` sudah berbentuk HTML (bukan teks polos legacy)? */
export function looksLikeHtml(content: string): boolean {
  return HTML_TAG_RE.test(content || '')
}

/** Escape teks polos (semua `&` dianggap literal). */
function escapePlainText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Escape potongan teks di dalam HTML. Entitas yang sudah valid (`&amp;`,
 * `&nbsp;`, `&#39;`, …) dibiarkan supaya tidak menjadi `&amp;amp;`.
 */
function escapeHtmlText(text: string): string {
  return text
    .replace(/&(?!(?:[a-zA-Z][a-zA-Z0-9]{1,31}|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Ubah teks polos artikel lama menjadi HTML paragraf. Baris kosong memisahkan
 * paragraf, baris tunggal menjadi `<br>`.
 */
export function plainTextToHtml(text: string): string {
  const normalized = (text || '').replace(/\r\n?/g, '\n').trim()
  if (!normalized) return ''
  return normalized
    .split(/\n{2,}/)
    .map((block) => `<p>${escapePlainText(block.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

/** Hanya izinkan skema URL yang aman; menolak `javascript:`, `data:`, dst. */
export function isSafeUrl(raw: string): boolean {
  const url = (raw || '').trim().replace(/[\u0000-\u001F\u007F]/g, '')
  if (!url) return false
  if (/^(?:https?:|mailto:|tel:)/i.test(url)) return true
  return url.startsWith('/') || url.startsWith('#') || url.startsWith('?')
}

/** Khusus URL gambar: hanya izinkan http(s) atau path lokal `/...`. */
export function isSafeImageUrl(raw: string): boolean {
  const url = (raw || '').trim().replace(/[\u0000-\u001F\u007F]/g, '')
  if (!url) return false
  if (/^https?:\/\//i.test(url)) return true
  return url.startsWith('/') && !url.startsWith('//')
}

function sanitizeUrl(raw: string): string | null {
  const url = (raw || '').trim().replace(/[\u0000-\u001F\u007F]/g, '')
  return isSafeUrl(url) ? url : null
}

function sanitizeImageUrl(raw: string): string | null {
  const url = (raw || '').trim().replace(/[\u0000-\u001F\u007F]/g, '')
  return isSafeImageUrl(url) ? url : null
}

function parseAttrs(source: string): Attrs {
  const attrs: Attrs = {}
  let match: RegExpExecArray | null
  const re = new RegExp(ATTR_RE.source, 'g')
  while ((match = re.exec(source))) {
    const name = match[1].toLowerCase()
    if (name.startsWith('on')) continue
    const value = match[2] ?? match[3] ?? match[4] ?? ''
    attrs[name] = value
  }
  return attrs
}

function isSelfClosingTag(raw: string): boolean {
  return /\/>\s*$/.test(raw)
}

function extractStyleProp(style: string, prop: string): string | null {
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i')
  const match = re.exec(style || '')
  return match ? match[1].trim() : null
}

function renderAttrs(tag: string, attrs: Attrs): string {
  let result = ''

  if (tag === 'a') {
    const href = attrs.href ? sanitizeUrl(attrs.href) : null
    if (href) {
      result += ` href="${escapeAttr(href)}"`
      if (/^https?:/i.test(href)) {
        result += ' target="_blank" rel="noopener noreferrer nofollow"'
      }
    }
    if (attrs.title) result += ` title="${escapeAttr(attrs.title)}"`
  }

  if (tag === 'ol' && attrs.start && /^\d{1,9}$/.test(attrs.start.trim())) {
    result += ` start="${Number(attrs.start)}"`
  }

  if (tag === 'img') {
    const src = attrs.src ? sanitizeImageUrl(attrs.src) : null
    if (src) {
      result += ` src="${escapeAttr(src)}"`
    }
    result += ` alt="${escapeAttr(attrs.alt ?? '')}"`
    if (attrs.title) result += ` title="${escapeAttr(attrs.title)}"`
    if (attrs['data-size'] && FIGURE_SIZE_VALUES.has(attrs['data-size'])) {
      result += ` data-size="${attrs['data-size']}"`
    }
    result += ' loading="lazy"'
  }

  if (tag === 'figure') {
    const classes = (attrs.class || '')
      .split(/\s+/)
      .filter((c) => ALLOWED_FIGURE_CLASSES.has(c))
    if (!classes.includes('rte-figure')) classes.unshift('rte-figure')
    result += ` class="${classes.join(' ')}"`

    if (attrs['data-align'] && FIGURE_ALIGN_VALUES.has(attrs['data-align'])) {
      result += ` data-align="${attrs['data-align']}"`
    }
    if (attrs['data-size'] && FIGURE_SIZE_VALUES.has(attrs['data-size'])) {
      result += ` data-size="${attrs['data-size']}"`
    }
    if (attrs['data-space'] && FIGURE_SPACE_VALUES.has(attrs['data-space'])) {
      result += ` data-space="${attrs['data-space']}"`
    }
    const widthAttr = (attrs['data-width'] || extractStyleProp(attrs.style || '', 'width') || '').trim()
    if (SAFE_WIDTH_PERCENT_RE.test(widthAttr)) {
      result += ` data-width="${widthAttr}" style="width:${widthAttr}"`
    }
  }

  if (tag === 'figcaption') {
    result += ' class="rte-figcaption"'
  }

  if (tag === 'span' || tag === 'mark') {
    const styles: string[] = []
    const color = extractStyleProp(attrs.style || '', 'color')
    if (color && SAFE_COLOR_RE.test(color)) {
      styles.push(`color:${color}`)
    }
    const bg = extractStyleProp(attrs.style || '', 'background-color')
    if (bg && SAFE_COLOR_RE.test(bg)) {
      styles.push(`background-color:${bg}`)
    }
    if (styles.length > 0) {
      result += ` style="${styles.join(';')}"`
    }
  }

  if (BLOCK_STYLE_TAGS.has(tag)) {
    const styles: string[] = []
    const align = extractStyleProp(attrs.style || '', 'text-align')
    if (align && /^(left|center|right|justify)$/i.test(align)) {
      styles.push(`text-align:${align.toLowerCase()}`)
    }
    const lineHeight = extractStyleProp(attrs.style || '', 'line-height')
    if (lineHeight && SAFE_LINE_HEIGHT_RE.test(lineHeight)) {
      styles.push(`line-height:${lineHeight}`)
    }
    const marginBottom = extractStyleProp(attrs.style || '', 'margin-bottom')
    if (marginBottom && SAFE_MARGIN_BOTTOM_RE.test(marginBottom)) {
      styles.push(`margin-bottom:${marginBottom}`)
    }
    if (styles.length > 0) {
      result += ` style="${styles.join(';')}"`
    }
  }

  return result
}

/**
 * Bersihkan HTML dengan daftar putih. Tag tak dikenal dibuang (isi teks
 * dipertahankan), tag berbahaya dibuang beserta isinya, atribut di luar daftar
 * putih dihapus, dan URL tidak aman dinonaktifkan.
 */
export function sanitizeRichHtml(input: string): string {
  const source = input || ''
  if (!source) return ''

  let out = ''
  let cursor = 0
  let skipTag: string | null = null
  let skipDepth = 0
  const stack: string[] = []

  const closeTag = (name: string) => {
    const index = stack.lastIndexOf(name)
    if (index === -1) return
    for (let i = stack.length - 1; i >= index; i -= 1) out += `</${stack[i]}>`
    stack.length = index
  }

  const re = new RegExp(TAG_RE.source, 'g')
  let match: RegExpExecArray | null

  while ((match = re.exec(source))) {
    const raw = match[0]
    const text = source.slice(cursor, match.index)
    cursor = match.index + raw.length

    const fullName = (match[1] || '').toLowerCase()
    // Tag ber-namespace seperti <o:p> dari Microsoft Word dibuang tag-nya saja.
    const name = fullName.includes(':') ? '' : fullName
    const isComment = raw.startsWith('<!--')
    const isDeclaration = !fullName && (raw.startsWith('<!') || raw.startsWith('<?'))
    const isClosing = /^<\//.test(raw)

    // Sedang melewati isi tag berbahaya (mis. <script>…</script>).
    if (skipDepth > 0) {
      if (!isComment && !isDeclaration && name === skipTag) {
        if (isClosing) {
          skipDepth -= 1
          if (skipDepth === 0) skipTag = null
        } else if (!isSelfClosingTag(raw)) {
          skipDepth += 1
        }
      }
      continue
    }

    if (isComment || isDeclaration) {
      out += escapeHtmlText(text)
      continue
    }

    if (DROP_CONTENT_TAGS.has(name)) {
      out += escapeHtmlText(text)
      if (!isClosing && !isSelfClosingTag(raw)) {
        skipTag = name
        skipDepth = 1
      }
      continue
    }

    out += escapeHtmlText(text)

    if (!name || DROP_TAG_ONLY.has(name)) continue

    if (!ALLOWED_TAGS.has(name)) continue

    if (isClosing) {
      closeTag(name)
      continue
    }

    const parsedAttrs = parseAttrs(match[2] || '')

    if (name === 'img') {
      // Tolak <img> tanpa src aman (mis. data:base64 atau javascript:)
      if (!parsedAttrs.src || !sanitizeImageUrl(parsedAttrs.src)) {
        continue
      }
    }

    if (VOID_TAGS.has(name)) {
      const attrs = renderAttrs(name, parsedAttrs)
      out += `<${name}${attrs}>`
      continue
    }

    const attrs = renderAttrs(name, parsedAttrs)
    out += `<${name}${attrs}>`
    stack.push(name)
  }

  out += escapeHtmlText(source.slice(cursor))

  // Tutup tag yang masih terbuka supaya struktur HTML tetap valid.
  while (stack.length > 0) {
    out += `</${stack.pop()}>`
  }

  return out
}

export type ImageAlign = 'left' | 'center' | 'right'
export type ImageSize = 'small' | 'medium' | 'large' | 'full' | 'custom'
export type ImageSpace = 'compact' | 'normal' | 'relaxed'

export interface FigureImageOptions {
  src: string
  alt?: string
  caption?: string
  align?: ImageAlign
  size?: ImageSize
  widthPercent?: string
  space?: ImageSpace
}

/** Bangun markup `<figure>` standar untuk gambar artikel yang aman & konsisten. */
export function buildImageFigureHtml({
  src,
  alt = '',
  caption = '',
  align = 'center',
  size = 'large',
  widthPercent,
  space = 'normal',
}: FigureImageOptions): string {
  const safeSrc = sanitizeImageUrl(src)
  if (!safeSrc) return ''

  const safeAlign: ImageAlign = FIGURE_ALIGN_VALUES.has(align) ? align : 'center'
  const safeSize: ImageSize = FIGURE_SIZE_VALUES.has(size) ? size : 'large'
  const safeSpace: ImageSpace = FIGURE_SPACE_VALUES.has(space) ? space : 'normal'

  const classes = [
    'rte-figure',
    `rte-align-${safeAlign}`,
    `rte-size-${safeSize}`,
    `rte-space-${safeSpace}`,
  ].join(' ')

  const widthAttr =
    safeSize === 'custom' && widthPercent && SAFE_WIDTH_PERCENT_RE.test(widthPercent.trim())
      ? ` data-width="${widthPercent.trim()}" style="width:${widthPercent.trim()}"`
      : ''

  const captionHtml = caption.trim()
    ? `<figcaption class="rte-figcaption">${escapePlainText(caption.trim())}</figcaption>`
    : ''

  return `<figure class="${classes}" data-align="${safeAlign}" data-size="${safeSize}" data-space="${safeSpace}"${widthAttr}><img src="${escapeAttr(safeSrc)}" alt="${escapeAttr(alt.trim())}" data-size="${safeSize}" loading="lazy">${captionHtml}</figure>`
}
