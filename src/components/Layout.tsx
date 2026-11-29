import React, { useState } from 'react';
import {
  Building2,
  ClipboardList,
  FileBarChart2,
  HandCoins,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Receipt,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { AuthUser, ProjectSettings } from '../types';

export type NavTab =
  | 'dashboard'
  | 'contributions'
  | 'expenses'
  | 'build-plan'
  | 'rental-units'
  | 'reports-settings';

interface LayoutProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  settings: ProjectSettings | null;
  currentUser: AuthUser;
  onSignOut: () => void;
  onOpenInstallGuide: () => void;
  pendingCount: number;
  onOpenAddContribution: () => void;
  onOpenAddExpense: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'contributions', label: 'Contributions', shortLabel: 'Shares', icon: HandCoins },
  { id: 'expenses', label: 'Expenses & Purchases', shortLabel: 'Expenses', icon: Receipt },
  { id: 'build-plan', label: 'Build Plan & Phases', shortLabel: 'Plan', icon: ClipboardList },
  { id: 'rental-units', label: 'Rental Units & ROI', shortLabel: 'Units', icon: Home },
  { id: 'reports-settings', label: 'Reports & Settings', shortLabel: 'Settings', icon: FileBarChart2 },
];

const MOBILE_BOTTOM_TABS: NavTab[] = [
  'dashboard',
  'contributions',
  'expenses',
  'build-plan',
  'rental-units',
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onTabChange,
  settings,
  currentUser,
  onSignOut,
  onOpenInstallGuide,
  pendingCount,
  onOpenAddContribution,
  onOpenAddExpense,
  children,
}) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeItem = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const handleNavClick = (id: NavTab) => {
    onTabChange(id);
    setMobileNavOpen(false);
  };

  const renderUserCard = () => (
    <div className="p-4 border-t border-[#E7E5E0] bg-[#FAF9F6] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-3.5 h-3.5 rounded-full shrink-0 ring-2 ring-white shadow-xs"
            style={{ backgroundColor: currentUser.color }}
          />
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#1C1917] truncate flex items-center gap-1.5">
              <span>{currentUser.name}</span>
              {currentUser.is_admin === 1 && (
                <span title="Project Admin">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F5132]" />
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#78716C] truncate">{currentUser.role}</div>
          </div>
        </div>
        <button
          onClick={onSignOut}
          className="p-1.5 rounded-lg text-[#57534E] hover:bg-[#EAE7E1] hover:text-[#1C1917] cursor-pointer"
          title="Sign Out"
          aria-label="Sign Out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          setMobileNavOpen(false);
          onOpenInstallGuide();
        }}
        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#E7E5E0] bg-white hover:bg-[#F3F1EC] text-xs font-semibold text-[#1C1917] cursor-pointer"
      >
        <Smartphone className="w-3.5 h-3.5 text-[#0F5132]" />
        Install on Phone
      </button>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F7F4] text-[#1C1917]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#E7E5E0] z-20">
        <div className="px-5 py-5 border-b border-[#E7E5E0] flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0F5132] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-base tracking-tight text-[#1C1917] truncate">InzuTrack</div>
            <div className="text-xs text-[#78716C] truncate">
              {settings?.location || 'Family Rental Project'}
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#0F5132] text-white shadow-sm'
                    : 'text-[#57534E] hover:bg-[#F3F1EC] hover:text-[#1C1917]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'dashboard' && pendingCount > 0 && (
                  <span
                    className={`px-2 py-0.5 text-xs font-semibold rounded-full tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {renderUserCard()}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col z-50 shadow-xl">
            <div className="px-5 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#0F5132] text-white flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-bold text-sm">InzuTrack</div>
                  <div className="text-xs text-[#78716C]">{settings?.location || 'Family Project'}</div>
                </div>
              </div>
              <button
                onClick={() => setMobileNavOpen(false)}
                className="p-2 rounded-lg text-[#57534E] hover:bg-[#F3F1EC]"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                      isActive
                        ? 'bg-[#0F5132] text-white'
                        : 'text-[#57534E] hover:bg-[#F3F1EC]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'dashboard' && pendingCount > 0 && (
                      <span className="px-2 py-0.5 text-xs rounded-full bg-amber-100 text-amber-800">
                        {pendingCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            {renderUserCard()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-[#E7E5E0] px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#E7E5E0] text-[#57534E] hover:bg-[#F3F1EC]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-[#1C1917] truncate">
                {activeItem.label}
              </h1>
              <p className="text-xs text-[#78716C] truncate hidden sm:block">
                {settings?.project_name || 'Family Home to Rental Transformation'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {pendingCount > 0 && (
              <button
                onClick={() => onTabChange('dashboard')}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition-colors cursor-pointer"
              >
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                {pendingCount} pending review
              </button>
            )}
            <button
              onClick={onOpenAddContribution}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#0F5132] text-white hover:bg-[#0B3D26] transition-colors shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Contribution</span>
            </button>
            <button
              onClick={onOpenAddExpense}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#C2410C] text-white hover:bg-[#9A3412] transition-colors shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Expense</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Sticky Bottom Navigation */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-[#E7E5E0] px-1 pt-1.5 pb-safe grid grid-cols-5">
        {MOBILE_BOTTOM_TABS.map((tabId) => {
          const item = NAV_ITEMS.find((n) => n.id === tabId)!;
          const Icon = item.icon;
          const isActive = activeTab === tabId;
          return (
            <button
              key={tabId}
              onClick={() => handleNavClick(tabId)}
              className={`relative flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-semibold transition-colors ${
                isActive ? 'text-[#0F5132]' : 'text-[#78716C]'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="truncate">{item.shortLabel}</span>
              {tabId === 'dashboard' && pendingCount > 0 && (
                <span className="absolute top-0.5 right-3 w-2 h-2 rounded-full bg-amber-500" />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
