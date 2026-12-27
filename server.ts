import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import {
  DeleteObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createServer as createViteServer } from 'vite';
import { TOOL_CATEGORIES, TOOLS_REGISTRY } from './src/lib/toolRegistry.ts';
import type { SocialPlatform } from './src/lib/toolEngines.ts';
import {
  SocialApiError,
  SUPPORTED_SOCIAL_PLATFORMS,
  inspectSocialMedia,
  openAuthorizedMediaStream,
  type AuthorizedProviderConfig,
  type SocialPlatformRecord,
} from './server/socialService.ts';
import { REFERENCE_FX_RATES_USD } from './src/lib/referenceData.ts';
import {
  EncryptionConfigError,
  checkRuntimeEncryptionStatus,
  createRateLimiter,
  decryptSecret,
  encryptSecret,
  generateSessionToken,
  hashPassword,
  securityHeaders,
  validateSafeExternalUrl,
  verifyPassword,
} from './server/security.ts';
import {
  getTotalAiUsageToday,
  hasAdminAccount,
  incrementUsage,
  logApiUsage,
  logSystem,
  recordActivity,
  store,
  toSafeUser,
  type StoredUser,
} from './server/store.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini client utility (server-only, uses Interactions API)
const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
const aiClient = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Shared S3-compatible client (supports AWS S3 and Neon Object Storage via AWS_ENDPOINT_URL_S3)
const s3Endpoint = process.env.AWS_ENDPOINT_URL_S3?.trim() || undefined;
const s3Region = process.env.AWS_REGION?.trim() || 'us-east-1';
const s3Bucket = process.env.AWS_S3_BUCKET?.trim() || '';
const s3AccessKey = process.env.AWS_ACCESS_KEY_ID?.trim() || '';
const s3SecretKey = process.env.AWS_SECRET_ACCESS_KEY?.trim() || '';

const s3Client =
  s3AccessKey && s3SecretKey
    ? new S3Client({
        region: s3Region,
        endpoint: s3Endpoint,
        forcePathStyle: Boolean(s3Endpoint),
        credentials: {
          accessKeyId: s3AccessKey,
          secretAccessKey: s3SecretKey,
        },
      })
    : null;

interface AuthedRequest extends Request {
  user?: StoredUser;
  sessionToken?: string;
}

function getBearerUser(req: AuthedRequest): StoredUser | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  const token = header.slice(7).trim();
  if (!token) return undefined;
  const session = store.sessions.get(token);
  if (!session) return undefined;
  if (session.expiresAt < Date.now()) {
    store.sessions.delete(token);
    return undefined;
  }
  const user = store.users.find((u) => u.id === session.userId);
  if (!user || user.status !== 'active') return undefined;
  req.user = user;
  req.sessionToken = token;
  return user;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = getBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = getBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

function issueSession(user: StoredUser): string {
  const token = generateSessionToken();
  const now = Date.now();
  store.sessions.set(token, {
    token,
    userId: user.id,
    createdAt: now,
    expiresAt: now + 1000 * 60 * 60 * 24 * 7, // 7 days
  });
  return token;
}

// Validation schemas
const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

const providerCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  providerType: z.enum(['ai', 'social', 'mobile_tac', 'currency', 'storage', 'custom']),
  baseUrl: z.string().trim().url().max(300),
  apiKey: z.string().trim().max(500).optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
  rateLimitPerMinute: z.number().int().min(1).max(10000).optional(),
  timeoutMs: z.number().int().min(1000).max(120000).optional(),
});

const firmwareSchema = z.object({
  brand: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(100),
  deviceCode: z.string().trim().min(1).max(60),
  androidVersion: z.string().trim().min(1).max(40),
  firmwareVersion: z.string().trim().min(1).max(60),
  buildNumber: z.string().trim().min(1).max(100),
  region: z.string().trim().min(1).max(60),
  downloadUrl: z.string().trim().url().max(500),
  fileSize: z.string().trim().min(1).max(40),
  checksum: z.string().trim().min(4).max(160),
  description: z.string().trim().max(500).optional(),
  status: z.enum(['verified', 'draft']).optional(),
});

const settingsSchema = z.object({
  siteName: z.string().trim().min(2).max(80).optional(),
  tagline: z.string().trim().min(2).max(140).optional(),
  seoDescription: z.string().trim().max(300).optional(),
  maintenanceMode: z.boolean().optional(),
  freeDailyAiLimit: z.number().int().min(1).max(1000).optional(),
  maxUploadSizeMb: z.number().int().min(1).max(500).optional(),
  adsEnabled: z.boolean().optional(),
  adSlotHeader: z.string().max(200).optional(),
  adSlotSidebar: z.string().max(200).optional(),
});

const AI_SYSTEM_PROMPTS: Record<string, string> = {
  'ai-text-generator':
    'You are a concise, accurate writing assistant for Mr.X Tools. Produce clean, well-structured text directly answering the user prompt without fluff.',
  'ai-article-writer':
    'You are a senior technical and editorial writer. Write a structured article with a compelling title, clear subheadings, scannable paragraphs, and a practical takeaway.',
  'ai-content-rewriter':
    'You are an expert editor. Rewrite the provided content to match the requested tone and clarity goal while preserving all factual meaning.',
  'ai-translator':
    'You are a professional translator. Translate the user text accurately into the requested target language, honoring natural phrasing and idioms. Output the translation cleanly.',
  'ai-youtube-description':
    'You are a YouTube SEO strategist. Write a high-retention video description with an opening hook, concise summary, timestamp chapter placeholders, CTA, and relevant keywords.',
  'ai-social-caption':
    'You are a social media copywriter. Write 3 distinct, engaging caption options tailored to the requested platform and tone.',
  'ai-hashtag-generator':
    'You are a social discovery specialist. Return categorized hashtags (Broad, Niche, Community) formatted cleanly with # symbols.',
  'ai-email-writer':
    'You are an executive communications specialist. Draft a clear email including 2 subject line options, greeting, concise body, and professional sign-off.',
};

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders);
app.use(express.json({ limit: '2mb' }));
app.use(express.raw({ type: 'application/octet-stream', limit: '5mb' }));

const authLimiter = createRateLimiter(20, 60_000);
const aiLimiter = createRateLimiter(15, 60_000);
const socialLimiter = createRateLimiter(30, 60_000);
const generalApiLimiter = createRateLimiter(180, 60_000);

app.use('/api', generalApiLimiter);

