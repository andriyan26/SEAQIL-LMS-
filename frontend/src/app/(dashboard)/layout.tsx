'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  BookOpen,
  FileSpreadsheet,
  KeyRound,
  Activity,
  ShieldCheck,
  BarChart3,
  Award,
  Sparkles,
  Bell,
  Settings,
  ClipboardCheck,
  UserCheck,
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
  UserCircle,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { SeaqilLogo } from '@/components/SeaqilLogo';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { apiFetch, formatDateTime } from '@/lib/api';
import { LoadingScreen } from '@/components/ui';
import { NotificationItem, RoleCode } from '@/types';

interface NavItem {
  label: string;
  shortLabel?: string;
  href: string;
  icon: React.ReactNode;
  badge?: string;
  badgeTone?: 'live' | 'indigo';
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

function getGroupedNavigation(role: RoleCode): NavGroup[] {
  if (role === 'ADMIN') {
    return [
      {
        title: 'Utama',
        items: [
          { label: 'Dashboard', shortLabel: 'Beranda', href: '/admin', icon: <LayoutDashboard className="w-[17px] h-[17px]" /> },
          { label: 'Pengguna & Peran', shortLabel: 'Pengguna', href: '/admin/users', icon: <Users className="w-[17px] h-[17px]" /> },
          { label: 'Program & LMS', shortLabel: 'LMS', href: '/admin/programs', icon: <BookOpen className="w-[17px] h-[17px]" /> },
        ],
      },
      {
        title: 'Ujian & Pengawasan',
        items: [
          { label: 'Ujian & Bank Soal', shortLabel: 'Ujian', href: '/admin/exams', icon: <FileSpreadsheet className="w-[17px] h-[17px]" /> },
          { label: 'Token Ujian', href: '/admin/tokens', icon: <KeyRound className="w-[17px] h-[17px]" /> },
          { label: 'Live Monitoring', shortLabel: 'Monitor', href: '/admin/monitoring', icon: <Activity className="w-[17px] h-[17px]" />, badge: 'LIVE', badgeTone: 'live' },
        ],
      },
      {
        title: 'Validasi & Kecerdasan',
        items: [
          { label: 'Validation Center', shortLabel: 'Validasi', href: '/admin/validations', icon: <ShieldCheck className="w-[17px] h-[17px]" /> },
          { label: 'Laporan & Analitik', href: '/admin/reports', icon: <BarChart3 className="w-[17px] h-[17px]" /> },
          { label: 'Sertifikat Resmi', href: '/admin/certificates', icon: <Award className="w-[17px] h-[17px]" /> },
          { label: 'SEAQIL AI Assistant', shortLabel: 'AI', href: '/ai', icon: <Sparkles className="w-[17px] h-[17px]" />, badge: 'AI', badgeTone: 'indigo' },
        ],
      },
      {
        title: 'Sistem',
        items: [
          { label: 'Audit & Pengaturan', href: '/admin/settings', icon: <Settings className="w-[17px] h-[17px]" /> },
        ],
      },
    ];
  }

  if (role === 'ASESOR') {
    return [
      {
        title: 'Ruang Asesor',
        items: [
          { label: 'Dashboard Asesor', shortLabel: 'Beranda', href: '/asesor', icon: <LayoutDashboard className="w-[17px] h-[17px]" /> },
          { label: 'Penilaian & Rubrik', shortLabel: 'Penilaian', href: '/asesor/assessments', icon: <ClipboardCheck className="w-[17px] h-[17px]" /> },
          { label: 'Peserta Binaan', shortLabel: 'Peserta', href: '/asesor/participants', icon: <UserCheck className="w-[17px] h-[17px]" /> },
        ],
      },
      {
        title: 'Dukungan & Akun',
        items: [
          { label: 'SEAQIL AI Assistant', shortLabel: 'AI', href: '/ai', icon: <Sparkles className="w-[17px] h-[17px]" />, badge: 'AI', badgeTone: 'indigo' },
          { label: 'Notifikasi', href: '/notifications', icon: <Bell className="w-[17px] h-[17px]" /> },
          { label: 'Profil & Keamanan', shortLabel: 'Profil', href: '/profile', icon: <UserCircle className="w-[17px] h-[17px]" /> },
        ],
      },
    ];
  }

  return [
    {
      title: 'Pembelajaran',
      items: [
        { label: 'Dashboard Asesi', shortLabel: 'Beranda', href: '/asesi', icon: <LayoutDashboard className="w-[17px] h-[17px]" /> },
        { label: 'Program & Materi', shortLabel: 'Materi', href: '/asesi/programs', icon: <BookOpen className="w-[17px] h-[17px]" /> },
        { label: 'Tugas & Latihan', shortLabel: 'Tugas', href: '/asesi/assignments', icon: <FileText className="w-[17px] h-[17px]" /> },
        { label: 'Ujian Digital', shortLabel: 'Ujian', href: '/asesi/exams', icon: <ClipboardCheck className="w-[17px] h-[17px]" /> },
      ],
    },
    {
      title: 'Pencapaian & AI',
      items: [
        { label: 'Sertifikat Saya', href: '/asesi/certificates', icon: <Award className="w-[17px] h-[17px]" /> },
        { label: 'SEAQIL AI Assistant', shortLabel: 'AI', href: '/ai', icon: <Sparkles className="w-[17px] h-[17px]" />, badge: 'AI', badgeTone: 'indigo' },
        { label: 'Notifikasi', href: '/notifications', icon: <Bell className="w-[17px] h-[17px]" /> },
        { label: 'Profil & Keamanan', shortLabel: 'Profil', href: '/profile', icon: <UserCircle className="w-[17px] h-[17px]" /> },
      ],
    },
  ];
}

const ROUTE_TITLES: Record<string, string> = {
  '/admin': 'Dashboard Administrator',
  '/admin/users': 'Pengguna & Peran',
  '/admin/programs': 'Program & LMS',
  '/admin/exams': 'Ujian & Bank Soal',
  '/admin/tokens': 'Token Ujian',
  '/admin/monitoring': 'Live Exam Monitoring',
  '/admin/validations': 'Validation Center',
  '/admin/reports': 'Laporan & Analitik',
  '/admin/certificates': 'Sertifikat Resmi',
  '/admin/settings': 'Audit & Pengaturan',
  '/asesor': 'Dashboard Asesor',
  '/asesor/assessments': 'Penilaian & Rubrik',
  '/asesor/participants': 'Peserta Binaan',
  '/asesi': 'Dashboard Asesi',
  '/asesi/programs': 'Program & Materi',
  '/asesi/assignments': 'Tugas & Latihan',
  '/asesi/exams': 'Ujian Digital',
  '/asesi/certificates': 'Sertifikat Saya',
  '/ai': 'SEAQIL AI Assistant',
  '/notifications': 'Pusat Notifikasi',
  '/profile': 'Profil & Keamanan',
};

export default function DashboardShellLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (pathname.startsWith('/admin') && user.role !== 'ADMIN') {
      router.replace(user.redirect_to || '/asesi');
    } else if (pathname.startsWith('/asesor') && user.role !== 'ASESOR' && user.role !== 'ADMIN') {
      router.replace(user.redirect_to || '/asesi');
    }
  }, [user, loading, pathname, router]);

  useEffect(() => {
    if (!user) return;
    let mounted = true;
    const loadNotif = () => {
      apiFetch<{ data: NotificationItem[]; unread_count: number }>('/notifications')
        .then((res) => {
          if (mounted) {
            setNotifications(res.data || []);
            setUnreadCount(res.unread_count || 0);
          }
        })
        .catch(() => {});
    };
    loadNotif();
    const timer = setInterval(loadNotif, 30000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [user]);

  const groups = useMemo(() => (user ? getGroupedNavigation(user.role) : []), [user]);
  const mobileQuickTabs = useMemo(() => {
    const all = groups.flatMap((g) => g.items);
    return all.filter((i) => i.shortLabel).slice(0, 5);
  }, [groups]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6FB] dark:bg-[#050B1A]">
        <LoadingScreen label="Memverifikasi sesi aman SEAQIL..." />
      </div>
    );
  }

  const currentTitle = ROUTE_TITLES[pathname] || 'Ruang Kerja SEAQIL';
  const initials = user.name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  const markAllRead = async () => {
    await apiFetch('/notifications/read-all', { method: 'POST' }).catch(() => {});
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const isRouteActive = (href: string) =>
    pathname === href ||
    (href !== '/admin' && href !== '/asesor' && href !== '/asesi' && pathname.startsWith(href));

  const SidebarInner = ({ isMobile = false }: { isMobile?: boolean }) => {
    const isMini = collapsed && !isMobile;
    return (
      <div className="flex flex-col h-full bg-white dark:bg-[#091227] border-r border-slate-200/80 dark:border-slate-800/90 transition-all duration-300">
        {/* Brand + Collapse Header */}
        <div className={`h-14 px-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center ${isMini ? 'justify-center' : 'justify-between'}`}>
          <Link href={user.redirect_to} onClick={() => setMobileOpen(false)} className="min-w-0">
            <SeaqilLogo variant={isMini ? 'compact' : 'default'} />
          </Link>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            !isMini && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                title="Ringkas sidebar"
                className="p-1.5 rounded-xl text-slate-400 hover:text-[#0B1F3B] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        {/* Sleek Compact Role Strip */}
        {!isMini ? (
          <div className="px-3.5 pt-3 pb-1">
            <div className="rounded-xl bg-gradient-to-r from-[#0B1F3B] via-[#132C63] to-[#233985] text-white px-3 py-2 flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0 animate-pulse" />
                <span className="text-[11px] font-bold tracking-[0.08em] uppercase truncate">
                  {user.role} Workspace
                </span>
              </div>
              <span className="text-[10px] text-sky-200/90 font-medium">Aktif</span>
            </div>
          </div>
        ) : (
          <div className="px-2 pt-3 pb-1 flex justify-center">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              title="Perluas sidebar"
              className="w-10 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-[#0B1F3B] dark:hover:text-white flex items-center justify-center transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Grouped Navigation Rail — Zero Clip on 1366x768, Clean Rhythm */}
        <nav className="flex-1 overflow-y-auto sidebar-scroll px-3 py-2 space-y-2.5">
          {groups.map((group) => (
            <div key={group.title} className="space-y-0.5">
              {!isMini && (
                <div className="px-2.5 pb-0.5 text-[9.5px] font-bold uppercase tracking-[0.14em] text-slate-400/90 dark:text-slate-500">
                  {group.title}
                </div>
              )}
              {group.items.map((item) => {
                const active = isRouteActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={isMini ? item.label : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`group relative flex items-center ${isMini ? 'justify-center px-0' : 'justify-between px-2.5'} py-1.5 rounded-xl text-[12.5px] transition-all duration-200 ${
                      active
                        ? 'bg-[#0B1F3B] dark:bg-indigo-600 text-white font-semibold shadow-[0_6px_16px_-6px_rgba(11,31,59,0.45)]'
                        : 'text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-100/90 dark:hover:bg-slate-800/60 hover:text-[#0B1F3B] dark:hover:text-white'
                    }`}
                  >
                    <span className={`flex items-center ${isMini ? 'justify-center' : 'gap-2.5 min-w-0'}`}>
                      <span
                        className={`shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                          active ? 'text-sky-300 dark:text-white' : 'text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-sky-400'
                        }`}
                      >
                        {item.icon}
                      </span>
                      {!isMini && <span className="truncate">{item.label}</span>}
                    </span>
                    {!isMini && item.badge && (
                      <span
                        className={`px-1.5 py-0.5 text-[9.5px] font-bold rounded-md tracking-wide ${
                          active
                            ? 'bg-white/20 text-white'
                            : item.badgeTone === 'live'
                              ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800'
                              : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-300'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sleek Single-Row User Profile + Logout Dock */}
        <div className="p-2.5 border-t border-slate-100 dark:border-slate-800/80">
          <div className={`flex items-center ${isMini ? 'flex-col gap-2' : 'justify-between gap-1.5'} rounded-xl bg-slate-50/90 dark:bg-[#0D1730] border border-slate-200/70 dark:border-slate-800 p-2`}>
            <Link
              href="/profile"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 min-w-0 flex-1 rounded-lg hover:opacity-90 transition-opacity ${isMini ? 'justify-center' : ''}`}
              title="Profil & Keamanan Akun"
            >
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#0B1F3B] to-indigo-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                {initials}
              </div>
              {!isMini && (
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0B1F3B] dark:text-white truncate">{user.name}</div>
                  <div className="text-[10.5px] text-slate-400 truncate">{user.email}</div>
                </div>
              )}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              title="Keluar Sesi"
              aria-label="Keluar Sesi"
              className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#F4F6FB] dark:bg-[#050B1A] transition-colors duration-300">
      {/* Desktop Command Rail */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-all duration-300 ${
          collapsed ? 'w-[74px]' : 'w-[248px]'
        }`}
      >
        <SidebarInner />
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#050E24]/60 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <div className="relative w-[268px] max-w-[84vw] h-full z-10 animate-step-in">
            <SidebarInner isMobile />
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Glass Topbar with Dynamic Breadcrumb */}
        <header className="sticky top-0 z-30 h-16 bg-white/80 dark:bg-[#091227]/85 backdrop-blur-xl border-b border-slate-200/75 dark:border-slate-800/90 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 bg-white dark:bg-[#0D1730]"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs min-w-0">
              <span className="hidden sm:inline font-bold text-[#0B1F3B] dark:text-white tracking-tight">SEAQIL</span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">{currentTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/ai"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-50 to-blue-50 dark:from-indigo-950/80 dark:to-blue-950/60 text-indigo-700 dark:text-sky-300 text-xs font-semibold border border-indigo-200/70 dark:border-indigo-800 hover:shadow-sm transition-all"
            >
              <Sparkles className="w-3.5 h-3.5" /> SEAQIL AI
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#0D1730] text-slate-600 dark:text-slate-300 hover:border-indigo-400 flex items-center justify-center transition-all"
              aria-label="Ubah tema"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative w-9 h-9 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#0D1730] text-slate-600 dark:text-slate-300 hover:border-indigo-400 flex items-center justify-center transition-all"
                aria-label="Notifikasi"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#091227]">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#0C162E] border border-slate-200 dark:border-slate-700 shadow-elevated overflow-hidden z-40 animate-step-in">
                    <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0B1F3B] dark:text-white">Pusat Notifikasi</span>
                      {unreadCount > 0 && (
                        <button type="button" onClick={markAllRead} className="text-[11px] font-semibold text-indigo-600 dark:text-sky-400 hover:underline">
                          Tandai semua dibaca
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-400">Belum ada notifikasi.</div>
                      ) : (
                        notifications.slice(0, 6).map((n) => (
                          <Link
                            key={n.id}
                            href={n.action_url || '/notifications'}
                            onClick={() => setNotifOpen(false)}
                            className={`block px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                              !n.is_read ? 'bg-indigo-50/40 dark:bg-indigo-950/30' : ''
                            }`}
                          >
                            <div className="text-xs font-semibold text-[#0B1F3B] dark:text-white">{n.title}</div>
                            <div className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{n.message}</div>
                            <div className="text-[10px] text-slate-400 mt-1">{formatDateTime(n.created_at)}</div>
                          </Link>
                        ))
                      )}
                    </div>
                    <Link
                      href="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="block text-center py-2.5 text-xs font-semibold text-indigo-600 dark:text-sky-400 border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      Lihat semua notifikasi
                    </Link>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Content Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Navigation Bar (< md) for effortless thumb navigation */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#091227]/95 backdrop-blur-lg border-t border-slate-200/80 dark:border-slate-800 px-2 py-1.5 grid grid-cols-5 gap-1">
          {mobileQuickTabs.map((tab) => {
            const active = isRouteActive(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-semibold transition-colors ${
                  active ? 'text-[#0B1F3B] dark:text-sky-400 bg-indigo-50/70 dark:bg-indigo-950/50' : 'text-slate-400'
                }`}
              >
                {tab.icon}
                <span className="mt-0.5 truncate max-w-full">{tab.shortLabel}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
