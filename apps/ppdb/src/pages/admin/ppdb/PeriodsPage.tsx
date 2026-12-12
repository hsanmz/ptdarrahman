import { useState } from 'react'
import { ppdbService } from '@/services'
import { useToast } from '@/components/Toast'
import { useCanPage } from '@/hooks/useCan'
import {
  Card, CardContent,
  Table, TableHeader, TableRow, TableHead, TableBody, TableCell,
  Badge, Button, Input, Label, Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogFooter, ConfirmDialog, EmptyState, CurrencyInput
} from '@/components/ui'
import { TableSkeletonRows } from "@/components/ui"
import { Plus, Edit, Trash2, CheckCircle, XCircle, Layers, CalendarX2, Activity, Banknote } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import WavesSheet from './components/WavesSheet'
import PeriodFeeItemsModal from './components/PeriodFeeItemsModal'
import PageHeaderCard from '@/components/shared/PageHeaderCard'

const periodSchema = z.object({
  name: z.string().min(1, 'Nama periode wajib diisi'),
  academic_year: z.string().min(1, 'Tahun ajaran wajib diisi'),
  description: z.string().optional(),
  wa_group_link: z.string().optional(),
  head_of_committee: z.string().optional(),
  // Master tingkat periode — gelombang tidak lagi menyimpan biaya/diskon DP.
  form_fee: z.number().min(0, 'Biaya tidak boleh negatif'),
  minimum_dp: z.number().min(0, 'Minimal DP tidak boleh negatif'),
})

type PeriodFormData = z.infer<typeof periodSchema>

