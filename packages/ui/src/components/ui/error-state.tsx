/**
 * ErrorState — shared error display component.
 *
 * Props:
 *   status      – HTTP status code (400, 401, 403, 404, 429, 500, 502, 503, 504)
 *   retry       – optional callback for retry button
 *   fullscreen  – wrap in min-h-dvh container (default true)
 *   homePath    – route for "Ke Beranda" button (default "/")
 *   loginPath   – route for "Masuk" button (default "/auth/login")
 *   className   – extra classes on root div
 *
 * Both ppdb and superadmin import this; they only differ in homePath/loginPath.
 */
import { Link } from 'react-router-dom'
import {
  AlertTriangle, SearchX, Lock, KeyRound, FileX,
  Gauge, Server, CloudOff, Clock, Home, RefreshCw, ArrowRight, LogIn,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '../../lib/utils'
import { Button } from './button'

type ActionVariant = 'retry-home' | 'signin-home' | 'home'

interface ErrorConfig {
  icon: LucideIcon
  title: string
  titleEn: string
  description: string
  actions: ActionVariant
}

const ERROR_CONFIG: Record<number, ErrorConfig> = {
  400: {
    icon: FileX,
    title: 'Permintaan Tidak Valid',
    titleEn: 'Bad Request',
    description: 'Maaf, permintaan tidak dapat diproses karena data yang dikirim tidak sesuai. Silakan periksa kembali input Anda.',
    actions: 'home',
  },
  401: {
    icon: KeyRound,
    title: 'Sesi Berakhir',
    titleEn: 'Unauthorized',
    description: 'Anda perlu masuk kembali untuk mengakses halaman ini.',
    actions: 'signin-home',
  },
  403: {
    icon: Lock,
    title: 'Akses Ditolak',
    titleEn: 'Forbidden',
    description: 'Maaf, Anda tidak memiliki izin untuk mengakses halaman ini.',
    actions: 'home',
  },
  404: {
    icon: SearchX,
    title: 'Halaman Tidak Ditemukan',
    titleEn: 'Page Not Found',
    description: 'Halaman yang Anda cari tidak ditemukan atau telah dipindahkan. Coba periksa kembali URL-nya.',
    actions: 'home',
  },
  429: {
    icon: Gauge,
    title: 'Terlalu Banyak Permintaan',
    titleEn: 'Too Many Requests',
    description: 'Anda telah melampaui batas permintaan. Silakan tunggu beberapa saat sebelum mencoba lagi.',
    actions: 'retry-home',
  },
  500: {
    icon: AlertTriangle,
    title: 'Kesalahan Server',
    titleEn: 'Server Error',
    description: 'Maaf, terjadi kesalahan yang tidak terduga. Silakan coba lagi dalam beberapa saat.',
    actions: 'retry-home',
  },
  502: {
    icon: Server,
    title: 'Gerbang Tidak Valid',
    titleEn: 'Bad Gateway',
    description: 'Server menerima respons yang tidak valid. Silakan coba lagi nanti.',
    actions: 'retry-home',
  },
  503: {
    icon: CloudOff,
    title: 'Layanan Tidak Tersedia',
    titleEn: 'Service Unavailable',
    description: 'Server sedang tidak tersedia karena pemeliharaan atau kelebihan beban. Silakan coba lagi nanti.',
    actions: 'retry-home',
  },
  504: {
    icon: Clock,
    title: 'Waktu Habis',
    titleEn: 'Gateway Timeout',
    description: 'Server terlalu lama merespons. Silakan coba lagi.',
    actions: 'retry-home',
  },
}

interface ErrorStateProps {
  status?: number
  retry?: () => void
  fullscreen?: boolean
  homePath?: string
  loginPath?: string
  className?: string
}

export function ErrorState({
  status = 500,
  retry,
  fullscreen = true,
  homePath = '/',
  loginPath = '/auth/login',
  className,
}: ErrorStateProps) {
  const config = ERROR_CONFIG[status] ?? ERROR_CONFIG[500]
  const Icon = config.icon

  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center px-4 py-8 sm:py-12 md:py-16 overflow-y-auto',
        fullscreen && 'min-h-dvh',
        className,
      )}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-emerald-light/50 via-transparent to-gold-bg/50 pointer-events-none" />

      {/* Decorative ambient orbs */}
      <div className="absolute -top-24 -right-24 md:-top-32 md:-right-32 w-72 h-72 sm:w-96 sm:h-96 rounded-full bg-emerald-light/30 opacity-30 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 md:-bottom-32 md:-left-32 w-72 h-72 sm:w-96 sm:h-96 rounded-full bg-gold-bg/30 opacity-30 blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-sm sm:max-w-md md:max-w-lg lg:max-w-xl mx-auto my-auto animate-scale-in">
        <div className="bg-white/95 backdrop-blur-xl rounded-2xl sm:rounded-3xl shadow-xl sm:shadow-2xl border border-white/60 p-6 sm:p-8 md:p-10 lg:p-12 text-center">
          <div className="relative mx-auto mb-4 sm:mb-6 w-14 h-14 sm:w-16 sm:h-16">
            <div className="absolute inset-0 bg-gradient-to-r from-emerald-primary to-gold-accent rounded-2xl blur-lg opacity-25 animate-pulse" />
            <div className="relative w-14 h-14 sm:w-16 sm:h-16 bg-gradient-to-br from-emerald-primary to-gold-accent rounded-2xl flex items-center justify-center shadow-md">
              <Icon className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
            </div>
          </div>

          <h1 className="text-5xl sm:text-6xl md:text-7xl lg:text-8xl font-black bg-gradient-to-r from-emerald-primary to-gold-accent bg-clip-text text-transparent mb-2 sm:mb-3 leading-none tracking-tight">
            {status}
          </h1>
          <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground mb-1 sm:mb-2 tracking-tight">
            {config.title}
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground font-medium tracking-wide uppercase mb-4 sm:mb-6">
            {config.titleEn}
          </p>
          <p className="text-xs sm:text-sm md:text-base text-muted-foreground leading-relaxed mb-6 sm:mb-8 max-w-md mx-auto">
            {config.description}
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-3">
            <ErrorActions
              actions={config.actions}
              retry={retry}
              homePath={homePath}
              loginPath={loginPath}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

