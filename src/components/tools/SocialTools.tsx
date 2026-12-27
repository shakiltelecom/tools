import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Loader2,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { formatBytes, validateSocialUrl, type SocialPlatform } from '../../lib/toolEngines';
import { useApp } from '../../context/AppContext';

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

interface SocialDownloadOption {
  id: string;
  label: string;
  format: string;
  quality: string;
  mimeType: string;
  fileSizeBytes: number | null;
  authorized: boolean;
}

interface SocialInspectResponse {
  ok: boolean;
  platform: string;
  platformKey?: SocialPlatform;
  url: string;
  providerName?: string;
  authorized: boolean;
  downloadAuthorized: boolean;
  adapterStatus: string;
  errorCode?: SocialErrorCode;
  error?: string;
  message?: string;
  downloadNotice?: string;
  policyNote?: string;
  metadata?: {
    title: string | null;
    authorName: string | null;
    authorUrl: string | null;
    thumbnailUrl: string | null;
    providerName: string | null;
    width: number | null;
    height: number | null;
    durationSeconds: number | null;
  };
  downloadOptions: SocialDownloadOption[];
}

interface ProviderPlatformStatus {
  id: string;
  platformKey: SocialPlatform;
  platformName: string;
  providerName: string;
  adapterType: string;
  isActive: boolean;
  metadataInspectionAvailable: boolean;
  downloadEnabled: boolean;
  errorCode?: SocialErrorCode;
  policyNote: string;
}

interface ProvidersResponse {
  ok: boolean;
  downloadProviderConfigured: boolean;
  downloadProviderKeyMissing: boolean;
  downloadProviderName: string | null;
  platforms: ProviderPlatformStatus[];
}

const ERROR_CODE_LABELS: Record<SocialErrorCode, string> = {
  API_KEY_MISSING: 'API_KEY_MISSING — Provider API key is not configured on the server.',
  API_AUTH_FAILED: 'API_AUTH_FAILED — Provider rejected authentication credentials.',
  PROVIDER_UNAVAILABLE: 'PROVIDER_UNAVAILABLE — Upstream media provider could not be reached.',
  UNSUPPORTED_PLATFORM: 'UNSUPPORTED_PLATFORM — This URL or platform is not supported.',
  INVALID_URL: 'INVALID_URL — Please enter a valid public http(s) social media URL.',
  CONTENT_UNAVAILABLE: 'CONTENT_UNAVAILABLE — Media item is private, removed, or unavailable.',
  DOWNLOAD_NOT_AUTHORIZED: 'DOWNLOAD_NOT_AUTHORIZED — Downloading this item is not authorized.',
  DOWNLOAD_URL_INVALID: 'DOWNLOAD_URL_INVALID — Returned media URL failed security validation.',
  DOWNLOAD_TIMEOUT: 'DOWNLOAD_TIMEOUT — The upstream request timed out. Please retry.',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED — Too many requests. Please wait before retrying.',
};

function parseFilenameFromHeader(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const quoted = /filename="([^"]+)"/i.exec(header);
  if (quoted?.[1]) return quoted[1];
  const bare = /filename=([^;]+)/i.exec(header);
  if (bare?.[1]) return bare[1].trim();
  return fallback;
}

