import { Link, useNavigate, useLocation, Navigate } from 'react-router-dom'
import { useAuth, useFilteredNav, usePermission, normalizeNavKey } from '../contexts/AuthContext'
import {
  LayoutDashboard, CalendarDays, CreditCard, Bell, Users, Archive, Settings, ClipboardCheck, Award, FileCheck2, Clock
} from 'lucide-react'
import { API_BASE } from '@/api/client'
import {
  DashboardShell,
  useBrand,
  type DashboardLinkComponent,
  type DashboardNavGroup,
} from '@repo/ui'

const navItems = [
  { label: 'Dashboard', icon: LayoutDashboard, href: '/admin/dashboard', module: 'ppdb' },
  { label: 'Data Pendaftar', icon: Users, href: '/admin/data-pendaftar', module: 'ppdb', minLevel: 'read' },
  { label: 'Verifikasi Dokumen', icon: ClipboardCheck, href: '/admin/verifikasi-dokumen', module: 'ppdb', minLevel: 'read' },
  { label: 'Pembayaran Formulir', icon: CreditCard, href: '/admin/pembayaran-formulir', module: 'ppdb', minLevel: 'read' },
  {
    label: 'Jadwal Seleksi',
    icon: Clock,
    module: 'ppdb',
    minLevel: 'read',
    children: [
      { label: 'Seleksi Akademik (CBT)', href: '/admin/jadwal-seleksi/akademik' },
      { label: 'Seleksi Psikologi (CBT)', href: '/admin/jadwal-seleksi/psikologi' },
      { label: 'Seleksi Tahfidz', href: '/admin/jadwal-seleksi/tahfidz' },
      { label: 'Jadwal Wawancara', href: '/admin/jadwal-seleksi/wawancara' },
    ]
  },
  { label: 'Hasil Pendaftaran', icon: Award, href: '/admin/penilaian', module: 'ppdb', minLevel: 'read' },
  { label: 'Review LoA', icon: FileCheck2, href: '/admin/review-loa', module: 'ppdb', minLevel: 'read' },
  { label: 'Periode & Gelombang', icon: CalendarDays, href: '/admin/periods', module: 'ppdb', minLevel: 'read' },
  {
    label: 'Konfigurasi',
    icon: Settings,
    module: 'ppdb',
    minLevel: 'read',
    children: [
      { label: 'Preview LoA', href: '/admin/pengumuman' },
      { label: 'Rubrik', href: '/admin/rubrik' },
      { label: 'Bank Soal Akademik', href: '/admin/bank-soal/akademik' },
      { label: 'Bank Soal Psikologi', href: '/admin/bank-soal/psikologi' },
    ]
  },
  { label: 'Arsip Pendaftar', icon: Archive, href: '/admin/arsip', module: 'ppdb', minLevel: 'read' },
  { label: 'Notifikasi', icon: Bell, href: '/admin/notifications', module: 'ppdb', minLevel: 'read' },
]

type NavChild = { label: string; href: string }
type NavItem = {
  label: string
  icon: typeof LayoutDashboard
  href?: string
  module?: string
  children?: NavChild[]
}

const RouterDashboardLink: DashboardLinkComponent = ({ href, target, title, className, onClick, children }) => (
  <Link to={href ?? '#'} target={target} title={title} className={className} onClick={onClick}>
    {children}
  </Link>
)

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth()
  const { canAccessPage, isSuperadmin } = usePermission()
  const navigate = useNavigate()
  const location = useLocation()
  const { logoUrl, faviconUrl } = useBrand(API_BASE)

  const filtered = useFilteredNav(navItems as unknown as Parameters<typeof useFilteredNav>[0]) as NavItem[]

  const pageKey = normalizeNavKey(location.pathname)
  if (!isSuperadmin && pageKey && pageKey !== 'dashboard' && pageKey !== 'profile' && !canAccessPage(pageKey)) {
    return <Navigate to="/admin/dashboard" replace />
  }

  async function handleLogout() {
    await logout()
    navigate('/auth/login')
  }

  const navGroups: DashboardNavGroup[] = [
    {
      label: 'Menu Utama',
      items: filtered.map((item: NavItem) => {
        const childActive = (c: NavChild) =>
          location.pathname === c.href || location.pathname.startsWith(c.href + '/')
        const children = item.children?.map((c) => ({
          key: c.href,
          label: c.label,
          href: c.href,
          active: childActive(c),
        }))
        return {
          key: item.href ?? item.label,
          label: item.label,
          icon: item.icon,
          href: item.href,
          children,
          active: item.href
            ? location.pathname === item.href || location.pathname.startsWith(item.href + '/')
            : !!children?.some((c) => c.active),
        }
      }),
    },
  ]

  return (
    <DashboardShell
      brand={{
        name: 'PANDA',
        subtitle: 'PANDA Admin',
        faviconUrl: faviconUrl || logoUrl || undefined,
        logoUrl: faviconUrl || logoUrl || undefined,
      }}
      navGroups={navGroups}
      renderLink={RouterDashboardLink}
      onNavigate={(item) => {
        if (item.href) navigate(item.href)
      }}
      apiBase={API_BASE}
      roleLabel={user?.role_name || user?.user_type}
      contentClassName="animate-fade-in"
      storageKey="ppdb_collapsed"
      user={{
        fullName: user?.full_name,
        username: user?.username,
        email: user?.email,
        avatarUrl: user?.avatar_url,
        role: user?.role_name || user?.user_type,
      }}
      onProfile={() => navigate('/admin/profile')}
      onLogout={handleLogout}
    >
      {children}
    </DashboardShell>
  )
}
