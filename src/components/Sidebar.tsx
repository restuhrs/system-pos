import { 
  BarChart2, 
  ShoppingBag, 
  Users, 
  Bookmark, 
  Calendar, 
  Armchair,
  Receipt,
  Settings, 
  Plus, 
  User, 
  LogOut,
  LayoutDashboard,
  ChevronRight
} from 'lucide-react';
import goatLogo from '../assets/goat-logo.jpeg';

interface SidebarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  onLogout: () => void;
  userRole?: string;
  currentUser?: {
    email: string;
    nama_lengkap: string;
  };
}

export default function Sidebar({ 
  currentTab, 
  onTabChange, 
  onLogout, 
  userRole = 'Kasir/Front Desk',
  currentUser
}: SidebarProps) {
  // Navigation tabs - filtered based on RBAC rules!
  const navItems = [
    ...(userRole === 'Owner/Manager' ? [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }] : []),
    ...(userRole !== 'Terapis' ? [{ id: 'pos', label: 'Terminal POS', icon: ShoppingBag }] : []),
    ...(userRole !== 'Terapis' ? [{ id: 'history', label: 'Riwayat Hari Ini', icon: Receipt }] : []),
    { id: 'walkin', label: 'Papan Kursi & Antrean', icon: Armchair },
    { id: 'customers', label: 'Basis Data Pelanggan', icon: Users },
    { id: 'catalog', label: 'Katalog Layanan', icon: Bookmark },
    { id: 'appointments', label: 'Matriks Janji Temu', icon: Calendar },
    ...(userRole === 'Owner/Manager' ? [{ id: 'users', label: 'Manajemen Pengguna', icon: Users }] : []),
    { id: 'settings', label: 'Pengaturan & Sinkronisasi', icon: Settings },
  ];

  // Role display label mapping
  const roleLabel = userRole === 'Owner/Manager' 
    ? 'PEMILIK/MANAJER'
    : userRole === 'Kasir/Front Desk'
    ? 'KASIR/RESEPSIONIS'
    : 'TERAPIS';

  const roleColor = userRole === 'Owner/Manager'
    ? 'bg-brand-soft text-ink-accent border border-border-brand-soft'
    : userRole === 'Kasir/Front Desk'
    ? 'bg-brand-soft text-ink-accent border border-border-brand-soft'
    : 'bg-surface-dim text-ink-muted border border-border';

  return (
    <aside className="hidden lg:flex flex-col bg-surface border-r border-border shadow-premium-sm h-dvh w-[228px] xl:w-[260px] fixed left-0 top-0 z-40 font-sans">
      
      {/* ── HEADER ── */}
      <div className="px-5 pt-6 pb-4 border-b border-border">
        <div className="flex items-center gap-2.5 mb-0.5">
          {/* Logo Icon */}
          <div className="w-9 h-9 rounded-xl bg-surface border border-border-brand-soft flex items-center justify-center shadow-[0_2px_10px_rgba(15,23,42,0.10)] p-0.5 overflow-hidden flex-shrink-0">
            <img src={goatLogo} alt="Goat Barber Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-ink-accent tracking-tight leading-none">Goat Barber</h1>
            <p className="text-[9px] font-bold text-brand-text uppercase tracking-widest leading-tight mt-0.5">
              Barber &amp; Haircare
            </p>
          </div>
        </div>
      </div>

      {/* ── CTA BUTTON ── */}
      <div className="px-4 pt-4 pb-2">
        {userRole !== 'Terapis' ? (
          <button 
            onClick={() => onTabChange('pos')}
            className="w-full min-h-[48px] bg-[#0089CB] text-white hover:bg-[#006396] transition-all duration-200 rounded-full py-2.5 px-4 flex justify-center items-center gap-2 font-bold cursor-pointer text-xs shadow-[0_4px_14px_rgba(15,23,42,0.14)] hover:shadow-[0_6px_20px_rgba(15,23,42,0.14)] hover:-translate-y-0.5 active:translate-y-0 uppercase tracking-wider"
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

      {/* ── NAVIGATION ── */}
      <nav className="flex-1 flex flex-col gap-1 overflow-y-auto px-3 py-2">
        {navItems.map((item) => {
          const IconComponent = item.icon;
          const isActive = currentTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`
                group flex items-center gap-3 px-3 min-h-[48px] py-2.5 rounded-xl font-medium text-[13px] 
                transition-all duration-200 cursor-pointer w-full text-left
                ${isActive 
                  ? 'bg-brand-soft text-ink-accent font-semibold shadow-[0_2px_8px_rgba(15,23,42,0.05)]' 
                  : 'text-ink-muted hover:bg-surface-dim hover:text-ink-accent'
                }
              `}
            >
              <IconComponent 
                className={`w-[17px] h-[17px] flex-shrink-0 transition-colors ${
                  isActive ? 'text-ink-accent' : 'text-ink-muted group-hover:text-brand-text'
                }`} 
              />
              <span className="flex-1 leading-none">{item.label}</span>
              {isActive && (
                <ChevronRight className="w-3.5 h-3.5 text-ink-accent/70 ml-auto flex-shrink-0" />
              )}
            </button>
          );
        })}
      </nav>

      {/* ── FOOTER / USER SECTION ── */}
      <div className="px-4 pt-3 pb-4 border-t border-border">
        {/* User Info Card */}
        <div className="bg-surface-dim rounded-2xl px-3 py-3 mb-3 border border-border">
          <div className="flex items-center gap-3">
            {/* Avatar */}
            <div className="w-9 h-9 rounded-xl bg-[#0089CB] flex items-center justify-center flex-shrink-0 shadow-[0_2px_8px_rgba(15,23,42,0.10)]">
              <User className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-xs font-bold text-ink-accent block truncate max-w-[140px] leading-tight">
                {currentUser?.nama_lengkap || currentUser?.email || 'Pengguna'}
              </span>
              <span className={`text-[9px] font-bold uppercase tracking-wider mt-0.5 inline-block px-1.5 py-0.5 rounded-md ${roleColor}`}>
                {roleLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Logout */}
        <button 
          onClick={onLogout}
          className="w-full min-h-[48px] text-[11px] font-semibold tracking-wide text-ink-muted flex items-center gap-2 hover:text-ink-accent hover:bg-surface-dim rounded-xl px-2.5 cursor-pointer transition-colors group"
        >
          <LogOut className="w-3.5 h-3.5 group-hover:text-brand-text transition-colors" />
          Sistem Keluar
        </button>
      </div>
    </aside>
  );
}
