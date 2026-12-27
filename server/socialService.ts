/**
 * Mr.X Tools — Authorized Social Media Inspection & Streaming Download Service
 *
 * Designed for full Cloudflare Workers compatibility:
 * - Uses native Web Fetch API (`fetch`, `AbortController`, `URL`, `Headers`)
 * - Streams large media responses via Web `ReadableStream` (zero full-file buffering)
 * - Strictly validates submitted URLs, returned media URLs, and redirect hops (SSRF safe)
 * - Never fabricates mock download URLs or bypasses DRM/private account restrictions
 * - Never logs API keys, tokens, or Authorization headers
 */

import { z } from 'zod';
import { validateSocialUrl, type SocialPlatform } from '../src/lib/toolEngines.ts';

export const SUPPORTED_SOCIAL_PLATFORMS: readonly SocialPlatform[] = [
  'youtube',
  'facebook',
  'instagram',
  'tiktok',
  'x',
  'pinterest',
] as const;

export type SocialErrorCode =
  | 'API_KEY_MISSING'
  | 'API_AUTH_FAILED'
  | 'PROVIDER_UNAVAILABLE'
  | 'UNSUPPORTED_PLATFORM'
  | 'INVALID_URL'
  | 'CONTENT_UNAVAILABLE'
  | 'DOWNLOAD_NOT_AUTHORIZED'
  | 'DOWNLOAD_URL_INVALID'
  | 'DOWNLOAD_TIMEOUT'
  | 'RATE_LIMIT_EXCEEDED';

export interface SocialDownloadOption {
  id: string;
  label: string;
  format: string;
  quality: string;
  mimeType: string;
  fileSizeBytes: number | null;
  downloadUrl: string;
  authorized: boolean;
}

export interface SocialMetadata {
  title: string | null;
  authorName: string | null;
  authorUrl: string | null;
  thumbnailUrl: string | null;
  providerName: string | null;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
}

export interface SocialInspectResult {
  ok: boolean;
  platform: string;
  platformKey: SocialPlatform;
  url: string;
  providerName: string;
  authorized: boolean;
  downloadAuthorized: boolean;
  adapterStatus:
    | 'authorized_download_ready'
    | 'oembed_verified'
    | 'configuration_required'
    | 'auth_failed'
    | 'unavailable';
  errorCode?: SocialErrorCode;
  message?: string;
  downloadNotice?: string;
  policyNote: string;
  metadata?: SocialMetadata;
  downloadOptions: Omit<SocialDownloadOption, 'downloadUrl'>[];
}

export interface AuthorizedProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string | null;
  timeoutMs: number;
  rateLimitPerMinute: number;
}

export interface SocialPlatformRecord {
  id: string;
  platformName: string;
  platformKey: SocialPlatform;
  providerName: string;
  adapterType: 'oembed' | 'official_api' | 'not_configured';
  isActive: boolean;
  policyNote: string;
}

export class SocialApiError extends Error {
  public readonly code: SocialErrorCode;
  public readonly httpStatus: number;
  public readonly platform?: string;

