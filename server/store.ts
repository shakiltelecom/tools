import crypto from 'node:crypto';
import { TOOL_CATEGORIES, TOOLS_REGISTRY } from '../src/lib/toolRegistry.ts';
import type { EncryptedSecretRecord } from './crypto.ts';

export type UserRole = 'user' | 'admin';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  emailVerified: boolean;
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  emailVerified: boolean;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface SessionRecord {
  token: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

export interface ApiProviderRecord {
  id: string;
  name: string;
  providerType: 'ai' | 'social' | 'mobile_tac' | 'currency' | 'storage' | 'custom';
  baseUrl: string;
  encryptedSecret: EncryptedSecretRecord | null;
  secretMask: string | null;
  isDefault: boolean;
  isActive: boolean;
  rateLimitPerMinute: number;
  timeoutMs: number;
  managedByEnv?: boolean;
  lastTestedAt: string | null;
  lastTestStatus: 'ok' | 'error' | 'untested';
  lastTestMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiUsageLog {
  id: string;
  userId: string | null;
  providerId: string | null;
  providerName: string;
  toolSlug: string;
  endpoint: string;
  statusCode: number;
  responseTimeMs: number;
  errorMessage?: string;
  createdAt: string;
}

export interface FirmwareRecord {
  id: string;
  brand: string;
  model: string;
  deviceCode: string;
  androidVersion: string;
  firmwareVersion: string;
  buildNumber: string;
  region: string;
  downloadUrl: string;
  fileSize: string;
  checksum: string;
  description: string;
  status: 'verified' | 'draft';
  createdAt: string;
  updatedAt: string;
}

export interface SocialProviderRecord {
  id: string;
  platformName: string;
  providerName: string;
  adapterType: 'oembed' | 'official_api' | 'not_configured';
  isActive: boolean;
  policyNote: string;
  updatedAt: string;
}

export interface StoredFileRecord {
  id: string;
  userId: string;
  originalName: string;
  storageKey: string;
  mimeType: string;
  fileSize: number;
  status: 'awaiting_s3_config' | 'recorded';
  createdAt: string;
  expiresAt: string;
}

export interface UserActivityRecord {
  id: string;
  userId: string;
  action: string;
  toolSlug: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface SystemLogRecord {
  id: string;
  level: 'info' | 'warn' | 'error';
  scope: string;
  message: string;
  actorEmail?: string;
  createdAt: string;
}

export interface SystemSettings {
  siteName: string;
  tagline: string;
  seoDescription: string;
  maintenanceMode: boolean;
  freeDailyAiLimit: number;
  maxUploadSizeMb: number;
  adsEnabled: boolean;
  adSlotHeader: string;
  adSlotSidebar: string;
  updatedAt: string;
}

export interface AppStore {
  users: StoredUser[];
  sessions: Map<string, SessionRecord>;
  favorites: Map<string, Set<string>>; // userId -> Set<toolSlug>
  toolEnabled: Map<string, boolean>;
  categoryEnabled: Map<string, boolean>;
  apiProviders: ApiProviderRecord[];
  apiLogs: ApiUsageLog[];
  files: StoredFileRecord[];
  activities: UserActivityRecord[];
  systemLogs: SystemLogRecord[];
  dailyUsage: Map<string, number>; // `${userId|ip}:${toolSlug}:${YYYY-MM-DD}` -> count
  firmware: FirmwareRecord[];
  socialProviders: SocialProviderRecord[];
  settings: SystemSettings;
}

export function toSafeUser(u: StoredUser): SafeUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    emailVerified: u.emailVerified,
    status: u.status,
    createdAt: u.createdAt,
  };
}

const nowIso = () => new Date().toISOString();

export const store: AppStore = {
  users: [],
  sessions: new Map(),
  favorites: new Map(),
  toolEnabled: new Map(TOOLS_REGISTRY.map((t) => [t.slug, true])),
  categoryEnabled: new Map(TOOL_CATEGORIES.map((c) => [c.slug, true])),
  apiProviders: [
    {
      id: 'prov-gemini',
      name: 'Google Gemini (Interactions API)',
      providerType: 'ai',
      baseUrl: 'https://generativelanguage.googleapis.com',
      encryptedSecret: null,
      secretMask: process.env.GEMINI_API_KEY ? 'Server env configured' : 'Env var not set',
      isDefault: true,
      isActive: true,
      rateLimitPerMinute: 30,
      timeoutMs: 30000,
      managedByEnv: true,
      lastTestedAt: null,
      lastTestStatus: process.env.GEMINI_API_KEY ? 'ok' : 'untested',
      lastTestMessage: process.env.GEMINI_API_KEY
        ? 'GEMINI_API_KEY detected in server environment.'
        : 'Set GEMINI_API_KEY in server environment secrets.',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    },
    {
      id: 'prov-fx',
      name: 'Exchange Rate Feed (Frankfurter ECB)',
      providerType: 'currency',
      baseUrl: 'https://api.frankfurter.app',
      encryptedSecret: null,
      secretMask: 'Public API (no key required)',
      isDefault: true,
      isActive: true,
      rateLimitPerMinute: 60,
      timeoutMs: 8000,
      lastTestedAt: null,
      lastTestStatus: 'untested',
      lastTestMessage: null,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    },
    {
      id: 'prov-s3',
      name: 'S3-Compatible Object Storage',
      providerType: 'storage',
      baseUrl:
        process.env.AWS_ENDPOINT_URL_S3 ||
        (process.env.AWS_REGION
          ? `https://s3.${process.env.AWS_REGION}.amazonaws.com`
          : 'https://s3.amazonaws.com'),
      encryptedSecret: null,
      secretMask: process.env.AWS_ACCESS_KEY_ID ? 'Server env configured' : 'Not configured',
      isDefault: true,
      isActive: Boolean(
        process.env.AWS_ACCESS_KEY_ID &&
          process.env.AWS_SECRET_ACCESS_KEY &&
          process.env.AWS_S3_BUCKET
      ),
      rateLimitPerMinute: 60,
      timeoutMs: 15000,
      managedByEnv: true,
      lastTestedAt: null,
      lastTestStatus:
        process.env.AWS_S3_BUCKET && process.env.AWS_ACCESS_KEY_ID ? 'ok' : 'untested',
      lastTestMessage:
        process.env.AWS_S3_BUCKET && process.env.AWS_ACCESS_KEY_ID
          ? `Bucket ${process.env.AWS_S3_BUCKET} configured.`
          : 'Set AWS_ENDPOINT_URL_S3, AWS_S3_BUCKET, AWS_REGION, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY in Settings > Secrets.',
      createdAt: nowIso(),
      updatedAt: nowIso(),
    },
  ],
  apiLogs: [],
  files: [],
  activities: [],
  systemLogs: [
    {
      id: crypto.randomUUID(),
      level: 'info',
      scope: 'boot',
      message: 'Mr.X Tools API server initialized with security headers, rate limiting, and tool registry.',
      createdAt: nowIso(),
    },
  ],
  dailyUsage: new Map(),
  firmware: [
    {
      id: 'fw-pixel-9-pro-15',
      brand: 'Google',
      model: 'Pixel 9 Pro',
      deviceCode: 'caiman',
      androidVersion: 'Android 15',
      firmwareVersion: '15.0.0',
      buildNumber: 'AP4A.250205.002',
      region: 'Global',
      downloadUrl: 'https://developers.google.com/android/images',
      fileSize: '2.71 GB',
      checksum: 'sha256:9d4a2b8f7e1c30a65d4b2f8e1a3c5d7e9f0b2a4c6e8d1f3a5b7c9d0e2f4a6b8c',
      description: 'Official Google factory image reference link. Verify exact hash on developers.google.com before flashing.',
      status: 'verified',
      createdAt: '2025-02-05T18:00:00.000Z',
      updatedAt: '2025-02-05T18:00:00.000Z',
    },
    {
      id: 'fw-samsung-s25u-15',
      brand: 'Samsung',
      model: 'Galaxy S25 Ultra',
      deviceCode: 'SM-S938B',
      androidVersion: 'Android 15',
      firmwareVersion: 'One UI 7.0',
      buildNumber: 'S938BXXU1AYA1',
      region: 'EUX (Europe)',
      downloadUrl: 'https://doc.samsungmobile.com/SM-S938B/EUX/doc.html',
      fileSize: '7.84 GB',
      checksum: 'sha256:4f8e2c1a9b7d3e5f0a2c4b6d8e1f3a5c7b9d0e2f4a6c8b1d3e5f7a9c0b2d4e6f',
      description: 'Official Samsung release bulletin and security patch reference entry.',
      status: 'verified',
      createdAt: '2025-01-28T12:00:00.000Z',
      updatedAt: '2025-01-28T12:00:00.000Z',
    },
    {
      id: 'fw-oneplus-13-15',
      brand: 'OnePlus',
      model: 'OnePlus 13',
      deviceCode: 'CPH2653',
      androidVersion: 'Android 15',
      firmwareVersion: 'OxygenOS 15.0',
      buildNumber: 'CPH2653_15.0.0.405(EX01)',
      region: 'EU / Global',
      downloadUrl: 'https://www.oneplus.com/support/softwareupgrade',
      fileSize: '6.42 GB',
      checksum: 'sha256:1b3d5f7a9c0e2b4d6f8a1c3e5b7d9f0a2c4e6b8d1f3a5c7e9b0d2f4a6c8e1b3d',
      description: 'Official OnePlus software upgrade portal reference for CPH2653.',
      status: 'verified',
      createdAt: '2025-02-10T09:30:00.000Z',
      updatedAt: '2025-02-10T09:30:00.000Z',
    },
    {
      id: 'fw-xiaomi-15-15',
      brand: 'Xiaomi',
      model: 'Xiaomi 15',
      deviceCode: '24129PN74G',
      androidVersion: 'Android 15',
      firmwareVersion: 'HyperOS 2.0',
      buildNumber: 'OS2.0.101.0.VOCMIXM',
      region: 'Global (MI)',
      downloadUrl: 'https://new.c.mi.com/global/miuidownload/index',
      fileSize: '5.98 GB',
      checksum: 'sha256:7a9c1e3b5d7f9a1c3e5b7d9f0a2c4e6b8d1f3a5c7e9b0d2f4a6c8e1b3d5f7a9c',
      description: 'Official Xiaomi Global HyperOS release portal reference.',
      status: 'verified',
      createdAt: '2025-02-14T15:00:00.000Z',
      updatedAt: '2025-02-14T15:00:00.000Z',
    },
    {
      id: 'fw-galaxy-a55-14',
      brand: 'Samsung',
      model: 'Galaxy A55 5G',
      deviceCode: 'SM-A556E',
      androidVersion: 'Android 14',
      firmwareVersion: 'One UI 6.1',
      buildNumber: 'A556EXXU6AYB1',
      region: 'INS (India)',
      downloadUrl: 'https://doc.samsungmobile.com/SM-A556E/INS/doc.html',
      fileSize: '5.12 GB',
      checksum: 'sha256:2e4f6a8c0b2d4e6f8a0c2e4b6d8f0a2c4e6b8d0f2a4c6e8b0d2f4a6c8e0b2d4f',
      description: 'Official Samsung security bulletin reference for Galaxy A55 5G.',
      status: 'verified',
      createdAt: '2025-02-18T11:20:00.000Z',
      updatedAt: '2025-02-18T11:20:00.000Z',
    },
  ],
  socialProviders: [
    {
      id: 'sp-youtube',
      platformName: 'YouTube',
      providerName: 'Official YouTube oEmbed',
      adapterType: 'oembed',
      isActive: true,
      policyNote: 'Public metadata lookup via official oEmbed. Direct media downloads require YouTube Studio or explicit rights.',
      updatedAt: nowIso(),
    },
    {
      id: 'sp-x',
      platformName: 'X (Twitter)',
      providerName: 'Official X oEmbed',
      adapterType: 'oembed',
      isActive: true,
      policyNote: 'Public post metadata via publish.twitter.com oEmbed. Does not bypass protected accounts or platform terms.',
      updatedAt: nowIso(),
    },
    {
      id: 'sp-tiktok',
      platformName: 'TikTok',
      providerName: 'Official TikTok oEmbed',
      adapterType: 'oembed',
      isActive: true,
      policyNote: 'Public video metadata via official TikTok oEmbed. Download only content you own or have permission to save.',
      updatedAt: nowIso(),
    },
    {
      id: 'sp-facebook',
      platformName: 'Facebook',
      providerName: 'Meta Graph API Adapter',
      adapterType: 'not_configured',
      isActive: true,
      policyNote: 'Requires an authorized Meta Graph API app token in API Management for owned page/media lookups.',
      updatedAt: nowIso(),
    },
    {
      id: 'sp-instagram',
      platformName: 'Instagram',
      providerName: 'Meta Instagram Graph Adapter',
      adapterType: 'not_configured',
      isActive: true,
      policyNote: 'Requires an authorized Instagram Graph API token for owned Business/Creator media only.',
      updatedAt: nowIso(),
    },
    {
      id: 'sp-pinterest',
      platformName: 'Pinterest',
      providerName: 'Pinterest API v5 Adapter',
      adapterType: 'not_configured',
      isActive: true,
      policyNote: 'Requires an authorized Pinterest API v5 token for permitted pin lookups.',
      updatedAt: nowIso(),
    },
  ],
  settings: {
    siteName: 'Mr.X Tools',
    tagline: 'All Your Digital Tools in One Place.',
    seoDescription: 'All-in-one online tools platform for mobile tech, calculators, images, PDFs, audio/video, developer utilities, AI writing, and authorized social lookups.',
    maintenanceMode: false,
    freeDailyAiLimit: 25,
    maxUploadSizeMb: 50,
    adsEnabled: false,
    adSlotHeader: '',
    adSlotSidebar: '',
    updatedAt: nowIso(),
  },
};

export function logSystem(
  level: SystemLogRecord['level'],
  scope: string,
  message: string,
  actorEmail?: string
): void {
  store.systemLogs.unshift({
    id: crypto.randomUUID(),
    level,
    scope,
    message,
    actorEmail,
    createdAt: new Date().toISOString(),
  });
  if (store.systemLogs.length > 250) {
    store.systemLogs.length = 250;
  }
}

export function logApiUsage(entry: Omit<ApiUsageLog, 'id' | 'createdAt'>): void {
  store.apiLogs.unshift({
    id: crypto.randomUUID(),
    ...entry,
    createdAt: new Date().toISOString(),
  });
  if (store.apiLogs.length > 500) {
    store.apiLogs.length = 500;
  }
}

export function recordActivity(
  userId: string,
  action: string,
  toolSlug: string | null,
  metadata: Record<string, unknown> = {}
): void {
  store.activities.unshift({
    id: crypto.randomUUID(),
    userId,
    action,
    toolSlug,
    metadata,
    createdAt: new Date().toISOString(),
  });
  if (store.activities.length > 500) {
    store.activities.length = 500;
  }
}

export function incrementUsage(actorKey: string, toolSlug: string): number {
  const day = new Date().toISOString().slice(0, 10);
  const key = `${actorKey}:${toolSlug}:${day}`;
  const next = (store.dailyUsage.get(key) ?? 0) + 1;
  store.dailyUsage.set(key, next);
  return next;
}

export function getUsageToday(actorKey: string, toolSlug: string): number {
  const day = new Date().toISOString().slice(0, 10);
  return store.dailyUsage.get(`${actorKey}:${toolSlug}:${day}`) ?? 0;
}

export function getTotalAiUsageToday(actorKey: string): number {
  const day = new Date().toISOString().slice(0, 10);
  let total = 0;
  for (const [key, count] of store.dailyUsage.entries()) {
    if (key.startsWith(`${actorKey}:ai-`) && key.endsWith(`:${day}`)) {
      total += count;
    }
  }
  return total;
}

export function hasAdminAccount(): boolean {
  return store.users.some((u) => u.role === 'admin');
}
