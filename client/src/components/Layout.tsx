import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  UserPlus,
  BookOpen,
  History,
  Scissors,
  Wallet,
  BarChart3,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  Sparkles,
  Calendar,
} from 'lucide-react';
import type { NavSection, SalonSettings, User } from '../types';
import { formatIndianDate, getLocalTodayISO } from '../lib/format';

interface LayoutProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onQuickAddCustomer: () => void;
  user: User;
  settings: SalonSettings | null;
  onLogout: () => void;
  children: ReactNode;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  ownerOnly?: boolean;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'add-customer', label: 'Add Customer', icon: UserPlus },
  { id: 'daily-book', label: 'Daily Entry Book', icon: BookOpen },
  { id: 'customer-history', label: 'Customer History', icon: History },
  { id: 'services', label: 'Services & Prices', icon: Scissors },
  { id: 'expenses', label: 'Expenses', icon: Wallet },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'admin-panel', label: 'Admin Panel', icon: ShieldCheck, ownerOnly: true },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Layout({
  activeSection,
  onNavigate,
  onQuickAddCustomer,
  user,
  settings,
  onLogout,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const salonName = settings?.salon_name || 'SJ Aura';
  const tagline = settings?.tagline || 'Beauty, Elegance & Care';
  const todayLabel = formatIndianDate(getLocalTodayISO());

  const handleNavClick = (id: NavSection) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-gradient-to-b from-white via-[#FDFBF7] to-[#FDF5F7] border-r border-[#EDE0BD]/70">
      {/* Brand Header */}
      <div className="px-6 py-6 border-b border-[#EDE0BD]/60">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#D1849E] via-[#C9A45C] to-[#B0883D] p-[1.5px] shadow-md shadow-[#E5B2C3]/30">
              <div className="w-full h-full rounded-[14px] bg-white flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-[#B0883D]" />
              </div>
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-wide text-[#2C2225] leading-none">
                {salonName}
              </h1>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#B0883D] font-semibold mt-1">
                {tagline}
              </p>
            </div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-2 rounded-xl text-[#6E5D62] hover:bg-[#F8E8EE]"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3.5 py-5 space-y-1 overflow-y-auto">
        {NAV_ITEMS.filter((item) => !item.ownerOnly || user.role === 'owner').map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-2xl text-sm font-medium transition-all duration-200 cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#F8E8EE] to-[#F8F1DE] text-[#2C2225] font-semibold shadow-sm border border-[#DFC78B]/50'
                  : 'text-[#5E4D52] hover:bg-[#FAF5EE] hover:text-[#2C2225]'
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] shrink-0 ${
                  active ? 'text-[#B95D7C]' : 'text-[#9E888E]'
                }`}
              />
              <span>{item.label}</span>
              {active && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-[#C9A45C]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Owner Footer */}
      <div className="p-4 border-t border-[#EDE0BD]/60 bg-white/70">
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#2C2225] truncate">{user.displayName}</p>
            <p className="text-[11px] text-[#6E5D62] truncate">
              @{user.username} • {user.role}
            </p>
          </div>
          <button
            onClick={onLogout}
            title="Log out"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-[#9C4362] bg-[#F8E8EE]/70 hover:bg-[#F2D4DE] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  );

  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection);

  return (
    <div className="min-h-screen flex bg-[#FDFBF7]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block w-72 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 w-72 max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-20 bg-[#FDFBF7]/90 backdrop-blur-md border-b border-[#EDE0BD]/60 px-4 sm:px-8 py-3.5">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-white border border-[#EDE0BD] text-[#2C2225] hover:bg-[#FAF5EE]"
                aria-label="Open navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#B0883D] font-semibold">
                  {salonName} • Daily Register
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#2C2225] truncate leading-tight">
                  {currentNav?.label || 'Dashboard'}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <div className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#EDE0BD]/80 text-xs font-medium text-[#5E4D52]">
                <Calendar className="w-3.5 h-3.5 text-[#B0883D]" />
                <span>Today: {todayLabel}</span>
              </div>
              <button
                onClick={onQuickAddCustomer}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#B95D7C] to-[#C9A45C] text-white text-xs sm:text-sm font-semibold shadow-md shadow-[#E5B2C3]/40 hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add New Customer</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
