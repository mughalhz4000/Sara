import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  MessageSquare,
  Headphones,
  CheckSquare,
  Compass,
  Wallet,
  ShieldCheck,
  Menu,
  X,
  Globe,
  Sun,
  Moon,
  LogOut,
  Plus,
} from 'lucide-react';
import { ASSET_PATHS, type LanguageCode, type NavSection, type ThemeMode } from '../types';
import { DICTIONARY, LANGUAGES } from '../lib/i18n';

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  language: LanguageCode;
  onLanguageChange: (lang: LanguageCode) => void;
  theme: ThemeMode;
  onThemeToggle: () => void;
  userName: string;
  userPhotoUrl: string | null;
  saraAvatarUrl: string;
  onSignOut: () => void;
  openTicketCount: number;
  activeRecCount: number;
  pendingPaymentCount?: number;
  isAdmin?: boolean;
  brandName?: string;
  announcementBanner?: string;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  children: ReactNode;
}

export function AppShell({
  activeSection,
  onSelectSection,
  language,
  onLanguageChange,
  theme,
  onThemeToggle,
  userName,
  userPhotoUrl,
  saraAvatarUrl,
  onSignOut,
  openTicketCount,
  activeRecCount,
  pendingPaymentCount = 0,
  isAdmin = false,
  brandName,
  announcementBanner,
  primaryActionLabel,
  onPrimaryAction,
  children,
}: AppShellProps) {
  const t = DICTIONARY[language];
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard; count?: number }> = [
    { id: 'overview', label: t.navOverview, icon: LayoutDashboard },
    { id: 'chat', label: t.navChat, icon: MessageSquare },
    { id: 'support', label: t.navSupport, icon: Headphones, count: openTicketCount },
    { id: 'tasks', label: t.navTasks, icon: CheckSquare },
    { id: 'insights', label: t.navInsights, icon: Compass, count: activeRecCount },
    { id: 'billing', label: t.navBilling, icon: Wallet, count: !isAdmin ? 0 : undefined },
    ...(isAdmin
      ? [{ id: 'admin' as NavSection, label: t.navAdmin, icon: ShieldCheck, count: pendingPaymentCount }]
      : []),
  ];

  const resolvedBrand = (brandName || '').trim() || t.brand;
  const activeTitle = navItems.find((n) => n.id === activeSection)?.label || t.navOverview;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#111827] border-e border-[#E2E6EC] dark:border-[#1F2937]">
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#E2E6EC] dark:border-[#1F2937] shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectSection('overview');
            setMobileOpen(false);
          }}
          className="flex items-center gap-3 cursor-pointer"
        >
          <img
            src={saraAvatarUrl}
            alt="Sara"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full object-cover object-top border border-[#E2E6EC] dark:border-[#334155]"
          />
          <span className="font-display text-base font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap truncate max-w-[160px]">
            {resolvedBrand}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto sara-scroll">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 text-[#1E40AF] dark:text-[#93C5FD]'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1F2937] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className="font-mono text-xs tabular-nums text-[#64748B] dark:text-[#94A3B8] shrink-0">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#E2E6EC] dark:border-[#1F2937] space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0 text-[#475569] dark:text-[#94A3B8]">
            <Globe className="w-4 h-4 shrink-0" />
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value as LanguageCode)}
              className="bg-transparent text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none cursor-pointer truncate max-w-[115px]"
            >
              {LANGUAGES.map((lang) => (
                <option
                  key={lang.code}
                  value={lang.code}
                  className="bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F1F5F9]"
                >
                  {lang.nativeLabel}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={onThemeToggle}
            aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
            className="p-2 rounded-lg text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1F2937] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E6EC] dark:border-[#1F2937]">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={userPhotoUrl || ASSET_PATHS.userAvatar}
              alt={userName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover object-top border border-[#E2E6EC] dark:border-[#334155] shrink-0"
            />
            <span className="text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate">
              {userName}
            </span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title={t.signOut}
            aria-label={t.signOut}
            className="p-1.5 rounded-lg text-[#64748B] dark:text-[#94A3B8] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#FEE2E2]/50 dark:hover:bg-[#7F1D1D]/20 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex relative bg-[#F8F9FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Subtle fixed user portrait background */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <img
          src={saraAvatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-[#F8F9FB]/80 dark:bg-[#0B1120]/80" />
      </div>

      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 h-screen sticky top-0 z-20">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <header className="h-16 px-4 sm:px-8 bg-white/90 dark:bg-[#111827]/90 backdrop-blur border-b border-[#E2E6EC] dark:border-[#1F2937] flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 -ms-2 text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] dark:text-[#94A3B8] hidden sm:inline whitespace-nowrap">
                {resolvedBrand}
              </span>
              <span className="text-[#CBD5E1] dark:text-[#334155] hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate whitespace-nowrap">
                {activeTitle}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={onPrimaryAction}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1E40AF] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{primaryActionLabel}</span>
          </button>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1320px] w-full mx-auto space-y-6">
          {announcementBanner && (
            <div className="px-4 py-3 rounded-xl border border-[#BFDBFE] dark:border-[#1E3A8A] bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 text-xs font-medium text-[#1E3A8A] dark:text-[#BFDBFE]">
              {announcementBanner}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
