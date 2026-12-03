import { useState } from 'react';
import {
  Bell,
  Building2,
  Cloud,
  Database,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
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

export type AppView =
  | 'display'
  | 'dashboard'
  | 'history'
  | 'audio'
  | 'appearance'
  | 'backup';

export type DashboardSubView = 'status_quick' | 'jadwal' | 'studio';

export interface SubMenuItem<T extends string = string> {
  id: T;
  label: string;
}

export const DASHBOARD_SUB_MENUS: SubMenuItem<DashboardSubView>[] = [
  { id: 'status_quick', label: 'Status & Bel Manual' },
  { id: 'jadwal', label: 'Jadwal Pelajaran' },
  { id: 'studio', label: 'Studio Siaran Langsung' },
];

export const AUDIO_SUB_MENUS: SubMenuItem<AudioSubView>[] = [
  { id: 'karakter', label: 'Karakter Suara' },
  { id: 'nada_bel', label: 'Nada Bel & MP3' },
  { id: 'voice_jeda', label: 'Voice & Jeda' },
  { id: 'otomasi_audio', label: 'Pra-Bel & Latar' },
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
      { id: 'cloud_sync', label: 'Firebase & Spreadsheet' },
      { id: 'identitas', label: 'Identitas & Logo Utama' },
      { id: 'json_backup', label: 'Cadangan JSON' },
      { id: 'reset', label: 'Reset' },
    ];
  }
  return [
    { id: 'identitas', label: 'Identitas Sekolah' },
    { id: 'json_backup', label: 'Cadangan JSON' },
    { id: 'reset', label: 'Reset' },
  ];
}

interface SidebarProps {
  session: AuthSession;
  pendingSchoolsCount: number;
  showAuthorCredit: boolean;
  activeView: AppView;
  dashboardSubView: DashboardSubView;
  audioSubView: AudioSubView;
  historySubView: HistorySubView;
  backupSubView: BackupSubView;
  onSelectView: (view: AppView) => void;
  onSelectDashboardSub: (sub: DashboardSubView) => void;
  onSelectAudioSub: (sub: AudioSubView) => void;
  onSelectHistorySub: (sub: HistorySubView) => void;
  onSelectBackupSub: (sub: BackupSubView) => void;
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
  showAuthorCredit,
  activeView,
  dashboardSubView,
  audioSubView,
  historySubView,
  backupSubView,
  onSelectView,
  onSelectDashboardSub,
  onSelectAudioSub,
  onSelectHistorySub,
  onSelectBackupSub,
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
  const historySubMenus = getHistorySubMenus(isMasterAdmin);
  const backupSubMenus = getBackupSubMenus(isMasterAdmin);

  const navItems: {
    id: AppView;
    label: string;
    icon: typeof LayoutDashboard;
    badgeCount?: number;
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
          subItems: DASHBOARD_SUB_MENUS,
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
          className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap tracking-tight"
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
        className="w-full lg:w-[272px] shrink-0 lg:h-full lg:overflow-y-auto bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between relative z-30"
      >
        <div className="px-3.5 py-2.5 lg:p-5 space-y-2.5 lg:space-y-4">
          {/* Identity + Mobile/Tablet Compact Top Controls */}
          <div className="flex items-center lg:items-start justify-between gap-2.5">
            <div className="flex items-center lg:items-start gap-2.5 lg:gap-3 min-w-0">
              <div className="h-9 w-9 lg:h-11 lg:w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                {identity.logoDataUrl ? (
                  <img
                    src={identity.logoDataUrl}
                    alt={`Logo ${identity.name}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain p-1"
                  />
                ) : (
                  <Bell
                    className="h-5 w-5 text-blue-700 dark:text-sky-400"
                    aria-hidden="true"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                  {displaySchoolTitle}
                </div>
                <div className="text-[11px] lg:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate block">
                  {session.username} · {identity.subtitle || 'Sistem Bel'}
                </div>
                <button
                  type="button"
                  onClick={onQuickEditSchool}
                  className="hidden lg:inline-flex mt-1 items-center gap-1 text-xs font-medium text-blue-700 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  <Building2 className="h-3 w-3" aria-hidden="true" />
                  {isMasterAdmin ? 'Ubah Logo & Identitas' : 'Ubah Identitas'}
                </button>
              </div>
            </div>

            <div className="flex lg:hidden items-center gap-1.5 shrink-0">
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
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Menu className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Menu</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                aria-label="Keluar Akun"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </div>
          </div>

          {/* Desktop Switch (School Admin) OR Registry Summary (Master Admin) */}
          {!isMasterAdmin ? (
            <div className="hidden lg:block rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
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
            <div className="hidden lg:block rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5">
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

          {/* Navigation Links (Fixed Horizontal Strip on HP/Tablet + Vertical Tree on Desktop) */}
          <nav
            aria-label="Menu Navigasi Utama"
            className="flex lg:flex-col gap-1 overflow-x-auto pb-0.5 lg:pb-0"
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
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 lg:px-3 py-1.5 lg:py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-blue-50 dark:bg-sky-500/15 text-blue-800 dark:text-sky-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2 lg:gap-3 min-w-0">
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

                    {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                      <span className="font-mono tabular-nums text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        {item.badgeCount}
                      </span>
                    )}
                  </button>

                  {active &&
                    item.subItems &&
                    item.subItems.length > 1 &&
                    item.onSelectSub && (
                      <div className="hidden lg:flex flex-col gap-0.5 mt-1 ml-5 pl-3 border-l border-slate-200 dark:border-slate-800">
                        {item.subItems.map((sub) => {
                          const subActive = item.activeSub === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => item.onSelectSub?.(sub.id)}
                              className={`text-left rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                subActive
                                  ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950 font-semibold'
                                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              {sub.label}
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

        {/* Desktop Status, Sync, Logout & Conditional Author Credit Footer */}
        <div className="hidden lg:block p-4 border-t border-slate-200 dark:border-slate-800">
          {renderStatusAndFooter(false)}
        </div>
      </aside>

      {/* Mobile & Tablet Slide-Over Drawer (Provides 100% Desktop Feature Parity) */}
      {mobileDrawerOpen && (
        <div
          data-testid="mobile-menu-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Menu Navigasi Lengkap"
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 w-[290px] max-w-[85vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                  {identity.logoDataUrl ? (
                    <img
                      src={identity.logoDataUrl}
                      alt={`Logo ${identity.name}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain p-1"
                    />
                  ) : (
                    <Bell className="h-4 w-4 text-blue-700 dark:text-sky-400" aria-hidden="true" />
                  )}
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
                      {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                        <span className="font-mono tabular-nums text-xs font-bold text-amber-700 dark:text-amber-300">
                          {item.badgeCount}
                        </span>
                      )}
                    </button>

                    {item.subItems && item.subItems.length > 1 && item.onSelectSub && (
                      <div className="flex flex-col gap-0.5 mt-1 ml-5 pl-3 border-l border-slate-200 dark:border-slate-800">
                        {item.subItems.map((sub) => {
                          const subActive = active && item.activeSub === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                onSelectView(item.id);
                                item.onSelectSub?.(sub.id);
                                setMobileDrawerOpen(false);
                              }}
                              className={`text-left rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                subActive
                                  ? 'bg-blue-700 dark:bg-sky-500 text-white dark:text-slate-950 font-semibold'
                                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              {sub.label}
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
