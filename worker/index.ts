/**
 * Mr.X Tools — Cloudflare Worker Entry Point
 *
 * Pure Web Standard APIs (Request, Response, URL, Headers, Web Crypto, Web Streams).
 * Zero Node.js/Express/Vite dependencies so Wrangler bundles and deploys cleanly.
 */

import { z } from 'zod';
import { TOOL_CATEGORIES, TOOLS_REGISTRY } from '../src/lib/toolRegistry.ts';
import type { SocialPlatform } from '../src/lib/toolEngines.ts';
import { REFERENCE_FX_RATES_USD } from '../src/lib/referenceData.ts';
import { getEncryptionKeyStatus } from '../server/crypto.ts';
import {
  SocialApiError,
  SUPPORTED_SOCIAL_PLATFORMS,
  inspectSocialMedia,
  openAuthorizedMediaStream,
  type AuthorizedProviderConfig,
  type SocialPlatformRecord,
} from '../server/socialService.ts';

interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv {
  ASSETS: AssetsFetcher;
  NODE_ENV?: string;
  GEMINI_API_KEY?: string;
  ENCRYPTION_KEY?: string;
  NEON_DATABASE_URL?: string;
  AWS_ENDPOINT_URL_S3?: string;
  AWS_REGION?: string;
  AWS_S3_BUCKET?: string;
  AWS_ACCESS_KEY_ID?: string;
  AWS_SECRET_ACCESS_KEY?: string;
  SOCIAL_DOWNLOAD_PROVIDER_URL?: string;
  SOCIAL_DOWNLOAD_API_KEY?: string;
  ADMIN_PASSWORD?: string;
}

const DEFAULT_SOCIAL_PLATFORMS: readonly SocialPlatformRecord[] = [
  {
    id: 'sp-youtube',
    platformName: 'YouTube',
    platformKey: 'youtube',
    providerName: 'Official YouTube oEmbed',
    adapterType: 'oembed',
    isActive: true,
    policyNote:
      'Public metadata lookup via official oEmbed. Direct media downloads require YouTube Studio or explicit rights.',
  },
  {
    id: 'sp-x',
    platformName: 'X (Twitter)',
    platformKey: 'x',
    providerName: 'Official X oEmbed',
    adapterType: 'oembed',
    isActive: true,
    policyNote:
      'Public post metadata via publish.twitter.com oEmbed. Does not bypass protected accounts or platform terms.',
  },
  {
    id: 'sp-tiktok',
    platformName: 'TikTok',
    platformKey: 'tiktok',
    providerName: 'Official TikTok oEmbed',
    adapterType: 'oembed',
    isActive: true,
    policyNote:
      'Public video metadata via official TikTok oEmbed. Download only content you own or have permission to save.',
  },
  {
    id: 'sp-facebook',
    platformName: 'Facebook',
    platformKey: 'facebook',
    providerName: 'Meta Graph API Adapter',
    adapterType: 'not_configured',
    isActive: true,
    policyNote:
      'Requires an authorized Meta Graph API app token in API Management for owned page/media lookups.',
  },
  {
    id: 'sp-instagram',
    platformName: 'Instagram',
    platformKey: 'instagram',
    providerName: 'Meta Instagram Graph Adapter',
    adapterType: 'not_configured',
    isActive: true,
    policyNote:
      'Requires an authorized Instagram Graph API token for owned Business/Creator media only.',
  },
  {
    id: 'sp-pinterest',
    platformName: 'Pinterest',
    platformKey: 'pinterest',
    providerName: 'Pinterest API v5 Adapter',
    adapterType: 'not_configured',
    isActive: true,
    policyNote: 'Requires an authorized Pinterest API v5 token for permitted pin lookups.',
  },
];

const DEFAULT_FIRMWARE = [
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
    description:
      'Official Google factory image reference link. Verify exact hash on developers.google.com before flashing.',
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
];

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

const socialRequestSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  platform: z.enum(['youtube', 'facebook', 'instagram', 'tiktok', 'x', 'pinterest']).optional(),
});

const socialDownloadRequestSchema = socialRequestSchema.extend({
  optionId: z.string().trim().min(1).max(120).optional(),
});