// ── Health & Public Meta ──────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  const encryption = checkRuntimeEncryptionStatus();
  res.json({
    ok: true,
    service: 'mrx-tools-api',
    geminiConfigured: Boolean(aiClient),
    s3Configured: Boolean(
      process.env.AWS_S3_BUCKET && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
    ),
    encryptionConfigured: encryption.valid,
    adminClaimed: hasAdminAccount() || Boolean(process.env.ADMIN_PASSWORD),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/public/settings', (_req, res) => {
  res.json({
    siteName: store.settings.siteName,
    tagline: store.settings.tagline,
    seoDescription: store.settings.seoDescription,
    maintenanceMode: store.settings.maintenanceMode,
    freeDailyAiLimit: store.settings.freeDailyAiLimit,
    maxUploadSizeMb: store.settings.maxUploadSizeMb,
    adsEnabled: store.settings.adsEnabled,
    geminiConfigured: Boolean(aiClient),
    s3Configured: Boolean(
      process.env.AWS_S3_BUCKET && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
    ),
    adminClaimed: hasAdminAccount(),
    envAdminConfigured: Boolean(process.env.ADMIN_PASSWORD),
  });
});

// ── Authentication ───────────────────────────────────────────────────
app.post('/api/auth/setup-admin', authLimiter, (req: AuthedRequest, res: Response) => {
  if (hasAdminAccount()) {
    res.status(409).json({ error: 'An administrator account has already been claimed.' });
    return;
  }
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a valid name, email, and password (8+ chars).' });
    return;
  }
  const emailLower = parsed.data.email.toLowerCase();
  if (store.users.some((u) => u.email === emailLower)) {
    res.status(409).json({ error: 'That email is already registered.' });
    return;
  }
  const now = new Date().toISOString();
  const user: StoredUser = {
    id: crypto.randomUUID(),
    name: parsed.data.name,
    email: emailLower,
    passwordHash: hashPassword(parsed.data.password),
    role: 'admin',
    emailVerified: true,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  store.users.push(user);
  const token = issueSession(user);
  logSystem('info', 'auth', 'Initial administrator account claimed.', user.email);
  res.status(201).json({ token, user: toSafeUser(user) });
});

app.post('/api/auth/register', authLimiter, (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid registration details.',
    });
    return;
  }
  const emailLower = parsed.data.email.toLowerCase();
  if (store.users.some((u) => u.email === emailLower)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const now = new Date().toISOString();
  const user: StoredUser = {
    id: crypto.randomUUID(),
    name: parsed.data.name,
    email: emailLower,
    passwordHash: hashPassword(parsed.data.password),
    role: 'user',
    emailVerified: false,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  store.users.push(user);
  const token = issueSession(user);
  logSystem('info', 'auth', 'New user registered.', user.email);
  recordActivity(user.id, 'account_created', null, { email: user.email });
  res.status(201).json({ token, user: toSafeUser(user) });
});

app.post('/api/auth/login', authLimiter, (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email and password.' });
    return;
  }
  const emailLower = parsed.data.email.toLowerCase();
  const user = store.users.find((u) => u.email === emailLower);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    // Allow optional ADMIN_PASSWORD env var sign-in when configured
    const envAdminPass = process.env.ADMIN_PASSWORD;
    const envAdminEmail = (process.env.ADMIN_EMAIL || 'admin@mrxtools.local').toLowerCase();
    if (envAdminPass && emailLower === envAdminEmail && parsed.data.password === envAdminPass) {
      const now = new Date().toISOString();
      const adminUser: StoredUser = {
        id: crypto.randomUUID(),
        name: 'Administrator',
        email: envAdminEmail,
        passwordHash: hashPassword(envAdminPass),
        role: 'admin',
        emailVerified: true,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };
      store.users.push(adminUser);
      const token = issueSession(adminUser);
      logSystem('info', 'auth', 'Admin signed in via environment credentials.', adminUser.email);
      res.json({ token, user: toSafeUser(adminUser) });
      return;
    }
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.status !== 'active') {
    res.status(403).json({ error: 'This account is suspended. Contact an administrator.' });
    return;
  }
  const token = issueSession(user);
  logSystem('info', 'auth', 'User signed in.', user.email);
  res.json({ token, user: toSafeUser(user) });
});

app.post('/api/auth/logout', (req: AuthedRequest, res: Response) => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    store.sessions.delete(header.slice(7).trim());
  }
  res.json({ ok: true });
});

app.post('/api/auth/forgot-password', authLimiter, (req: Request, res: Response) => {
  const emailParsed = z.object({ email: z.string().trim().email() }).safeParse(req.body);
  if (!emailParsed.success) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  // Never reveal whether an account exists
  logSystem('info', 'auth', 'Password reset requested (SMTP provider required for delivery).');
  res.json({
    ok: true,
    message:
      'If an account matches that email, a reset link is queued. Note: configure an outbound SMTP provider in production deployments.',
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const favorites = Array.from(store.favorites.get(user.id) ?? []);
  const activities = store.activities.filter((a) => a.userId === user.id).slice(0, 40);
  const files = store.files.filter((f) => f.userId === user.id).slice(0, 40);
  res.json({
    user: toSafeUser(user),
    favorites,
    activities,
    files,
    aiUsedToday: getTotalAiUsageToday(user.id),
    aiDailyLimit: store.settings.freeDailyAiLimit,
  });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res: Response) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }
  const user = req.user!;
  if (!verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  user.passwordHash = hashPassword(parsed.data.newPassword);
  user.updatedAt = new Date().toISOString();
  logSystem('info', 'auth', 'User changed password.', user.email);
  res.json({ ok: true });
});

app.post('/api/user/favorites/:slug', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const slug = req.params.slug;
  if (!TOOLS_REGISTRY.some((t) => t.slug === slug)) {
    res.status(404).json({ error: 'Tool not found.' });
    return;
  }
  let set = store.favorites.get(user.id);
  if (!set) {
    set = new Set();
    store.favorites.set(user.id, set);
  }
  if (set.has(slug)) {
    set.delete(slug);
    recordActivity(user.id, 'unfavorited_tool', slug);
  } else {
    set.add(slug);
    recordActivity(user.id, 'favorited_tool', slug);
  }
  res.json({ favorites: Array.from(set) });
});

// ── Tools & Categories ───────────────────────────────────────────────
app.get('/api/categories', (_req, res) => {
  res.json({
    categories: TOOL_CATEGORIES.map((c) => ({
      ...c,
      status: store.categoryEnabled.get(c.slug) === false ? 'disabled' : 'active',
      toolCount: TOOLS_REGISTRY.filter((t) => t.categorySlug === c.slug).length,
    })),
  });
});

app.get('/api/tools', (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const list = TOOLS_REGISTRY.map((t) => ({
    ...t,
    status:
      store.toolEnabled.get(t.slug) === false ||
      store.categoryEnabled.get(t.categorySlug) === false
        ? 'disabled'
        : 'active',
  })).filter((t) => {
    if (category && t.categorySlug !== category) return false;
    if (search) {
      return (
        t.name.toLowerCase().includes(search) ||
        t.description.toLowerCase().includes(search) ||
        t.tags.some((tag) => tag.includes(search))
      );
    }
    return true;
  });
  res.json({ tools: list });
});

