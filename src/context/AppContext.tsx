import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  TOOL_CATEGORIES,
  TOOLS_REGISTRY,
  type ToolCategory,
  type ToolDefinition,
} from '../lib/toolRegistry';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  emailVerified: boolean;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  timeLabel: string;
  read: boolean;
  targetRoute?: { view: 'tool'; slug: string } | { view: 'admin' } | { view: 'category'; slug: 'ai' | 'mobile' | 'developer' };
}

export interface PublicSettings {
  siteName: string;
  tagline: string;
  seoDescription: string;
  maintenanceMode: boolean;
  freeDailyAiLimit: number;
  maxUploadSizeMb: number;
  adsEnabled: boolean;
  geminiConfigured: boolean;
  s3Configured: boolean;
  adminClaimed: boolean;
  envAdminConfigured: boolean;
}

interface AppContextValue {
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  setTheme: (next: 'dark' | 'light') => void;
  token: string | null;
  user: UserProfile | null;
  favorites: string[];
  recentTools: string[];
  recordRecentTool: (slug: string) => void;
  clearRecentTools: () => void;
  notifications: NotificationItem[];
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  categories: (ToolCategory & { toolCount?: number })[];
  tools: ToolDefinition[];
  catalogLoading: boolean;
  publicSettings: PublicSettings;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register' | 'forgot' | 'setup-admin';
  openAuthModal: (mode?: 'login' | 'register' | 'forgot' | 'setup-admin') => void;
  closeAuthModal: () => void;
  setSession: (token: string, user: UserProfile) => void;
  logout: () => Promise<void>;
  toggleFavorite: (slug: string) => Promise<void>;
  refreshCatalog: () => Promise<void>;
  refreshPublicSettings: () => Promise<void>;
  notify: (message: string, type?: ToastItem['type']) => void;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
}

const AppContext = createContext<AppContextValue | null>(null);