function formatDuration(seconds: number | null | undefined): string | null {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const PLATFORM_DISPLAY_LABELS: Record<SocialPlatform, string> = {
  youtube: 'YouTube',
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  x: 'X (Twitter)',
  pinterest: 'Pinterest',
};

export function SocialToolRunner({ slug }: { slug: string }) {
  const { token, notify } = useApp();
  const platform = slug.replace('social-', '') as SocialPlatform;
  const platformLabel = PLATFORM_DISPLAY_LABELS[platform] ?? platform;

  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<SocialErrorCode | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [result, setResult] = useState<SocialInspectResponse | null>(null);
  const [providerStatus, setProviderStatus] = useState<ProvidersResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/social/providers')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ProvidersResponse | null) => {
        if (active && data?.ok) {
          setProviderStatus(data);
        }
      })
      .catch(() => {
        // Silent fallback — inspect endpoint will still return exact error codes
      });
    return () => {
      active = false;
    };
  }, []);

  const currentPlatformStatus = providerStatus?.platforms.find(
    (p) => p.platformKey === platform
  );
  const clientCheck = url.trim() ? validateSocialUrl(url, platform) : null;

  const clearError = () => {
    setErrorCode(null);
    setErrorMessage('');
  };

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setResult(null);

    const check = validateSocialUrl(url, platform);
    if (!check.valid) {
      const code: SocialErrorCode =
        check.reason && (check.reason.startsWith('Unsupported host') || check.reason.includes('belongs to'))
          ? 'UNSUPPORTED_PLATFORM'
          : 'INVALID_URL';
      setErrorCode(code);
      setErrorMessage(check.reason || 'Please enter a valid public URL.');
      return;
    }

    setLoading(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const resp = await fetch('/api/social/inspect', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url: check.normalizedUrl, platform }),
      });

      const data = (await resp.json().catch(() => null)) as SocialInspectResponse | null;
      if (!resp.ok || !data) {
        const code = data?.errorCode ?? (resp.status === 429 ? 'RATE_LIMIT_EXCEEDED' : 'PROVIDER_UNAVAILABLE');
        setErrorCode(code);
        setErrorMessage(
          data?.message || data?.error || `Inspection failed (HTTP ${resp.status}).`
        );
        return;
      }

      setResult(data);
      if (!data.ok && data.errorCode) {
        setErrorCode(data.errorCode);
        setErrorMessage(data.message || data.error || 'Media could not be inspected.');
      }
    } catch {
      setErrorCode('PROVIDER_UNAVAILABLE');
      setErrorMessage('Network error while contacting the inspection endpoint.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (option: SocialDownloadOption) => {
    if (!result?.downloadAuthorized || !option.authorized) {
      setErrorCode('DOWNLOAD_NOT_AUTHORIZED');
      setErrorMessage('Direct download is not authorized for this media option.');
      return;
    }
    clearError();
    setDownloadingId(option.id);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const resp = await fetch('/api/social/download', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          url: result.url,
          platform: result.platformKey ?? platform,
          optionId: option.id,
        }),
      });

      const contentType = resp.headers.get('content-type') || '';
      if (!resp.ok || contentType.includes('application/json')) {
        const errPayload = (await resp.json().catch(() => null)) as {
          errorCode?: SocialErrorCode;
          error?: string;
          message?: string;
        } | null;
        const code =
          errPayload?.errorCode ??
          (resp.status === 429
            ? 'RATE_LIMIT_EXCEEDED'
            : resp.status === 504
              ? 'DOWNLOAD_TIMEOUT'
              : 'PROVIDER_UNAVAILABLE');
        setErrorCode(code);
        setErrorMessage(
          errPayload?.message || errPayload?.error || `Download failed (HTTP ${resp.status}).`
        );
        return;
      }

      const blob = await resp.blob();
      const fallbackName = `mrx_${platform}.${option.format || 'mp4'}`;
      const filename = parseFilenameFromHeader(
        resp.headers.get('content-disposition'),
        fallbackName
      );

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      notify(`Downloaded ${filename}`, 'success');
    } catch {
      setErrorCode('PROVIDER_UNAVAILABLE');
      setErrorMessage('Network error while streaming the media download.');
    } finally {
      setDownloadingId(null);
    }
  };

  const durationText = formatDuration(result?.metadata?.durationSeconds);

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 p-4 rounded-xl border border-[#1877F2]/25 bg-[#E7F3FF] dark:bg-[#1877F2]/15 text-xs sm:text-sm text-[#0f4ca0] dark:text-[#b7d6ff] leading-relaxed">
        <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
        <p>
          Authorized provider adapter only. Use only for content you own or have explicit permission to save. Private accounts, DRM, and platform terms restrictions are never bypassed.
        </p>
      </div>

      {providerStatus && !providerStatus.downloadProviderConfigured && (
        <div
          role="status"
          className="flex items-start gap-3 p-4 rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 text-xs sm:text-sm text-amber-900 dark:text-amber-200 leading-relaxed"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold">
              Direct downloads require an authorized provider API key (
              <span className="font-mono text-xs">API_KEY_MISSING</span>)
            </p>
            <p className="text-xs opacity-90">
              {currentPlatformStatus?.metadataInspectionAvailable
                ? `Public ${platformLabel} metadata inspection via official oEmbed is active, but direct file downloading is disabled until a Social Adapter provider with an API key is configured in Admin > API Management or server environment secrets.`
                : `${platformLabel} inspection and downloading are disabled until an authorized provider API key is configured in Admin > API Management or server environment secrets.`}
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleInspect} className="space-y-3" noValidate>
        <label
          htmlFor="social-url"
          className="block text-sm font-medium text-[#1c1e21] dark:text-[#e4e6eb]"
        >
          Public {platformLabel} URL
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="social-url"
            type="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (errorCode === 'INVALID_URL' || errorCode === 'UNSUPPORTED_PLATFORM') {
                clearError();
              }
            }}
            placeholder={`Paste a valid ${platform} URL (https://...)`}
            className="flex-1 px-4 py-2.5 rounded-xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#18191a] text-[#1c1e21] dark:text-[#e4e6eb] text-sm focus:outline-none focus:ring-2 focus:ring-[#1877F2]/40"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer whitespace-nowrap transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{loading ? 'Inspecting...' : 'Inspect Media'}</span>
          </button>
        </div>
        {clientCheck && !clientCheck.valid && !errorCode && (
          <p className="text-xs text-red-600 dark:text-red-400">{clientCheck.reason}</p>
        )}
      </form>

      {errorCode && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-red-200 dark:border-red-800/80 bg-red-50 dark:bg-red-950/50 text-sm text-red-800 dark:text-red-200 space-y-1"
        >
          <p className="font-mono text-xs font-semibold">
            {ERROR_CODE_LABELS[errorCode]}
          </p>
          {errorMessage && <p className="text-xs sm:text-sm leading-relaxed">{errorMessage}</p>}
        </div>
      )}

      {result && result.ok && (
        <div className="p-5 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#1c1e21] dark:text-[#e4e6eb]">
                {result.platform}
              </h3>
              <p className="text-xs text-[#65676b] dark:text-[#b0b3b8]">
                Provider: {result.providerName || 'Official Adapter'} ·{' '}
                {result.downloadAuthorized
                  ? 'Authorized downloads ready'
                  : 'Metadata only (download unavailable)'}
              </p>
            </div>
            <a
              href={result.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1877F2] dark:text-[#4599ff] hover:underline"
            >
              <span>Open Original</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {result.metadata && (
            <div className="flex flex-col sm:flex-row gap-4 items-start">
              {result.metadata.thumbnailUrl && (
                <img
                  src={result.metadata.thumbnailUrl}
                  alt={result.metadata.title || 'Media thumbnail'}
                  referrerPolicy="no-referrer"
                  className="w-full sm:w-48 h-28 object-cover rounded-xl border border-[#dadde1] dark:border-[#3a3b3c] bg-[#f0f2f5] dark:bg-[#18191a]"
                />
              )}
              <div className="space-y-1 text-sm min-w-0">
                <p className="font-semibold text-[#1c1e21] dark:text-[#e4e6eb] break-words">
                  {result.metadata.title || 'Public Media Item'}
                </p>
                {result.metadata.authorName && (
                  <p className="text-[#65676b] dark:text-[#b0b3b8]">
                    Creator: {result.metadata.authorName}
                  </p>
                )}
                <div className="flex flex-wrap gap-3 text-xs font-mono text-[#65676b] dark:text-[#b0b3b8]">
                  {result.metadata.width && result.metadata.height && (
                    <span>
                      {result.metadata.width} × {result.metadata.height}
                    </span>
                  )}
                  {durationText && <span>Duration: {durationText}</span>}
                </div>
              </div>
            </div>
          )}

          {result.downloadAuthorized && result.downloadOptions.length > 0 ? (
            <div className="space-y-2.5 pt-2 border-t border-[#dadde1] dark:border-[#3a3b3c]">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#65676b] dark:text-[#b0b3b8]">
                Authorized Download Options
              </p>
              <div className="space-y-2">
                {result.downloadOptions.map((option) => (
                  <div
                    key={option.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-[#dadde1] dark:border-[#3a3b3c] bg-[#f7f8fa] dark:bg-[#18191a]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#1c1e21] dark:text-[#e4e6eb]">
                        {option.label}
                      </p>
                      <p className="text-xs font-mono text-[#65676b] dark:text-[#b0b3b8]">
                        {option.format.toUpperCase()} · {option.quality}
                        {option.fileSizeBytes ? ` · ${formatBytes(option.fileSizeBytes)}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={downloadingId !== null}
                      onClick={() => handleDownload(option)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap transition-colors"
                    >
                      {downloadingId === option.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      <span>{downloadingId === option.id ? 'Downloading...' : 'Download'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            result.errorCode &&
            !errorCode && (
              <div className="p-3.5 rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/35 text-xs sm:text-sm text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-mono text-xs font-semibold">{result.errorCode}</p>
                {result.message && <p>{result.message}</p>}
              </div>
            )
          )}

          {result.downloadNotice && (
            <p className="text-xs text-[#65676b] dark:text-[#b0b3b8] leading-relaxed">
              {result.downloadNotice}
            </p>
          )}
          {result.policyNote && (
            <p className="text-xs text-[#65676b] dark:text-[#b0b3b8] border-t border-[#dadde1] dark:border-[#3a3b3c] pt-3">
              Policy: {result.policyNote}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