app.get('/api/tools/:slug', (req, res) => {
  const tool = TOOLS_REGISTRY.find((t) => t.slug === req.params.slug);
  if (!tool) {
    res.status(404).json({ error: 'Tool not found.' });
    return;
  }
  res.json({
    tool: {
      ...tool,
      status: store.toolEnabled.get(tool.slug) === false ? 'disabled' : 'active',
    },
  });
});

// Server-side speed test endpoints
app.get('/api/speedtest/ping', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ t: Date.now() });
});

app.get('/api/speedtest/download', (req, res) => {
  const sizeKb = Math.min(Math.max(Number(req.query.kb) || 1024, 64), 4096);
  const buffer = crypto.randomBytes(sizeKb * 1024);
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');
  res.send(buffer);
});

app.post('/api/speedtest/upload', (req, res) => {
  const bytes = Buffer.isBuffer(req.body) ? req.body.length : 0;
  res.json({ receivedBytes: bytes, t: Date.now() });
});

// Currency live rate endpoint (Frankfurter ECB public API with graceful fallback disclosure)
app.get('/api/currency/rates', async (req, res) => {
  const base = typeof req.query.base === 'string' ? req.query.base.toUpperCase() : 'USD';
  if (!/^[A-Z]{3}$/.test(base)) {
    res.status(400).json({ error: 'Invalid base currency code.' });
    return;
  }
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(`https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = (await resp.json()) as { base: string; date: string; rates: Record<string, number> };
    logApiUsage({
      userId: null,
      providerId: 'prov-fx',
      providerName: 'Frankfurter ECB',
      toolSlug: 'currency-converter',
      endpoint: '/api/currency/rates',
      statusCode: 200,
      responseTimeMs: Date.now() - start,
    });
    res.json({
      source: 'live',
      provider: 'European Central Bank (Frankfurter)',
      base: data.base,
      date: data.date,
      rates: { ...data.rates, [data.base]: 1 },
    });
  } catch {
    const baseUsd = REFERENCE_FX_RATES_USD[base] ?? 1;
    const rates: Record<string, number> = {};
    for (const [code, usdRate] of Object.entries(REFERENCE_FX_RATES_USD)) {
      rates[code] = Number((usdRate / baseUsd).toFixed(4));
    }
    res.json({
      source: 'reference',
      provider: 'Offline reference rates (live ECB feed unavailable)',
      base,
      date: new Date().toISOString().slice(0, 10),
      rates,
    });
  }
});

// Unified tool execution endpoint for AI & Social Media adapters
app.post('/api/tools/:slug/execute', aiLimiter, async (req: AuthedRequest, res: Response) => {
  const start = Date.now();
  const slug = req.params.slug;
  const user = getBearerUser(req);
  const actorKey = user?.id || req.ip || 'anon';
  const tool = TOOLS_REGISTRY.find((t) => t.slug === slug);
  if (!tool) {
    res.status(404).json({ error: 'Tool not found.' });
    return;
  }
  if (store.toolEnabled.get(slug) === false) {
    res.status(403).json({ error: 'This tool is currently disabled by an administrator.' });
    return;
  }

  // ── AI Tools (Google Gemini Interactions API) ──
  if (tool.categorySlug === 'ai') {
    const parsed = z
      .object({
        prompt: z.string().trim().min(2).max(8000),
        tone: z.string().trim().max(40).optional(),
        targetLanguage: z.string().trim().max(60).optional(),
        platform: z.string().trim().max(40).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a prompt between 2 and 8,000 characters.' });
      return;
    }

    const usedToday = getTotalAiUsageToday(actorKey);
    if (user?.role !== 'admin' && usedToday >= store.settings.freeDailyAiLimit) {
      res.status(429).json({
        error: `Daily AI limit (${store.settings.freeDailyAiLimit} requests) reached. Try again tomorrow or contact an administrator.`,
      });
      return;
    }

    if (!aiClient) {
      logApiUsage({
        userId: user?.id ?? null,
        providerId: 'prov-gemini',
        providerName: 'Google Gemini',
        toolSlug: slug,
        endpoint: `/api/tools/${slug}/execute`,
        statusCode: 503,
        responseTimeMs: Date.now() - start,
        errorMessage: 'GEMINI_API_KEY missing',
      });
      res.status(503).json({
        error:
          'Google Gemini API is not configured on this server. Add GEMINI_API_KEY in Settings > Secrets to enable AI tools.',
        requiresConfiguration: true,
      });
      return;
    }

    const extra: string[] = [];
    if (parsed.data.tone) extra.push(`Tone: ${parsed.data.tone}`);
    if (parsed.data.targetLanguage) extra.push(`Target language: ${parsed.data.targetLanguage}`);
    if (parsed.data.platform) extra.push(`Target platform: ${parsed.data.platform}`);
    const composedInput = extra.length
      ? `${extra.join('\n')}\n\n${parsed.data.prompt}`
      : parsed.data.prompt;

    try {
      const interaction = await aiClient.interactions.create({
        model: 'gemini-helium',
        input: composedInput,
        system_instruction:
          AI_SYSTEM_PROMPTS[slug] ?? 'You are a helpful, concise writing assistant.',
        store: false,
      });

      const output = interaction.output_text?.trim() || '';
      const count = incrementUsage(actorKey, slug);
      logApiUsage({
        userId: user?.id ?? null,
        providerId: 'prov-gemini',
        providerName: 'Google Gemini',
        toolSlug: slug,
        endpoint: `/api/tools/${slug}/execute`,
        statusCode: 200,
        responseTimeMs: Date.now() - start,
      });
      if (user) {
        recordActivity(user.id, 'executed_ai_tool', slug, {
          promptLength: parsed.data.prompt.length,
        });
      }
      res.json({
        output,
        provider: 'Google Gemini',
        model: 'gemini-helium',
        usageToday: count,
        aiUsedToday: getTotalAiUsageToday(actorKey),
        aiDailyLimit: store.settings.freeDailyAiLimit,
      });
      return;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upstream AI service error.';
      logApiUsage({
        userId: user?.id ?? null,
        providerId: 'prov-gemini',
        providerName: 'Google Gemini',
        toolSlug: slug,
        endpoint: `/api/tools/${slug}/execute`,
        statusCode: 502,
        responseTimeMs: Date.now() - start,
        errorMessage: message.slice(0, 200),
      });
      res.status(502).json({
        error: `AI request failed: ${message}`,
      });
      return;
    }
  }

  // ── Authorized Social Media Lookup Adapters (delegates to shared socialService) ──
  if (tool.categorySlug === 'social') {
    const parsed = z
      .object({
        url: z.string().trim().min(1).max(2048),
        platform: z.enum(['youtube', 'facebook', 'instagram', 'tiktok', 'x', 'pinterest']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        errorCode: 'INVALID_URL',
        error: 'Provide a valid social media URL.',
        message: 'Provide a valid social media URL.',
      });
      return;
    }

    const platformFromSlug = slug.replace('social-', '') as SocialPlatform;
    const expectedPlatform = parsed.data.platform ?? platformFromSlug;
    const platformRecord = getSocialPlatformRecord(expectedPlatform);
    const authorizedProvider = await resolveAuthorizedSocialProvider();

    try {
      const { result } = await inspectSocialMedia({
        rawUrl: parsed.data.url,
        expectedPlatform,
        platformRecord,
        authorizedProvider,
      });
      incrementUsage(actorKey, slug);
      logApiUsage({
        userId: user?.id ?? null,
        providerId: authorizedProvider?.id ?? platformRecord.id,
        providerName: authorizedProvider?.name ?? platformRecord.providerName,
        toolSlug: slug,
        endpoint: `/api/tools/${slug}/execute`,
        statusCode: result.ok ? 200 : 503,
        responseTimeMs: Date.now() - start,
        errorMessage: result.errorCode,
      });
      if (user) {
        recordActivity(user.id, 'social_media_inspect', slug, {
          platform: platformRecord.platformName,
          downloadAuthorized: result.downloadAuthorized,
        });
      }
      res.json(result);
      return;
    } catch (err) {
      const socialErr =
        err instanceof SocialApiError
          ? err
          : new SocialApiError('PROVIDER_UNAVAILABLE', 502, 'Social media inspection failed.');
      logApiUsage({
        userId: user?.id ?? null,
        providerId: authorizedProvider?.id ?? platformRecord.id,
        providerName: authorizedProvider?.name ?? platformRecord.providerName,
        toolSlug: slug,
        endpoint: `/api/tools/${slug}/execute`,
        statusCode: socialErr.httpStatus,
        responseTimeMs: Date.now() - start,
        errorMessage: socialErr.code,
      });
      res.status(socialErr.httpStatus).json({
        ok: false,
        authorized: false,
        downloadAuthorized: false,
        platform: platformRecord.platformName,
        platformKey: expectedPlatform,
        errorCode: socialErr.code,
        error: socialErr.message,
        message: socialErr.message,
        downloadOptions: [],
        policyNote: platformRecord.policyNote,
      });
      return;
    }
  }

  res.status(400).json({ error: 'This tool runs directly in your browser for privacy and speed.' });
});

// ── Authorized Social Media Downloader API (Cloudflare Workers compatible service) ──
const socialRequestSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  platform: z.enum(['youtube', 'facebook', 'instagram', 'tiktok', 'x', 'pinterest']).optional(),
});

const socialDownloadRequestSchema = socialRequestSchema.extend({
  optionId: z.string().trim().min(1).max(120).optional(),
});

function getSocialPlatformRecord(platform: SocialPlatform): SocialPlatformRecord {
  const match = store.socialProviders.find((p) =>
    p.platformName.toLowerCase().startsWith(platform === 'x' ? 'x' : platform)
  );
  if (match) {
    return {
      id: match.id,
      platformName: match.platformName,
      platformKey: platform,
      providerName: match.providerName,
      adapterType: match.adapterType,
      isActive: match.isActive,
      policyNote: match.policyNote,
    };
  }
  return {
    id: `sp-${platform}`,
    platformName: platform.toUpperCase(),
    platformKey: platform,
    providerName: 'Unconfigured Adapter',
    adapterType: 'not_configured',
    isActive: false,
    policyNote: 'No adapter configured for this platform.',
  };
}

async function resolveAuthorizedSocialProvider(): Promise<AuthorizedProviderConfig | null> {
  const activeSocialProviders = store.apiProviders.filter(
    (p) => p.providerType === 'social' && p.isActive
  );
  const chosen =
    activeSocialProviders.find((p) => p.isDefault) ?? activeSocialProviders[0] ?? null;

  if (chosen) {
    let apiKey: string | null = null;
    try {
      apiKey = await decryptProviderSecretForBackend(chosen.id);
    } catch (err) {
      if (err instanceof EncryptionConfigError) {
        logSystem(
          'error',
          'social',
          'ENCRYPTION_KEY is missing or invalid; cannot decrypt social provider credential.'
        );
      } else {
        logSystem('error', 'social', `Failed to decrypt credential for provider ${chosen.name}.`);
      }
      apiKey = null;
    }
    return {
      id: chosen.id,
      name: chosen.name,
      baseUrl: chosen.baseUrl,
      apiKey,
      timeoutMs: chosen.timeoutMs,
      rateLimitPerMinute: chosen.rateLimitPerMinute,
    };
  }

  const envUrl = process.env.SOCIAL_DOWNLOAD_PROVIDER_URL?.trim();
  const envKey = process.env.SOCIAL_DOWNLOAD_API_KEY?.trim() || null;
  if (envUrl) {
    return {
      id: 'prov-social-env',
      name: 'Authorized Social Media Provider (Server Env)',
      baseUrl: envUrl,
      apiKey: envKey,
      timeoutMs: 12_000,
      rateLimitPerMinute: 30,
    };
  }

  return null;
}

app.get('/api/social/providers', async (_req: Request, res: Response) => {
  const authorizedProvider = await resolveAuthorizedSocialProvider();
  const downloadProviderConfigured = Boolean(authorizedProvider && authorizedProvider.apiKey);
  const downloadProviderKeyMissing = Boolean(authorizedProvider && !authorizedProvider.apiKey);

  const platforms = SUPPORTED_SOCIAL_PLATFORMS.map((platformKey) => {
    const record = getSocialPlatformRecord(platformKey);
    const hasOembed = platformKey === 'youtube' || platformKey === 'x' || platformKey === 'tiktok';
    return {
      id: record.id,
      platformKey,
      platformName: record.platformName,
      providerName: downloadProviderConfigured ? authorizedProvider!.name : record.providerName,
      adapterType: downloadProviderConfigured ? 'official_api' : record.adapterType,
      isActive: record.isActive,
      metadataInspectionAvailable: record.isActive && (downloadProviderConfigured || hasOembed),
      downloadEnabled: record.isActive && downloadProviderConfigured,
      errorCode: !record.isActive
        ? 'DOWNLOAD_NOT_AUTHORIZED'
        : downloadProviderConfigured
          ? undefined
          : 'API_KEY_MISSING',
      policyNote: record.policyNote,
    };
  });

  res.json({
    ok: true,
    downloadProviderConfigured,
    downloadProviderKeyMissing,
    downloadProviderName: authorizedProvider?.name ?? null,
    platforms,
  });
});

app.post('/api/social/inspect', socialLimiter, async (req: AuthedRequest, res: Response) => {
  const start = Date.now();
  const user = getBearerUser(req);
  const parsed = socialRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      errorCode: 'INVALID_URL',
      error: 'Please enter a valid public social media URL.',
      message: 'Please enter a valid public social media URL.',
      downloadOptions: [],
    });
    return;
  }

  const platformKey: SocialPlatform = parsed.data.platform ?? 'youtube';
  const inferredRecord = getSocialPlatformRecord(platformKey);
  const authorizedProvider = await resolveAuthorizedSocialProvider();

  try {
    // Allow cross-platform auto-detection when platform is not explicitly passed
    const { result } = await inspectSocialMedia({
      rawUrl: parsed.data.url,
      expectedPlatform: parsed.data.platform,
      platformRecord: parsed.data.platform
        ? inferredRecord
        : {
            ...inferredRecord,
            platformName: 'Social Media',
          },
      authorizedProvider,
    });

    const finalRecord = getSocialPlatformRecord(result.platformKey);
    const enrichedResult = {
      ...result,
      platform: finalRecord.platformName,
      policyNote: finalRecord.policyNote,
    };

    logApiUsage({
      userId: user?.id ?? null,
      providerId: authorizedProvider?.id ?? finalRecord.id,
      providerName: authorizedProvider?.name ?? finalRecord.providerName,
      toolSlug: `social-${result.platformKey}`,
      endpoint: '/api/social/inspect',
      statusCode: enrichedResult.ok ? 200 : 503,
      responseTimeMs: Date.now() - start,
      errorMessage: enrichedResult.errorCode,
    });
    if (user) {
      recordActivity(user.id, 'social_media_inspect', `social-${result.platformKey}`, {
        platform: finalRecord.platformName,
        downloadAuthorized: enrichedResult.downloadAuthorized,
      });
    }
    res.json(enrichedResult);
  } catch (err) {
    const socialErr =
      err instanceof SocialApiError
        ? err
        : new SocialApiError('PROVIDER_UNAVAILABLE', 502, 'Could not inspect social media URL.');
    logApiUsage({
      userId: user?.id ?? null,
      providerId: authorizedProvider?.id ?? inferredRecord.id,
      providerName: authorizedProvider?.name ?? inferredRecord.providerName,
      toolSlug: parsed.data.platform ? `social-${parsed.data.platform}` : 'social-downloader',
      endpoint: '/api/social/inspect',
      statusCode: socialErr.httpStatus,
      responseTimeMs: Date.now() - start,
      errorMessage: socialErr.code,
    });
    res.status(socialErr.httpStatus).json({
      ok: false,
      authorized: false,
      downloadAuthorized: false,
      errorCode: socialErr.code,
      error: socialErr.message,
      message: socialErr.message,
      downloadOptions: [],
    });
  }
});

app.post('/api/social/download', socialLimiter, async (req: AuthedRequest, res: Response) => {
  const start = Date.now();
  const user = getBearerUser(req);
  const parsed = socialDownloadRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      errorCode: 'INVALID_URL',
      error: 'Please enter a valid public social media URL.',
      message: 'Please enter a valid public social media URL.',
    });
    return;
  }

  const authorizedProvider = await resolveAuthorizedSocialProvider();
  if (!authorizedProvider || !authorizedProvider.apiKey) {
    logApiUsage({
      userId: user?.id ?? null,
      providerId: authorizedProvider?.id ?? 'prov-social-unconfigured',
      providerName: authorizedProvider?.name ?? 'Authorized Social Provider',
      toolSlug: parsed.data.platform ? `social-${parsed.data.platform}` : 'social-downloader',
      endpoint: '/api/social/download',
      statusCode: 503,
      responseTimeMs: Date.now() - start,
      errorMessage: 'API_KEY_MISSING',
    });
    res.status(503).json({
      ok: false,
      errorCode: 'API_KEY_MISSING',
      error:
        'Direct downloading is unavailable because no authorized social media download provider API key is configured. Add a Social Adapter in Admin > API Management or set SOCIAL_DOWNLOAD_PROVIDER_URL and SOCIAL_DOWNLOAD_API_KEY in server secrets.',
      message:
        'Direct downloading is unavailable because no authorized social media download provider API key is configured.',
    });
    return;
  }

  const platformKey: SocialPlatform = parsed.data.platform ?? 'youtube';
  const platformRecord = getSocialPlatformRecord(platformKey);

  try {
    // Re-inspect server-side to resolve trusted download URLs (never accept client-supplied downloadUrl)
    const { result, verifiedOptions } = await inspectSocialMedia({
      rawUrl: parsed.data.url,
      expectedPlatform: parsed.data.platform,
      platformRecord,
      authorizedProvider,
    });

    if (!result.downloadAuthorized || verifiedOptions.length === 0) {
      const code = result.errorCode ?? 'DOWNLOAD_NOT_AUTHORIZED';
      const msg =
        result.message ?? 'This content is not authorized for direct downloading.';
      res.status(code === 'CONTENT_UNAVAILABLE' ? 404 : 403).json({
        ok: false,
        errorCode: code,
        error: msg,
        message: msg,
      });
      return;
    }

    const selected = parsed.data.optionId
      ? verifiedOptions.find((o) => o.id === parsed.data.optionId)
      : verifiedOptions[0];

    if (!selected) {
      res.status(404).json({
        ok: false,
        errorCode: 'CONTENT_UNAVAILABLE',
        error: 'The requested download format option is no longer available.',
        message: 'The requested download format option is no longer available.',
      });
      return;
    }

    const media = await openAuthorizedMediaStream({
      downloadUrl: selected.downloadUrl,
      title: result.metadata?.title,
      format: selected.format,
      expectedMimeType: selected.mimeType,
      apiKey: authorizedProvider.apiKey,
      timeoutMs: authorizedProvider.timeoutMs,
    });

    logApiUsage({
      userId: user?.id ?? null,
      providerId: authorizedProvider.id,
      providerName: authorizedProvider.name,
      toolSlug: `social-${result.platformKey}`,
      endpoint: '/api/social/download',
      statusCode: 200,
      responseTimeMs: Date.now() - start,
    });
    if (user) {
      recordActivity(user.id, 'social_media_download', `social-${result.platformKey}`, {
        platform: result.platform,
        format: selected.format,
        quality: selected.quality,
      });
    }

    res.setHeader('Content-Type', media.contentType);
    if (media.contentLength !== null) {
      res.setHeader('Content-Length', String(media.contentLength));
    }
    res.setHeader('Content-Disposition', `attachment; filename="${media.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length');

    const nodeStream = Readable.fromWeb(media.stream as unknown as NodeReadableStream<Uint8Array>);
    req.on('close', () => {
      if (!res.writableEnded) {
        nodeStream.destroy();
      }
    });
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).json({
          ok: false,
          errorCode: 'PROVIDER_UNAVAILABLE',
          error: 'Upstream media stream was interrupted.',
        });
      } else {
        res.end();
      }
    });
    nodeStream.pipe(res);
  } catch (err) {
    const socialErr =
      err instanceof SocialApiError
        ? err
        : new SocialApiError('PROVIDER_UNAVAILABLE', 502, 'Could not start authorized media download.');
    logApiUsage({
      userId: user?.id ?? null,
      providerId: authorizedProvider.id,
      providerName: authorizedProvider.name,
      toolSlug: parsed.data.platform ? `social-${parsed.data.platform}` : 'social-downloader',
      endpoint: '/api/social/download',
      statusCode: socialErr.httpStatus,
      responseTimeMs: Date.now() - start,
      errorMessage: socialErr.code,
    });
    res.status(socialErr.httpStatus).json({
      ok: false,
      errorCode: socialErr.code,
      error: socialErr.message,
      message: socialErr.message,
    });
  }
});

