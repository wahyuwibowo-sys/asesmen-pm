import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, LogOut } from 'lucide-react';
import { SchoolSettings, User, UserRole } from '../types';
import { SchoolLogo } from './SchoolLogo';

export interface NavItem {
  id: string;
  label: string;
  shortLabel: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface AppShellProps {
  user: User;
  school: SchoolSettings;
  navItems: NavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  onLogout: () => void;
  headerTitle: string;
  headerSubtitle?: string;
  headerActions?: React.ReactNode;
  hideBottomNav?: boolean;
  children: React.ReactNode;
}

const ROLE_TEXT: Record<UserRole, string> = {
  admin: 'Admin Sekolah',
  guru: 'Guru Mata Pelajaran',
  murid: 'Murid',
};

export const AppShell: React.FC<AppShellProps> = ({
  user,
  school,
  navItems,
  activeNavId,
  onSelectNav,
  onLogout,
  headerTitle,
  headerSubtitle,
  headerActions,
  hideBottomNav = false,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  // Group navItems by category preserving order
  const categories: string[] = [];
  for (const item of navItems) {
    if (!categories.includes(item.category)) {
      categories.push(item.category);
    }
  }

  const initials = user.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop & Tablet Collapsible Sidebar (V15 Style) */}
      <aside
        className={`no-print hidden md:flex flex-col shrink-0 bg-[#0f2942] text-slate-100 border-r border-slate-800/40 sticky top-0 h-screen transition-all duration-200 ease-out-expo ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between gap-2 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-1 bg-white rounded-xl shrink-0">
              <SchoolLogo
                customLogoDataUrl={school.customLogoDataUrl}
                schoolName={school.schoolName}
                size="sm"
              />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate leading-tight">
                  Deep Assessment
                </p>
                <p className="text-[11px] text-teal-300 truncate leading-tight mt-0.5">
                  {school.schoolName}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Perluas bilah samping' : 'Kecilkan bilah samping'}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors shrink-0"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Categorized Navigation */}
        <nav aria-label="Menu Utama" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {categories.map((cat) => (
            <div key={cat}>
              {!collapsed && (
                <p className="px-3 mb-1.5 text-[11px] font-semibold text-slate-400 tracking-wide">
                  {cat}
                </p>
              )}
              <div className="space-y-1">
                {navItems
                  .filter((item) => item.category === cat)
                  .map((item) => {
                    const Icon = item.icon;
                    const isActive = item.id === activeNavId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={collapsed ? item.label : undefined}
                        onClick={() => onSelectNav(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[42px] ${
                          isActive
                            ? 'bg-teal-600 text-white shadow-xs'
                            : 'text-slate-300 hover:text-white hover:bg-white/10'
                        } ${collapsed ? 'justify-center px-0' : ''}`}
                      >
                        <Icon className="w-5 h-5 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        {/* User Profile & Logout Footer */}
        <div className="p-3 border-t border-white/10">
          <div
            className={`flex items-center gap-3 p-2 rounded-xl bg-white/5 ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
              {initials}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                <p className="text-[11px] text-slate-300 truncate">
                  {ROLE_TEXT[user.role]}
                  {user.kelas ? ` · ${user.kelas}` : ''}
                </p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onLogout}
            title={collapsed ? 'Keluar' : undefined}
            className={`mt-2 w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-200 hover:text-white hover:bg-rose-600/80 transition-colors min-h-[40px] ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Keluar</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Mobile Top App Bar (<= 56px) */}
        <header className="no-print md:hidden sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <SchoolLogo
              customLogoDataUrl={school.customLogoDataUrl}
              schoolName={school.schoolName}
              size="sm"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate leading-tight">{headerTitle}</p>
              <p className="text-[11px] text-slate-500 truncate leading-tight">
                {user.name} {user.kelas ? `· ${user.kelas}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 rounded-xl min-h-[40px] shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Keluar
          </button>
        </header>

        {/* Desktop Page Header */}
        <header className="no-print hidden md:flex items-center justify-between gap-6 px-8 py-5 bg-white border-b border-slate-200">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900 truncate">{headerTitle}</h1>
            {headerSubtitle && (
              <p className="text-xs text-slate-500 mt-0.5 truncate">{headerSubtitle}</p>
            )}
          </div>
          {headerActions && <div className="flex items-center gap-3 shrink-0">{headerActions}</div>}
        </header>

        {/* Scrollable Workspace Body */}
        <main className={`flex-1 px-4 py-5 md:px-8 md:py-6 max-w-7xl w-full mx-auto ${hideBottomNav ? 'pb-8' : 'pb-24 md:pb-8'}`}>
          {/* Mobile Header Actions (if any) */}
          {headerActions && (
            <div className="no-print md:hidden mb-4 flex flex-wrap items-center gap-2">
              {headerActions}
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Android-Style Mobile Bottom Navigation Bar */}
      {!hideBottomNav && navItems.length > 0 && (
        <nav
          aria-label="Navigasi Bawah"
          className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid"
          style={{ gridTemplateColumns: `repeat(${Math.min(navItems.length, 5)}, minmax(0, 1fr))` }}
        >
          {navItems.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeNavId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] px-1 transition-colors ${
                  isActive ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-full transition-colors ${
                    isActive ? 'bg-teal-50 text-teal-700' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-semibold mt-0.5 truncate max-w-full whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
};
