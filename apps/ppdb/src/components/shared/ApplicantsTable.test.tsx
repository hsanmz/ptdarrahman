import { render, screen, fireEvent, within } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import ApplicantsTable from './ApplicantsTable'

const applicant = {
  id: 'aaaaaaaa-1111-2222-3333-444444444444',
  full_name: 'Muhammad Abdul Rahman Al-Fatih',
  email: 'muhammad.abdul.rahman.alfatih@contoh-domain-panjang.sch.id',
  phone: '081234567890',
  wave_name: 'Gelombang 1 — 2026/2027',
  payment_status: 'paid',
  status: 'document_uploaded',
}

function renderTable(props: Partial<Parameters<typeof ApplicantsTable>[0]> = {}) {
  return render(
    <ApplicantsTable
      applicants={[applicant]}
      loading={false}
      hasActivePeriod={true}
      showSelectionColumn
      {...props}
    />
  )
}

describe('ApplicantsTable — struktur & proporsi kolom', () => {
  it('menampilkan header ringkas yang tidak berhimpitan', () => {
    renderTable()
    for (const label of ['Pendaftar', 'Kontak', 'Pembayaran', 'Dokumen', 'Seleksi']) {
      expect(screen.getByRole('columnheader', { name: label })).toBeInTheDocument()
    }
    expect(screen.queryByRole('columnheader', { name: /jalur/i })).not.toBeInTheDocument()
  })

  it('memakai colgroup eksplisit berjumlah sama dengan kolom (dengan seleksi)', () => {
    const { container } = renderTable()
    expect(container.querySelectorAll('colgroup col')).toHaveLength(6)
  })

  it('memakai colgroup eksplisit berjumlah sama dengan kolom (tanpa seleksi)', () => {
    const { container } = renderTable({ showSelectionColumn: false })
    expect(container.querySelectorAll('colgroup col')).toHaveLength(5)
    expect(screen.queryByRole('columnheader', { name: 'Seleksi' })).not.toBeInTheDocument()
  })

  it('menyembunyikan tabel desktop di mobile dan menyediakan daftar kartu mobile tanpa scroll horizontal', () => {
    const { container } = renderTable()
    const table = container.querySelector('table')!
    const desktopWrapper = table.closest('.hidden.md\\:block')
    expect(desktopWrapper).not.toBeNull()
    expect(table.className).toContain('xl:table-fixed')
    expect(screen.getByTestId('applicants-mobile-list').className).toContain('md:hidden')
  })
})

describe('ApplicantsTable — keterbacaan data', () => {
  it('meringkas nama, email, dan WhatsApp dengan atribut title agar tetap utuh saat terpotong', () => {
    const { container } = renderTable()
    expect(screen.getByTitle(applicant.full_name)).toBeInTheDocument()
    expect(screen.getByTitle(applicant.email)).toBeInTheDocument()
    expect(screen.getByTitle(applicant.phone)).toBeInTheDocument()
    expect(container.querySelectorAll('.truncate').length).toBeGreaterThanOrEqual(3)
  })

  it('menampilkan status pembayaran, dokumen, dan seleksi secara konsisten di desktop & mobile', () => {
    const { container } = renderTable()
    const desktopTable = container.querySelector('table')!
    expect(within(desktopTable).getByText('Lunas')).toBeInTheDocument()
    expect(within(desktopTable).getByText('Menunggu')).toBeInTheDocument()
    expect(within(desktopTable).getByTitle('Menunggu Verifikasi')).toBeInTheDocument()
    expect(within(desktopTable).getByText('—')).toBeInTheDocument()

    const mobileList = screen.getByTestId('applicants-mobile-list')
    expect(within(mobileList).getByText('Lunas')).toBeInTheDocument()
    expect(within(mobileList).getByText('Menunggu')).toBeInTheDocument()
  })
})

describe('ApplicantsTable — fungsi tetap berjalan', () => {
  it('memanggil onRowClick saat baris atau kartu mobile diklik', () => {
    const onRowClick = vi.fn()
    const { container } = renderTable({ onRowClick })
    const desktopTable = container.querySelector('table')!
    fireEvent.click(within(desktopTable).getByText(applicant.full_name))
    expect(onRowClick).toHaveBeenCalledWith(applicant)

    const mobileList = screen.getByTestId('applicants-mobile-list')
    fireEvent.click(within(mobileList).getByText(applicant.full_name))
    expect(onRowClick).toHaveBeenCalledTimes(2)
  })

  it('menampilkan empty state saat tidak ada pendaftar', () => {
    const { container } = renderTable({ applicants: [] })
    const desktopTable = container.querySelector('table')!
    expect(within(desktopTable).getByText('Belum Ada Pendaftar')).toBeInTheDocument()
    expect(within(screen.getByTestId('applicants-mobile-list')).getByText('Belum Ada Pendaftar')).toBeInTheDocument()
  })

  it('menampilkan state periode tidak aktif', () => {
    const { container } = renderTable({ applicants: [], hasActivePeriod: false })
    const desktopTable = container.querySelector('table')!
    expect(within(desktopTable).getByText('Tidak Ada Periode Aktif')).toBeInTheDocument()
  })

  it('menampilkan skeleton saat loading', () => {
    const { container } = renderTable({ applicants: [], loading: true })
    expect(container.querySelectorAll('tbody tr').length).toBe(6)
  })
})