// ── Firmware Database (Public Read + Admin Create/Delete) ──────────────
app.get('/api/firmware', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const brand = typeof req.query.brand === 'string' ? req.query.brand.trim().toLowerCase() : '';
  const items = store.firmware.filter((item) => {
    if (brand && brand !== 'all' && item.brand.toLowerCase() !== brand) return false;
    if (q) {
      return (
        item.brand.toLowerCase().includes(q) ||
        item.model.toLowerCase().includes(q) ||
        item.deviceCode.toLowerCase().includes(q) ||
        item.buildNumber.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q)
      );
    }
    return true;
  });
  const brands = Array.from(new Set(store.firmware.map((f) => f.brand))).sort();
  res.json({ firmware: items, brands, total: items.length });
});

app.get('/api/firmware/:id', (req, res) => {
  const found = store.firmware.find((f) => f.id === req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Firmware entry not found.' });
    return;
  }
  res.json({ firmware: found });
});

app.post('/api/admin/firmware', requireAdmin, (req: AuthedRequest, res: Response) => {
  const parsed = firmwareSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid firmware payload.' });
    return;
  }
  const safeUrl = validateSafeExternalUrl(parsed.data.downloadUrl);
  if (!safeUrl) {
    res.status(400).json({ error: 'Invalid download reference URL.' });
    return;
  }
  const now = new Date().toISOString();
  const entry = {
    id: crypto.randomUUID(),
    ...parsed.data,
    downloadUrl: safeUrl.toString(),
    description: parsed.data.description || '',
    status: parsed.data.status || 'verified',
    createdAt: now,
    updatedAt: now,
  };
  store.firmware.unshift(entry);
  logSystem('info', 'firmware', `Added firmware ${entry.brand} ${entry.model} (${entry.buildNumber}).`, req.user!.email);
  res.status(201).json({ firmware: entry });
});