const DEFAULT_SETTINGS: PublicSettings = {
  siteName: 'Mr.X Tools',
  tagline: 'All Your Digital Tools in One Place.',
  seoDescription: '',
  maintenanceMode: false,
  freeDailyAiLimit: 25,
  maxUploadSizeMb: 50,
  adsEnabled: false,
  geminiConfigured: false,
  s3Configured: false,
  adminClaimed: false,
  envAdminConfigured: false,
};

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-redesign',
    title: 'New streamlined workspace',
    body: 'Browse all 62 tools from the left sidebar, instant search bar, or quick links on the right.',
    timeLabel: 'Just now',
    read: false,
  },
  {
    id: 'notif-crypto',
    title: 'AES-256-GCM encryption upgraded',
    body: 'API provider credentials now use Web Crypto API with unique 12-byte IVs and strict 256-bit key validation.',
    timeLabel: 'Today',
    read: false,
    targetRoute: { view: 'admin' },
  },
  {
    id: 'notif-firmware',
    title: 'Firmware Database refreshed',
    body: 'Latest Android 15 reference build numbers and checksums are available for Pixel, Samsung, OnePlus, and Xiaomi.',
    timeLabel: 'Recent',
    read: true,
    targetRoute: { view: 'tool', slug: 'firmware-database' },
  },
  {
    id: 'notif-ai',
    title: 'AI Studio ready',
    body: 'Draft articles, captions, hashtags, emails, and translations with server-side Gemini processing.',
    timeLabel: 'Recent',
    read: true,
    targetRoute: { view: 'category', slug: 'ai' },
  },
];

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<'dark' | 'light'>(() => {
    try {
      const saved = window.localStorage.getItem('mrx_theme_v2');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });

  // Auth token stays strictly in React memory (never persisted in localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem('mrx_guest_favorites');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [recentTools, setRecentTools] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem('mrx_recent_tools');
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [categories, setCategories] = useState<(ToolCategory & { toolCount?: number })[]>(
    TOOL_CATEGORIES.map((c) => ({
      ...c,
      toolCount: TOOLS_REGISTRY.filter((t) => t.categorySlug === c.slug).length,
    }))
  );
  const [tools, setTools] = useState<ToolDefinition[]>(TOOLS_REGISTRY);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [publicSettings, setPublicSettings] = useState<PublicSettings>(DEFAULT_SETTINGS);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<
    'login' | 'register' | 'forgot' | 'setup-admin'
  >('login');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('mrx_theme_v2', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const setTheme = useCallback((next: 'dark' | 'light') => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const recordRecentTool = useCallback((slug: string) => {
    setRecentTools((prev) => {
      const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 8);
      try {
        window.localStorage.setItem('mrx_recent_tools', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const clearRecentTools = useCallback(() => {
    setRecentTools([]);
    try {
      window.localStorage.removeItem('mrx_recent_tools');
    } catch {
      // ignore
    }
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const notify = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const apiFetch = useCallback(
    async <T = unknown,>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const resp = await fetch(url, { ...options, headers });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const message =
          typeof (data as { error?: string }).error === 'string'
            ? (data as { error: string }).error
            : `Request failed (HTTP ${resp.status})`;
        throw new Error(message);
      }
      return data as T;
    },
    [token]
  );

  const refreshCatalog = useCallback(async () => {
    try {
      const [catRes, toolRes] = await Promise.all([
        fetch('/api/categories').then((r) => r.json()),
        fetch('/api/tools').then((r) => r.json()),
      ]);
      if (Array.isArray(catRes?.categories)) setCategories(catRes.categories);
      if (Array.isArray(toolRes?.tools)) setTools(toolRes.tools);
    } catch {
      // Fallback to local registry
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const refreshPublicSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/public/settings');
      if (res.ok) {
        const data = (await res.json()) as PublicSettings;
        setPublicSettings(data);
      }
    } catch {
      // keep defaults
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
    void refreshPublicSettings();
  }, [refreshCatalog, refreshPublicSettings]);

  const setSession = useCallback(
    (newToken: string, newUser: UserProfile) => {
      setToken(newToken);
      setUser(newUser);
      setAuthModalOpen(false);
      fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${newToken}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (Array.isArray(data?.favorites)) setFavorites(data.favorites);
        })
        .catch(() => {});
      void refreshPublicSettings();
    },
    [refreshPublicSettings]
  );

  const logout = useCallback(async () => {
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken(null);
    setUser(null);
    notify('Signed out.', 'info');
  }, [token, notify]);

  const toggleFavorite = useCallback(
    async (slug: string) => {
      if (token && user) {
        try {
          const data = await apiFetch<{ favorites: string[] }>(
            `/api/user/favorites/${encodeURIComponent(slug)}`,
            { method: 'POST' }
          );
          setFavorites(data.favorites);
          notify(
            data.favorites.includes(slug) ? 'Added to favorites.' : 'Removed from favorites.',
            'success'
          );
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Could not update favorites.', 'error');
        }
        return;
      }
      setFavorites((prev) => {
        const next = prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug];
        try {
          window.localStorage.setItem('mrx_guest_favorites', JSON.stringify(next));
        } catch {
          // ignore
        }
        notify(next.includes(slug) ? 'Saved to favorites.' : 'Removed from favorites.', 'success');
        return next;
      });
    },
    [token, user, apiFetch, notify]
  );

  const openAuthModal = useCallback(
    (mode: 'login' | 'register' | 'forgot' | 'setup-admin' = 'login') => {
      setAuthModalMode(mode);
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        setTheme,
        token,
        user,
        favorites,
        recentTools,
        recordRecentTool,
        clearRecentTools,
        notifications,
        markAllNotificationsRead,
        markNotificationRead,
        categories,
        tools,
        catalogLoading,
        publicSettings,
        authModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        setSession,
        logout,
        toggleFavorite,
        refreshCatalog,
        refreshPublicSettings,
        notify,
        apiFetch,
      }}
    >
      {children}
      {/* Toast Notifications */}
      <div
        className="fixed top-[68px] right-4 lg:right-6 z-50 flex flex-col gap-2 max-w-sm pointer-events-none"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-2.5 rounded-xl border text-sm font-medium fb-card transition-all ${
              t.type === 'error'
                ? 'bg-red-50 dark:bg-red-950/90 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100'
                : t.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                  : 'bg-white dark:bg-[#242526] border-[#dadde1] dark:border-[#3a3b3c] text-[#1c1e21] dark:text-[#e4e6eb]'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
