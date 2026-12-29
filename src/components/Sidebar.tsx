import {
  ShoppingBag,
  Users,
  Bookmark,
  Calendar,
  Armchair,
  Receipt,
  Wallet,
  FileSpreadsheet,
  Settings,
  Plus,
  User,
  LogOut,
  LayoutDashboard,
  ChevronRight,
  X,
} from 'lucide-react';
import goatLogo from '../assets/goat-logo.jpeg';

export type SidebarDisplayMode = 'expanded' | 'rail' | 'hidden';

interface SidebarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  onLogout: () => void;
  userRole?: string;
  currentUser?: {
    email: string;
    nama_lengkap: string;
  };
  mode: SidebarDisplayMode;
  isDrawerOpen: boolean;
  onCloseDrawer: () => void;
}

export default function Sidebar({
  currentTab,
  onTabChange,
  onLogout,
  userRole = 'Kasir/Front Desk',
  currentUser,
  mode,
  isDrawerOpen,
  onCloseDrawer,
}: SidebarProps) {
  const navItems = [
    ...(userRole === 'Owner/Manager' ? [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }] : []),
    ...(userRole !== 'Terapis' ? [{ id: 'pos', label: 'Terminal POS', icon: ShoppingBag }] : []),
    ...(userRole !== 'Terapis' ? [{ id: 'history', label: 'Riwayat Hari Ini', icon: Receipt }] : []),
    ...(userRole !== 'Terapis' ? [{ id: 'ledger', label: 'Tip & Kas Keluar', icon: Wallet }] : []),
    ...(userRole === 'Owner/Manager' ? [{ id: 'reports', label: 'Laporan & Shift', icon: FileSpreadsheet }] : []),
    { id: 'walkin', label: 'Papan Kursi & Antrean', icon: Armchair },
    { id: 'customers', label: 'Basis Data Pelanggan', icon: Users },
    { id: 'catalog', label: 'Katalog Layanan', icon: Bookmark },
    { id: 'appointments', label: 'Matriks Janji Temu', icon: Calendar },
    ...(userRole === 'Owner/Manager' ? [{ id: 'users', label: 'Manajemen Pengguna', icon: Users }] : []),
    { id: 'settings', label: 'Pengaturan & Sinkronisasi', icon: Settings },
  ];

  const roleLabel =
    userRole === 'Owner/Manager'
      ? 'PEMILIK/MANAJER'
      : userRole === 'Kasir/Front Desk'
        ? 'KASIR/RESEPSIONIS'
        : 'TERAPIS';

  const roleColor =
    userRole === 'Terapis'
      ? 'bg-surface-dim text-ink-muted border border-border'
      : 'bg-brand-soft text-ink-accent border border-border-brand-soft';

  const renderExpandedContent = (isOverlayDrawer: boolean) => (
    <>
      <div className="px-4 pt-5 pb-4 border-b border-border flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-surface border border-border-brand-soft flex items-center justify-center shadow-[0_2px_10px_rgba(15,23,42,0.10)] p-0.5 overflow-hidden flex-shrink-0">
            <img src={goatLogo} alt="Goat Barber Logo" className="w-full h-full object-contain" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-ink-accent tracking-tight leading-none truncate">
              Goat Barber
            </h1>
            <p className="text-[9px] font-bold text-brand-text uppercase tracking-widest leading-tight mt-0.5 truncate">
              Barber &amp; Haircare
            </p>
          </div>
        </div>
        {isOverlayDrawer && (
          <button
            type="button"
            onClick={onCloseDrawer}
            aria-label="Tutup menu samping"
            title="Tutup menu samping"
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-ink-muted hover:text-ink-accent hover:bg-surface-dim transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="px-4 pt-4 pb-2">
        {userRole !== 'Terapis' ? (
          <button
            type="button"
            onClick={() => {
              onTabChange('pos');
              if (isOverlayDrawer) onCloseDrawer();
            }}
            className="w-full min-h-[48px] bg-[#0089CB] text-white hover:bg-[#006396] transition-all duration-200 rounded-full py-2.5 px-4 flex justify-center items-center gap-2 font-bold cursor-pointer text-xs shadow-[0_4px_14px_rgba(15,23,42,0.14)] uppercase tracking-wider"
          >
            <Plus className="w-3.5 h-3.5" />
            Pemesanan POS Cepat
          </button>
        ) : (
          <div className="w-full min-h-[48px] bg-surface-dim text-ink-muted border border-border rounded-full py-2.5 px-4 flex justify-center items-center gap-2 font-semibold text-xs select-none opacity-70 cursor-not-allowed">
            <Plus className="w-3.5 h-3.5" />
            Menu POS Terkunci
          </div>
        )}
      </div>

      <nav className="flex-1 flex flex-col gap-1 overflow-y-auto px-3 py-2">
        {navItems.map((item) => {
          const IconComponent = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => {
                onTabChange(item.id);
                if (isOverlayDrawer) onCloseDrawer();
              }}
              className={`group flex items-center gap-3 px-3 min-h-[48px] py-2.5 rounded-xl font-medium text-[13px] transition-all duration-200 cursor-pointer w-full text-left ${
                isActive
                  ? 'bg-brand-soft text-ink-accent font-semibold shadow-[0_2px_8px_rgba(15,23,42,0.05)]'
                  : 'text-ink-muted hover:bg-surface-dim hover:text-ink-accent'
              }`}
            >
              <IconComponent
                className={`w-[17px] h-[17px] flex-shrink-0 transition-colors ${
                  isActive ? 'text-ink-accent' : 'text-ink-muted group-hover:text-brand-text'
                }`}
              />
              <span className="flex-1 leading-none truncate">{item.label}</span>
              {isActive && (
                <ChevronRight className="w-3.5 h-3.5 text-ink-accent/70 ml-auto flex-shrink-0" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-4 pt-3 pb-4 border-t border-border">
        <div className="bg-surface-dim rounded-2xl px-3 py-3 mb-3 border border-border">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#0089CB] flex items-center justify-center flex-shrink-0 shadow-[0_2px_8px_rgba(15,23,42,0.10)]">
              <User className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold text-ink-accent block truncate leading-tight">
                {currentUser?.nama_lengkap || currentUser?.email || 'Pengguna'}
              </span>
              <span className={`text-[9px] font-bold uppercase tracking-wider mt-0.5 inline-block px-1.5 py-0.5 rounded-md ${roleColor}`}>
                {roleLabel}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isOverlayDrawer) onCloseDrawer();
            onLogout();
          }}
          className="w-full min-h-[48px] text-[11px] font-semibold tracking-wide text-ink-muted flex items-center gap-2 hover:text-danger-ink hover:bg-surface-dim rounded-xl px-2.5 cursor-pointer transition-colors group"
        >
          <LogOut className="w-3.5 h-3.5 group-hover:text-brand-text transition-colors" />
          Logout
        </button>
      </div>
    </>
  );

  const renderRailContent = () => (
    <>
      <div className="py-4 border-b border-border flex flex-col items-center">
        <div className="w-10 h-10 rounded-xl bg-surface border border-border-brand-soft flex items-center justify-center shadow-[0_2px_10px_rgba(15,23,42,0.10)] p-0.5 overflow-hidden">
          <img src={goatLogo} alt="Goat Barber Logo" className="w-full h-full object-contain" />
        </div>
      </div>

      {userRole !== 'Terapis' && (
        <div className="py-3 flex justify-center">
          <button
            type="button"
            onClick={() => onTabChange('pos')}
            title="Pemesanan POS Cepat"
            aria-label="Pemesanan POS Cepat"
            className="min-w-[48px] min-h-[48px] bg-[#0089CB] text-white hover:bg-[#006396] rounded-2xl flex items-center justify-center cursor-pointer transition-colors shadow-[0_4px_12px_rgba(15,23,42,0.14)]"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      )}

      <nav className="flex-1 flex flex-col items-center gap-1.5 overflow-y-auto py-2 px-2">
        {navItems.map((item) => {
          const IconComponent = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => onTabChange(item.id)}
              title={item.label}
              aria-label={item.label}
              className={`min-w-[48px] min-h-[48px] rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                isActive
                  ? 'bg-brand-soft text-ink-accent border border-border-brand-soft shadow-sm'
                  : 'text-ink-muted hover:bg-surface-dim hover:text-ink-accent'
              }`}
            >
              <IconComponent className="w-5 h-5" />
            </button>
          );
        })}
      </nav>

      <div className="py-3 border-t border-border flex flex-col items-center gap-2">
        <div
          title={`${currentUser?.nama_lengkap || currentUser?.email || 'Pengguna'} (${roleLabel})`}
          className="w-10 h-10 rounded-xl bg-[#0089CB] flex items-center justify-center shadow-sm"
        >
          <User className="w-4 h-4 text-white" />
        </div>
        <button
          type="button"
          onClick={onLogout}
          title="Sistem Keluar"
          aria-label="Sistem Keluar"
          className="min-w-[48px] min-h-[48px] rounded-xl flex items-center justify-center text-ink-muted hover:text-danger-ink hover:bg-danger-soft transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </>
  );

  return (
    <>
      {mode !== 'hidden' && (
        <aside
          data-sidebar-mode={mode}
          className={`flex flex-col bg-surface border-r border-border shadow-premium-sm h-dvh fixed left-0 top-0 z-40 font-sans transition-[width] duration-200 ${
            mode === 'rail' ? 'w-[76px]' : 'w-[252px]'
          }`}
        >
          {mode === 'rail' ? renderRailContent() : renderExpandedContent(false)}
        </aside>
      )}

      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-xs"
            onClick={onCloseDrawer}
          />
          <aside
            data-sidebar-drawer="open"
            className="relative w-[264px] max-w-[85vw] h-dvh bg-surface border-r border-border shadow-2xl flex flex-col font-sans z-10"
          >
            {renderExpandedContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