app.delete('/api/admin/firmware/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const idx = store.firmware.findIndex((f) => f.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Firmware entry not found.' });
    return;
  }
  const [removed] = store.firmware.splice(idx, 1);
  logSystem('info', 'firmware', `Deleted firmware ${removed.brand} ${removed.model}.`, req.user!.email);
  res.json({ ok: true });
});

// ── File Storage (AWS S3 / S3-compatible pre-signed URLs) ────────────
app.get('/api/files', requireAuth, (req: AuthedRequest, res: Response) => {
  const files = store.files.filter((f) => f.userId === req.user!.id);
  res.json({
    files,
    s3Configured: Boolean(s3Client && s3Bucket),
  });
});

app.post('/api/files/upload-url', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = z
    .object({
      fileName: z.string().trim().min(1).max(180),
      mimeType: z.string().trim().min(3).max(100),
      fileSize: z.number().int().positive(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid file metadata.' });
    return;
  }
  const maxBytes = store.settings.maxUploadSizeMb * 1024 * 1024;
  if (parsed.data.fileSize > maxBytes) {
    res.status(413).json({
      error: `File exceeds the maximum limit of ${store.settings.maxUploadSizeMb} MB.`,
    });
    return;
  }
  if (!s3Client || !s3Bucket) {
    res.status(503).json({
      error:
        'S3 storage is not configured in server environment secrets (AWS_ENDPOINT_URL_S3, AWS_S3_BUCKET, AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY). Browser tools still process files locally without uploading.',
      requiresConfiguration: true,
    });
    return;
  }
  try {
    const safeName = parsed.data.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageKey = `uploads/${req.user!.id}/${crypto.randomUUID()}-${safeName}`;
    const command = new PutObjectCommand({
      Bucket: s3Bucket,
      Key: storageKey,
      ContentType: parsed.data.mimeType,
      ContentLength: parsed.data.fileSize,
    });
    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
    const now = Date.now();
    const record = {
      id: crypto.randomUUID(),
      userId: req.user!.id,
      originalName: parsed.data.fileName,
      storageKey,
      mimeType: parsed.data.mimeType,
      fileSize: parsed.data.fileSize,
      status: 'recorded' as const,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 1000 * 60 * 60 * 24).toISOString(),
    };
    store.files.unshift(record);
    res.json({
      file: record,
      storageKey,
      uploadUrl,
      expiresInSeconds: 300,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to sign upload URL.';
    res.status(502).json({ error: msg });
  }
});

app.delete('/api/files/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  const idx = store.files.findIndex((f) => f.id === req.params.id && f.userId === req.user!.id);
  if (idx === -1) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  const [removed] = store.files.splice(idx, 1);
  if (s3Client && s3Bucket) {
    await s3Client
      .send(new DeleteObjectCommand({ Bucket: s3Bucket, Key: removed.storageKey }))
      .catch(() => {});
  }
  res.json({ ok: true });
});

// ── Admin Dashboard & Management ─────────────────────────────────────
app.get('/api/admin/dashboard', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const totalTools = TOOLS_REGISTRY.length;
  const activeTools = TOOLS_REGISTRY.filter((t) => store.toolEnabled.get(t.slug) !== false).length;
  const totalBytes = store.files.reduce((acc, f) => acc + f.fileSize, 0);
  const errorLogs = store.apiLogs.filter((l) => l.statusCode >= 400).length;

  const categoryBreakdown = TOOL_CATEGORIES.map((c) => ({
    name: c.shortName,
    tools: TOOLS_REGISTRY.filter((t) => t.categorySlug === c.slug).length,
    requests: store.apiLogs.filter((l) => {
      const tool = TOOLS_REGISTRY.find((t) => t.slug === l.toolSlug);
      return tool?.categorySlug === c.slug;
    }).length,
  }));

  res.json({
    stats: {
      totalUsers: store.users.length,
      activeUsers: store.users.filter((u) => u.status === 'active').length,
      totalTools,
      activeTools,
      totalApiRequests: store.apiLogs.length,
      apiErrors: errorLogs,
      totalFiles: store.files.length,
      storageUsageBytes: totalBytes,
      firmwareCount: store.firmware.length,
      providersCount: store.apiProviders.length,
      activeProvidersCount: store.apiProviders.filter((p) => p.isActive).length,
    },
    statuses: {
      database: 'In-Memory Active (Cloud SQL declined — Neon SQL migration included)',
      s3Storage:
        process.env.AWS_S3_BUCKET && process.env.AWS_ACCESS_KEY_ID
          ? 'Configured'
          : 'Configuration Required',
      geminiApi: aiClient ? 'Configured (server env)' : 'Configuration Required',
      encryption: checkRuntimeEncryptionStatus().valid
        ? 'AES-256-GCM Ready'
        : 'ENCRYPTION_KEY Missing/Invalid',
    },
    encryption: checkRuntimeEncryptionStatus(),
    categoryBreakdown,
    socialProviders: store.socialProviders,
    settings: store.settings,
  });
});

