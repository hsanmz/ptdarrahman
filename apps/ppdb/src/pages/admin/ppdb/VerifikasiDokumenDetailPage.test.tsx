import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import VerifikasiDokumenDetailPage from './VerifikasiDokumenDetailPage'

const mockApiFetch = vi.fn()
const mockToast = vi.fn()

vi.mock('@/api/client', () => ({
  apiFetch: (...args: any[]) => mockApiFetch(...args),
}))

vi.mock('@/components/Toast', () => ({
  useToast: () => ({ toast: mockToast }),
}))

vi.mock('@repo/ui', async () => {
  const actual = await vi.importActual<any>('@repo/ui')
  return {
    ...actual,
    DocTrigger: () => <div data-testid="doc-trigger" />,
  }
})

const baseApplicant = {
  id: 'app-001',
  full_name: 'Fulan Bin Fulan',
  status: 'document_uploaded_pending',
  wave_name: 'Gelombang 1',
  nisn: '0012345678',
  nik: '3201234567890001',
}

function renderDetailPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin/verifikasi-dokumen/app-001']}>
        <Routes>
          <Route
            path="/admin/verifikasi-dokumen/:id"
            element={<VerifikasiDokumenDetailPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('VerifikasiDokumenDetailPage — guard dokumen belum diunggah', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('menonaktifkan seluruh aksi Setujui, Tolak, Setujui Semua, dan Verifikasi Dokumen saat peserta belum upload dokumen sama sekali', async () => {
    mockApiFetch.mockImplementation((url: string) => {
      if (url.endsWith('/documents')) {
        return Promise.resolve({ data: [] })
      }
      return Promise.resolve(baseApplicant)
    })

    renderDetailPage()

    expect(
      await screen.findByText('Peserta Belum Mengunggah Dokumen Sama Sekali')
    ).toBeInTheDocument()

    // Tidak boleh ada tombol Setujui Semua
    expect(screen.queryByRole('button', { name: /setujui semua/i })).not.toBeInTheDocument()

    // Tombol Verifikasi Dokumen di header harus disabled
    const verifyBtn = screen.getByRole('button', { name: /verifikasi dokumen/i })
    expect(verifyBtn).toBeDisabled()

    // Semua tombol Setujui dan Tolak per dokumen harus disabled
    const approveButtons = screen.getAllByRole('button', { name: /^setujui$/i })
    const rejectButtons = screen.getAllByRole('button', { name: /^tolak$/i })
    expect(approveButtons.length).toBeGreaterThan(0)
    expect(rejectButtons.length).toBeGreaterThan(0)
    approveButtons.forEach((btn) => expect(btn).toBeDisabled())
    rejectButtons.forEach((btn) => expect(btn).toBeDisabled())
  })

  it('hanya mengaktifkan Setujui/Tolak pada dokumen yang sudah diunggah dan membiarkan dokumen kosong tetap nonaktif', async () => {
    mockApiFetch.mockImplementation((url: string) => {
      if (url.endsWith('/documents')) {
        return Promise.resolve({
          data: [
            {
              id: 'doc-nisn',
              original_name: 'nisn.pdf',
              mime_type: 'application/pdf',
              size_bytes: 1024,
              public_url: 'https://example.com/nisn.pdf',
              doc_type: 'NISN',
              created_at: '2026-10-01T08:00:00Z',
            },
          ],
        })
      }
      return Promise.resolve({ ...baseApplicant, status: 'document_uploaded' })
    })

    renderDetailPage()

    expect(await screen.findByText(/1 dari 9 terunggah/i)).toBeInTheDocument()

    // Setujui Semua hanya menghitung 1 dokumen yang terunggah
    const approveAllBtn = screen.getByRole('button', { name: /setujui semua \(1\)/i })
    expect(approveAllBtn).toBeEnabled()

    // Sebelum dinilai, tombol Verifikasi Dokumen masih disabled
    const verifyBtn = screen.getByRole('button', { name: /verifikasi dokumen/i })
    expect(verifyBtn).toBeDisabled()

    // Hanya dokumen NISN (header + body = 2 tombol Setujui) yang enabled; dokumen lainnya disabled
    const approveButtons = screen.getAllByRole('button', { name: /^setujui$/i })
    const enabledApproveButtons = approveButtons.filter((b) => !(b as HTMLButtonElement).disabled)
    const disabledApproveButtons = approveButtons.filter((b) => (b as HTMLButtonElement).disabled)
    expect(enabledApproveButtons.length).toBe(2)
    expect(disabledApproveButtons.length).toBeGreaterThan(0)

    // Klik Setujui Semua (1), lalu Verifikasi Dokumen menjadi aktif
    fireEvent.click(approveAllBtn)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /verifikasi dokumen/i })).toBeEnabled()
    })
  })
})
