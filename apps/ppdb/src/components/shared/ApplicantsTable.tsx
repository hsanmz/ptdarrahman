import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui"
import { EmptyState } from "@/components/ui"
import { TableSkeletonRows } from "@/components/ui"
import { UserRoundSearch, Waves, ChevronRight } from 'lucide-react'
import PaymentStatusBadge from './PaymentStatusBadge'
import { cn } from '@/lib/utils'
import { resultStatusMeta } from '@/lib/selectionStatus'

interface ApplicantsTableProps {
  applicants: any[]
  loading: boolean
  hasActivePeriod: boolean | null
  showSelectionColumn?: boolean
  onRowClick?: (applicant: any) => void
}


/** Ubah nilai snake_case/kebab-case menjadi label yang rapi. */
function humanize(value?: string | null) {
  if (!value) return ''
  return value
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function DocStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string; dot?: string; title?: string }> = {
    document_uploaded: { label: 'Menunggu', title: 'Menunggu Verifikasi', cls: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200', dot: 'bg-amber-500' },
    document_uploaded_pending: { label: 'Menunggu', title: 'Menunggu Verifikasi', cls: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200', dot: 'bg-amber-500' },
    document_approved: { label: 'Disetujui', cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200', dot: 'bg-emerald-500' },
    document_rejected: { label: 'Ditolak', title: 'Ditolak — perlu revisi', cls: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200', dot: 'bg-red-500' },
  }
  const resolved = ['passed', 'failed', 'selection'].includes(status)
    ? map.document_approved
    : map[status] || { label: humanize(status) || '-', cls: 'bg-slate-50 text-slate-600 ring-1 ring-inset ring-slate-200', dot: 'bg-slate-400' }
  return (
    <span
      title={resolved.title}
      className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap', resolved.cls)}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', resolved.dot)} />
      {resolved.label}
    </span>
  )
}

function SelectionStatusBadge({ status }: { status?: string }) {
  const meta = resultStatusMeta(status)
  if (!['passed', 'failed', 'conditional', 'waitlist', 'selection'].includes(status || '')) {
    return <span className="text-sm text-slate-300">—</span>
  }
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset whitespace-nowrap', meta.cls)}>
      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', meta.dot)} />
      {meta.label}
    </span>
  )
}

const headBase = 'h-11 text-[11px] font-bold uppercase tracking-wide text-slate-500 whitespace-nowrap align-middle'