app.get('/api/admin/users', requireAdmin, (_req: AuthedRequest, res: Response) => {
  res.json({ users: store.users.map(toSafeUser) });
});

app.patch('/api/admin/users/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const parsed = z
    .object({
      status: z.enum(['active', 'suspended']).optional(),
      role: z.enum(['user', 'admin']).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user update.' });
    return;
  }
  const target = store.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.id === req.user!.id && parsed.data.status === 'suspended') {
    res.status(400).json({ error: 'You cannot suspend your own account.' });
    return;
  }
  if (parsed.data.status) target.status = parsed.data.status;
  if (parsed.data.role) target.role = parsed.data.role;
  target.updatedAt = new Date().toISOString();
  logSystem('info', 'users', `Updated user ${target.email} (${target.role}, ${target.status}).`, req.user!.email);
  res.json({ user: toSafeUser(target) });
});

app.patch('/api/admin/tools/:slug', requireAdmin, (req: AuthedRequest, res: Response) => {
  const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide { enabled: boolean }.' });
    return;
  }
  const tool = TOOLS_REGISTRY.find((t) => t.slug === req.params.slug);
  if (!tool) {
    res.status(404).json({ error: 'Tool not found.' });
    return;
  }
  store.toolEnabled.set(tool.slug, parsed.data.enabled);
  logSystem('info', 'tools', `${parsed.data.enabled ? 'Enabled' : 'Disabled'} tool ${tool.name}.`, req.user!.email);
  res.json({ slug: tool.slug, enabled: parsed.data.enabled });
});

