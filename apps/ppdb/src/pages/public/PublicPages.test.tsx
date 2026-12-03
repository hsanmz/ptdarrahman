import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import LandingPage from './LandingPage'
import KurikulumFasilitasPage from './KurikulumFasilitasPage'
import BiayaBeasiswaPage from './BiayaBeasiswaPage'
import SyaratKetentuanPage from './SyaratKetentuanPage'
import AlurJadwalPage from './AlurJadwalPage'
import FaqPage from './FaqPage'

// Mock apiFetch
vi.mock('@/api/client', () => ({
  apiFetch: vi.fn().mockImplementation((url: string) => {
    if (url.includes('/ppdb/waves/active-public/fees')) {
      return Promise.resolve({
        active: true,
        wave_name: 'Gelombang 1',
        academic_year: '2026/2027',
        form_fee: 350000,
        minimum_dp: 3000000,
        early_discount_quota: 10,
        items: [],
      })
    }
    if (url.includes('/ppdb/waves/active-public')) {
      return Promise.resolve({
        active: true,
        registration_open: true,
        name: 'Gelombang 1',
        academic_year: '2026/2027',
        quota: 30,
        paid_count: 5,
        form_fee: 350000,
        minimum_dp: 3000000,
        early_discount_quota: 10,
      })
    }
    return Promise.resolve([])
  }),
  API_BASE: 'http://localhost:8000',
}))

vi.mock('@repo/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@repo/ui')>()),
  useBrand: () => ({ logoUrl: '' }),
  resolveCompanyProfileUrl: () => 'http://localhost:3000',
}))

describe('PANDA Admission Public Pages', () => {
  it('renders LandingPage (Beranda Admisi PANDA) with live status, 6 docs, 8 stages, and verification', async () => {
    render(
      <BrowserRouter>
        <LandingPage />
      </BrowserRouter>
    )
    expect(screen.getByText(/PANDA · Student Admission/i)).toBeInTheDocument()
    expect((await screen.findAllByText(/Pendaftaran Pesantren Tahfidz & Digital Ar-Rahman/i)).length).toBeGreaterThan(0)
    expect(screen.getByText(/Daftar Santri Baru/i)).toBeInTheDocument()
    expect(screen.getByText(/Siapkan Data & 6 Berkas Wajib Ini/i)).toBeInTheDocument()
    expect(screen.getByText(/Biaya Pendidikan Santri Baru/i)).toBeInTheDocument()
    expect(screen.getByText(/Cek Keaslian LoA & Kuitansi/i)).toBeInTheDocument()
  })

  it('renders KurikulumFasilitasPage with tabs and curriculum items', async () => {
    render(
      <BrowserRouter>
        <KurikulumFasilitasPage />
      </BrowserRouter>
    )
    expect(screen.getByText(/Kurikulum Terpadu & Fasilitas Asrama/i)).toBeInTheDocument()
    expect(await screen.findByText(/5 Pilar Kurikulum Terintegrasi/i)).toBeInTheDocument()
  })

  it('renders BiayaBeasiswaPage with fees breakdown, simulator, and scholarships', async () => {
    render(
      <BrowserRouter>
        <BiayaBeasiswaPage />
      </BrowserRouter>
    )
    expect(screen.getByText(/Rincian Biaya Pendidikan & Beasiswa/i)).toBeInTheDocument()
    expect(screen.getByText(/Biaya Formulir \(QRIS\)/i)).toBeInTheDocument()
    expect(screen.getByText(/Simulasi Penyetoran Setelah LoA Ditandatangani/i)).toBeInTheDocument()
    expect(screen.getByText(/Peluang Beasiswa Prestasi & Afirmasi/i)).toBeInTheDocument()
  })

  it('renders SyaratKetentuanPage with requirements, 6 documents, and 10 health questions', () => {
    render(
      <BrowserRouter>
        <SyaratKetentuanPage />
      </BrowserRouter>
    )
    expect(screen.getByText(/Syarat & Ketentuan PANDA/i)).toBeInTheDocument()
    expect(screen.getByText(/6 Dokumen Persyaratan Wajib/i)).toBeInTheDocument()
    expect(screen.getByText(/Kuesioner Kesehatan Mandiri \(10 Pertanyaan Baku\)/i)).toBeInTheDocument()
  })

  it('renders AlurJadwalPage with 8 stages, selection specs, and batch cutoff rules', () => {
    render(
      <BrowserRouter>
        <AlurJadwalPage />
      </BrowserRouter>
    )
    expect(screen.getByText(/Alur Pendaftaran & Mekanisme Seleksi/i)).toBeInTheDocument()
    expect(screen.getByText(/8 Tahap Pendaftaran PANDA/i)).toBeInTheDocument()
    expect(screen.getByText(/Sistem Batching & Cutoff Ujian Seleksi/i)).toBeInTheDocument()
  })

  it('renders FaqPage with admission FAQs, search input, and verification center', () => {
    render(
      <BrowserRouter>
        <FaqPage />
      </BrowserRouter>
    )
    expect(screen.getByText(/Pertanyaan yang Sering Diajukan \(FAQ\)/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/Cari pertanyaan/i)).toBeInTheDocument()
    expect(screen.getByText(/Apakah membuat akun di PANDA sudah mengunci kuota gelombang\?/i)).toBeInTheDocument()
    expect(screen.getByText(/Cek Keaslian LoA & Kuitansi PANDA/i)).toBeInTheDocument()
  })
})
