import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowLeft,
  Database,
  HardDrive,
  KeyRound,
  LayoutDashboard,
  Lock,
  Plus,
  RefreshCw,
  ScrollText,
  Settings,
  Share2,
  Shield,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatBytes } from '../lib/toolEngines';

type AdminTab =
  | 'overview'
  | 'users'
  | 'tools'
  | 'providers'
  | 'firmware'
  | 'social'
  | 'database'
  | 'encryption'
  | 'settings'
  | 'logs';

interface EncryptionStatus {
  configured: boolean;
  valid: boolean;
  algorithm: string;
  keyLengthBits: number;
  ivLengthBytes: number;
  authTagLengthBytes: number;
  message: string;
}

interface DashboardPayload {
  stats: {
    totalUsers: number;
    activeUsers: number;
    totalTools: number;
    activeTools: number;
    totalApiRequests: number;
    apiErrors: number;
    totalFiles: number;
    storageUsageBytes: number;
    firmwareCount: number;
    providersCount: number;
    activeProvidersCount: number;
  };
  statuses: {
    database: string;
    s3Storage: string;
    geminiApi: string;
    encryption?: string;
  };
  encryption?: EncryptionStatus;
  categoryBreakdown: { name: string; tools: number; requests: number }[];
  socialProviders: {
    id: string;
    platformName: string;
    providerName: string;
    adapterType: string;
    isActive: boolean;
    policyNote: string;
  }[];
  settings: {
    siteName: string;
    tagline: string;
    seoDescription: string;
    maintenanceMode: boolean;
    freeDailyAiLimit: number;
    maxUploadSizeMb: number;
    adsEnabled: boolean;
  };
}

interface ProviderItem {
  id: string;
  name: string;
  providerType: string;
  baseUrl: string;
  secretMask: string | null;
  encryptionAlgorithm?: string | null;
  keyVersion?: number | null;
  isDefault: boolean;
  isActive: boolean;
  rateLimitPerMinute: number;
  timeoutMs: number;
  managedByEnv?: boolean;
  lastTestStatus: string;
  lastTestMessage: string | null;
}