app.patch('/api/admin/categories/:slug', requireAdmin, (req: AuthedRequest, res: Response) => {
  const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide { enabled: boolean }.' });
    return;
  }
  const cat = TOOL_CATEGORIES.find((c) => c.slug === req.params.slug);
  if (!cat) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  store.categoryEnabled.set(cat.slug, parsed.data.enabled);
  logSystem('info', 'categories', `${parsed.data.enabled ? 'Enabled' : 'Disabled'} category ${cat.name}.`, req.user!.email);
  res.json({ slug: cat.slug, enabled: parsed.data.enabled });
});

app.patch('/api/admin/social-providers/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide { isActive: boolean }.' });
    return;
  }
  const sp = store.socialProviders.find((p) => p.id === req.params.id);
  if (!sp) {
    res.status(404).json({ error: 'Social provider not found.' });
    return;
  }
  sp.isActive = parsed.data.isActive;
  sp.updatedAt = new Date().toISOString();
  logSystem('info', 'social', `${sp.isActive ? 'Enabled' : 'Disabled'} ${sp.platformName} adapter.`, req.user!.email);
  res.json({ socialProvider: sp });
});

// Internal helper: decrypt a provider secret only inside authorized backend flows
async function decryptProviderSecretForBackend(providerId: string): Promise<string | null> {
  const provider = store.apiProviders.find((p) => p.id === providerId);
  if (!provider || !provider.encryptedSecret) return null;
  return decryptSecret(provider.encryptedSecret, `provider:${provider.id}`);
}

app.get('/api/admin/providers', requireAdmin, (_req: AuthedRequest, res: Response) => {
  // Never return encryptedSecret (ciphertext, iv, authTag) or raw credentials
  res.json({
    encryption: checkRuntimeEncryptionStatus(),
    providers: store.apiProviders.map(({ encryptedSecret, ...safe }) => ({
      ...safe,
      encryptionAlgorithm: encryptedSecret?.algorithm ?? null,
      keyVersion: encryptedSecret?.keyVersion ?? null,
    })),
  });
});

app.post('/api/admin/providers', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const parsed = providerCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid provider configuration.' });
    return;
  }
  const safeUrl = validateSafeExternalUrl(parsed.data.baseUrl);
  if (!safeUrl) {
    res.status(400).json({ error: 'Base URL must be a valid public http(s) endpoint.' });
    return;
  }
  const providerId = crypto.randomUUID();
  let encryptedRecord = null;
  let secretMask = 'No key set';
  if (parsed.data.apiKey) {
    try {
      const enc = await encryptSecret(parsed.data.apiKey, `provider:${providerId}`);
      encryptedRecord = {
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        algorithm: enc.algorithm,
        keyVersion: enc.keyVersion,
      };
      secretMask = enc.mask;
    } catch (err) {
      if (err instanceof EncryptionConfigError) {
        res.status(503).json({
          error:
            'Cannot store API key: ENCRYPTION_KEY is missing or invalid on the server. Set a 64-character hex or 32-byte Base64 ENCRYPTION_KEY in Settings > Secrets.',
        });
        return;
      }
      res.status(500).json({ error: 'Failed to encrypt API key securely.' });
      return;
    }
  }
  if (parsed.data.isDefault) {
    for (const p of store.apiProviders) {
      if (p.providerType === parsed.data.providerType) p.isDefault = false;
    }
  }
  const now = new Date().toISOString();
  const provider = {
    id: providerId,
    name: parsed.data.name,
    providerType: parsed.data.providerType,
    baseUrl: safeUrl.toString().replace(/\/$/, ''),
    encryptedSecret: encryptedRecord,
    secretMask,
    isDefault: Boolean(parsed.data.isDefault),
    isActive: parsed.data.isActive ?? true,
    rateLimitPerMinute: parsed.data.rateLimitPerMinute ?? 60,
    timeoutMs: parsed.data.timeoutMs ?? 10000,
    lastTestedAt: null,
    lastTestStatus: 'untested' as const,
    lastTestMessage: null,
    createdAt: now,
    updatedAt: now,
  };
  store.apiProviders.push(provider);
  logSystem('info', 'providers', `Added API provider ${provider.name}.`, req.user!.email);
  const { encryptedSecret: _omit, ...safe } = provider;
  res.status(201).json({
    provider: {
      ...safe,
      encryptionAlgorithm: _omit?.algorithm ?? null,
      keyVersion: _omit?.keyVersion ?? null,
    },
  });
});

