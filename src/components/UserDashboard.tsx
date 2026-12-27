import React, { useEffect, useState } from 'react';
import {
  Activity,
  Clock,
  FolderOpen,
  KeyRound,
  Moon,
  Settings,
  Star,
  Sun,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ToolCard } from './DashboardHome';
import { formatBytes } from '../lib/toolEngines';

interface MeResponse {
  favorites: string[];
  activities: { id: string; action: string; toolSlug: string | null; createdAt: string }[];
  files: { id: string; originalName: string; fileSize: number; status: string; createdAt: string }[];
  aiUsedToday: number;
  aiDailyLimit: number;
}

type UserTab = 'favorites' | 'recent' | 'settings';

export function UserDashboard({
  initialTab = 'favorites',
  onSelectTool,
}: {
  initialTab?: UserTab;
  onSelectTool: (slug: string) => void;
}) {
  const {
    theme,
    setTheme,
    user,
    token,
    tools,
    favorites,
    recentTools,
    clearRecentTools,
    toggleFavorite,
    openAuthModal,
    apiFetch,
    notify,
  } = useApp();

  const [tab, setTab] = useState<UserTab>(initialTab);
  const [data, setData] = useState<MeResponse | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!token) {
      setData(null);
      return;
    }
    apiFetch<MeResponse>('/api/auth/me')
      .then(setData)
      .catch(() => {});
  }, [token, apiFetch]);

  const savedTools = tools.filter((t) => favorites.includes(t.slug));
  const recentToolObjects = recentTools
    .map((slug) => tools.find((t) => t.slug === slug))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwBusy(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      notify('Password updated successfully.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Password change failed.', 'error');
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-5 space-y-4 fb-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#1c1e21] dark:text-white tracking-tight">
              Your Workspace
            </h1>
            <p className="text-sm text-[#65676b] dark:text-[#b0b3b8] mt-0.5">
              {user
                ? `Signed in as ${user.name} · ${user.email}`
                : 'Guest mode — sign in to sync favorites and activity history across sessions.'}
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-sm font-semibold cursor-pointer"
            >
              Sign In / Register
            </button>
          )}
        </div>

        {/* Clean Tab Bar */}
        <div className="flex flex-wrap gap-1 border-t border-[#dadde1] dark:border-[#3a3b3c] pt-3">
          {[
            { id: 'favorites', label: `My Favorites (${savedTools.length})`, icon: <Star className="w-4 h-4" /> },
            { id: 'recent', label: `Recent Activities (${recentToolObjects.length})`, icon: <Clock className="w-4 h-4" /> },
            { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as UserTab)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff]'
                  : 'text-[#65676b] dark:text-[#b0b3b8] hover:bg-[#f0f2f5] dark:hover:bg-[#3a3b3c]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Favorites Tab */}
      {tab === 'favorites' && (
        <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-5 space-y-4 fb-card">
          <h2 className="text-[17px] font-bold text-[#1c1e21] dark:text-white">
            Saved Favorite Tools
          </h2>
          {savedTools.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-[#1c1e21] dark:text-white">
                No favorite tools yet
              </p>
              <p className="text-xs text-[#65676b] dark:text-[#b0b3b8]">
                Click the star button on any tool card to pin it here for quick access.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {savedTools.map((tool) => (
                <ToolCard
                  key={tool.slug}
                  tool={tool}
                  isFavorite
                  onOpen={() => onSelectTool(tool.slug)}
                  onToggleFavorite={() => void toggleFavorite(tool.slug)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Recent Activities Tab */}
      {tab === 'recent' && (
        <div className="space-y-4">
          <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-5 space-y-4 fb-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold text-[#1c1e21] dark:text-white">
                Recently Opened Tools
              </h2>
              {recentToolObjects.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearRecentTools();
                    notify('Recent tools list cleared.', 'info');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear History</span>
                </button>
              )}
            </div>
            {recentToolObjects.length === 0 ? (
              <p className="text-sm text-[#65676b] dark:text-[#b0b3b8] py-6 text-center">
                Open any tool from Home or the sidebar and it will appear here.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {recentToolObjects.map((tool) => (
                  <ToolCard
                    key={tool.slug}
                    tool={tool}
                    isFavorite={favorites.includes(tool.slug)}
                    onOpen={() => onSelectTool(tool.slug)}
                    onToggleFavorite={() => void toggleFavorite(tool.slug)}
                  />
                ))}
              </div>
            )}
          </section>

          {user && data && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-5 space-y-3 fb-card">
                <h3 className="text-base font-bold text-[#1c1e21] dark:text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#1877F2]" />
                  <span>Account Activity Log</span>
                </h3>
                {data.activities.length === 0 ? (
                  <p className="text-sm text-[#65676b] dark:text-[#b0b3b8]">No recorded events yet.</p>
                ) : (
                  <ul className="divide-y divide-[#dadde1] dark:divide-[#3a3b3c] text-sm">
                    {data.activities.slice(0, 12).map((act) => (
                      <li key={act.id} className="py-2 flex justify-between gap-3">
                        <span className="truncate text-[#1c1e21] dark:text-[#e4e6eb]">
                          {act.action.replace(/_/g, ' ')}
                          {act.toolSlug ? ` · ${act.toolSlug}` : ''}
                        </span>
                        <span className="text-xs font-mono text-[#65676b] dark:text-[#b0b3b8] shrink-0">
                          {new Date(act.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-5 space-y-3 fb-card">
                <h3 className="text-base font-bold text-[#1c1e21] dark:text-white flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-[#1877F2]" />
                  <span>Cloud File History (S3)</span>
                </h3>
                {data.files.length === 0 ? (
                  <p className="text-sm text-[#65676b] dark:text-[#b0b3b8]">
                    No uploaded cloud files. Image, PDF, and audio tools run directly in your browser without uploading.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#dadde1] dark:divide-[#3a3b3c] text-sm">
                    {data.files.map((f) => (
                      <li key={f.id} className="py-2 flex justify-between gap-3">
                        <span className="truncate">{f.originalName}</span>
                        <span className="text-xs font-mono text-[#65676b] shrink-0">
                          {formatBytes(f.fileSize)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {/* Settings Tab */}
      {tab === 'settings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-5 space-y-4 fb-card">
            <h2 className="text-base font-bold text-[#1c1e21] dark:text-white">
              Appearance Preference
            </h2>
            <p className="text-sm text-[#65676b] dark:text-[#b0b3b8]">
              Choose the light daytime workspace or comfortable dark mode for evening work.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer space-y-1.5 ${
                  theme === 'light'
                    ? 'border-[#1877F2] bg-[#e7f3ff] text-[#1877F2]'
                    : 'border-[#dadde1] dark:border-[#3a3b3c] bg-[#f8f9fa] dark:bg-[#3a3b3c]/50 text-[#1c1e21] dark:text-[#e4e6eb]'
                }`}
              >
                <Sun className="w-5 h-5" />
                <p className="text-sm font-semibold">Light Mode</p>
                <p className="text-xs opacity-80">Bright and familiar</p>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer space-y-1.5 ${
                  theme === 'dark'
                    ? 'border-[#1877F2] bg-[#263951] text-[#58a6ff]'
                    : 'border-[#dadde1] dark:border-[#3a3b3c] bg-[#f8f9fa] dark:bg-[#3a3b3c]/50 text-[#1c1e21] dark:text-[#e4e6eb]'
                }`}
              >
                <Moon className="w-5 h-5" />
                <p className="text-sm font-semibold">Dark Mode</p>
                <p className="text-xs opacity-80">Easy on the eyes</p>
              </button>
            </div>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-5 space-y-4 fb-card">
            <h2 className="text-base font-bold text-[#1c1e21] dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#1877F2]" />
              <span>Account & Security</span>
            </h2>

            {user && data ? (
              <>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-[#65676b] dark:text-[#b0b3b8]">Role</dt>
                    <dd className="capitalize font-medium">{user.role}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#65676b] dark:text-[#b0b3b8]">Status</dt>
                    <dd className="capitalize font-medium">{user.status}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#65676b] dark:text-[#b0b3b8]">AI Requests Today</dt>
                    <dd className="font-mono tabular-nums">
                      {data.aiUsedToday} / {data.aiDailyLimit}
                    </dd>
                  </div>
                </dl>

                <form
                  onSubmit={handlePasswordChange}
                  className="pt-4 border-t border-[#dadde1] dark:border-[#3a3b3c] space-y-3"
                >
                  <p className="text-xs font-semibold text-[#1c1e21] dark:text-[#e4e6eb]">
                    Change Password
                  </p>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c]"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (8+ chars)"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c]"
                  />
                  <button
                    type="submit"
                    disabled={pwBusy}
                    className="w-full py-2 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                  >
                    {pwBusy ? 'Updating...' : 'Update Password'}
                  </button>
                </form>
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-[#65676b] dark:text-[#b0b3b8]">
                  Sign in to manage your password, view usage limits, and sync saved favorites across devices.
                </p>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-sm font-semibold cursor-pointer"
                >
                  Sign In / Register
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