  constructor(code: SocialErrorCode, httpStatus: number, message: string, platform?: string) {
    super(message);
    this.name = 'SocialApiError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.platform = platform;
  }
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_MEDIA_BYTES = 100 * 1024 * 1024; // 100 MB cap
const MAX_REDIRECT_HOPS = 4;

const providerOptionSchema = z.object({
  id: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(120).optional(),
  format: z.string().trim().min(1).max(24).default('mp4'),
  quality: z.string().trim().min(1).max(40).default('original'),
  mimeType: z.string().trim().min(1).max(100).default('video/mp4'),
  fileSizeBytes: z.number().int().nonnegative().nullable().optional(),
  downloadUrl: z.string().trim().min(1).max(2048),
  authorized: z.boolean().default(false),
});

const providerInspectSchema = z.object({
  authorized: z.boolean().default(false),
  title: z.string().nullable().optional(),
  authorName: z.string().nullable().optional(),
  authorUrl: z.string().nullable().optional(),
  thumbnailUrl: z.string().nullable().optional(),
  width: z.number().nullable().optional(),
  height: z.number().nullable().optional(),
  durationSeconds: z.number().nonnegative().nullable().optional(),
  message: z.string().optional(),
  options: z.array(providerOptionSchema).default([]),
});

export function isBlockedMediaHost(hostname: string): boolean {
  const h = hostname.toLowerCase().trim();
  if (!h) return true;
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '[::1]' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export interface MediaUrlValidationOptions {
  /** Only enabled inside isolated local automated tests. Always false in production. */
  allowInsecureLoopback?: boolean;
}

/**
 * Strictly validates a provider-returned media URL before exposing or streaming it.
 */
export function validateAuthorizedMediaUrl(
  rawUrl: string,
  options: MediaUrlValidationOptions = {}
): { valid: true; url: URL } | { valid: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Returned download URL is malformed.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Embedded URL credentials are not permitted.' };
  }

  const isLocalTestAllowed =
    options.allowInsecureLoopback === true &&
    (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');

  if (parsed.protocol !== 'https:') {
    if (!(isLocalTestAllowed && parsed.protocol === 'http:')) {
      return { valid: false, reason: 'Media download URLs must use HTTPS.' };
    }
  }

  if (!isLocalTestAllowed && isBlockedMediaHost(parsed.hostname)) {
    return { valid: false, reason: 'Media download host is blocked by security policy.' };
  }

  return { valid: true, url: parsed };
}

/**
 * Validates and classifies a user-submitted social URL into explicit error codes.
 */
export function classifySubmittedSocialUrl(
  rawUrl: string,
  expectedPlatform?: SocialPlatform
): { normalizedUrl: string; platform: SocialPlatform } {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new SocialApiError('INVALID_URL', 400, 'Please enter a valid public social media URL.');
  }

  const check = validateSocialUrl(rawUrl, expectedPlatform);
  if (!check.valid) {
    if (check.reason && check.reason.startsWith('Unsupported host')) {
      throw new SocialApiError(
        'UNSUPPORTED_PLATFORM',
        400,
        check.reason
      );
    }
    if (check.reason && check.reason.includes('belongs to')) {
      throw new SocialApiError(
        'UNSUPPORTED_PLATFORM',
        400,
        check.reason,
        check.platform ?? undefined
      );
    }
    throw new SocialApiError(
      'INVALID_URL',
      400,
      check.reason || 'Please provide a valid http(s) social media URL.'
    );
  }

  if (!check.platform || !SUPPORTED_SOCIAL_PLATFORMS.includes(check.platform)) {
    throw new SocialApiError(
      'UNSUPPORTED_PLATFORM',
      400,
      'This platform is not supported by Mr.X Tools.'
    );
  }

  return { normalizedUrl: check.normalizedUrl, platform: check.platform };
}

function getOembedEndpoint(platform: SocialPlatform, normalizedUrl: string): string | null {
  switch (platform) {
    case 'youtube':
      return `https://www.youtube.com/oembed?url=${encodeURIComponent(normalizedUrl)}&format=json`;
    case 'x':
      return `https://publish.twitter.com/oembed?url=${encodeURIComponent(normalizedUrl)}`;
    case 'tiktok':
      return `https://www.tiktok.com/oembed?url=${encodeURIComponent(normalizedUrl)}`;
    default:
      return null;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
      throw new SocialApiError(
        'DOWNLOAD_TIMEOUT',
        504,
        `Upstream request timed out after ${Math.round(timeoutMs / 1000)} seconds.`
      );
    }
    throw new SocialApiError(
      'PROVIDER_UNAVAILABLE',
      502,
      'Could not reach the upstream media provider. Please try again later.'
    );
  } finally {
    clearTimeout(timer);
  }
}

function mapProviderHttpError(status: number, providerName: string): SocialApiError {
  if (status === 401 || status === 403) {
    return new SocialApiError(
      'API_AUTH_FAILED',
      502,
      `${providerName} rejected authentication (HTTP ${status}). Check your provider API key.`
    );
  }
  if (status === 404 || status === 410) {
    return new SocialApiError(
      'CONTENT_UNAVAILABLE',
      404,
      'The requested media item is unavailable, private, or has been removed.'
    );
  }
  if (status === 429) {
    return new SocialApiError(
      'RATE_LIMIT_EXCEEDED',
      429,
      `${providerName} rate limit exceeded. Please wait before retrying.`
    );
  }
  return new SocialApiError(
    'PROVIDER_UNAVAILABLE',
    502,
    `${providerName} returned an unexpected error (HTTP ${status}).`
  );
}

/**
 * Resolves a safe download filename with control characters stripped.
 */