app.put('/api/admin/providers/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const provider = store.apiProviders.find((p) => p.id === req.params.id);
  if (!provider) {
    res.status(404).json({ error: 'Provider not found.' });
    return;
  }
  const parsed = providerCreateSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
    return;
  }
  if (parsed.data.baseUrl) {
    const safeUrl = validateSafeExternalUrl(parsed.data.baseUrl);
    if (!safeUrl) {
      res.status(400).json({ error: 'Base URL must be a valid public http(s) endpoint.' });
      return;
    }
    provider.baseUrl = safeUrl.toString().replace(/\/$/, '');
  }
  if (parsed.data.name) provider.name = parsed.data.name;
  if (parsed.data.providerType) provider.providerType = parsed.data.providerType;
  if (typeof parsed.data.isActive === 'boolean') provider.isActive = parsed.data.isActive;
  if (typeof parsed.data.rateLimitPerMinute === 'number') {
    provider.rateLimitPerMinute = parsed.data.rateLimitPerMinute;
  }
  if (typeof parsed.data.timeoutMs === 'number') provider.timeoutMs = parsed.data.timeoutMs;
  if (parsed.data.isDefault) {
    for (const p of store.apiProviders) {
      if (p.providerType === provider.providerType) p.isDefault = false;
    }
    provider.isDefault = true;
  }
  if (parsed.data.apiKey && !provider.managedByEnv) {
    try {
      const enc = await encryptSecret(parsed.data.apiKey, `provider:${provider.id}`);
      provider.encryptedSecret = {
        ciphertext: enc.ciphertext,
        iv: enc.iv,
        authTag: enc.authTag,
        algorithm: enc.algorithm,
        keyVersion: enc.keyVersion,
      };
      provider.secretMask = enc.mask;
    } catch (err) {
      if (err instanceof EncryptionConfigError) {
        res.status(503).json({
          error:
            'Cannot rotate API key: ENCRYPTION_KEY is missing or invalid on the server.',
        });
        return;
      }
      res.status(500).json({ error: 'Failed to encrypt API key securely.' });
      return;
    }
  }
  provider.updatedAt = new Date().toISOString();
  logSystem('info', 'providers', `Updated API provider ${provider.name}.`, req.user!.email);
  const { encryptedSecret: _omit, ...safe } = provider;
  res.json({
    provider: {
      ...safe,
      encryptionAlgorithm: _omit?.algorithm ?? null,
      keyVersion: _omit?.keyVersion ?? null,
    },
  });
});

app.delete('/api/admin/providers/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const idx = store.apiProviders.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Provider not found.' });
    return;
  }
  if (store.apiProviders[idx].managedByEnv) {
    res.status(400).json({ error: 'Built-in environment-managed providers cannot be deleted.' });
    return;
  }
  const [removed] = store.apiProviders.splice(idx, 1);
  logSystem('info', 'providers', `Deleted API provider ${removed.name}.`, req.user!.email);
  res.json({ ok: true });
});

app.post('/api/admin/providers/:id/test', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const provider = store.apiProviders.find((p) => p.id === req.params.id);
  if (!provider) {
    res.status(404).json({ error: 'Provider not found.' });
    return;
  }
  const start = Date.now();
  if (provider.id === 'prov-gemini') {
    const ok = Boolean(aiClient);
    provider.lastTestedAt = new Date().toISOString();
    provider.lastTestStatus = ok ? 'ok' : 'error';
    provider.lastTestMessage = ok
      ? 'GEMINI_API_KEY is present and Gemini client is ready.'
      : 'GEMINI_API_KEY is missing from server environment secrets.';
    res.json({ ok, status: provider.lastTestStatus, message: provider.lastTestMessage, latencyMs: Date.now() - start });
    return;
  }
  if (provider.id === 'prov-s3') {
    if (!s3Client || !s3Bucket) {
      provider.lastTestedAt = new Date().toISOString();
      provider.lastTestStatus = 'error';
      provider.lastTestMessage =
        'Missing AWS_S3_BUCKET, AWS_ACCESS_KEY_ID, or AWS_SECRET_ACCESS_KEY in Settings > Secrets.';
      res.json({
        ok: false,
        status: 'error',
        message: provider.lastTestMessage,
        latencyMs: Date.now() - start,
      });
      return;
    }
    try {
      await s3Client.send(new HeadBucketCommand({ Bucket: s3Bucket }));
      const latencyMs = Date.now() - start;
      provider.lastTestedAt = new Date().toISOString();
      provider.lastTestStatus = 'ok';
      provider.lastTestMessage = `Connected to S3 bucket ${s3Bucket} in ${latencyMs} ms.`;
      res.json({ ok: true, status: 'ok', message: provider.lastTestMessage, latencyMs });
    } catch (err) {
      const latencyMs = Date.now() - start;
      provider.lastTestedAt = new Date().toISOString();
      provider.lastTestStatus = 'error';
      provider.lastTestMessage = err instanceof Error ? err.message : 'S3 bucket check failed.';
      res.json({ ok: false, status: 'error', message: provider.lastTestMessage, latencyMs });
    }
    return;
  }

  const safeUrl = validateSafeExternalUrl(provider.baseUrl);
  if (!safeUrl) {
    res.status(400).json({ ok: false, error: 'Provider base URL failed safety validation.' });
    return;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(provider.timeoutMs, 6000));
    const resp = await fetch(safeUrl.toString(), { method: 'HEAD', signal: controller.signal });
    clearTimeout(timer);
    const latencyMs = Date.now() - start;
    const ok = resp.status < 500;
    provider.lastTestedAt = new Date().toISOString();
    provider.lastTestStatus = ok ? 'ok' : 'error';
    provider.lastTestMessage = `Reachable (HTTP ${resp.status}) in ${latencyMs} ms.`;
    res.json({ ok, status: provider.lastTestStatus, message: provider.lastTestMessage, latencyMs });
  } catch (err) {
    const latencyMs = Date.now() - start;
    provider.lastTestedAt = new Date().toISOString();
    provider.lastTestStatus = 'error';
    provider.lastTestMessage = err instanceof Error ? err.message : 'Connection failed.';
    res.json({ ok: false, status: 'error', message: provider.lastTestMessage, latencyMs });
  }
});

app.get('/api/admin/logs', requireAdmin, (_req: AuthedRequest, res: Response) => {
  res.json({
    apiLogs: store.apiLogs.slice(0, 120),
    systemLogs: store.systemLogs.slice(0, 120),
  });
});

app.get('/api/admin/analytics', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const byTool = new Map<string, { requests: number; errors: number; avgMs: number; totalMs: number }>();
  for (const log of store.apiLogs) {
    const cur = byTool.get(log.toolSlug) ?? { requests: 0, errors: 0, avgMs: 0, totalMs: 0 };
    cur.requests += 1;
    if (log.statusCode >= 400) cur.errors += 1;
    cur.totalMs += log.responseTimeMs;
    cur.avgMs = Math.round(cur.totalMs / cur.requests);
    byTool.set(log.toolSlug, cur);
  }
  res.json({
    topTools: Array.from(byTool.entries())
      .map(([slug, data]) => ({ slug, ...data }))
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 12),
    totalRequests: store.apiLogs.length,
    errorRate:
      store.apiLogs.length > 0
        ? Number(((store.apiLogs.filter((l) => l.statusCode >= 400).length / store.apiLogs.length) * 100).toFixed(1))
        : 0,
  });
});

app.put('/api/admin/settings', requireAdmin, (req: AuthedRequest, res: Response) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings.' });
    return;
  }
  store.settings = {
    ...store.settings,
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  };
  logSystem('info', 'settings', 'Updated platform settings.', req.user!.email);
  res.json({ settings: store.settings });
});

// 404 handler for unknown /api routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function start(): Promise<void> {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mr.X Tools server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
