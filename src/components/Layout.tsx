import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  ChevronDown,
  Clock,
  Code2,
  Database,
  FileText,
  Film,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Shield,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ToolIcon } from './ui/Icon';
import type { CategorySlug } from '../lib/toolRegistry';

export type ActiveRoute =
  | { view: 'home' }
  | { view: 'all-tools' }
  | { view: 'category'; slug: CategorySlug }
  | { view: 'tool'; slug: string }
  | { view: 'user'; tab?: 'favorites' | 'recent' | 'settings' }
  | { view: 'admin' };

interface LayoutProps {
  route: ActiveRoute;
  onNavigate: (next: ActiveRoute) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  children: React.ReactNode;
}

const POPULAR_SLUGS = [
  'ai-text-generator',
  'image-compressor',
  'pdf-merger',
  'json-formatter',
  'password-generator',
  'imei-checker',
];

const QUICK_LINK_ITEMS: { label: string; route: ActiveRoute }[] = [
  { label: 'IMEI Checker', route: { view: 'tool', slug: 'imei-checker' } },
  { label: 'PDF Merger', route: { view: 'tool', slug: 'pdf-merger' } },
  { label: 'Image Compressor', route: { view: 'tool', slug: 'image-compressor' } },
  { label: 'Password Generator', route: { view: 'tool', slug: 'password-generator' } },
  { label: 'JSON Formatter', route: { view: 'tool', slug: 'json-formatter' } },
  { label: 'Social Media Lookup', route: { view: 'category', slug: 'social' } },
];