export function AdminDashboard({ onBackHome }: { onBackHome?: () => void }) {
  const {
    user,
    token,
    publicSettings,
    openAuthModal,
    apiFetch,
    notify,
    categories,
    tools,
    refreshCatalog,
    refreshPublicSettings,
  } = useApp();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [dash, setDash] = useState<DashboardPayload | null>(null);
  const [users, setUsers] = useState<
    { id: string; name: string; email: string; role: string; status: string; createdAt: string }[]
  >([]);
  const [providers, setProviders] = useState<ProviderItem[]>([]);
  const [encryptionStatus, setEncryptionStatus] = useState<EncryptionStatus | null>(null);
  const [firmwareList, setFirmwareList] = useState<
    { id: string; brand: string; model: string; deviceCode: string; buildNumber: string; androidVersion: string; region: string }[]
  >([]);
  const [logs, setLogs] = useState<{
    apiLogs: { id: string; providerName: string; toolSlug: string; statusCode: number; responseTimeMs: number; errorMessage?: string; createdAt: string }[];
    systemLogs: { id: string; level: string; scope: string; message: string; actorEmail?: string; createdAt: string }[];
  }>({ apiLogs: [], systemLogs: [] });

  const [pName, setPName] = useState('');
  const [pType, setPType] = useState<'social' | 'mobile_tac' | 'currency' | 'custom'>('mobile_tac');
  const [pBaseUrl, setPBaseUrl] = useState('https://api.example.com');
  const [pKey, setPKey] = useState('');
  const [pRate, setPRate] = useState(60);

  const [fwForm, setFwForm] = useState({
    brand: '',
    model: '',
    deviceCode: '',
    androidVersion: 'Android 15',
    firmwareVersion: '',
    buildNumber: '',
    region: 'Global',
    downloadUrl: 'https://',
    fileSize: '4.5 GB',
    checksum: 'sha256:',
  });

  const [settingsForm, setSettingsForm] = useState(dash?.settings ?? null);

  const loadAll = useCallback(async () => {
    if (!token || user?.role !== 'admin') return;
    try {
      const [d, u, p, f, l] = await Promise.all([
        apiFetch<DashboardPayload>('/api/admin/dashboard'),
        apiFetch<{ users: typeof users }>('/api/admin/users'),
        apiFetch<{ providers: ProviderItem[]; encryption?: EncryptionStatus }>('/api/admin/providers'),
        apiFetch<{ firmware: typeof firmwareList }>('/api/firmware'),
        apiFetch<typeof logs>('/api/admin/logs'),
      ]);
      setDash(d);
      setSettingsForm(d.settings);
      setEncryptionStatus(p.encryption ?? d.encryption ?? null);
      setUsers(u.users);
      setProviders(p.providers);
      setFirmwareList(f.firmware);
      setLogs(l);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load admin data.', 'error');
    }
  }, [token, user, apiFetch, notify]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Access gate
  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto my-12 px-4">
        <div className="p-8 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] text-center space-y-4 fb-card">
          <span className="w-14 h-14 mx-auto rounded-full bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff] flex items-center justify-center">
            <Shield className="w-7 h-7" />
          </span>
          <h1 className="text-xl font-bold text-[#1c1e21] dark:text-white">
            Administrator Access Required
          </h1>
          <p className="text-sm text-[#65676b] dark:text-[#b0b3b8] leading-relaxed">
            {!publicSettings.adminClaimed
              ? 'No administrator account exists yet. Complete one-time first-run setup to lock and manage Mr.X Tools.'
              : 'Sign in with an administrator account to manage users, encrypted API providers, firmware entries, and platform settings.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="px-4 py-2.5 rounded-lg bg-[#e4e6eb] dark:bg-[#3a3b3c] text-[#1c1e21] dark:text-[#e4e6eb] text-sm font-semibold cursor-pointer"
              >
                Back to Home
              </button>
            )}
            <button
              type="button"
              onClick={() => openAuthModal(!publicSettings.adminClaimed ? 'setup-admin' : 'login')}
              className="px-5 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-sm font-semibold cursor-pointer"
            >
              {!publicSettings.adminClaimed ? 'Claim Initial Admin Account' : 'Sign In as Admin'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const sidebarItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
    { id: 'tools', label: 'Tools & Categories', icon: <Wrench className="w-4 h-4" /> },
    { id: 'providers', label: 'API Management', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'encryption', label: 'Encryption & Security', icon: <Lock className="w-4 h-4" /> },
    { id: 'firmware', label: 'Firmware DB', icon: <Database className="w-4 h-4" /> },
    { id: 'social', label: 'Social Adapters', icon: <Share2 className="w-4 h-4" /> },
    { id: 'database', label: 'Database & S3', icon: <HardDrive className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings & SEO', icon: <Settings className="w-4 h-4" /> },
    { id: 'logs', label: 'System Logs', icon: <ScrollText className="w-4 h-4" /> },
  ];

  const handleAddProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/providers', {
        method: 'POST',
        body: JSON.stringify({
          name: pName,
          providerType: pType,
          baseUrl: pBaseUrl,
          apiKey: pKey || undefined,
          rateLimitPerMinute: pRate,
        }),
      });
      setPName('');
      setPKey('');
      notify('API provider saved (secret encrypted via AES-256-GCM).', 'success');
      void loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save provider.', 'error');
    }
  };

  const handleTestProvider = async (id: string) => {
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        `/api/admin/providers/${encodeURIComponent(id)}/test`,
        { method: 'POST' }
      );
      notify(res.message, res.ok ? 'success' : 'error');
      void loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Test failed.', 'error');
    }
  };

  const handleAddFirmware = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/firmware', {
        method: 'POST',
        body: JSON.stringify(fwForm),
      });
      setFwForm({
        brand: '',
        model: '',
        deviceCode: '',
        androidVersion: 'Android 15',
        firmwareVersion: '',
        buildNumber: '',
        region: 'Global',
        downloadUrl: 'https://',
        fileSize: '4.5 GB',
        checksum: 'sha256:',
      });
      notify('Firmware record added.', 'success');
      void loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not add firmware.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settingsForm),
      });
      notify('Platform settings saved.', 'success');
      void refreshPublicSettings();
      void loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  return (
    <div className="flex flex-col lg:flex-row min-h-[calc(100vh-3.5rem)] max-w-[1440px] mx-auto">
      {/* Dedicated Admin Sidebar (Desktop) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] bg-white dark:bg-[#242526] border-r border-[#dadde1] dark:border-[#3a3b3c] px-3 py-4 gap-3">
        <div className="px-2 pb-2 border-b border-[#dadde1] dark:border-[#3a3b3c] space-y-2">
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1877F2] dark:text-[#58a6ff] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Mr.X Tools</span>
            </button>
          )}
          <div>
            <h1 className="text-lg font-bold text-[#1c1e21] dark:text-white">Admin Console</h1>
            <p className="text-xs text-[#65676b] dark:text-[#b0b3b8]">Platform management</p>
          </div>
        </div>

        <nav aria-label="Admin sections" className="flex-1 overflow-y-auto space-y-0.5">
          {sidebarItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff]'
                    : 'text-[#1c1e21] dark:text-[#e4e6eb] hover:bg-[#f0f2f5] dark:hover:bg-[#3a3b3c]'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Admin Main Workspace */}
      <div className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5 space-y-5">
        {/* Top Mobile/Header Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-[#1c1e21] dark:text-white tracking-tight">
              {sidebarItems.find((s) => s.id === tab)?.label}
            </h2>
            <p className="text-sm text-[#65676b] dark:text-[#b0b3b8]">
              Manage Mr.X Tools modules, users, encrypted API providers, and platform configuration.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#e4e6eb] dark:bg-[#3a3b3c] text-xs font-semibold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Home</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] text-xs font-semibold cursor-pointer fb-card"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Data</span>
            </button>
          </div>
        </div>

        {/* Mobile/Tablet scrollable tabs */}
        <div className="flex lg:hidden overflow-x-auto gap-1.5 pb-1">
          {sidebarItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-[#1877F2] text-white'
                  : 'bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] text-[#65676b] dark:text-[#b0b3b8]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* OVERVIEW */}
        {tab === 'overview' && dash && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <KpiCard icon={<Users className="w-4 h-4 text-[#1877F2]" />} label="Total / Active Users" value={`${dash.stats.totalUsers} / ${dash.stats.activeUsers}`} />
              <KpiCard icon={<Wrench className="w-4 h-4 text-[#1877F2]" />} label="Active Tools" value={`${dash.stats.activeTools} / ${dash.stats.totalTools}`} />
              <KpiCard icon={<Activity className="w-4 h-4 text-[#1877F2]" />} label="API Requests / Errors" value={`${dash.stats.totalApiRequests} / ${dash.stats.apiErrors}`} />
              <KpiCard icon={<HardDrive className="w-4 h-4 text-[#1877F2]" />} label="Files / Storage" value={`${dash.stats.totalFiles} · ${formatBytes(dash.stats.storageUsageBytes)}`} />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
              <div className="xl:col-span-2 p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] fb-card">
                <h3 className="text-sm font-bold text-[#1c1e21] dark:text-white mb-4">
                  Tools by Category
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dash.categoryBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#65676b' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#65676b' }} />
                      <Tooltip
                        cursor={{ fill: 'rgba(24, 119, 242, 0.12)' }}
                        contentStyle={{
                          backgroundColor: '#242526',
                          borderColor: '#3a3b3c',
                          borderRadius: '10px',
                          color: '#e4e6eb',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="tools" fill="#1877F2" radius={[6, 6, 0, 0]} name="Tools" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-4 fb-card">
                <h3 className="text-sm font-bold text-[#1c1e21] dark:text-white">
                  Service Readiness
                </h3>
                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-xs text-[#65676b] dark:text-[#b0b3b8]">Encryption (AES-256-GCM)</dt>
                    <dd className="font-semibold text-[#1c1e21] dark:text-white mt-0.5">
                      {dash.statuses.encryption || 'Checking...'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#65676b] dark:text-[#b0b3b8]">Database Backend</dt>
                    <dd className="font-semibold text-[#1c1e21] dark:text-white mt-0.5">
                      {dash.statuses.database}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#65676b] dark:text-[#b0b3b8]">AWS S3 Storage</dt>
                    <dd className="font-semibold text-[#1c1e21] dark:text-white mt-0.5">
                      {dash.statuses.s3Storage}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#65676b] dark:text-[#b0b3b8]">Google Gemini API</dt>
                    <dd className="font-semibold text-[#1c1e21] dark:text-white mt-0.5">
                      {dash.statuses.geminiApi}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        )}

        {/* ENCRYPTION & SECURITY */}
        {tab === 'encryption' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-4 fb-card">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff] flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-[#1c1e21] dark:text-white">
                    AES-256-GCM Secret Encryption
                  </h3>
                  <p className="text-xs text-[#65676b] dark:text-[#b0b3b8]">
                    Web Crypto API · Cloudflare Workers compatible
                  </p>
                </div>
              </div>
              <dl className="space-y-2.5 text-sm border-t border-[#dadde1] dark:border-[#3a3b3c] pt-3">
                <div className="flex justify-between">
                  <dt className="text-[#65676b] dark:text-[#b0b3b8]">Key Status</dt>
                  <dd className={`font-semibold ${encryptionStatus?.valid ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                    {encryptionStatus?.valid ? 'Configured & Valid (256-bit)' : 'Action Required'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#65676b] dark:text-[#b0b3b8]">Algorithm</dt>
                  <dd className="font-mono text-xs">{encryptionStatus?.algorithm ?? 'AES-256-GCM'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#65676b] dark:text-[#b0b3b8]">IV Length</dt>
                  <dd className="font-mono text-xs tabular-nums">12 bytes (unique per write)</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#65676b] dark:text-[#b0b3b8]">Authentication Tag</dt>
                  <dd className="font-mono text-xs tabular-nums">16 bytes (128-bit GCM)</dd>
                </div>
              </dl>
              <p className="text-xs text-[#65676b] dark:text-[#b0b3b8] leading-relaxed">
                {encryptionStatus?.message ?? 'Configure ENCRYPTION_KEY as a 64-character hex or 32-byte Base64 secret in server environment secrets.'}
              </p>
            </section>

            <section className="p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-3 fb-card">
              <h3 className="text-base font-bold text-[#1c1e21] dark:text-white">
                Neon PostgreSQL Secret Storage Format
              </h3>
              <p className="text-sm text-[#65676b] dark:text-[#b0b3b8] leading-relaxed">
                Sensitive API keys are never logged, never returned to browser JavaScript, and never concatenated ambiguously. Migration <code className="font-mono text-xs">db/migrations/0002_encrypted_secrets.sql</code> stores separated columns with completeness constraints:
              </p>
              <ul className="space-y-1.5 text-xs text-[#1c1e21] dark:text-[#e4e6eb] font-mono">
                <li>secret_ciphertext (Base64 ciphertext)</li>
                <li>secret_iv (Base64 unique 12-byte random IV)</li>
                <li>secret_auth_tag (Base64 16-byte GCM tag)</li>
                <li>secret_algorithm (AES-256-GCM)</li>
                <li>secret_key_version (key rotation version)</li>
                <li>secret_mask (last 4 characters only for UI)</li>
              </ul>
            </section>
          </div>
        )}

        {/* USERS */}
        {tab === 'users' && (
          <div className="overflow-x-auto rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] fb-card">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#f0f2f5] dark:bg-[#3a3b3c]/60 border-b border-[#dadde1] dark:border-[#3a3b3c] text-[#65676b] dark:text-[#b0b3b8]">
                <tr>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dadde1] dark:divide-[#3a3b3c]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4 font-medium">{u.name}</td>
                    <td className="py-3 px-4 font-mono text-xs">{u.email}</td>
                    <td className="py-3 px-4 capitalize">{u.role}</td>
                    <td className="py-3 px-4 capitalize">{u.status}</td>
                    <td className="py-3 px-4 text-right">
                      {u.id !== user.id && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/users/${u.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                status: u.status === 'active' ? 'suspended' : 'active',
                              }),
                            });
                            void loadAll();
                          }}
                          className="text-xs font-semibold text-[#1877F2] dark:text-[#58a6ff] hover:underline cursor-pointer"
                        >
                          {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TOOLS & CATEGORIES */}
        {tab === 'tools' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              {categories.map((c) => (
                <div
                  key={c.slug}
                  className="p-4 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] flex items-center justify-between gap-2 fb-card"
                >
                  <div>
                    <p className="text-sm font-semibold">{c.shortName}</p>
                    <p className="text-xs text-[#65676b] dark:text-[#b0b3b8] tabular-nums">{c.toolCount} tools</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/categories/${c.slug}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ enabled: c.status !== 'active' }),
                      });
                      await refreshCatalog();
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      c.status === 'active'
                        ? 'bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff]'
                        : 'bg-[#e4e6eb] dark:bg-[#3a3b3c] text-[#65676b] dark:text-[#b0b3b8]'
                    }`}
                  >
                    {c.status === 'active' ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] max-h-[460px] overflow-y-auto fb-card">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#f0f2f5] dark:bg-[#3a3b3c]/90 border-b border-[#dadde1] dark:border-[#3a3b3c] sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4">Tool</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4">Mode</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#dadde1] dark:divide-[#3a3b3c]">
                  {tools.map((t) => (
                    <tr key={t.slug}>
                      <td className="py-2.5 px-4 font-medium">{t.name}</td>
                      <td className="py-2.5 px-4 capitalize text-[#65676b] dark:text-[#b0b3b8]">{t.categorySlug}</td>
                      <td className="py-2.5 px-4 text-xs text-[#65676b] dark:text-[#b0b3b8]">{t.executionMode}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/tools/${t.slug}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ enabled: t.status !== 'active' }),
                            });
                            await refreshCatalog();
                          }}
                          className="text-xs font-semibold text-[#1877F2] dark:text-[#58a6ff] hover:underline cursor-pointer"
                        >
                          {t.status === 'active' ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* API MANAGEMENT */}
        {tab === 'providers' && (
          <div className="space-y-5">
            {encryptionStatus && !encryptionStatus.valid && (
              <div className="p-4 rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                <strong>ENCRYPTION_KEY required to save custom API keys:</strong> Set a 64-character hex or 32-byte Base64 <code className="font-mono">ENCRYPTION_KEY</code> in Settings → Secrets. Requests supplying an API key fail closed until configured.
              </div>
            )}

            <form
              onSubmit={handleAddProvider}
              className="p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-4 fb-card"
            >
              <h3 className="text-sm font-bold text-[#1c1e21] dark:text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#1877F2]" />
                <span>Add External API Provider</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                <input
                  type="text"
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  placeholder="Provider Name"
                  className="px-3 py-2 rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c] text-sm"
                />
                <select
                  value={pType}
                  onChange={(e) =>
                    setPType(e.target.value as 'social' | 'mobile_tac' | 'currency' | 'custom')
                  }
                  className="px-3 py-2 rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c] text-sm"
                >
                  <option value="mobile_tac">Mobile TAC</option>
                  <option value="social">Social Adapter</option>
                  <option value="currency">Currency FX</option>
                  <option value="custom">Custom REST</option>
                </select>
                <input
                  type="url"
                  required
                  value={pBaseUrl}
                  onChange={(e) => setPBaseUrl(e.target.value)}
                  placeholder="https://api.example.com"
                  className="px-3 py-2 rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c] font-mono text-xs"
                />
                <input
                  type="password"
                  value={pKey}
                  onChange={(e) => setPKey(e.target.value)}
                  placeholder="Optional API Key"
                  className="px-3 py-2 rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c] font-mono text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-sm font-semibold cursor-pointer"
                >
                  Save Provider
                </button>
              </div>
              <div className="text-xs text-[#65676b] dark:text-[#b0b3b8]">
                <label>
                  Rate limit / min:{' '}
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={pRate}
                    onChange={(e) => setPRate(Number(e.target.value))}
                    className="w-20 ml-1 px-2 py-1 rounded border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c] font-mono"
                  />
                </label>
              </div>
            </form>

            <div className="space-y-3">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="p-4 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] flex flex-wrap items-center justify-between gap-4 fb-card"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-bold text-[#1c1e21] dark:text-white">
                      {p.name}
                      {p.isDefault && (
                        <span className="ml-2 text-xs font-medium text-[#1877F2] dark:text-[#58a6ff]">
                          Default
                        </span>
                      )}
                    </p>
                    <p className="text-xs font-mono text-[#65676b] dark:text-[#b0b3b8] truncate">
                      {p.baseUrl}
                    </p>
                    <p className="text-xs text-[#65676b] dark:text-[#b0b3b8]">
                      Type: {p.providerType} · Key: {p.secretMask || 'None'}
                      {p.encryptionAlgorithm ? ` · ${p.encryptionAlgorithm}` : ''} · Limit: {p.rateLimitPerMinute}/min · Test: {p.lastTestStatus}
                    </p>
                    {p.lastTestMessage && (
                      <p className="text-xs text-[#65676b] dark:text-[#b0b3b8]">{p.lastTestMessage}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleTestProvider(p.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff] text-xs font-semibold cursor-pointer"
                    >
                      Test Connection
                    </button>
                    {!p.managedByEnv && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/providers/${p.id}`, { method: 'DELETE' });
                          notify('Provider removed.', 'info');
                          void loadAll();
                        }}
                        aria-label={`Delete ${p.name}`}
                        className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FIRMWARE DB */}
        {tab === 'firmware' && (
          <div className="space-y-5">
            <form
              onSubmit={handleAddFirmware}
              className="p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-4 fb-card"
            >
              <h3 className="text-sm font-bold">Add Official Firmware Reference</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input required placeholder="Brand" value={fwForm.brand} onChange={(e) => setFwForm({ ...fwForm, brand: e.target.value })} className="px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c]" />
                <input required placeholder="Model" value={fwForm.model} onChange={(e) => setFwForm({ ...fwForm, model: e.target.value })} className="px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c]" />
                <input required placeholder="Device Code" value={fwForm.deviceCode} onChange={(e) => setFwForm({ ...fwForm, deviceCode: e.target.value })} className="px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c] font-mono" />
                <input required placeholder="Build Number" value={fwForm.buildNumber} onChange={(e) => setFwForm({ ...fwForm, buildNumber: e.target.value })} className="px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c] font-mono" />
                <input required placeholder="Android Version" value={fwForm.androidVersion} onChange={(e) => setFwForm({ ...fwForm, androidVersion: e.target.value })} className="px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c]" />
                <input required placeholder="Firmware Version" value={fwForm.firmwareVersion} onChange={(e) => setFwForm({ ...fwForm, firmwareVersion: e.target.value })} className="px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c]" />
                <input required placeholder="Region" value={fwForm.region} onChange={(e) => setFwForm({ ...fwForm, region: e.target.value })} className="px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c]" />
                <input required placeholder="File Size" value={fwForm.fileSize} onChange={(e) => setFwForm({ ...fwForm, fileSize: e.target.value })} className="px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c]" />
                <input required type="url" placeholder="Official Download URL" value={fwForm.downloadUrl} onChange={(e) => setFwForm({ ...fwForm, downloadUrl: e.target.value })} className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c] font-mono" />
                <input required placeholder="SHA-256 Checksum" value={fwForm.checksum} onChange={(e) => setFwForm({ ...fwForm, checksum: e.target.value })} className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c] font-mono" />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-sm font-semibold cursor-pointer">
                Add Firmware Entry
              </button>
            </form>

            <div className="overflow-x-auto rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] fb-card">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#f0f2f5] dark:bg-[#3a3b3c]/60 border-b border-[#dadde1] dark:border-[#3a3b3c]">
                  <tr>
                    <th className="py-2.5 px-4">Device</th>
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Build</th>
                    <th className="py-2.5 px-4">Region</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#dadde1] dark:divide-[#3a3b3c]">
                  {firmwareList.map((f) => (
                    <tr key={f.id}>
                      <td className="py-2.5 px-4 font-medium">{f.brand} {f.model}</td>
                      <td className="py-2.5 px-4 font-mono text-xs">{f.deviceCode}</td>
                      <td className="py-2.5 px-4 font-mono text-xs">{f.buildNumber}</td>
                      <td className="py-2.5 px-4">{f.region}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/firmware/${f.id}`, { method: 'DELETE' });
                            void loadAll();
                          }}
                          className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SOCIAL ADAPTERS */}
        {tab === 'social' && dash && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dash.socialProviders.map((sp) => (
              <div
                key={sp.id}
                className="p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-2.5 fb-card"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-base font-bold">{sp.platformName}</p>
                    <p className="text-xs text-[#65676b] dark:text-[#b0b3b8]">
                      {sp.providerName} · {sp.adapterType.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiFetch(`/api/admin/social-providers/${sp.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ isActive: !sp.isActive }),
                      });
                      void loadAll();
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      sp.isActive
                        ? 'bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff]'
                        : 'bg-[#e4e6eb] dark:bg-[#3a3b3c] text-[#65676b] dark:text-[#b0b3b8]'
                    }`}
                  >
                    {sp.isActive ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
                <p className="text-xs text-[#65676b] dark:text-[#b0b3b8] leading-relaxed">
                  {sp.policyNote}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* DATABASE & S3 */}
        {tab === 'database' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-3 fb-card">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Database className="w-4 h-4 text-[#1877F2]" />
                <span>Neon PostgreSQL Schema & Migrations</span>
              </h3>
              <p className="text-sm text-[#65676b] dark:text-[#b0b3b8] leading-relaxed">
                Complete relational SQL migrations for all 13 tables are ready in <code className="font-mono text-xs">db/migrations/0001_init.sql</code> plus structured AES-256-GCM columns in <code className="font-mono text-xs">db/migrations/0002_encrypted_secrets.sql</code>.
              </p>
            </div>
            <div className="p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-3 fb-card">
              <h3 className="text-base font-bold flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#1877F2]" />
                <span>AWS S3 / Neon Object Storage</span>
              </h3>
              <p className="text-sm text-[#65676b] dark:text-[#b0b3b8] leading-relaxed">
                Status: <strong>{dash?.statuses.s3Storage}</strong>. Configure <code className="font-mono text-xs">AWS_ENDPOINT_URL_S3</code>, <code className="font-mono text-xs">AWS_S3_BUCKET</code>, <code className="font-mono text-xs">AWS_REGION</code>, <code className="font-mono text-xs">AWS_ACCESS_KEY_ID</code>, and <code className="font-mono text-xs">AWS_SECRET_ACCESS_KEY</code> in Settings → Secrets.
              </p>
            </div>
          </div>
        )}

        {/* SETTINGS & SEO */}
        {tab === 'settings' && settingsForm && (
          <form
            onSubmit={handleSaveSettings}
            className="p-6 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-5 max-w-2xl fb-card"
          >
            <h3 className="text-base font-bold flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#1877F2]" />
              <span>Website, SEO, Limits & Maintenance</span>
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#65676b] dark:text-[#b0b3b8] mb-1">
                  Website Name
                </label>
                <input
                  type="text"
                  value={settingsForm.siteName}
                  onChange={(e) => setSettingsForm({ ...settingsForm, siteName: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#65676b] dark:text-[#b0b3b8] mb-1">
                  Tagline
                </label>
                <input
                  type="text"
                  value={settingsForm.tagline}
                  onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#65676b] dark:text-[#b0b3b8] mb-1">
                  SEO Meta Description
                </label>
                <textarea
                  rows={3}
                  value={settingsForm.seoDescription}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, seoDescription: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c]"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#65676b] dark:text-[#b0b3b8] mb-1">
                    Free Daily AI Limit
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={settingsForm.freeDailyAiLimit}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, freeDailyAiLimit: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#65676b] dark:text-[#b0b3b8] mb-1">
                    Max Upload Size (MB)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={settingsForm.maxUploadSizeMb}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, maxUploadSizeMb: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#dadde1] dark:border-[#4e4f50] bg-[#f0f2f5] dark:bg-[#3a3b3c] font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-6 pt-1 text-sm">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.maintenanceMode}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, maintenanceMode: e.target.checked })
                    }
                    className="accent-[#1877F2]"
                  />
                  <span>Maintenance Mode Banner</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.adsEnabled}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, adsEnabled: e.target.checked })
                    }
                    className="accent-[#1877F2]"
                  />
                  <span>Enable Advertisement Slots</span>
                </label>
              </div>
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-sm font-semibold cursor-pointer"
            >
              Save Settings
            </button>
          </form>
        )}

        {/* LOGS */}
        {tab === 'logs' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-3 fb-card">
              <h3 className="text-sm font-bold">System Audit Logs</h3>
              <ul className="divide-y divide-[#dadde1] dark:divide-[#3a3b3c] text-xs max-h-96 overflow-y-auto">
                {logs.systemLogs.map((l) => (
                  <li key={l.id} className="py-2 space-y-0.5">
                    <p className="font-medium text-[#1c1e21] dark:text-[#e4e6eb]">{l.message}</p>
                    <p className="text-[#65676b] dark:text-[#b0b3b8] font-mono">
                      {l.level} · {l.scope} · {l.actorEmail || 'system'} · {new Date(l.createdAt).toLocaleTimeString()}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-3 fb-card">
              <h3 className="text-sm font-bold">API Request Logs</h3>
              {logs.apiLogs.length === 0 ? (
                <p className="text-xs text-[#65676b] dark:text-[#b0b3b8]">
                  No external API calls recorded yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#dadde1] dark:divide-[#3a3b3c] text-xs max-h-96 overflow-y-auto">
                  {logs.apiLogs.map((l) => (
                    <li key={l.id} className="py-2 space-y-0.5">
                      <p className="font-medium">
                        {l.providerName} · {l.toolSlug}
                      </p>
                      <p className="font-mono text-[#65676b] dark:text-[#b0b3b8]">
                        HTTP {l.statusCode} · {l.responseTimeMs} ms · {new Date(l.createdAt).toLocaleTimeString()}
                      </p>
                      {l.errorMessage && <p className="text-red-500">{l.errorMessage}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="p-4 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] fb-card">
      <div className="flex items-center gap-2 text-xs text-[#65676b] dark:text-[#b0b3b8]">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-2 text-xl font-bold tabular-nums text-[#1c1e21] dark:text-white">
        {value}
      </p>
    </div>
  );
}
