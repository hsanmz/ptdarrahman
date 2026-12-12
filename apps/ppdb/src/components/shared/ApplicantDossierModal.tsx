import { HealthIdentificationViewer } from './HealthIdentificationViewer'
import { cleanDecisionNotes, resultStatusLabel } from '@/lib/selectionStatus'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, apiFetchBlob } from '@/api/client'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Badge,
  Button,
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui'
import {
  Archive,
  Download,
  FileText,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Clock,
  Shield,
  User,
  CreditCard,
  Award,
  Calendar,
  Phone,
  Mail,
  Home,
  Loader2,
  GraduationCap,
  Printer,
} from 'lucide-react'
import { useToast } from '@/components/Toast'
import ApplicantTranscriptModal from './ApplicantTranscriptModal'
import ApplicantLoAModal from './ApplicantLoAModal'
import MoveSessionDialog from './MoveSessionDialog'

interface ApplicantDossierModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  applicantId: string
}

function formatDate(iso?: string | null) {
  if (!iso) return '-'
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

function formatRupiah(amount?: number | null) {
  if (amount == null) return 'Rp 0'
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount)
}

function DocStatusBadge({ status }: { status: string }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full text-xs font-medium ring-1 ring-inset ring-emerald-200">
        <CheckCircle2 className="h-3 w-3" /> Disetujui
      </span>
    )
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1 text-red-700 bg-red-50 px-2 py-0.5 rounded-full text-xs font-medium ring-1 ring-inset ring-red-200">
        <XCircle className="h-3 w-3" /> Ditolak
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full text-xs font-medium ring-1 ring-inset ring-amber-200">
      <Clock className="h-3 w-3" /> Menunggu
    </span>
  )
}