export function Layout({
  route,
  onNavigate,
  searchQuery,
  onSearchChange,
  children,
}: LayoutProps) {
  const {
    theme,
    toggleTheme,
    user,
    categories,
    tools,
    favorites,
    recentTools,
    recordRecentTool,
    notifications,
    markAllNotificationsRead,
    markNotificationRead,
    openAuthModal,
    logout,
    publicSettings,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const popularToolsList = useMemo(
    () =>
      POPULAR_SLUGS.map((slug) => tools.find((t) => t.slug === slug)).filter(
        (t): t is NonNullable<typeof t> => Boolean(t && t.status !== 'disabled')
      ),
    [tools]
  );

  const recentToolsList = useMemo(
    () =>
      recentTools
        .map((slug) => tools.find((t) => t.slug === slug))
        .filter((t): t is NonNullable<typeof t> => Boolean(t))
        .slice(0, 5),
    [recentTools, tools]
  );

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileMenuOpen(false);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  const navigate = (next: ActiveRoute) => {
    if (next.view === 'tool') {
      recordRecentTool(next.slug);
    }
    onNavigate(next);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isAdminView = route.view === 'admin';
  const isToolWorkspace = route.view === 'tool';

  const leftNavItems: {
    id: string;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    count?: number;
    action: () => void;
    accent?: string;
  }[] = [
    {
      id: 'home',
      label: 'Home',
      icon: <Home className="w-5 h-5" />,
      active: route.view === 'home',
      action: () => navigate({ view: 'home' }),
      accent: 'text-[#1877F2] dark:text-[#4599FF]',
    },
    {
      id: 'all-tools',
      label: 'All Tools',
      icon: <LayoutGrid className="w-5 h-5" />,
      active: route.view === 'all-tools',
      count: tools.filter((t) => t.status === 'active').length,
      action: () => navigate({ view: 'all-tools' }),
      accent: 'text-[#1877F2] dark:text-[#4599FF]',
    },
    {
      id: 'ai',
      label: 'AI Tools',
      icon: <Sparkles className="w-5 h-5" />,
      active: route.view === 'category' && route.slug === 'ai',
      action: () => navigate({ view: 'category', slug: 'ai' }),
      accent: 'text-violet-600 dark:text-violet-400',
    },
    {
      id: 'image',
      label: 'Image Tools',
      icon: <ImageIcon className="w-5 h-5" />,
      active: route.view === 'category' && route.slug === 'image',
      action: () => navigate({ view: 'category', slug: 'image' }),
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      id: 'pdf',
      label: 'PDF Tools',
      icon: <FileText className="w-5 h-5" />,
      active: route.view === 'category' && route.slug === 'pdf',
      action: () => navigate({ view: 'category', slug: 'pdf' }),
      accent: 'text-rose-600 dark:text-rose-400',
    },
    {
      id: 'media',
      label: 'Video Tools',
      icon: <Film className="w-5 h-5" />,
      active: route.view === 'category' && route.slug === 'media',
      action: () => navigate({ view: 'category', slug: 'media' }),
      accent: 'text-amber-600 dark:text-amber-400',
    },
    {
      id: 'mobile',
      label: 'Mobile Technology',
      icon: <Smartphone className="w-5 h-5" />,
      active: route.view === 'category' && route.slug === 'mobile',
      action: () => navigate({ view: 'category', slug: 'mobile' }),
      accent: 'text-sky-600 dark:text-sky-400',
    },
    {
      id: 'developer',
      label: 'Developer Tools',
      icon: <Code2 className="w-5 h-5" />,
      active: route.view === 'category' && route.slug === 'developer',
      action: () => navigate({ view: 'category', slug: 'developer' }),
      accent: 'text-indigo-600 dark:text-indigo-400',
    },
    {
      id: 'firmware',
      label: 'Firmware Database',
      icon: <Database className="w-5 h-5" />,
      active: route.view === 'tool' && route.slug === 'firmware-database',
      action: () => navigate({ view: 'tool', slug: 'firmware-database' }),
      accent: 'text-cyan-600 dark:text-cyan-400',
    },
    {
      id: 'favorites',
      label: 'My Favorites',
      icon: <Star className="w-5 h-5" />,
      active: route.view === 'user' && (route.tab === 'favorites' || !route.tab),
      count: favorites.length || undefined,
      action: () => navigate({ view: 'user', tab: 'favorites' }),
      accent: 'text-amber-500 dark:text-amber-400',
    },
    {
      id: 'recent',
      label: 'Recent Activities',
      icon: <Clock className="w-5 h-5" />,
      active: route.view === 'user' && route.tab === 'recent',
      count: recentTools.length || undefined,
      action: () => navigate({ view: 'user', tab: 'recent' }),
      accent: 'text-slate-600 dark:text-slate-300',
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings className="w-5 h-5" />,
      active: route.view === 'user' && route.tab === 'settings',
      action: () => navigate({ view: 'user', tab: 'settings' }),
      accent: 'text-slate-600 dark:text-slate-300',
    },
  ];

  const renderLeftSidebarContent = (isDrawer = false) => (
    <div className="flex flex-col h-full">
      {isDrawer && (
        <div className="h-14 px-4 flex items-center justify-between border-b border-[#dadde1] dark:border-[#3a3b3c] shrink-0">
          <button
            type="button"
            onClick={() => navigate({ view: 'home' })}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <span className="w-9 h-9 rounded-full bg-[#1877F2] text-white font-display font-bold text-base flex items-center justify-center shrink-0">
              X
            </span>
            <span className="font-display font-bold text-base text-[#1c1e21] dark:text-[#e4e6eb]">
              Mr.X Tools
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="w-9 h-9 rounded-full flex items-center justify-center bg-[#e4e6eb] dark:bg-[#3a3b3c] text-[#1c1e21] dark:text-[#e4e6eb] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-2.5 py-2 space-y-0.5">
        {leftNavItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.action}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-[13.5px] font-medium transition-colors cursor-pointer ${
              item.active
                ? 'bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff]'
                : 'text-[#1c1e21] dark:text-[#e4e6eb] hover:bg-[#e4e6eb]/80 dark:hover:bg-[#3a3b3c]/70'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 [&>svg]:w-4 [&>svg]:h-4 ${
                  item.active
                    ? 'bg-[#1877F2] text-white'
                    : `bg-[#e4e6eb]/70 dark:bg-[#3a3b3c]/90 ${item.accent ?? ''}`
                }`}
              >
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </span>
            {typeof item.count === 'number' && (
              <span className="text-xs font-medium tabular-nums text-[#65676b] dark:text-[#b0b3b8] shrink-0 pr-1">
                {item.count}
              </span>
            )}
          </button>
        ))}

        {/* Divider + Additional Categories */}
        <div className="my-2 border-t border-[#dadde1] dark:border-[#3a3b3c]" />
        <p className="px-3 pb-0.5 text-[11px] font-semibold text-[#65676b] dark:text-[#b0b3b8]">
          More Shortcuts
        </p>
        {categories
          .filter((c) => c.slug === 'daily' || c.slug === 'social')
          .map((cat) => {
            const active = route.view === 'category' && route.slug === cat.slug;
            return (
              <button
                key={cat.slug}
                type="button"
                onClick={() => navigate({ view: 'category', slug: cat.slug })}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[14px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff]'
                    : 'text-[#1c1e21] dark:text-[#e4e6eb] hover:bg-[#e4e6eb]/80 dark:hover:bg-[#3a3b3c]/70'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-full bg-[#e4e6eb]/70 dark:bg-[#3a3b3c]/90 text-[#1877F2] dark:text-[#58a6ff] flex items-center justify-center shrink-0">
                    <ToolIcon name={cat.icon} className="w-4 h-4" />
                  </span>
                  <span className="truncate">{cat.shortName}</span>
                </span>
                <span className="text-xs tabular-nums text-[#65676b] dark:text-[#b0b3b8] pr-1">
                  {cat.toolCount ?? 0}
                </span>
              </button>
            );
          })}

        <button
          type="button"
          onClick={() => navigate({ view: 'admin' })}
          className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[14px] font-medium transition-colors cursor-pointer ${
            isAdminView
              ? 'bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff]'
              : 'text-[#1c1e21] dark:text-[#e4e6eb] hover:bg-[#e4e6eb]/80 dark:hover:bg-[#3a3b3c]/70'
          }`}
        >
          <span className="w-8 h-8 rounded-full bg-[#e4e6eb]/70 dark:bg-[#3a3b3c]/90 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </span>
          <span className="truncate">Admin Dashboard</span>
        </button>
      </nav>

      {/* Quiet Footer */}
      <div className="px-4 py-3 text-[11px] leading-relaxed text-[#65676b] dark:text-[#b0b3b8] shrink-0">
        <p className="font-medium text-[#1c1e21] dark:text-[#e4e6eb]">Mr.X Tools</p>
        <p>All Your Digital Tools in One Place.</p>
      </div>
    </div>
  );

  const handleGlobalSearch = (val: string) => {
    onSearchChange(val);
    if (val.trim().length > 0 && route.view !== 'home' && route.view !== 'all-tools') {
      onNavigate({ view: 'all-tools' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f0f2f5] dark:bg-[#18191a] text-[#1c1e21] dark:text-[#e4e6eb] transition-colors">
      {/* Top Navigation Bar (Facebook-inspired 3-zone bar, h-14 = 56px) */}
      <header className="sticky top-0 z-40 h-14 px-3 lg:px-4 bg-white dark:bg-[#242526] border-b border-[#dadde1] dark:border-[#3a3b3c] fb-card">
        <div className="h-full flex items-center justify-between gap-2 lg:gap-4">
          {/* Left Zone: Logo + Global Search */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 lg:flex-none lg:w-[340px]">
            {!isAdminView && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden w-9 h-9 rounded-full flex items-center justify-center bg-[#f0f2f5] dark:bg-[#3a3b3c] text-[#1c1e21] dark:text-[#e4e6eb] shrink-0 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate({ view: 'home' })}
              className="flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#1877F2] text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                X
              </span>
              <span className="font-display font-bold text-[17px] tracking-tight text-[#1c1e21] dark:text-white whitespace-nowrap hidden sm:inline">
                Mr.X Tools
              </span>
            </button>

            <div className="hidden md:flex items-center relative flex-1 max-w-[200px]">
              <Search
                className="w-4 h-4 text-[#65676b] dark:text-[#b0b3b8] absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => handleGlobalSearch(e.target.value)}
                placeholder="Search tools..."
                aria-label="Global search for all tools"
                className="w-full h-9 pl-9 pr-3 rounded-full bg-[#f0f2f5] dark:bg-[#3a3b3c] text-sm text-[#1c1e21] dark:text-[#e4e6eb] placeholder:text-[#65676b] dark:placeholder:text-[#b0b3b8] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/40"
              />
            </div>
          </div>

          {/* Center Zone: Familiar Desktop Navigation Tabs */}
          <nav
            aria-label="Quick view switcher"
            className="hidden lg:flex items-center justify-center gap-1 h-full flex-1 max-w-xl"
          >
            {[
              {
                id: 'tab-home',
                label: 'Home',
                icon: <Home className="w-5 h-5" />,
                active: route.view === 'home',
                onClick: () => navigate({ view: 'home' }),
              },
              {
                id: 'tab-all',
                label: 'All Tools',
                icon: <LayoutGrid className="w-5 h-5" />,
                active: route.view === 'all-tools' || route.view === 'category' || route.view === 'tool',
                onClick: () => navigate({ view: 'all-tools' }),
              },
              {
                id: 'tab-ai',
                label: 'AI Tools',
                icon: <Sparkles className="w-5 h-5" />,
                active: route.view === 'category' && route.slug === 'ai',
                onClick: () => navigate({ view: 'category', slug: 'ai' }),
              },
              {
                id: 'tab-fav',
                label: 'Favorites',
                icon: <Star className="w-5 h-5" />,
                active: route.view === 'user' && (route.tab === 'favorites' || !route.tab),
                onClick: () => navigate({ view: 'user', tab: 'favorites' }),
              },
              {
                id: 'tab-admin',
                label: 'Admin',
                icon: <Shield className="w-5 h-5" />,
                active: isAdminView,
                onClick: () => navigate({ view: 'admin' }),
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                title={tab.label}
                aria-label={tab.label}
                onClick={tab.onClick}
                className={`relative flex-1 h-full max-w-[112px] flex items-center justify-center rounded-lg my-1 transition-colors cursor-pointer ${
                  tab.active
                    ? 'text-[#1877F2] dark:text-[#4599FF]'
                    : 'text-[#65676b] dark:text-[#b0b3b8] hover:bg-[#f0f2f5] dark:hover:bg-[#3a3b3c]'
                }`}
              >
                {tab.icon}
                {tab.active && (
                  <span
                    className="absolute bottom-0 inset-x-1 h-[3px] rounded-t-full bg-[#1877F2] dark:bg-[#4599FF]"
                    aria-hidden="true"
                  />
                )}
              </button>
            ))}
          </nav>

          {/* Right Zone: Search Trigger (mobile), Notifications, Theme, Profile Dropdown */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 lg:w-72">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label="Toggle search bar"
              className="md:hidden w-9 h-9 rounded-full flex items-center justify-center bg-[#f0f2f5] dark:bg-[#3a3b3c] text-[#1c1e21] dark:text-[#e4e6eb] cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="w-9 h-9 rounded-full flex items-center justify-center bg-[#e4e6eb] dark:bg-[#3a3b3c] hover:bg-[#d8dadf] dark:hover:bg-[#4e4f50] text-[#1c1e21] dark:text-[#e4e6eb] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                className="relative w-9 h-9 rounded-full flex items-center justify-center bg-[#e4e6eb] dark:bg-[#3a3b3c] hover:bg-[#d8dadf] dark:hover:bg-[#4e4f50] text-[#1c1e21] dark:text-[#e4e6eb] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#e41e3f] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] shadow-xl p-3 space-y-2 z-50">
                  <div className="flex items-center justify-between px-1 pb-1 border-b border-[#dadde1] dark:border-[#3a3b3c]">
                    <p className="text-base font-bold text-[#1c1e21] dark:text-[#e4e6eb]">
                      Notifications
                    </p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-xs font-medium text-[#1877F2] dark:text-[#58a6ff] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-1">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          if (n.targetRoute) {
                            navigate(n.targetRoute);
                          } else {
                            setNotifOpen(false);
                          }
                        }}
                        className={`w-full text-left p-2.5 rounded-xl transition-colors cursor-pointer ${
                          n.read
                            ? 'hover:bg-[#f0f2f5] dark:hover:bg-[#3a3b3c]'
                            : 'bg-[#e7f3ff]/70 dark:bg-[#263951]/60 hover:bg-[#e7f3ff] dark:hover:bg-[#263951]'
                        }`}
                      >
                        <p className="text-sm font-semibold text-[#1c1e21] dark:text-[#e4e6eb]">
                          {n.title}
                        </p>
                        <p className="text-xs text-[#65676b] dark:text-[#b0b3b8] mt-0.5 leading-relaxed">
                          {n.body}
                        </p>
                        <p className="text-[11px] text-[#1877F2] dark:text-[#58a6ff] mt-1 font-medium">
                          {n.timeLabel}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                aria-label="Account menu"
                aria-expanded={profileOpen}
                className="flex items-center gap-1 h-9 pl-0.5 pr-1.5 rounded-full bg-[#e4e6eb] dark:bg-[#3a3b3c] hover:bg-[#d8dadf] dark:hover:bg-[#4e4f50] transition-colors cursor-pointer"
              >
                <span className="w-8 h-8 rounded-full bg-[#1877F2] text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {user ? user.name.slice(0, 2).toUpperCase() : <User className="w-4 h-4" />}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#1c1e21] dark:text-[#e4e6eb]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] shadow-xl p-2 space-y-1 z-50">
                  {user ? (
                    <div className="px-3 py-2.5 border-b border-[#dadde1] dark:border-[#3a3b3c] mb-1">
                      <p className="text-sm font-bold text-[#1c1e21] dark:text-[#e4e6eb] truncate">
                        {user.name}
                      </p>
                      <p className="text-xs text-[#65676b] dark:text-[#b0b3b8] truncate">
                        {user.email} · <span className="capitalize">{user.role}</span>
                      </p>
                    </div>
                  ) : (
                    <div className="p-2 border-b border-[#dadde1] dark:border-[#3a3b3c] mb-1">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          openAuthModal('login');
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] text-white text-sm font-semibold cursor-pointer"
                      >
                        Sign In / Register
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => navigate({ view: 'user', tab: 'favorites' })}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium hover:bg-[#f0f2f5] dark:hover:bg-[#3a3b3c] cursor-pointer"
                  >
                    <Star className="w-4 h-4 text-amber-500" />
                    <span>My Favorites</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ view: 'user', tab: 'recent' })}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium hover:bg-[#f0f2f5] dark:hover:bg-[#3a3b3c] cursor-pointer"
                  >
                    <Clock className="w-4 h-4 text-[#1877F2]" />
                    <span>Recent Activities</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ view: 'user', tab: 'settings' })}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium hover:bg-[#f0f2f5] dark:hover:bg-[#3a3b3c] cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#65676b] dark:text-[#b0b3b8]" />
                    <span>Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ view: 'admin' })}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium hover:bg-[#f0f2f5] dark:hover:bg-[#3a3b3c] cursor-pointer"
                  >
                    <Shield className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                    <span>Admin Dashboard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleTheme();
                      setProfileOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium hover:bg-[#f0f2f5] dark:hover:bg-[#3a3b3c] cursor-pointer"
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-4 h-4 text-amber-500" />
                    ) : (
                      <Moon className="w-4 h-4 text-slate-600" />
                    )}
                    <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
                  </button>

                  {user && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        void logout();
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile inline search overlay (expands only on tap) */}
      {mobileSearchOpen && (
        <div className="md:hidden px-3 py-2 bg-white dark:bg-[#242526] border-b border-[#dadde1] dark:border-[#3a3b3c]">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#65676b] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => handleGlobalSearch(e.target.value)}
                placeholder="Search all 62 tools..."
                aria-label="Search tools on mobile"
                className="w-full h-10 pl-9 pr-3 rounded-full bg-[#f0f2f5] dark:bg-[#3a3b3c] text-sm text-[#1c1e21] dark:text-[#e4e6eb] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/40"
              />
            </div>
            <button
              type="button"
              onClick={() => setMobileSearchOpen(false)}
              className="px-3 h-10 text-sm font-medium text-[#1877F2] dark:text-[#58a6ff] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {publicSettings.maintenanceMode && user?.role !== 'admin' && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800/60 px-4 py-2 text-sm text-amber-900 dark:text-amber-200 text-center">
          Maintenance mode is currently active. Some server-backed tools may be paused briefly.
        </div>
      )}

      {/* Mobile Collapsible Sidebar Drawer */}
      {mobileMenuOpen && !isAdminView && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/50"
          />
          <aside className="relative z-10 w-72 max-w-[84vw] h-full bg-white dark:bg-[#242526] border-r border-[#dadde1] dark:border-[#3a3b3c] shadow-2xl">
            {renderLeftSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Body Layout: Admin gets its own dedicated full-width workspace */}
      {isAdminView ? (
        <main className="flex-1 w-full pb-20 lg:pb-8">{children}</main>
      ) : (
        <div className="flex-1 flex w-full max-w-[1440px] mx-auto">
          {/* Desktop Left Sidebar */}
          <aside className="hidden lg:flex lg:flex-col lg:w-64 xl:w-[272px] shrink-0 sticky top-14 h-[calc(100vh-3.5rem)]">
            {renderLeftSidebarContent(false)}
          </aside>

          {/* Center Main Content */}
          <main
            className={`flex-1 min-w-0 px-3 sm:px-5 lg:px-6 py-4 lg:py-5 pb-24 lg:pb-12 ${
              isToolWorkspace ? 'max-w-[980px] mx-auto' : 'max-w-[820px] mx-auto'
            }`}
          >
            {children}
          </main>

          {/* Desktop Right Sidebar */}
          <aside className="hidden xl:flex xl:flex-col xl:w-[272px] shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto px-3 py-4 space-y-5">
            {/* Popular Tools */}
            <section className="space-y-2">
              <h2 className="px-2 text-xs font-semibold text-[#65676b] dark:text-[#b0b3b8]">
                Popular Tools
              </h2>
              <div className="space-y-0.5">
                {popularToolsList.slice(0, 4).map((tool) => (
                  <button
                    key={tool.slug}
                    type="button"
                    onClick={() => navigate({ view: 'tool', slug: tool.slug })}
                    className="w-full flex items-center gap-2.5 px-2 py-2 rounded-xl text-left hover:bg-[#e4e6eb]/80 dark:hover:bg-[#3a3b3c]/70 transition-colors cursor-pointer"
                  >
                    <span className="w-8 h-8 rounded-full bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] text-[#1877F2] dark:text-[#58a6ff] flex items-center justify-center shrink-0">
                      <ToolIcon name={tool.icon} className="w-4 h-4" />
                    </span>
                    <span className="text-sm font-medium text-[#1c1e21] dark:text-[#e4e6eb] truncate">
                      {tool.name}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <div className="border-t border-[#dadde1] dark:border-[#3a3b3c]" />

            {/* Recent Tools */}
            <section className="space-y-2">
              <div className="px-2 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#65676b] dark:text-[#b0b3b8]">
                  Recent Tools
                </h2>
                {recentToolsList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => navigate({ view: 'user', tab: 'recent' })}
                    className="text-[11px] font-medium text-[#1877F2] dark:text-[#58a6ff] hover:underline cursor-pointer"
                  >
                    See all
                  </button>
                )}
              </div>
              {recentToolsList.length === 0 ? (
                <p className="px-2 text-xs text-[#65676b] dark:text-[#b0b3b8]">
                  Tools you open will appear here for one-click access.
                </p>
              ) : (
                <div className="space-y-0.5">
                  {recentToolsList.map((tool) => (
                    <button
                      key={tool.slug}
                      type="button"
                      onClick={() => navigate({ view: 'tool', slug: tool.slug })}
                      className="w-full flex items-center gap-2.5 px-2 py-2 rounded-xl text-left hover:bg-[#e4e6eb]/80 dark:hover:bg-[#3a3b3c]/70 transition-colors cursor-pointer"
                    >
                      <span className="w-8 h-8 rounded-full bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] text-[#65676b] dark:text-[#b0b3b8] flex items-center justify-center shrink-0">
                        <ToolIcon name={tool.icon} className="w-4 h-4" />
                      </span>
                      <span className="text-sm font-medium text-[#1c1e21] dark:text-[#e4e6eb] truncate">
                        {tool.name}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <div className="border-t border-[#dadde1] dark:border-[#3a3b3c]" />

            {/* Announcements */}
            <section className="rounded-xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-3.5 space-y-2 fb-card">
              <h2 className="text-xs font-semibold text-[#1c1e21] dark:text-[#e4e6eb]">
                Announcements
              </h2>
              <p className="text-xs text-[#65676b] dark:text-[#b0b3b8] leading-relaxed">
                Image, PDF, audio, and developer utilities run locally inside your browser so your files stay on your device.
              </p>
              <button
                type="button"
                onClick={() => navigate({ view: 'tool', slug: 'firmware-database' })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1877F2] dark:text-[#58a6ff] hover:underline cursor-pointer"
              >
                <span>Open Firmware Database</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </section>

            {/* Quick Links */}
            <section className="space-y-1.5 px-2">
              <h2 className="text-xs font-semibold text-[#65676b] dark:text-[#b0b3b8]">
                Quick Links
              </h2>
              <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs">
                {QUICK_LINK_ITEMS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => navigate(item.route)}
                    className="text-[#1877F2] dark:text-[#58a6ff] hover:underline cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Platform Updates */}
            <section className="space-y-2 px-2 pb-4">
              <h2 className="text-xs font-semibold text-[#65676b] dark:text-[#b0b3b8]">
                Platform Updates
              </h2>
              <ul className="space-y-2 text-xs text-[#65676b] dark:text-[#b0b3b8]">
                <li>Web Crypto AES-256-GCM encryption enabled for provider API keys.</li>
                <li>S3-compatible pre-signed upload routes support custom Neon endpoints.</li>
                <li>Mobile navigation and search bar redesigned for faster one-hand use.</li>
              </ul>
            </section>
          </aside>
        </div>
      )}

      {/* Mobile Bottom Navigation (h-14 = 56px; top+bottom = 112px / 844px = 13.2% <= 15% cap) */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white dark:bg-[#242526] border-t border-[#dadde1] dark:border-[#3a3b3c] grid grid-cols-5"
      >
        {[
          {
            label: 'Home',
            icon: <Home className="w-5 h-5" />,
            active: route.view === 'home',
            onClick: () => navigate({ view: 'home' }),
          },
          {
            label: 'Tools',
            icon: <LayoutGrid className="w-5 h-5" />,
            active: route.view === 'all-tools' || route.view === 'category' || route.view === 'tool',
            onClick: () => navigate({ view: 'all-tools' }),
          },
          {
            label: 'AI',
            icon: <Sparkles className="w-5 h-5" />,
            active: route.view === 'category' && route.slug === 'ai',
            onClick: () => navigate({ view: 'category', slug: 'ai' }),
          },
          {
            label: 'Saved',
            icon: <Star className="w-5 h-5" />,
            active: route.view === 'user',
            onClick: () => navigate({ view: 'user', tab: 'favorites' }),
          },
          {
            label: 'Admin',
            icon: <Shield className="w-5 h-5" />,
            active: isAdminView,
            onClick: () => navigate({ view: 'admin' }),
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              item.active
                ? 'text-[#1877F2] dark:text-[#4599FF]'
                : 'text-[#65676b] dark:text-[#b0b3b8]'
            }`}
          >
            {item.active && (
              <span className="absolute top-0 inset-x-3 h-[2px] bg-[#1877F2] dark:bg-[#4599FF]" />
            )}
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