export function buildSafeFilename(
  title: string | null | undefined,
  format: string,
  fallbackBase: string
): string {
  const ext = format.toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
  const cleaned = (title || fallbackBase)
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 64);
  return `${cleaned || fallbackBase}.${ext}`;
}

export interface InspectSocialParams {
  rawUrl: string;
  expectedPlatform?: SocialPlatform;
  platformRecord: SocialPlatformRecord;
  authorizedProvider: AuthorizedProviderConfig | null;
  timeoutMs?: number;
  urlOptions?: MediaUrlValidationOptions;
}

/**
 * Full inspection flow:
 * 1. Validate URL & platform.
 * 2. If an authorized download provider is configured, inspect via POST {baseUrl}/inspect.
 * 3. Otherwise query official public oEmbed where supported (never returning fake download URLs).
 */
export async function inspectSocialMedia(
  params: InspectSocialParams
): Promise<{ result: SocialInspectResult; verifiedOptions: SocialDownloadOption[] }> {
  const { normalizedUrl, platform } = classifySubmittedSocialUrl(
    params.rawUrl,
    params.expectedPlatform
  );
  const { platformRecord, authorizedProvider } = params;
  const timeoutMs = params.timeoutMs ?? authorizedProvider?.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (!platformRecord.isActive) {
    throw new SocialApiError(
      'DOWNLOAD_NOT_AUTHORIZED',
      403,
      `${platformRecord.platformName} adapter is currently disabled by an administrator.`,
      platformRecord.platformName
    );
  }

  // Path A: Authorized custom social download provider configured
  if (authorizedProvider) {
    if (!authorizedProvider.apiKey || authorizedProvider.apiKey.trim().length === 0) {
      throw new SocialApiError(
        'API_KEY_MISSING',
        503,
        `Authorized provider "${authorizedProvider.name}" is missing its API key. Configure it in Admin > API Management or environment secrets.`,
        platformRecord.platformName
      );
    }

    const inspectEndpoint = `${authorizedProvider.baseUrl.replace(/\/$/, '')}/inspect`;
    const baseCheck = validateAuthorizedMediaUrl(inspectEndpoint, params.urlOptions);
    if (!baseCheck.valid) {
      throw new SocialApiError(
        'DOWNLOAD_URL_INVALID',
        502,
        `Provider endpoint URL rejected: ${baseCheck.reason}`,
        platformRecord.platformName
      );
    }

    const resp = await fetchWithTimeout(
      inspectEndpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${authorizedProvider.apiKey}`,
        },
        body: JSON.stringify({ url: normalizedUrl, platform }),
        redirect: 'error',
      },
      timeoutMs
    );

    if (!resp.ok) {
      throw mapProviderHttpError(resp.status, authorizedProvider.name);
    }

    let rawJson: unknown;
    try {
      rawJson = await resp.json();
    } catch {
      throw new SocialApiError(
        'PROVIDER_UNAVAILABLE',
        502,
        `${authorizedProvider.name} returned malformed JSON.`,
        platformRecord.platformName
      );
    }

    const parsed = providerInspectSchema.safeParse(rawJson);
    if (!parsed.success) {
      throw new SocialApiError(
        'PROVIDER_UNAVAILABLE',
        502,
        `${authorizedProvider.name} response did not match the expected schema.`,
        platformRecord.platformName
      );
    }

    const data = parsed.data;
    const validOptions: SocialDownloadOption[] = [];
    let rejectedInvalidCount = 0;

    for (const opt of data.options) {
      if (!opt.authorized) continue;
      const mediaCheck = validateAuthorizedMediaUrl(opt.downloadUrl, params.urlOptions);
      if (!mediaCheck.valid) {
        rejectedInvalidCount += 1;
        continue;
      }
      validOptions.push({
        id: opt.id,
        label: opt.label || `${opt.format.toUpperCase()} (${opt.quality})`,
        format: opt.format.toLowerCase(),
        quality: opt.quality,
        mimeType: opt.mimeType,
        fileSizeBytes: opt.fileSizeBytes ?? null,
        downloadUrl: mediaCheck.url.toString(),
        authorized: true,
      });
    }

    const downloadAuthorized = data.authorized && validOptions.length > 0;
    let errorCode: SocialErrorCode | undefined;
    let message = data.message;

    if (!data.authorized) {
      errorCode = 'DOWNLOAD_NOT_AUTHORIZED';
      message =
        message ||
        'This content is not authorized for direct downloading by the configured provider.';
    } else if (validOptions.length === 0) {
      errorCode = rejectedInvalidCount > 0 ? 'DOWNLOAD_URL_INVALID' : 'CONTENT_UNAVAILABLE';
      message =
        rejectedInvalidCount > 0
          ? 'The provider returned an invalid or unsafe download URL that was rejected.'
          : 'No downloadable formats were returned for this media item.';
    }

    return {
      result: {
        ok: true,
        platform: platformRecord.platformName,
        platformKey: platform,
        url: normalizedUrl,
        providerName: authorizedProvider.name,
        authorized: data.authorized,
        downloadAuthorized,
        adapterStatus: downloadAuthorized ? 'authorized_download_ready' : 'unavailable',
        errorCode,
        message,
        policyNote: platformRecord.policyNote,
        metadata: {
          title: data.title ?? null,
          authorName: data.authorName ?? null,
          authorUrl: data.authorUrl ?? null,
          thumbnailUrl: data.thumbnailUrl ?? null,
          providerName: authorizedProvider.name,
          width: data.width ?? null,
          height: data.height ?? null,
          durationSeconds: data.durationSeconds ?? null,
        },
        downloadOptions: validOptions.map(({ downloadUrl: _omit, ...safe }) => safe),
      },
      verifiedOptions: validOptions,
    };
  }

  // Path B: No authorized download provider configured yet -> honest official oEmbed metadata check
  const oembedUrl = getOembedEndpoint(platform, normalizedUrl);
  if (!oembedUrl) {
    return {
      result: {
        ok: false,
        platform: platformRecord.platformName,
        platformKey: platform,
        url: normalizedUrl,
        providerName: platformRecord.providerName,
        authorized: false,
        downloadAuthorized: false,
        adapterStatus: 'configuration_required',
        errorCode: 'API_KEY_MISSING',
        message: `${platformRecord.platformName} requires an authorized social media API provider with a valid API key before inspection or downloading can run.`,
        policyNote: platformRecord.policyNote,
        downloadOptions: [],
      },
      verifiedOptions: [],
    };
  }

  const resp = await fetchWithTimeout(
    oembedUrl,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
    timeoutMs
  );

  if (!resp.ok) {
    if (resp.status === 401 || resp.status === 403 || resp.status === 404) {
      throw new SocialApiError(
        'CONTENT_UNAVAILABLE',
        404,
        `${platformRecord.platformName} item is unavailable, private, or embedding is disabled (HTTP ${resp.status}).`,
        platformRecord.platformName
      );
    }
    if (resp.status === 429) {
      throw new SocialApiError(
        'RATE_LIMIT_EXCEEDED',
        429,
        `${platformRecord.platformName} rate limit exceeded. Please try again later.`,
        platformRecord.platformName
      );
    }
    throw new SocialApiError(
      'PROVIDER_UNAVAILABLE',
      502,
      `Official ${platformRecord.platformName} oEmbed returned HTTP ${resp.status}.`,
      platformRecord.platformName
    );
  }

  let meta: Record<string, unknown>;
  try {
    meta = (await resp.json()) as Record<string, unknown>;
  } catch {
    throw new SocialApiError(
      'PROVIDER_UNAVAILABLE',
      502,
      `Official ${platformRecord.platformName} oEmbed returned invalid JSON.`,
      platformRecord.platformName
    );
  }

  return {
    result: {
      ok: true,
      platform: platformRecord.platformName,
      platformKey: platform,
      url: normalizedUrl,
      providerName: platformRecord.providerName,
      authorized: true,
      downloadAuthorized: false,
      adapterStatus: 'oembed_verified',
      errorCode: 'API_KEY_MISSING',
      message:
        'Public metadata loaded from the official oEmbed endpoint. Direct file downloading is unavailable because no authorized media download provider API key is configured.',
      downloadNotice:
        'Official oEmbed provides metadata only (title, author, thumbnail). To enable authorized downloads for content you own or have permission to save, configure a Social Adapter provider in Admin > API Management or set SOCIAL_DOWNLOAD_PROVIDER_URL and SOCIAL_DOWNLOAD_API_KEY in server secrets.',
      policyNote: platformRecord.policyNote,
      metadata: {
        title: typeof meta.title === 'string' ? meta.title : null,
        authorName: typeof meta.author_name === 'string' ? meta.author_name : null,
        authorUrl: typeof meta.author_url === 'string' ? meta.author_url : null,
        thumbnailUrl: typeof meta.thumbnail_url === 'string' ? meta.thumbnail_url : null,
        providerName:
          typeof meta.provider_name === 'string' ? meta.provider_name : platformRecord.platformName,
        width: typeof meta.width === 'number' ? meta.width : null,
        height: typeof meta.height === 'number' ? meta.height : null,
        durationSeconds: null,
      },
      downloadOptions: [],
    },
    verifiedOptions: [],
  };
}

export interface StreamAuthorizedDownloadParams {
  downloadUrl: string;
  title?: string | null;
  format: string;
  expectedMimeType?: string;
  apiKey?: string | null;
  timeoutMs?: number;
  maxBytes?: number;
  urlOptions?: MediaUrlValidationOptions;
}

/**
 * Fetches an authorized media resource as a Web ReadableStream (never buffers full file into RAM).
 * Validates initial URL and EVERY redirect hop against SSRF / scheme rules.
 */
export async function openAuthorizedMediaStream(
  params: StreamAuthorizedDownloadParams
): Promise<{
  stream: ReadableStream<Uint8Array>;
  contentType: string;
  contentLength: number | null;
  filename: string;
}> {
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = params.maxBytes ?? DEFAULT_MAX_MEDIA_BYTES;

  let currentUrl = params.downloadUrl;
  let hops = 0;

  while (hops <= MAX_REDIRECT_HOPS) {
    const check = validateAuthorizedMediaUrl(currentUrl, params.urlOptions);
    if (!check.valid) {
      throw new SocialApiError('DOWNLOAD_URL_INVALID', 502, check.reason);
    }

    const headers = new Headers();
    // Only forward provider Bearer token to the initial origin (never leak across cross-origin redirects)
    if (hops === 0 && params.apiKey) {
      headers.set('Authorization', `Bearer ${params.apiKey}`);
    }

    const resp = await fetchWithTimeout(
      check.url.toString(),
      {
        method: 'GET',
        headers,
        redirect: 'manual',
      },
      timeoutMs
    );

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      void resp.body?.cancel().catch(() => {});
      if (!location) {
        throw new SocialApiError('DOWNLOAD_URL_INVALID', 502, 'Redirect response missing Location header.');
      }
      try {
        currentUrl = new URL(location, check.url).toString();
      } catch {
        throw new SocialApiError('DOWNLOAD_URL_INVALID', 502, 'Redirect Location header is malformed.');
      }
      hops += 1;
      continue;
    }

    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) {
        throw new SocialApiError(
          'API_AUTH_FAILED',
          502,
          `Download origin rejected access (HTTP ${resp.status}).`
        );
      }
      if (resp.status === 404 || resp.status === 410) {
        throw new SocialApiError(
          'CONTENT_UNAVAILABLE',
          404,
          'Authorized media file is no longer available.'
        );
      }
      if (resp.status === 429) {
        throw new SocialApiError(
          'RATE_LIMIT_EXCEEDED',
          429,
          'Upstream download origin rate limit exceeded.'
        );
      }
      throw new SocialApiError(
        'PROVIDER_UNAVAILABLE',
        502,
        `Upstream download origin returned HTTP ${resp.status}.`
      );
    }

    const lengthHeader = resp.headers.get('content-length');
    const contentLength = lengthHeader ? Number(lengthHeader) : null;
    if (contentLength !== null && (!Number.isFinite(contentLength) || contentLength > maxBytes)) {
      throw new SocialApiError(
        'DOWNLOAD_NOT_AUTHORIZED',
        413,
        `Media file exceeds the maximum permitted download size (${Math.round(maxBytes / (1024 * 1024))} MB).`
      );
    }

    if (!resp.body) {
      throw new SocialApiError('CONTENT_UNAVAILABLE', 502, 'Upstream response returned an empty body.');
    }

    const contentType =
      resp.headers.get('content-type') || params.expectedMimeType || 'application/octet-stream';
    const filename = buildSafeFilename(params.title, params.format, 'mrx_media');

    return {
      stream: resp.body,
      contentType,
      contentLength: contentLength !== null && Number.isFinite(contentLength) ? contentLength : null,
      filename,
    };
  }

  throw new SocialApiError('DOWNLOAD_URL_INVALID', 502, 'Too many redirects while resolving media download URL.');
}