function ErrorActions({
  actions,
  retry,
  homePath,
  loginPath,
}: {
  actions: ActionVariant
  retry?: () => void
  homePath: string
  loginPath: string
}) {
  const homeBtn = (
    <Button
      asChild
      variant="outline"
      className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 border-2 border-slate-200 text-slate-700 bg-white hover:border-emerald-primary hover:text-emerald-primary hover:bg-emerald-light/20 active:scale-[0.98] shrink-0"
    >
      <Link to={homePath}>
        <Home className="h-4 w-4" />
        Ke Beranda
      </Link>
    </Button>
  )

  const primaryCls =
    'inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 bg-gradient-to-r from-emerald-primary to-gold-accent text-white shadow-md shadow-emerald-primary/20 hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 shrink-0'

  switch (actions) {
    case 'retry-home':
      return (
        <>
          {retry && (
            <Button onClick={retry} className={primaryCls}>
              <RefreshCw className="h-4 w-4" />
              Coba Lagi
            </Button>
          )}
          {homeBtn}
        </>
      )
    case 'signin-home':
      return (
        <>
          <Button asChild className={primaryCls}>
            <Link to={loginPath}>
              <LogIn className="h-4 w-4" />
              Masuk
            </Link>
          </Button>
          {homeBtn}
        </>
      )
    default:
      return (
        <Button asChild className={primaryCls}>
          <Link to={homePath}>
            <ArrowRight className="h-4 w-4" />
            Ke Beranda
          </Link>
        </Button>
      )
  }
}
