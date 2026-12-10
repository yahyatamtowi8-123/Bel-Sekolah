import { useState } from 'react';
import {
  BellRing,
  Building2,
  Cloud,
  Crown,
  Database,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  MonitorPlay,
  Palette,
  Power,
  School,
  Sliders,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AuthSession,
  CloudSyncState,
  SchoolIdentity,
} from '../types/bell';
import type { AudioSubView } from './AudioSettingsPanel';
import type { BackupSubView } from './BackupAndIdentityPanel';
import type { HistorySubView } from './BroadcastHistoryPanel';
import { PWAInstallButton } from './PWAInstallButton';
import { DEFAULT_BELL_LOGO_URL } from '../utils/proTierLogic';

export type AppView =
  | 'display'
  | 'dashboard'
  | 'history'
  | 'audio'
  | 'appearance'
  | 'backup'
  | 'pro'
  | 'support';

export type DashboardSubView = 'status_quick' | 'jadwal' | 'studio';
export type ProSubView = 'verifikasi' | 'pengaturan_pembayaran';

export interface SubMenuItem<T extends string = string> {
  id: T;
  label: string;
  locked?: boolean;
}

export function getDashboardSubMenus(isProActive: boolean): SubMenuItem<DashboardSubView>[] {
  return [
    { id: 'status_quick', label: 'Status & Bel Manual' },
    { id: 'jadwal', label: 'Jadwal Pelajaran' },
    {
      id: 'studio',
      label: 'Studio Siaran Langsung',
      locked: !isProActive,
    },
  ];
}

export const DASHBOARD_SUB_MENUS: SubMenuItem<DashboardSubView>[] =
  getDashboardSubMenus(true);

export const AUDIO_SUB_MENUS: SubMenuItem<AudioSubView>[] = [
  { id: 'karakter', label: 'Karakter Suara' },
  { id: 'nada_bel', label: 'Nada Bel & MP3' },
  { id: 'voice_jeda', label: 'Voice & Jeda' },
  { id: 'otomasi_audio', label: 'Pra-Bel, Nada & Latar' },
];

export function getHistorySubMenus(isMasterAdmin: boolean): SubMenuItem<HistorySubView>[] {
  if (isMasterAdmin) {
    return [
      { id: 'log_siaran', label: 'Riwayat Siaran & Aktivitas' },
      { id: 'offline_wakelock', label: 'Offline & Wake Lock' },
    ];
  }
  return [{ id: 'log_siaran', label: 'Riwayat Siaran' }];
}

export function getBackupSubMenus(isMasterAdmin: boolean): SubMenuItem<BackupSubView>[] {
  if (isMasterAdmin) {
    return [
      { id: 'cloud_sync', label: 'Cloud SQL, Sinyal & Sheets' },
      { id: 'identitas', label: 'Identitas, Logo & Nada' },
      { id: 'json_backup', label: 'Cadangan JSON' },
      { id: 'reset', label: 'Reset' },
    ];
  }
  return [
    { id: 'identitas', label: 'Identitas Sekolah' },
    { id: 'google_sheets', label: 'Google Sheets' },
    { id: 'json_backup', label: 'Cadangan JSON' },
    { id: 'reset', label: 'Reset' },
  ];
}

export function getProSubMenus(
  isMasterAdmin: boolean
): SubMenuItem<ProSubView>[] {
  if (isMasterAdmin) {
    return [
      { id: 'verifikasi', label: 'Verifikasi & Aktivasi' },
      { id: 'pengaturan_pembayaran', label: 'Metode & Harga Pro' },
    ];
  }
  return [{ id: 'verifikasi', label: 'Langganan Mode Pro' }];
}

interface SidebarProps {
  session: AuthSession;
  pendingSchoolsCount: number;
  pendingProCount: number;
  unreadSupportCount: number;
  isProActive: boolean;
  showAuthorCredit: boolean;
  activeView: AppView;
  dashboardSubView: DashboardSubView;
  audioSubView: AudioSubView;
  historySubView: HistorySubView;
  backupSubView: BackupSubView;
  proSubView: ProSubView;
  onSelectView: (view: AppView) => void;
  onSelectDashboardSub: (sub: DashboardSubView) => void;
  onSelectAudioSub: (sub: AudioSubView) => void;
  onSelectHistorySub: (sub: HistorySubView) => void;
  onSelectBackupSub: (sub: BackupSubView) => void;
  onSelectProSub: (sub: ProSubView) => void;
  identity: SchoolIdentity;
  masterEnabled: boolean;
  onToggleMaster: () => void;
  audioUnlocked: boolean;
  isOnline: boolean;
  swReady: boolean;
  firestoreState: CloudSyncState;
  appsScriptState: CloudSyncState;
  onQuickEditSchool: () => void;
  onLogout: () => void;
}