export default function PeriodsPage() {
  const { toast } = useToast()
  const { canCrud } = useCanPage('periods')
  const queryClient = useQueryClient()

  const { data: periods = [], isLoading: loading } = useQuery({
    queryKey: ['periods'],
    queryFn: async () => {
      const res = await ppdbService.getPeriods({ perPage: 100 })
      return res.data || []
    }
  })

  // Modals
  const [showForm, setShowForm] = useState(false)
  const [editingPeriod, setEditingPeriod] = useState<any>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [actionId, setActionId] = useState<{ id: string, type: 'activate' | 'deactivate' } | null>(null)

  // Waves Sheet & Period Fee Items Modal
  const [selectedPeriod, setSelectedPeriod] = useState<any>(null)
  const [feePeriod, setFeePeriod] = useState<any>(null)

  const { register, handleSubmit, reset, setValue, control, formState: { errors, isSubmitting } } = useForm<PeriodFormData>({
    resolver: zodResolver(periodSchema),
    defaultValues: { name: '', academic_year: '', description: '', wa_group_link: '', head_of_committee: '', form_fee: 0, minimum_dp: 0 }
  })

  const formFee = useWatch({ control, name: 'form_fee' })
  const minimumDp = useWatch({ control, name: 'minimum_dp' })

  const invalidateWaveScoped = () => {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ['periods'] }),
      queryClient.invalidateQueries({ queryKey: ['waves'] }),
      queryClient.invalidateQueries({ queryKey: ['applicants'] }),
      queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] })
    ])
  }

  const handleSave = async (data: PeriodFormData) => {
    if (!canCrud) return
    try {
      if (editingPeriod) {
        await ppdbService.updatePeriod(editingPeriod.id, data)
        toast('success', 'Periode berhasil diperbarui')
      } else {
        await ppdbService.createPeriod(data)
        toast('success', 'Periode berhasil ditambahkan')
      }
      await invalidateWaveScoped()
      setShowForm(false)
    } catch (e: any) {
      toast('error', e.message || 'Gagal menyimpan periode')
    }
  }

  const handleDelete = async () => {
    if (!deletingId || !canCrud) return
    try {
      await ppdbService.deletePeriod(deletingId)
      toast('success', 'Periode berhasil dihapus')
      await invalidateWaveScoped()
    } catch (e: any) {
      toast('error', e.message || 'Gagal menghapus periode')
    } finally {
      setDeletingId(null)
    }
  }

  const handleAction = async () => {
    if (!actionId || !canCrud) return
    try {
      if (actionId.type === 'activate') {
        await ppdbService.activatePeriod(actionId.id)
        toast('success', 'Periode berhasil diaktifkan')
      } else {
        await ppdbService.deactivatePeriod(actionId.id)
        toast('success', 'Periode berhasil dinonaktifkan')
      }
      await invalidateWaveScoped()
    } catch (e: any) {
      toast('error', e.message || `Gagal ${actionId.type} periode`)
    } finally {
      setActionId(null)
    }
  }

  const openCreate = () => {
    setEditingPeriod(null)
    reset({ name: '', academic_year: '', description: '', wa_group_link: '', head_of_committee: '', form_fee: 0, minimum_dp: 0 })
    setShowForm(true)
  }

  const openEdit = (p: any) => {
    setEditingPeriod(p)
    reset({
      name: p.name,
      academic_year: p.academic_year || '',
      description: p.description || '',
      wa_group_link: p.wa_group_link || '',
      head_of_committee: p.head_of_committee || '',
      form_fee: p.form_fee ?? 0,
      minimum_dp: p.minimum_dp ?? 0,
    })
    setShowForm(true)
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeaderCard
        title="Periode PPDB"
        description="Kelola data periode, gelombang, dan komponen master biaya pendaftaran."
        loading={loading}
        docKey="ppdb-periods"
        action={
          canCrud ? (
            <Button onClick={openCreate} className="gap-2">
              <Plus className="h-4 w-4" /> Tambah Periode
            </Button>
          ) : undefined
        }
        blocks={[
          { icon: Layers, label: 'Total Periode', value: `${periods.length} periode`, active: true },
          {
            icon: Activity,
            label: 'Periode Aktif',
            value: `${periods.filter((p: any) => p.status === 'active').length} periode`,
            active: periods.some((p: any) => p.status === 'active'),
            pulse: periods.some((p: any) => p.status === 'active'),
          },
        ]}
      />

      <Card>
        <CardContent className="p-0">
          {/* Desktop Table */}
          <div className="hidden md:block">
            <Table className="min-w-[680px]">
              <TableHeader className="bg-primary/5">
                <TableRow>
                  <TableHead className="whitespace-nowrap">Nama Periode</TableHead>
                  <TableHead className="whitespace-nowrap">Tahun Ajaran</TableHead>
                  <TableHead>Deskripsi</TableHead>
                  <TableHead className="whitespace-nowrap">Status</TableHead>
                  <TableHead className="whitespace-nowrap">Konfigurasi</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableSkeletonRows cols={6} rows={5} />
                ) : periods.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8">
                      <EmptyState
                        icon={CalendarX2}
                        title="Belum Ada Periode"
                        description="Mulai tambahkan periode pendaftaran PPDB agar gelombang dan biaya dapat dibuat."
                        className="bg-transparent border-transparent"
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  periods.map((p: any) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium whitespace-nowrap">{p.name}</TableCell>
                      <TableCell className="whitespace-nowrap">{p.academic_year}</TableCell>
                      <TableCell className="max-w-[200px] truncate" title={p.description}>{p.description || '-'}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant={p.status === 'active' ? 'success' : 'secondary'} className={p.status === 'active' ? 'bg-emerald-bright text-white' : ''}>
                          {p.status === 'active' ? 'Aktif' : 'Nonaktif'}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Button variant="outline" size="sm" onClick={() => setSelectedPeriod(p)} className="gap-1.5 text-xs">
                            <Layers className="h-3 w-3" />
                            {p.wave_count || 0} Gelombang
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setFeePeriod(p)}
                            className="gap-1.5 text-xs text-primary hover:text-primary hover:bg-primary/5"
                            title="Atur master komponen biaya pendidikan periode ini"
                          >
                            <Banknote className="h-3 w-3" />
                            {p.fee_count ? `${p.fee_count} Biaya` : 'Komponen Biaya'}
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        {canCrud && (
                          <div className="flex justify-end gap-2">
                            {p.status === 'active' ? (
                              <Button variant="outline" size="icon" onClick={() => setActionId({ id: p.id, type: 'deactivate' })} title="Nonaktifkan" className="text-amber-500 hover:text-amber-600 hover:bg-amber-50">
                                <XCircle className="h-4 w-4" />
                              </Button>
                            ) : (
                              <Button variant="outline" size="icon" onClick={() => setActionId({ id: p.id, type: 'activate' })} title="Aktifkan" className="text-emerald-primary hover:text-emerald-dark hover:bg-emerald-light">
                                <CheckCircle className="h-4 w-4" />
                              </Button>
                            )}
                            <Button variant="outline" size="icon" onClick={() => openEdit(p)} title="Edit">
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="outline" size="icon" onClick={() => setDeletingId(p.id)} title="Hapus" className="text-rose-danger hover:text-rose-danger hover:bg-rose-light">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {loading ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-28 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : periods.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={CalendarX2}
                  title="Belum Ada Periode"
                  description="Mulai tambahkan periode pendaftaran PPDB agar gelombang dan biaya dapat dibuat."
                  className="bg-transparent border-transparent"
                />
              </div>
            ) : (
              periods.map((p: any) => (
                <div key={p.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-slate-900 truncate">{p.name}</p>
                      <p className="text-xs text-muted-foreground">{p.academic_year}</p>
                      {p.description && (
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">{p.description}</p>
                      )}
                    </div>
                    <Badge
                      variant={p.status === 'active' ? 'success' : 'secondary'}
                      className={p.status === 'active' ? 'bg-emerald-bright text-white shrink-0' : 'shrink-0'}
                    >
                      {p.status === 'active' ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setSelectedPeriod(p)} className="gap-1.5 text-xs flex-1">
                      <Layers className="h-3.5 w-3.5" />
                      {p.wave_count || 0} Gelombang
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setFeePeriod(p)}
                      className="gap-1.5 text-xs text-primary hover:text-primary hover:bg-primary/5 flex-1"
                    >
                      <Banknote className="h-3.5 w-3.5" />
                      {p.fee_count ? `${p.fee_count} Biaya` : 'Komponen Biaya'}
                    </Button>
                  </div>

                  {canCrud && (
                    <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                      {p.status === 'active' ? (
                        <Button variant="outline" size="sm" onClick={() => setActionId({ id: p.id, type: 'deactivate' })} className="h-8 gap-1 text-xs text-amber-600 hover:bg-amber-50">
                          <XCircle className="h-3.5 w-3.5" /> Nonaktifkan
                        </Button>
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => setActionId({ id: p.id, type: 'activate' })} className="h-8 gap-1 text-xs text-emerald-primary hover:bg-emerald-light">
                          <CheckCircle className="h-3.5 w-3.5" /> Aktifkan
                        </Button>
                      )}
                      <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => openEdit(p)} title="Edit">
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="outline" size="icon" className="h-8 w-8 text-rose-danger hover:text-rose-danger hover:bg-rose-light" onClick={() => setDeletingId(p.id)} title="Hapus">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Waves Sheet */}
      <WavesSheet period={selectedPeriod} onClose={() => setSelectedPeriod(null)} />

      {/* Period Master Fee Items Modal */}
      <PeriodFeeItemsModal
        period={feePeriod}
        open={Boolean(feePeriod)}
        onClose={() => setFeePeriod(null)}
        canManage={canCrud}
      />

      {/* Form Dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="w-[95vw] sm:max-w-lg max-h-[90vh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{editingPeriod ? 'Edit Periode' : 'Tambah Periode'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit(handleSave)} className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>Nama Periode</Label>
              <Input {...register('name')} placeholder="Contoh: PPDB 2024/2025" disabled={!canCrud || isSubmitting} />
              {errors.name && <p className="text-xs text-red-500">{errors.name.message}</p>}
            </div>
            <div className="space-y-2">
              <Label>Tahun Ajaran</Label>
              <Input {...register('academic_year')} placeholder="Contoh: 2024/2025" disabled={!canCrud || isSubmitting} />
              {errors.academic_year && <p className="text-xs text-red-500">{errors.academic_year.message}</p>}
            </div>
            <div className="space-y-2">
              <Label>Deskripsi (Opsional)</Label>
              <Input {...register('description')} placeholder="Keterangan singkat" disabled={!canCrud || isSubmitting} />
              {errors.description && <p className="text-xs text-red-500">{errors.description.message}</p>}
            </div>
            <div className="space-y-2">
              <Label>Link Grup WhatsApp</Label>
              <Input
                {...register('wa_group_link')}
                placeholder="https://chat.whatsapp.com/..."
                disabled={!canCrud || isSubmitting}
              />
              {errors.wa_group_link && <p className="text-xs text-red-500">{errors.wa_group_link.message}</p>}
            </div>
            <div className="space-y-2">
              <Label>Nama Ketua Panitia PPDB</Label>
              <Input
                {...register('head_of_committee')}
                placeholder="Contoh: Ust. Wijaya Kurnia, M.Pd."
                disabled={!canCrud || isSubmitting}
              />
              {errors.head_of_committee && <p className="text-xs text-red-500">{errors.head_of_committee.message}</p>}
            </div>
            <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                <Banknote className="h-3.5 w-3.5" /> Master Biaya Periode
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="period-form-fee">Biaya Formulir (Rp)</Label>
                  <CurrencyInput
                    id="period-form-fee"
                    value={formFee}
                    onValueChange={(v: number) => setValue('form_fee', v)}
                    placeholder="Contoh: 350.000"
                    disabled={!canCrud || isSubmitting}
                  />
                  <p className="text-[11px] text-muted-foreground">Dibayar pendaftar via QRIS saat mendaftar. Berlaku untuk semua gelombang.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="period-min-dp">Minimal DP (Rp)</Label>
                  <CurrencyInput
                    id="period-min-dp"
                    value={minimumDp}
                    onValueChange={(v: number) => setValue('minimum_dp', v)}
                    placeholder="Contoh: 5.000.000"
                    disabled={!canCrud || isSubmitting}
                  />
                  <p className="text-[11px] text-muted-foreground">Uang muka minimal yang dicantumkan pada dokumen LoA.</p>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground leading-snug">
                Rincian biaya pendidikan semester/instalasi dikelola lewat tombol <strong>Komponen Biaya</strong> pada tabel periode.
              </p>
            </div>
            <p className="text-[11px] text-muted-foreground leading-snug pt-2 border-t border-dashed">
              Catatan: Nama ketua panitia akan dicantumkan secara resmi pada tanda tangan Letter of Acceptance (LoA).
            </p>
            {canCrud && (
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setShowForm(false)} disabled={isSubmitting}>Batal</Button>
                <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Menyimpan...' : 'Simpan'}</Button>
              </DialogFooter>
            )}
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        isOpen={!!deletingId}
        onClose={() => setDeletingId(null)}
        title="Hapus Periode"
        message="Apakah Anda yakin ingin menghapus periode ini? Semua gelombang di dalamnya juga akan terhapus secara permanen."
        onConfirm={handleDelete}
        confirmLabel="Ya, Hapus"
        variant="destructive"
      />

      <ConfirmDialog
        isOpen={!!actionId}
        onClose={() => setActionId(null)}
        title={actionId?.type === 'activate' ? 'Aktifkan Periode' : 'Nonaktifkan Periode'}
        message={actionId?.type === 'activate' ? 'Mengaktifkan periode ini akan menonaktifkan periode lain yang sedang aktif.' : 'Apakah Anda yakin ingin menonaktifkan periode ini? Semua gelombang di dalamnya juga akan dinonaktifkan.'}
        onConfirm={handleAction}
        confirmLabel="Ya, Lanjutkan"
        variant={actionId?.type === 'activate' ? 'primary' : 'destructive'}
      />
    </div>
  )
}