export default function ApplicantDossierModal({
  open,
  onOpenChange,
  applicantId,
}: ApplicantDossierModalProps) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [downloadingZip, setDownloadingZip] = useState(false)
  const [transcriptOpen, setTranscriptOpen] = useState(false)
  const [loaOpen, setLoaOpen] = useState(false)
  const [rescheduleOpen, setRescheduleOpen] = useState(false)

  const { data: dossier, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['applicant-dossier', applicantId],
    queryFn: async () => {
      return await apiFetch<any>(`/ppdb/archive/applicants/${applicantId}/dossier`)
    },
    enabled: open && !!applicantId,
  })

  const applicant = dossier?.applicant
  const documents = dossier?.documents || []
  const transcript = dossier?.transcript
  const loa = dossier?.loa
  const payments = dossier?.payments

  const { data: availableSessions = [] } = useQuery({
    queryKey: ['available-reschedule-sessions', applicant?.wave_id],
    queryFn: async () => {
      const res = await apiFetch<any>('/selection/sessions')
      const all: any[] = res?.data || []
      return applicant?.wave_id ? all.filter((s) => s.wave_id === applicant.wave_id) : all
    },
    enabled: rescheduleOpen,
  })

  const handleDownloadZip = async () => {
    if (!applicantId || !applicant) return
    setDownloadingZip(true)
    try {
      const blob = await apiFetchBlob(`/ppdb/archive/applicants/${applicantId}/dossier/zip`)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const safeName = (applicant.full_name || 'pendaftar').replace(/[^a-zA-Z0-9_-]/g, '_')
      a.download = `dossier_${safeName}_${applicantId.slice(0, 8)}.zip`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      toast('success', 'ZIP Dossier lengkap berhasil diunduh.')
    } catch (err: any) {
      toast('error', `Gagal mengunduh ZIP: ${err.message || 'Terjadi kesalahan'}`)
    } finally {
      setDownloadingZip(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="w-[96vw] max-w-4xl max-h-[90vh] overflow-y-auto p-0">
          {/* Header */}
          <div className="bg-slate-50 border-b p-4 sm:p-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
                    <Archive className="h-4 w-4" />
                  </span>
                  <DialogTitle className="text-xl font-bold text-slate-900">
                    Dossier Pendaftar
                  </DialogTitle>
                  <Badge variant="outline" className="font-mono text-xs text-slate-500">
                    ID: {applicantId.slice(0, 8)}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-1">
                  <Shield className="h-3.5 w-3.5 text-emerald-600" />
                  Pencarian Lintas Periode & Gelombang · Tercatat di Audit Log
                </p>
              </div>

              {applicant && (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="default"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-sm"
                    onClick={handleDownloadZip}
                    disabled={downloadingZip}
                  >
                    {downloadingZip ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                        Mengemas ZIP...
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5 mr-1.5" />
                        Unduh ZIP Dossier
                      </>
                    )}
                  </Button>
                </div>
              )}
            </div>

            {/* Quick Status Bar */}
            {applicant && (
              <div className="mt-4 pt-4 border-t border-slate-200/60 grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <span className="text-muted-foreground block">Nama Lengkap</span>
                  <span className="font-bold text-slate-800 text-sm">{applicant.full_name}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Periode / Gelombang</span>
                  <span className="font-medium text-slate-700">
                    {applicant.period_name || 'Periode Aktif'} · {applicant.wave_name || 'Gelombang'}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Status Seleksi</span>
                  <Badge
                    variant={
                      applicant.status === 'passed'
                        ? 'success'
                        : applicant.status === 'failed'
                        ? 'destructive'
                        : applicant.status === 'conditional'
                        ? 'info'
                        : applicant.status === 'waitlist'
                        ? 'gold'
                        : applicant.status === 'selection'
                        ? 'warning'
                        : 'secondary'
                    }
                    className="uppercase font-semibold mt-0.5"
                  >
                    {resultStatusLabel(applicant.status) || applicant.status || 'Baru'}
                  </Badge>
                </div>
              </div>
            )}
          </div>

          {/* Body Content */}
          <div className="p-3.5 sm:p-6">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mb-3" />
                <p className="text-sm font-medium">Memuat dossier lengkap pendaftar...</p>
              </div>
            ) : isError ? (
              <div className="text-center py-12">
                <p className="text-red-600 font-semibold mb-2">Gagal memuat berkas dossier</p>
                <p className="text-xs text-muted-foreground mb-4">{(error as any)?.message}</p>
                <Button variant="outline" size="sm" onClick={() => refetch()}>
                  Coba Lagi
                </Button>
              </div>
            ) : !applicant ? null : (
              <Tabs defaultValue="biodata" className="w-full">
                <TabsList className="flex items-center justify-start overflow-x-auto touch-pan-x no-scrollbar w-full bg-slate-100 p-1 mb-5 sm:mb-6 gap-1 whitespace-nowrap">
                  <TabsTrigger value="biodata" className="text-xs gap-1.5 shrink-0 px-3 py-1.5">
                    <User className="h-3.5 w-3.5" />
                    Biodata
                  </TabsTrigger>
                  <TabsTrigger value="dokumen" className="text-xs gap-1.5 shrink-0 px-3 py-1.5">
                    <FileText className="h-3.5 w-3.5" />
                    Dokumen ({documents.length})
                  </TabsTrigger>
                  <TabsTrigger value="seleksi" className="text-xs gap-1.5 shrink-0 px-3 py-1.5">
                    <GraduationCap className="h-3.5 w-3.5" />
                    Seleksi & Nilai
                  </TabsTrigger>
                  <TabsTrigger value="pembayaran" className="text-xs gap-1.5 shrink-0 px-3 py-1.5">
                    <CreditCard className="h-3.5 w-3.5" />
                    Keuangan
                  </TabsTrigger>
                  <TabsTrigger value="loa" className="text-xs gap-1.5 shrink-0 px-3 py-1.5">
                    <Award className="h-3.5 w-3.5" />
                    LoA
                  </TabsTrigger>
                </TabsList>

                {/* TAB 1: BIODATA */}
                <TabsContent value="biodata" className="space-y-6">
                  <div className="rounded-xl border border-slate-200 p-5 bg-white space-y-4">
                    <h3 className="font-semibold text-slate-800 text-sm flex items-center gap-2 border-b pb-2">
                      <User className="h-4 w-4 text-emerald-600" /> Data Pribadi Calon Santri
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                      <div>
                        <span className="text-xs text-muted-foreground block">Nama Lengkap</span>
                        <span className="font-medium text-slate-800">{applicant.full_name}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">NISN</span>
                        <span className="font-mono text-slate-800">{applicant.nisn || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">NIK</span>
                        <span className="font-mono text-slate-800">{applicant.nik || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Jenis Kelamin</span>
                        <span className="font-medium text-slate-800">
                          {applicant.gender === 'L' ? 'Laki-laki' : applicant.gender === 'P' ? 'Perempuan' : '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Tempat, Tanggal Lahir</span>
                        <span className="font-medium text-slate-800">
                          {applicant.birth_place || '-'}, {applicant.birth_date || '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Agama</span>
                        <span className="font-medium text-slate-800">{applicant.religion || 'Islam'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Email</span>
                        <span className="font-medium text-slate-800 flex items-center gap-1">
                          <Mail className="h-3 w-3 text-slate-400" /> {applicant.email || '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">No. WhatsApp Calon Santri</span>
                        <span className="font-medium text-slate-800 flex items-center gap-1">
                          <Phone className="h-3 w-3 text-slate-400" /> {applicant.phone || '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Asal Sekolah</span>
                        <span className="font-medium text-slate-800">{applicant.previous_school || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Tahun Kelulusan</span>
                        <span className="font-medium text-slate-800">{applicant.graduation_year || '-'}</span>
                      </div>
                      <div className="sm:col-span-2 md:col-span-3">
                        <span className="text-xs text-muted-foreground block mb-1">Riwayat Kesehatan</span>
                        <HealthIdentificationViewer data={applicant.disease_history} />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-5 bg-white space-y-4">
                    <h3 className="font-semibold text-slate-800 text-sm flex items-center gap-2 border-b pb-2">
                      <Home className="h-4 w-4 text-emerald-600" /> Alamat & Domisili
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      <div className="sm:col-span-2 md:col-span-4">
                        <span className="text-xs text-muted-foreground block">Alamat Lengkap</span>
                        <span className="font-medium text-slate-800">{applicant.address || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Provinsi</span>
                        <span className="font-medium text-slate-800">{applicant.province || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Kabupaten/Kota</span>
                        <span className="font-medium text-slate-800">{applicant.city || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Kecamatan</span>
                        <span className="font-medium text-slate-800">{applicant.district || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Kelurahan/Desa</span>
                        <span className="font-medium text-slate-800">{applicant.village || '-'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 p-5 bg-white space-y-4">
                    <h3 className="font-semibold text-slate-800 text-sm flex items-center gap-2 border-b pb-2">
                      <Phone className="h-4 w-4 text-emerald-600" /> Data Orang Tua / Wali
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                      <div>
                        <span className="text-xs text-muted-foreground block">Nama Ayah</span>
                        <span className="font-medium text-slate-800">{applicant.father_name || applicant.parent_name || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">No. WhatsApp Ayah</span>
                        <span className="font-medium text-slate-800">{applicant.father_phone || applicant.parent_phone || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Pekerjaan Ayah</span>
                        <span className="font-medium text-slate-800">{applicant.father_job || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Nama Ibu</span>
                        <span className="font-medium text-slate-800">{applicant.mother_name || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">No. WhatsApp Ibu</span>
                        <span className="font-medium text-slate-800">{applicant.mother_phone || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Pekerjaan Ibu</span>
                        <span className="font-medium text-slate-800">{applicant.mother_job || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Nama Wali</span>
                        <span className="font-medium text-slate-800">{applicant.guardian_name || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Pekerjaan Wali</span>
                        <span className="font-medium text-slate-800">{applicant.guardian_job || '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground block">Penghasilan Per Bulan</span>
                        <span className="font-medium text-slate-800">{applicant.parent_income || '-'}</span>
                      </div>
                      <div className="sm:col-span-2 md:col-span-3">
                        <span className="text-xs text-muted-foreground block">Email Orang Tua/Wali</span>
                        <span className="font-medium text-slate-800">{applicant.parent_email || '-'}</span>
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* TAB 2: DOKUMEN PERSYARATAN */}
                <TabsContent value="dokumen" className="space-y-4">
                  <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                    <div className="p-4 bg-slate-50 border-b flex items-center justify-between">
                      <div>
                        <h3 className="font-semibold text-sm text-slate-800">Berkas Dokumen Asli</h3>
                        <p className="text-xs text-muted-foreground">
                          Daftar berkas yang diunggah oleh pendaftar beserta status verifikasi.
                        </p>
                      </div>
                    </div>
                    {documents.length === 0 ? (
                      <div className="py-12 text-center text-sm text-muted-foreground">
                        Belum ada dokumen yang diunggah oleh pendaftar.
                      </div>
                    ) : (
                      <>
                        <div className="hidden md:block overflow-x-auto">
                          <Table className="min-w-[650px]">
                            <TableHeader>
                              <TableRow className="bg-slate-50/50">
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Nama Dokumen</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Nama Berkas</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Ukuran</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Status</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Catatan / Verifikasi</TableHead>
                                <TableHead className="text-xs font-semibold text-right whitespace-nowrap">Aksi</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {documents.map((doc: any) => (
                                <TableRow key={doc.id}>
                                  <TableCell className="font-medium text-sm text-slate-800">
                                    {doc.doc_type}
                                  </TableCell>
                                  <TableCell className="text-xs text-slate-600 font-mono">
                                    {doc.original_name || '-'}
                                  </TableCell>
                                  <TableCell className="text-xs text-muted-foreground">
                                    {doc.file_size ? `${Math.round(doc.file_size / 1024)} KB` : '-'}
                                  </TableCell>
                                  <TableCell>
                                    <DocStatusBadge status={doc.status} />
                                  </TableCell>
                                  <TableCell className="text-xs text-slate-600">
                                    {doc.notes ? (
                                      <span className="text-red-600 font-medium">{doc.notes}</span>
                                    ) : doc.verified_at ? (
                                      <span className="text-muted-foreground">
                                        Diverifikasi {formatDate(doc.verified_at)}
                                      </span>
                                    ) : (
                                      '-'
                                    )}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    {doc.public_url ? (
                                      <Button
                                        asChild
                                        variant="outline"
                                        size="sm"
                                        className="h-7 text-xs gap-1"
                                      >
                                        <a
                                          href={doc.public_url}
                                          target="_blank"
                                          rel="noreferrer"
                                        >
                                          Lihat <ExternalLink className="h-3 w-3" />
                                        </a>
                                      </Button>
                                    ) : (
                                      <span className="text-xs text-slate-400">Tidak ada link</span>
                                    )}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>

                        <div className="md:hidden divide-y divide-slate-100">
                          {documents.map((doc: any) => (
                            <div key={doc.id} className="p-4 space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="font-semibold text-sm text-slate-800 truncate">{doc.doc_type}</p>
                                  <p className="text-xs text-slate-600 font-mono truncate">{doc.original_name || '-'}</p>
                                </div>
                                <div className="shrink-0">
                                  <DocStatusBadge status={doc.status} />
                                </div>
                              </div>
                              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                                <span>{doc.file_size ? `${Math.round(doc.file_size / 1024)} KB` : '-'}</span>
                                {doc.public_url ? (
                                  <Button asChild variant="outline" size="sm" className="h-7 text-xs gap-1">
                                    <a href={doc.public_url} target="_blank" rel="noreferrer">
                                      Lihat <ExternalLink className="h-3 w-3" />
                                    </a>
                                  </Button>
                                ) : (
                                  <span className="text-slate-400">Tidak ada link</span>
                                )}
                              </div>
                              {(doc.notes || doc.verified_at) && (
                                <p className="text-xs border-t border-slate-100 pt-1.5">
                                  {doc.notes ? (
                                    <span className="text-red-600 font-medium">{doc.notes}</span>
                                  ) : (
                                    <span className="text-muted-foreground">Diverifikasi {formatDate(doc.verified_at)}</span>
                                  )}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </TabsContent>

                {/* TAB 3: SELEKSI & NILAI */}
                <TabsContent value="seleksi" className="space-y-6">
                  {/* Rubric Breakdown */}
                  <div className="rounded-xl border border-slate-200 p-5 bg-white space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b pb-3">
                      <div className="flex items-center gap-2">
                        <Award className="h-4 w-4 text-emerald-600" />
                        <h3 className="font-semibold text-slate-800 text-sm">
                          Penilaian Seleksi Tahfidz &amp; Wawancara Terpadu
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs gap-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50 border-blue-200"
                          onClick={() => setRescheduleOpen(true)}
                        >
                          <Calendar className="h-3 w-3" />
                          Pindah Sesi
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs gap-1.5"
                          onClick={() => setTranscriptOpen(true)}
                        >
                          <Printer className="h-3 w-3" />
                          Buka Transkrip Resmi
                        </Button>
                      </div>
                    </div>

                    {/* Hasil Ujian CBT Akademik & Psikologi */}
                    {transcript?.cbt_results && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                        {(['akademik', 'psikologi'] as const).map((cbtKey) => {
                          const cbt = transcript.cbt_results[cbtKey]
                          const done =
                            cbt?.attempt_status === 'completed' && cbt?.score != null
                          return (
                            <div
                              key={cbtKey}
                              className="rounded-lg border border-slate-200 p-3 bg-white text-xs"
                            >
                              <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                                <span className="font-semibold text-slate-800 capitalize">
                                  Ujian {cbtKey}
                                </span>
                                {done ? (
                                  <Badge variant="success" className="text-[10px] font-bold">
                                    {Number(cbt.score)} / 100
                                  </Badge>
                                ) : (
                                  <Badge variant="warning" className="text-[10px]">
                                    Belum Ada Nilai
                                  </Badge>
                                )}
                              </div>
                              <p className="text-slate-600 mt-1.5">
                                {cbt ? `${cbt.schedule_name} · ${cbt.session_date || '-'}` : 'Belum ada jadwal ujian.'}
                              </p>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {transcript?.evaluations?.length > 0 ? (
                      <>
                        <div className="hidden md:block overflow-x-auto">
                          <Table className="min-w-[650px]">
                            <TableHeader>
                              <TableRow className="bg-slate-50/50">
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Tipe Evaluasi</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Kriteria Penilaian</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Bobot</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Nilai</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Penguji / Catatan</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {transcript.evaluations.map((ev: any, idx: number) => (
                                <TableRow key={idx}>
                                  <TableCell className="font-medium text-xs capitalize">
                                    {ev.type}
                                  </TableCell>
                                  <TableCell className="text-xs">{ev.criteria}</TableCell>
                                  <TableCell className="text-xs text-muted-foreground">
                                    {ev.weight}%
                                  </TableCell>
                                  <TableCell className="text-xs font-bold text-slate-800">
                                    {ev.score}
                                  </TableCell>
                                  <TableCell className="text-xs text-muted-foreground">
                                    {ev.evaluator_name || '-'} {ev.notes ? `(${ev.notes})` : ''}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>

                        <div className="md:hidden divide-y divide-slate-100 rounded-lg border border-slate-200">
                          {transcript.evaluations.map((ev: any, idx: number) => (
                            <div key={idx} className="p-3 space-y-1.5 text-xs">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                                    {ev.type} · Bobot {ev.weight}%
                                  </span>
                                  <p className="font-semibold text-slate-800 break-words">{ev.criteria}</p>
                                </div>
                                <span className="shrink-0 font-bold text-sm text-slate-900">{ev.score}</span>
                              </div>
                              <p className="text-[11px] text-muted-foreground break-words">
                                Penguji: {ev.evaluator_name || '-'} {ev.notes ? `(${ev.notes})` : ''}
                              </p>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground py-4 text-center">
                        Belum ada data input rubrik penilaian tahfidz/wawancara.
                      </p>
                    )}

                    {(() => {
                      const decisionNotes = transcript?.decision_notes ?? cleanDecisionNotes(transcript?.evaluator_notes)
                      if (!decisionNotes) return null
                      return (
                        <div className="bg-slate-50 p-3 rounded-lg border text-xs">
                          <span className="font-semibold text-slate-700 block mb-1">
                            Catatan Dewan Penguji / Evaluator:
                          </span>
                          <p className="text-slate-600 whitespace-pre-line italic border-l-2 border-slate-300 pl-2.5">{decisionNotes}</p>
                        </div>
                      )
                    })()}
                  </div>
                </TabsContent>

                {/* TAB 4: KEUANGAN & PEMBAYARAN */}
                <TabsContent value="pembayaran" className="space-y-6">
                  {/* Form Payment */}
                  <div className="rounded-xl border border-slate-200 p-5 bg-white space-y-4">
                    <div className="flex items-center justify-between border-b pb-3">
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-emerald-600" />
                        <h3 className="font-semibold text-slate-800 text-sm">
                          Pembayaran Biaya Formulir
                        </h3>
                      </div>
                      <Badge variant="outline" className="text-xs font-mono">
                        Webhook Otomatis
                      </Badge>
                    </div>

                    {payments?.form_payments?.length > 0 ? (
                      <>
                        <div className="hidden md:block overflow-x-auto">
                          <Table className="min-w-[650px]">
                            <TableHeader>
                              <TableRow className="bg-slate-50/50">
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Nomor Invoice</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Nominal</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Status</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Metode</TableHead>
                                <TableHead className="text-xs font-semibold whitespace-nowrap">Waktu Pembayaran</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {payments.form_payments.map((p: any) => (
                                <TableRow key={p.id}>
                                  <TableCell className="font-mono text-xs text-slate-800 font-semibold">
                                    {p.invoice_number || '-'}
                                  </TableCell>
                                  <TableCell className="text-xs font-semibold text-emerald-700">
                                    {formatRupiah(p.amount)}
                                  </TableCell>
                                  <TableCell>
                                    <Badge
                                      variant={
                                        p.status === 'paid' || p.status === 'success'
                                          ? 'success'
                                          : p.status === 'expired' || p.status === 'cancelled' || p.status === 'failed'
                                          ? 'destructive'
                                          : p.status === 'exception'
                                          ? 'warning'
                                          : 'outline'
                                      }
                                      className="text-[10px] uppercase font-bold"
                                      title={p.notes || undefined}
                                    >
                                      {p.status === 'exception' ? 'Pengecualian' : p.status}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="text-xs uppercase text-slate-600">
                                    {p.payment_method || 'PG Gateway'}
                                  </TableCell>
                                  <TableCell className="text-xs text-muted-foreground">
                                    {formatDate(p.paid_at)}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>

                        <div className="md:hidden divide-y divide-slate-100 rounded-lg border border-slate-200">
                          {payments.form_payments.map((p: any) => (
                            <div key={p.id} className="p-3 space-y-2 text-xs">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="font-mono font-semibold text-slate-800 truncate">
                                    {p.invoice_number || '-'}
                                  </p>
                                  <p className="font-semibold text-emerald-700 mt-0.5">
                                    {formatRupiah(p.amount)}
                                  </p>
                                </div>
                                <Badge
                                  variant={
                                    p.status === 'paid' || p.status === 'success'
                                      ? 'success'
                                      : p.status === 'expired' || p.status === 'cancelled' || p.status === 'failed'
                                      ? 'destructive'
                                      : p.status === 'exception'
                                      ? 'warning'
                                      : 'outline'
                                  }
                                  className="shrink-0 text-[10px] uppercase font-bold"
                                >
                                  {p.status === 'exception' ? 'Pengecualian' : p.status}
                                </Badge>
                              </div>
                              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-1.5 text-[11px] text-muted-foreground">
                                <span className="uppercase">{p.payment_method || 'PG Gateway'}</span>
                                <span>{formatDate(p.paid_at)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground py-4 text-center">
                        Tidak ada riwayat transaksi pembayaran formulir.
                      </p>
                    )}
                  </div>
                </TabsContent>

                {/* TAB 5: SURAT LoA */}
                <TabsContent value="loa" className="space-y-4">
                  <div className="rounded-xl border border-slate-200 p-5 bg-white space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b pb-3">
                      <div>
                        <h3 className="font-semibold text-slate-800 text-sm">
                          Surat Penerimaan Resmi (Letter of Acceptance)
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Nomor: {loa?.letter_number || '-'} · Diterbitkan: {formatDate(loa?.issued_at)}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs gap-1.5"
                        onClick={() => setLoaOpen(true)}
                      >
                        <Printer className="h-3 w-3" />
                        Cetak Surat LoA
                      </Button>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-lg border text-xs space-y-3 font-serif">
                      <p className="whitespace-pre-wrap leading-relaxed text-slate-800">
                        {loa?.content || 'Belum ada konten LoA.'}
                      </p>
                      {loa?.fixed_clause && (
                        <div className="p-3 bg-red-50/60 border border-red-200/60 rounded text-[11px] text-red-800 font-sans mt-3">
                          <span className="font-semibold block mb-0.5">Klausul Baku Tidak Dapat Dikembalikan:</span>
                          {loa.fixed_clause}
                        </div>
                      )}
                    </div>
                  </div>

                </TabsContent>
              </Tabs>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Official Modals */}
      <ApplicantTranscriptModal
        open={transcriptOpen}
        onOpenChange={setTranscriptOpen}
        applicantId={applicantId}
      />
      <ApplicantLoAModal
        open={loaOpen}
        onOpenChange={setLoaOpen}
        applicantId={applicantId}
      />
      {/* Modal Pindah Sesi Seleksi */}
      <MoveSessionDialog
        open={rescheduleOpen}
        onOpenChange={setRescheduleOpen}
        sourceSessionId={null}
        sourceSessionLabel={null}
        applicants={
          applicant
            ? [
                {
                  applicant_id: applicantId,
                  full_name: applicant.full_name,
                  phone: applicant.phone,
                  extra_label: applicant.registration_number
                    ? `No. Regis: ${applicant.registration_number}`
                    : null,
                  status_label: null,
                  moves_disabled: false,
                },
              ]
            : []
        }
        targets={availableSessions
          .map((s: any) => ({
            id: s.id,
            name: s.name || s.title,
            session_date: s.session_date,
            start_time: s.start_time,
            end_time: s.end_time,
            tag:
              (s.session_type || '').toLowerCase().includes('wawancara') ||
              (s.session_type || '').toLowerCase().includes('interview')
                ? 'Wawancara'
                : 'Tahfidz',
          }))}
        onMoved={() => {
          queryClient.invalidateQueries({ queryKey: ['applicant-dossier', applicantId] })
          queryClient.invalidateQueries({ queryKey: ['selection-sessions'] })
          queryClient.invalidateQueries({ queryKey: ['available-reschedule-sessions'] })
        }}
      />
    </>
  )
}