export function Sidebar({
  session,
  pendingSchoolsCount,
  pendingProCount,
  unreadSupportCount,
  isProActive,
  showAuthorCredit,
  activeView,
  dashboardSubView,
  audioSubView,
  historySubView,
  backupSubView,
  proSubView,
  onSelectView,
  onSelectDashboardSub,
  onSelectAudioSub,
  onSelectHistorySub,
  onSelectBackupSub,
  onSelectProSub,
  identity,
  masterEnabled,
  onToggleMaster,
  audioUnlocked,
  isOnline,
  swReady,
  firestoreState,
  appsScriptState,
  onQuickEditSchool,
  onLogout,
}: SidebarProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const isMasterAdmin = session.role === 'master_admin';
  const dashboardSubMenus = getDashboardSubMenus(isProActive);
  const historySubMenus = getHistorySubMenus(isMasterAdmin);
  const backupSubMenus = getBackupSubMenus(isMasterAdmin);
  const proSubMenus = getProSubMenus(isMasterAdmin);

  const navItems: {
    id: AppView;
    label: string;
    icon: typeof LayoutDashboard;
    badgeCount?: number;
    badgeText?: string;
    subItems?: SubMenuItem[];
    activeSub?: string;
    onSelectSub?: (id: string) => void;
  }[] = isMasterAdmin
    ? [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: School,
          badgeCount: pendingSchoolsCount,
        },
        {
          id: 'pro',
          label: 'Mode Pro',
          icon: Crown,
          badgeCount: pendingProCount,
          subItems: proSubMenus,
          activeSub: proSubView,
          onSelectSub: (id) => onSelectProSub(id as ProSubView),
        },
        {
          id: 'support',
          label: 'Laporan Pelanggan',
          icon: MessageSquare,
          badgeCount: unreadSupportCount,
        },
        {
          id: 'audio',
          label: 'Nada Notifikasi & Pesan',
          icon: BellRing,
        },
        {
          id: 'history',
          label: 'Riwayat & Offline',
          icon: History,
          subItems: historySubMenus,
          activeSub: historySubView,
          onSelectSub: (id) => onSelectHistorySub(id as HistorySubView),
        },
        {
          id: 'appearance',
          label: 'Tampilan Aplikasi',
          icon: Palette,
        },
        {
          id: 'backup',
          label: 'Database & Identitas',
          icon: Database,
          subItems: backupSubMenus,
          activeSub: backupSubView,
          onSelectSub: (id) => onSelectBackupSub(id as BackupSubView),
        },
      ]
    : [
        { id: 'display', label: 'Tampilan Utama Bel', icon: MonitorPlay },
        {
          id: 'dashboard',
          label: 'Jadwal & Studio Siaran',
          icon: LayoutDashboard,
          subItems: dashboardSubMenus,
          activeSub: dashboardSubView,
          onSelectSub: (id) => onSelectDashboardSub(id as DashboardSubView),
        },
        {
          id: 'audio',
          label: 'Pengaturan Audio',
          icon: Sliders,
          subItems: AUDIO_SUB_MENUS,
          activeSub: audioSubView,
          onSelectSub: (id) => onSelectAudioSub(id as AudioSubView),
        },
        {
          id: 'history',
          label: 'Riwayat Siaran',
          icon: History,
          subItems: historySubMenus,
          activeSub: historySubView,
          onSelectSub: (id) => onSelectHistorySub(id as HistorySubView),
        },
        {
          id: 'appearance',
          label: 'Tampilan Aplikasi',
          icon: Palette,
        },
        {
          id: 'backup',
          label: 'Identitas & Cadangan',
          icon: Database,
          subItems: backupSubMenus,
          activeSub: backupSubView,
          onSelectSub: (id) => onSelectBackupSub(id as BackupSubView),
        },
        {
          id: 'pro',
          label: 'Mode Pro',
          icon: Crown,
          badgeText: isProActive ? 'Aktif' : 'Reguler',
        },
        {
          id: 'support',
          label: 'Hubungi Master Admin',
          icon: MessageSquare,
          badgeCount: unreadSupportCount,
        },
      ];

  const anyCloudSynced =
    firestoreState === 'synced' || appsScriptState === 'synced';
  const anyCloudSyncing =
    firestoreState === 'syncing' || appsScriptState === 'syncing';

  const displaySchoolTitle =
    isMasterAdmin && identity.name === 'SMA Negeri 1 Nusantara'
      ? 'Pusat Kontrol Sistem'
      : identity.name;

  const renderStatusAndFooter = (compactMobileDrawer = false) => (
    <div className="space-y-2.5">
      {!isMasterAdmin && (
        <div
          className={`flex items-center gap-2 text-xs font-medium ${
            audioUnlocked
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-blue-700 dark:text-sky-400'
          }`}
        >
          <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {audioUnlocked ? 'Audio Browser Otomatis Aktif' : 'Audio Browser Siaga'}
          </span>
        </div>
      )}

      <div
        className={`flex items-center gap-2 text-xs font-medium ${
          isOnline
            ? 'text-slate-600 dark:text-slate-400'
            : 'text-amber-700 dark:text-amber-400'
        }`}
      >
        {isOnline ? (
          <Wifi
            className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
        ) : (
          <WifiOff
            className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
        )}
        <span>
          {!isOnline
            ? 'Mode Offline Aktif'
            : swReady
            ? 'Siap Offline (PWA)'
            : 'Online'}
        </span>
      </div>

      {isMasterAdmin && (
        <button
          type="button"
          onClick={() => {
            onSelectView('backup');
            onSelectBackupSub('cloud_sync');
            setMobileDrawerOpen(false);
          }}
          className={`w-full flex items-center gap-2 text-xs font-medium text-left hover:underline cursor-pointer ${
            anyCloudSyncing
              ? 'text-blue-700 dark:text-sky-400'
              : anyCloudSynced
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Cloud className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {anyCloudSyncing
              ? 'Sinkronisasi Cloud...'
              : anyCloudSynced
              ? 'DB Cloud Tersinkron'
              : 'Atur DB Cloud / Sheet'}
          </span>
        </button>
      )}

      <PWAInstallButton compact />

      <button
        type="button"
        data-testid={compactMobileDrawer ? 'drawer-logout-btn' : 'logout-btn'}
        onClick={() => {
          setMobileDrawerOpen(false);
          onLogout();
        }}
        className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200 dark:hover:bg-red-950/40 dark:hover:text-red-300 transition-colors cursor-pointer"
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        Keluar Akun
      </button>

      {showAuthorCredit && (
        <div
          data-testid={compactMobileDrawer ? 'drawer-author-credit' : 'author-credit'}
          className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[10px] sm:text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap tracking-tight"
        >
          Application Created By: Tamtowi Yahya
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside
        data-testid="app-sidebar"
        className="w-full md:w-[252px] lg:w-[272px] shrink-0 md:h-full md:overflow-hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between relative z-30"
      >
        <div className="px-3.5 py-2 md:p-4 lg:p-5 space-y-2 md:space-y-3 md:flex-1 md:min-h-0 md:flex md:flex-col">
          {/* Identity + Mobile Compact Top Controls */}
          <div className="flex items-center md:items-start justify-between gap-2.5">
            <div className="flex items-center md:items-start gap-2.5 md:gap-3 min-w-0 flex-1">
              <div className="h-9 w-9 md:h-11 md:w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src={identity.logoDataUrl || DEFAULT_BELL_LOGO_URL}
                  alt={`Logo ${identity.name}`}
                  data-testid="sidebar-school-logo"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain p-1"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                  {displaySchoolTitle}
                </div>
                <div className="text-[11px] md:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate block">
                  {session.username} · {identity.subtitle || 'Sistem Bel'}
                </div>
                <button
                  type="button"
                  onClick={onQuickEditSchool}
                  className="hidden md:inline-flex mt-1 items-center gap-1 text-xs font-medium text-blue-700 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  <Building2 className="h-3 w-3" aria-hidden="true" />
                  {isMasterAdmin ? 'Ubah Logo & Identitas' : 'Ubah Identitas'}
                </button>
              </div>
            </div>

            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              {!isMasterAdmin && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={masterEnabled}
                  aria-label="Sakelar Utama Sistem Bel Otomatis"
                  onClick={onToggleMaster}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    masterEnabled
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  {masterEnabled ? 'ON' : 'OFF'}
                </button>
              )}

              <button
                type="button"
                data-testid="mobile-menu-drawer-btn"
                aria-expanded={mobileDrawerOpen}
                aria-label="Buka Menu Lengkap"
                onClick={() => setMobileDrawerOpen(true)}
                className="relative inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Menu className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Menu</span>
                {(isMasterAdmin
                  ? pendingSchoolsCount + pendingProCount + unreadSupportCount
                  : unreadSupportCount) > 0 && (
                  <span className="font-mono text-[10px] font-bold text-amber-600 dark:text-amber-300">
                    (
                    {isMasterAdmin
                      ? pendingSchoolsCount + pendingProCount + unreadSupportCount
                      : unreadSupportCount}
                    )
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Desktop/Tablet Switch (School Admin) OR Registry Summary (Master Admin) */}
          {!isMasterAdmin ? (
            <div className="hidden md:block rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Sistem Otomatis
                  </div>
                  <div
                    className={`text-xs font-medium mt-0.5 ${
                      masterEnabled
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {masterEnabled ? 'Aktif (ON)' : 'Nonaktif (OFF)'}
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={masterEnabled}
                  aria-label="Sakelar Utama Sistem Bel Otomatis"
                  onClick={onToggleMaster}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    masterEnabled
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  {masterEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          ) : (
            <div className="hidden md:block rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Pusat Kontrol Master Admin
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {pendingSchoolsCount > 0
                  ? `${pendingSchoolsCount} sekolah menunggu konfirmasi`
                  : 'Semua pendaftar sekolah terkelola'}
              </div>
            </div>
          )}

          {/* Navigation Links (Fixed Horizontal Strip on HP + Vertical Tree on Tablet/Desktop) */}
          <nav
            aria-label="Menu Navigasi Utama"
            className="flex md:flex-col gap-1 overflow-x-auto md:overflow-x-hidden md:overflow-y-auto md:flex-1 md:min-h-0 pb-0.5 md:pb-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <div key={item.id} className="shrink-0">
                  <button
                    type="button"
                    data-testid={`nav-${item.id}`}
                    onClick={() => onSelectView(item.id)}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 md:px-3 py-1.5 md:py-2 text-xs md:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-blue-50 dark:bg-sky-500/15 text-blue-800 dark:text-sky-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 md:gap-2.5 lg:gap-3 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active
                            ? 'text-blue-700 dark:text-sky-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </span>

                    {typeof item.badgeCount === 'number' && item.badgeCount > 0 ? (
                      <span className="font-mono tabular-nums text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        {item.badgeCount}
                      </span>
                    ) : item.badgeText ? (
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wide ${
                          isProActive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {item.badgeText}
                      </span>
                    ) : null}
                  </button>

                  {active &&
                    item.subItems &&
                    item.subItems.length > 1 &&
                    item.onSelectSub && (
                      <div className="hidden md:flex flex-col gap-0.5 mt-1 ml-5 pl-3 border-l border-slate-200 dark:border-slate-800">
                        {item.subItems.map((sub) => {
                          const subActive = item.activeSub === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              data-testid={`sidebar-sub-${sub.id}`}
                              onClick={() => item.onSelectSub?.(sub.id)}
                              className={`flex items-center justify-between gap-2 text-left rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                subActive
                                  ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950 font-semibold'
                                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              <span className="truncate">{sub.label}</span>
                              {sub.locked && (
                                <Lock
                                  className={`h-3 w-3 shrink-0 ${
                                    subActive
                                      ? 'text-white/90 dark:text-slate-900'
                                      : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                  aria-label="Fitur Mode Pro Terkunci"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                </div>
              );
            })}
          </nav>
        </div>

        {/* Tablet/Desktop Status, Sync, Logout & Conditional Author Credit Footer */}
        <div className="hidden md:block shrink-0 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95">
          {renderStatusAndFooter(false)}
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer (Provides 100% Desktop Feature Parity) */}
      {mobileDrawerOpen && (
        <div
          data-testid="mobile-menu-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Menu Navigasi Lengkap"
          className="fixed inset-0 z-50 md:hidden flex"
        >
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 w-[290px] max-w-[85vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                  <img
                    src={identity.logoDataUrl || DEFAULT_BELL_LOGO_URL}
                    alt={`Logo ${identity.name}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain p-1"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {displaySchoolTitle}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {session.username}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Tutup Menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectView(item.id);
                        setMobileDrawerOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-50 dark:bg-sky-500/15 text-blue-800 dark:text-sky-300'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badgeCount === 'number' && item.badgeCount > 0 ? (
                        <span className="font-mono tabular-nums text-xs font-bold text-amber-700 dark:text-amber-300">
                          {item.badgeCount}
                        </span>
                      ) : item.badgeText ? (
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wide ${
                            isProActive
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {item.badgeText}
                        </span>
                      ) : null}
                    </button>

                    {item.subItems && item.subItems.length > 1 && item.onSelectSub && (
                      <div className="flex flex-col gap-0.5 mt-1 ml-5 pl-3 border-l border-slate-200 dark:border-slate-800">
                        {item.subItems.map((sub) => {
                          const subActive = active && item.activeSub === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              data-testid={`drawer-sub-${sub.id}`}
                              onClick={() => {
                                onSelectView(item.id);
                                item.onSelectSub?.(sub.id);
                                setMobileDrawerOpen(false);
                              }}
                              className={`flex items-center justify-between gap-2 text-left rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                subActive
                                  ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950 font-semibold'
                                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              <span className="truncate">{sub.label}</span>
                              {sub.locked && (
                                <Lock
                                  className={`h-3 w-3 shrink-0 ${
                                    subActive
                                      ? 'text-white/90 dark:text-slate-900'
                                      : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                  aria-label="Fitur Mode Pro Terkunci"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              {renderStatusAndFooter(true)}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