export default function ApplicantsTable({ applicants, loading, hasActivePeriod, showSelectionColumn = false, onRowClick }: ApplicantsTableProps) {
  const totalCols = showSelectionColumn ? 6 : 5

  return (
    <>
      {/* Desktop Table */}
      <div className="hidden md:block">
        <Table className="w-full min-w-[880px] xl:min-w-0 xl:table-fixed">
          {/*
            Proporsi kolom eksplisit. Di bawah `xl` tabel memakai auto-layout
            (horizontal scroll terkendali) supaya konten tidak saling menekan;
            mulai `xl` tabel dikunci `table-fixed` dengan proporsi di bawah.
          */}
          <colgroup>
            <col className={showSelectionColumn ? 'xl:w-[26%]' : 'xl:w-[34%]'} />
            <col className={showSelectionColumn ? 'xl:w-[22%]' : 'xl:w-[28%]'} />
            <col className={showSelectionColumn ? 'xl:w-[15%]' : 'xl:w-[16%]'} />
            <col className={showSelectionColumn ? 'xl:w-[17%]' : 'xl:w-[16%]'} />
            {showSelectionColumn && <col className="xl:w-[14%]" />}
            <col className="xl:w-[6%]" />
          </colgroup>
          <TableHeader className="bg-emerald-primary/[0.04] [&_tr]:border-slate-200">
            <TableRow className="hover:bg-transparent">
              <TableHead className={cn(headBase, 'px-4')}>Pendaftar</TableHead>
              <TableHead className={cn(headBase, 'px-4')}>Kontak</TableHead>
              <TableHead className={cn(headBase, 'px-2.5')}>Pembayaran</TableHead>
              <TableHead className={cn(headBase, 'px-2.5')}>Dokumen</TableHead>
              {showSelectionColumn && <TableHead className={cn(headBase, 'px-2.5')}>Seleksi</TableHead>}
              <TableHead className={cn(headBase, 'px-3 text-right')}>
                <span className="sr-only">Aksi</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableSkeletonRows cols={totalCols} rows={6} />
            ) : applicants.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={totalCols} className="py-8">
                  <EmptyState
                    icon={hasActivePeriod === false ? Waves : UserRoundSearch}
                    title={hasActivePeriod === false ? "Tidak Ada Periode Aktif" : "Belum Ada Pendaftar"}
                    description={
                      hasActivePeriod === false
                        ? "Aktifkan periode terlebih dahulu untuk menampilkan data."
                        : "Belum ada pendaftar yang sesuai kriteria pencarian."
                    }
                    className="bg-transparent border-transparent"
                  />
                </TableCell>
              </TableRow>
            ) : (
              applicants.map((a) => (
                <TableRow
                  key={a.id}
                  onClick={() => onRowClick?.(a)}
                  className={cn(
                    'group border-slate-100 transition-colors',
                    onRowClick && 'cursor-pointer hover:bg-emerald-primary/[0.05]'
                  )}
                >
                  {/* Pendaftar */}
                  <TableCell className="px-4 py-3.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-slate-800" title={a.full_name}>
                        {a.full_name || 'Tanpa Nama'}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 min-w-0 text-xs text-slate-500">
                        <Waves className="h-3 w-3 shrink-0 text-emerald-primary/60" />
                        <span className="truncate">{a.wave_name || 'Tanpa gelombang'}</span>
                      </div>
                    </div>
                  </TableCell>

                  {/* Kontak */}
                  <TableCell className="px-4 py-3.5">
                    <div className="min-w-0 space-y-0.5">
                      <div className="truncate text-sm font-medium text-slate-700" title={a.email}>
                        {a.email || '—'}
                      </div>
                      <div className="truncate text-xs tabular-nums text-slate-500" title={a.phone}>
                        {a.phone || 'Nomor WA belum diisi'}
                      </div>
                    </div>
                  </TableCell>

                  {/* Pembayaran */}
                  <TableCell className="px-2.5 py-3.5">
                    <PaymentStatusBadge status={a.payment_status} />
                  </TableCell>

                  {/* Dokumen */}
                  <TableCell className="px-2.5 py-3.5">
                    <DocStatusBadge status={a.status} />
                  </TableCell>

                  {/* Seleksi */}
                  {showSelectionColumn && (
                    <TableCell className="px-2.5 py-3.5">
                      <SelectionStatusBadge status={a.status} />
                    </TableCell>
                  )}

                  {/* Aksi */}
                  <TableCell className="px-3 py-3.5 text-right">
                    {onRowClick && (
                      <span
                        aria-hidden="true"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-300 transition-colors group-hover:bg-emerald-primary/10 group-hover:text-primary"
                      >
                        <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden divide-y divide-slate-100" data-testid="applicants-mobile-list">
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-24 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : applicants.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={hasActivePeriod === false ? Waves : UserRoundSearch}
              title={hasActivePeriod === false ? "Tidak Ada Periode Aktif" : "Belum Ada Pendaftar"}
              description={
                hasActivePeriod === false
                  ? "Aktifkan periode terlebih dahulu untuk menampilkan data."
                  : "Belum ada pendaftar yang sesuai kriteria pencarian."
              }
              className="bg-transparent border-transparent"
            />
          </div>
        ) : (
          applicants.map((a) => (
            <div
              key={a.id}
              onClick={() => onRowClick?.(a)}
              className={cn(
                'space-y-2.5 p-4 transition-colors',
                onRowClick && 'cursor-pointer hover:bg-emerald-primary/[0.04] active:bg-emerald-primary/[0.08]'
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {a.full_name || 'Tanpa Nama'}
                  </p>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                    <Waves className="h-3 w-3 shrink-0 text-emerald-primary/60" />
                    <span className="truncate">{a.wave_name || 'Tanpa gelombang'}</span>
                  </div>
                </div>
                {onRowClick && (
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 mt-0.5" />
                )}
              </div>

              <div className="space-y-0.5 text-xs text-slate-600">
                <p className="truncate">{a.email || '—'}</p>
                <p className="truncate tabular-nums text-slate-500">
                  {a.phone || 'Nomor WA belum diisi'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <PaymentStatusBadge status={a.payment_status} />
                <DocStatusBadge status={a.status} />
                {showSelectionColumn && <SelectionStatusBadge status={a.status} />}
              </div>
            </div>
          ))
        )}
      </div>
    </>
  )
}