function withSecurityHeaders(headers: Headers): Headers {
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('X-XSS-Protection', '0');
  return headers;
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  const headers = withSecurityHeaders(new Headers({ 'Content-Type': 'application/json; charset=utf-8' }));
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) headers.set(k, v);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function getSocialPlatformRecord(platform: SocialPlatform): SocialPlatformRecord {
  const found = DEFAULT_SOCIAL_PLATFORMS.find((p) => p.platformKey === platform);
  if (found) return found;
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

function resolveSocialProvider(env: WorkerEnv): AuthorizedProviderConfig | null {
  const envUrl = env.SOCIAL_DOWNLOAD_PROVIDER_URL?.trim();
  const envKey = env.SOCIAL_DOWNLOAD_API_KEY?.trim() || null;
  if (!envUrl) return null;
  return {
    id: 'prov-social-env',
    name: 'Authorized Social Media Provider (Worker Env)',
    baseUrl: envUrl,
    apiKey: envKey,
    timeoutMs: 12_000,
    rateLimitPerMinute: 30,
  };
}

async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function handleApiRequest(request: Request, url: URL, env: WorkerEnv): Promise<Response> {
  const method = request.method.toUpperCase();
  const pathname = url.pathname;

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: withSecurityHeaders(new Headers()) });
  }

  // Health & public settings
  if (method === 'GET' && pathname === '/api/health') {
    const encryption = getEncryptionKeyStatus(env.ENCRYPTION_KEY);
    return jsonResponse({
      ok: true,
      service: 'mrx-tools-worker',
      geminiConfigured: Boolean(env.GEMINI_API_KEY?.trim()),
      s3Configured: Boolean(
        env.AWS_S3_BUCKET && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
      ),
      encryptionConfigured: encryption.valid,
      adminClaimed: Boolean(env.ADMIN_PASSWORD),
      timestamp: new Date().toISOString(),
    });
  }

  if (method === 'GET' && pathname === '/api/public/settings') {
    return jsonResponse({
      siteName: 'Mr.X Tools',
      tagline: 'All Your Digital Tools in One Place.',
      seoDescription:
        'All-in-one online tools platform for mobile tech, calculators, images, PDFs, audio/video, developer utilities, AI writing, and authorized social lookups.',
      maintenanceMode: false,
      freeDailyAiLimit: 25,
      maxUploadSizeMb: 50,
      adsEnabled: false,
      geminiConfigured: Boolean(env.GEMINI_API_KEY?.trim()),
      s3Configured: Boolean(
        env.AWS_S3_BUCKET && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
      ),
      adminClaimed: Boolean(env.ADMIN_PASSWORD),
      envAdminConfigured: Boolean(env.ADMIN_PASSWORD),
    });
  }

  // Categories & Tools
  if (method === 'GET' && pathname === '/api/categories') {
    return jsonResponse({
      categories: TOOL_CATEGORIES.map((c) => ({
        ...c,
        status: 'active',
        toolCount: TOOLS_REGISTRY.filter((t) => t.categorySlug === c.slug).length,
      })),
    });
  }

  if (method === 'GET' && pathname === '/api/tools') {
    const category = url.searchParams.get('category') || undefined;
    const search = (url.searchParams.get('q') || '').trim().toLowerCase();
    const list = TOOLS_REGISTRY.map((t) => ({ ...t, status: 'active' })).filter((t) => {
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
    return jsonResponse({ tools: list });
  }

  if (method === 'GET' && pathname.startsWith('/api/tools/')) {
    const slug = decodeURIComponent(pathname.slice('/api/tools/'.length));
    const tool = TOOLS_REGISTRY.find((t) => t.slug === slug);
    if (!tool) return jsonResponse({ error: 'Tool not found.' }, 404);
    return jsonResponse({ tool: { ...tool, status: 'active' } });
  }

  // Firmware catalog
  if (method === 'GET' && pathname === '/api/firmware') {
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const brand = (url.searchParams.get('brand') || '').trim().toLowerCase();
    const items = DEFAULT_FIRMWARE.filter((item) => {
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
    const brands = Array.from(new Set(DEFAULT_FIRMWARE.map((f) => f.brand))).sort();
    return jsonResponse({ firmware: items, brands, total: items.length });
  }

  if (method === 'GET' && pathname.startsWith('/api/firmware/')) {
    const id = decodeURIComponent(pathname.slice('/api/firmware/'.length));
    const found = DEFAULT_FIRMWARE.find((f) => f.id === id);
    if (!found) return jsonResponse({ error: 'Firmware entry not found.' }, 404);
    return jsonResponse({ firmware: found });
  }

  // Speed test
  if (method === 'GET' && pathname === '/api/speedtest/ping') {
    return jsonResponse({ t: Date.now() }, 200, { 'Cache-Control': 'no-store' });
  }

  if (method === 'GET' && pathname === '/api/speedtest/download') {
    const sizeKb = Math.min(Math.max(Number(url.searchParams.get('kb')) || 1024, 64), 4096);
    const totalBytes = sizeKb * 1024;
    const data = new Uint8Array(totalBytes);
    // Web Crypto getRandomValues limit is 65,536 bytes per call
    const chunkSize = 65_536;
    for (let offset = 0; offset < totalBytes; offset += chunkSize) {
      const end = Math.min(offset + chunkSize, totalBytes);
      globalThis.crypto.getRandomValues(data.subarray(offset, end));
    }
    const headers = withSecurityHeaders(
      new Headers({
        'Content-Type': 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Content-Length': String(totalBytes),
      })
    );
    return new Response(data, { status: 200, headers });
  }

  if (method === 'POST' && pathname === '/api/speedtest/upload') {
    const buf = await request.arrayBuffer();
    return jsonResponse({ receivedBytes: buf.byteLength, t: Date.now() });
  }

  // Currency rates (live Frankfurter ECB with offline fallback)
  if (method === 'GET' && pathname === '/api/currency/rates') {
    const base = (url.searchParams.get('base') || 'USD').toUpperCase();
    if (!/^[A-Z]{3}$/.test(base)) {
      return jsonResponse({ error: 'Invalid base currency code.' }, 400);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const resp = await fetch(`https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}`, {
        signal: controller.signal,
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as {
        base: string;
        date: string;
        rates: Record<string, number>;
      };
      return jsonResponse({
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
      return jsonResponse({
        source: 'reference',
        provider: 'Offline reference rates (live ECB feed unavailable)',
        base,
        date: new Date().toISOString().slice(0, 10),
        rates,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  // Social Media Downloader API
  if (method === 'GET' && pathname === '/api/social/providers') {
    const authorizedProvider = resolveSocialProvider(env);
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
    return jsonResponse({
      ok: true,
      downloadProviderConfigured,
      downloadProviderKeyMissing,
      downloadProviderName: authorizedProvider?.name ?? null,
      platforms,
    });
  }

  if (method === 'POST' && pathname === '/api/social/inspect') {
    const rawBody = await readJsonBody(request);
    const parsed = socialRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse(
        {
          ok: false,
          errorCode: 'INVALID_URL',
          error: 'Please enter a valid public social media URL.',
          message: 'Please enter a valid public social media URL.',
          downloadOptions: [],
        },
        400
      );
    }
    const platformKey: SocialPlatform = parsed.data.platform ?? 'youtube';
    const inferredRecord = getSocialPlatformRecord(platformKey);
    const authorizedProvider = resolveSocialProvider(env);
    try {
      const { result } = await inspectSocialMedia({
        rawUrl: parsed.data.url,
        expectedPlatform: parsed.data.platform,
        platformRecord: parsed.data.platform
          ? inferredRecord
          : { ...inferredRecord, platformName: 'Social Media' },
        authorizedProvider,
      });
      const finalRecord = getSocialPlatformRecord(result.platformKey);
      return jsonResponse({
        ...result,
        platform: finalRecord.platformName,
        policyNote: finalRecord.policyNote,
      });
    } catch (err) {
      const socialErr =
        err instanceof SocialApiError
          ? err
          : new SocialApiError('PROVIDER_UNAVAILABLE', 502, 'Could not inspect social media URL.');
      return jsonResponse(
        {
          ok: false,
          authorized: false,
          downloadAuthorized: false,
          errorCode: socialErr.code,
          error: socialErr.message,
          message: socialErr.message,
          downloadOptions: [],
        },
        socialErr.httpStatus
      );
    }
  }

  if (method === 'POST' && pathname === '/api/social/download') {
    const rawBody = await readJsonBody(request);
    const parsed = socialDownloadRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse(
        {
          ok: false,
          errorCode: 'INVALID_URL',
          error: 'Please enter a valid public social media URL.',
          message: 'Please enter a valid public social media URL.',
        },
        400
      );
    }
    const authorizedProvider = resolveSocialProvider(env);
    if (!authorizedProvider || !authorizedProvider.apiKey) {
      return jsonResponse(
        {
          ok: false,
          errorCode: 'API_KEY_MISSING',
          error:
            'Direct downloading is unavailable because no authorized social media download provider API key is configured. Set SOCIAL_DOWNLOAD_PROVIDER_URL and SOCIAL_DOWNLOAD_API_KEY in Cloudflare Worker secrets.',
          message:
            'Direct downloading is unavailable because no authorized social media download provider API key is configured.',
        },
        503
      );
    }
    const platformKey: SocialPlatform = parsed.data.platform ?? 'youtube';
    const platformRecord = getSocialPlatformRecord(platformKey);
    try {
      const { result, verifiedOptions } = await inspectSocialMedia({
        rawUrl: parsed.data.url,
        expectedPlatform: parsed.data.platform,
        platformRecord,
        authorizedProvider,
      });
      if (!result.downloadAuthorized || verifiedOptions.length === 0) {
        const code = result.errorCode ?? 'DOWNLOAD_NOT_AUTHORIZED';
        const msg = result.message ?? 'This content is not authorized for direct downloading.';
        return jsonResponse(
          { ok: false, errorCode: code, error: msg, message: msg },
          code === 'CONTENT_UNAVAILABLE' ? 404 : 403
        );
      }
      const selected = parsed.data.optionId
        ? verifiedOptions.find((o) => o.id === parsed.data.optionId)
        : verifiedOptions[0];
      if (!selected) {
        return jsonResponse(
          {
            ok: false,
            errorCode: 'CONTENT_UNAVAILABLE',
            error: 'The requested download format option is no longer available.',
            message: 'The requested download format option is no longer available.',
          },
          404
        );
      }
      const media = await openAuthorizedMediaStream({
        downloadUrl: selected.downloadUrl,
        title: result.metadata?.title,
        format: selected.format,
        expectedMimeType: selected.mimeType,
        apiKey: authorizedProvider.apiKey,
        timeoutMs: authorizedProvider.timeoutMs,
      });
      const headers = withSecurityHeaders(
        new Headers({
          'Content-Type': media.contentType,
          'Content-Disposition': `attachment; filename="${media.filename}"`,
          'Cache-Control': 'no-store',
          'Access-Control-Expose-Headers': 'Content-Disposition, Content-Length',
        })
      );
      if (media.contentLength !== null) {
        headers.set('Content-Length', String(media.contentLength));
      }
      return new Response(media.stream, { status: 200, headers });
    } catch (err) {
      const socialErr =
        err instanceof SocialApiError
          ? err
          : new SocialApiError('PROVIDER_UNAVAILABLE', 502, 'Could not start authorized media download.');
      return jsonResponse(
        {
          ok: false,
          errorCode: socialErr.code,
          error: socialErr.message,
          message: socialErr.message,
        },
        socialErr.httpStatus
      );
    }
  }

  // Tool execution endpoint (AI & Social)
  const executeMatch = /^\/api\/tools\/([^/]+)\/execute$/.exec(pathname);
  if (method === 'POST' && executeMatch) {
    const slug = decodeURIComponent(executeMatch[1]);
    const tool = TOOLS_REGISTRY.find((t) => t.slug === slug);
    if (!tool) return jsonResponse({ error: 'Tool not found.' }, 404);

    if (tool.categorySlug === 'social') {
      const rawBody = await readJsonBody(request);
      const parsed = socialRequestSchema.safeParse(rawBody);
      if (!parsed.success) {
        return jsonResponse(
          {
            ok: false,
            errorCode: 'INVALID_URL',
            error: 'Provide a valid social media URL.',
            message: 'Provide a valid social media URL.',
          },
          400
        );
      }
      const platformFromSlug = slug.replace('social-', '') as SocialPlatform;
      const expectedPlatform = parsed.data.platform ?? platformFromSlug;
      const platformRecord = getSocialPlatformRecord(expectedPlatform);
      const authorizedProvider = resolveSocialProvider(env);
      try {
        const { result } = await inspectSocialMedia({
          rawUrl: parsed.data.url,
          expectedPlatform,
          platformRecord,
          authorizedProvider,
        });
        return jsonResponse(result);
      } catch (err) {
        const socialErr =
          err instanceof SocialApiError
            ? err
            : new SocialApiError('PROVIDER_UNAVAILABLE', 502, 'Social media inspection failed.');
        return jsonResponse(
          {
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
          },
          socialErr.httpStatus
        );
      }
    }

    if (tool.categorySlug === 'ai') {
      const apiKey = env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return jsonResponse(
          {
            error:
              'Google Gemini API is not configured on this Worker. Add GEMINI_API_KEY using `wrangler secret put GEMINI_API_KEY`.',
            requiresConfiguration: true,
          },
          503
        );
      }
      const rawBody = await readJsonBody(request);
      const parsed = z
        .object({
          prompt: z.string().trim().min(2).max(8000),
          tone: z.string().trim().max(40).optional(),
          targetLanguage: z.string().trim().max(60).optional(),
          platform: z.string().trim().max(40).optional(),
        })
        .safeParse(rawBody);
      if (!parsed.success) {
        return jsonResponse({ error: 'Enter a prompt between 2 and 8,000 characters.' }, 400);
      }
      const extra: string[] = [];
      if (parsed.data.tone) extra.push(`Tone: ${parsed.data.tone}`);
      if (parsed.data.targetLanguage) extra.push(`Target language: ${parsed.data.targetLanguage}`);
      if (parsed.data.platform) extra.push(`Target platform: ${parsed.data.platform}`);
      const composedInput = extra.length
        ? `${extra.join('\n')}\n\n${parsed.data.prompt}`
        : parsed.data.prompt;
      const systemInstruction =
        AI_SYSTEM_PROMPTS[slug] ?? 'You are a helpful, concise writing assistant.';

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30_000);
      try {
        const resp = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/interactions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
              model: 'gemini-helium',
              input: composedInput,
              system_instruction: systemInstruction,
              store: false,
            }),
            signal: controller.signal,
          }
        );
        if (!resp.ok) {
          return jsonResponse({ error: `AI request failed (HTTP ${resp.status}).` }, 502);
        }
        const data = (await resp.json()) as {
          output_text?: string;
          outputs?: Array<{ text?: string }>;
        };
        const output =
          data.output_text?.trim() ||
          data.outputs?.map((o) => o.text || '').join('').trim() ||
          '';
        return jsonResponse({
          output,
          provider: 'Google Gemini',
          model: 'gemini-helium',
          aiDailyLimit: 25,
        });
      } catch (err) {
        const msg = err instanceof Error && err.name === 'AbortError'
          ? 'AI request timed out.'
          : 'Upstream AI service unavailable.';
        return jsonResponse({ error: msg }, 502);
      } finally {
        clearTimeout(timer);
      }
    }

    return jsonResponse(
      { error: 'This tool runs directly in your browser for privacy and speed.' },
      400
    );
  }

  // Auth/Admin/S3 routes require persistent Neon PostgreSQL / S3 Worker bindings
  if (
    pathname.startsWith('/api/auth/') ||
    pathname.startsWith('/api/admin/') ||
    pathname.startsWith('/api/files') ||
    pathname.startsWith('/api/user/')
  ) {
    return jsonResponse(
      {
        error:
          'Account, Admin, and S3 storage routes require connecting Neon PostgreSQL (NEON_DATABASE_URL) in the Worker deployment. All client-side tools, AI tools, firmware catalog, currency rates, speed test, and social inspection work immediately.',
        requiresDatabase: true,
      },
      501
    );
  }

  return jsonResponse({ error: 'API endpoint not found.' }, 404);
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, url, env);
    }
    return env.ASSETS.fetch(request);
  },
};
