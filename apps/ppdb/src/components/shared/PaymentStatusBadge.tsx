import { cn } from '@/lib/utils'

const styles: Record<string, { label: string; cls: string; dot: string }> = {
  success: { label: 'Lunas', cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200', dot: 'bg-emerald-500' },
  paid: { label: 'Lunas', cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200', dot: 'bg-emerald-500' },
  partial: { label: 'Sebagian', cls: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200', dot: 'bg-sky-500' },
  pending: { label: 'Menunggu', cls: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200', dot: 'bg-amber-500' },
  pending_verification: { label: 'Verifikasi', cls: 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200', dot: 'bg-blue-500' },
  expired: { label: 'Kedaluwarsa', cls: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200', dot: 'bg-red-500' },
  cancelled: { label: 'Dibatalkan', cls: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200', dot: 'bg-slate-500' },
  failed: { label: 'Gagal', cls: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200', dot: 'bg-red-500' },
  exception: { label: 'Perlu Tindakan', cls: 'bg-orange-50 text-orange-800 ring-1 ring-inset ring-orange-300', dot: 'bg-orange-500' },
}

export default function PaymentStatusBadge({ status }: { status?: string }) {
  const style = styles[status || 'pending'] || styles.pending
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold', style.cls)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
      {style.label}
    </span>
  )
}
