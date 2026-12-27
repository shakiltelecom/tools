import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  SocialApiError,
  buildSafeFilename,
  classifySubmittedSocialUrl,
  inspectSocialMedia,
  openAuthorizedMediaStream,
  validateAuthorizedMediaUrl,
  type AuthorizedProviderConfig,
  type SocialPlatformRecord,
} from './socialService.ts';

const YT_PLATFORM: SocialPlatformRecord = {
  id: 'sp-youtube',
  platformName: 'YouTube',
  platformKey: 'youtube',
  providerName: 'Official YouTube oEmbed',
  adapterType: 'oembed',
  isActive: true,
  policyNote: 'Test policy note',
};

const FB_PLATFORM: SocialPlatformRecord = {
  id: 'sp-facebook',
  platformName: 'Facebook',
  platformKey: 'facebook',
  providerName: 'Meta Graph API Adapter',
  adapterType: 'not_configured',
  isActive: true,
  policyNote: 'Requires authorized Meta token',
};

const SAMPLE_BYTES = Buffer.from('FAKE-MP4-AUTHORIZED-STREAM-PAYLOAD-0123456789ABCDEF');
const VALID_API_KEY = 'test-authorized-key-do-not-log';

describe('socialService URL validation & classification', () => {
  test('accepts valid URLs for all 6 supported platforms', () => {
    const cases = [
      ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube'],
      ['https://www.facebook.com/watch/?v=123456', 'facebook'],
      ['https://www.instagram.com/p/C12345/', 'instagram'],
      ['https://www.tiktok.com/@creator/video/123456789', 'tiktok'],
      ['https://x.com/user/status/123456789', 'x'],
      ['https://www.pinterest.com/pin/123456789/', 'pinterest'],
    ] as const;

    for (const [url, expected] of cases) {
      const res = classifySubmittedSocialUrl(url, expected);
      assert.equal(res.platform, expected);
      assert.ok(res.normalizedUrl.startsWith('https://'));
    }
  });

  test('rejects empty and malformed URLs with INVALID_URL', () => {
    assert.throws(
      () => classifySubmittedSocialUrl(''),
      (err: unknown) => err instanceof SocialApiError && err.code === 'INVALID_URL'
    );
    assert.throws(
      () => classifySubmittedSocialUrl('not-a-url'),
      (err: unknown) => err instanceof SocialApiError && err.code === 'INVALID_URL'
    );
    assert.throws(
      () => classifySubmittedSocialUrl('javascript:alert(1)'),
      (err: unknown) => err instanceof SocialApiError && err.code === 'INVALID_URL'
    );
  });

  test('rejects unsupported platforms and mismatched hosts with UNSUPPORTED_PLATFORM', () => {
    assert.throws(
      () => classifySubmittedSocialUrl('https://example.com/video/1'),
      (err: unknown) => err instanceof SocialApiError && err.code === 'UNSUPPORTED_PLATFORM'
    );
    assert.throws(
      () => classifySubmittedSocialUrl('https://www.tiktok.com/@a/video/1', 'youtube'),
      (err: unknown) => err instanceof SocialApiError && err.code === 'UNSUPPORTED_PLATFORM'
    );
  });

  test('blocks unsafe media download URLs (SSRF / non-HTTPS / embedded credentials)', () => {
    const blocked = [
      'http://cdn.example.com/file.mp4',
      'javascript:alert(1)',
      'file:///etc/passwd',
      'https://localhost/file.mp4',
      'https://127.0.0.1/file.mp4',
      'https://169.254.169.254/latest/meta-data/',
      'https://10.0.0.5/internal.mp4',
      'https://172.16.0.10/internal.mp4',
      'https://192.168.1.50/internal.mp4',
      'https://user:pass@cdn.example.com/file.mp4',
    ];
    for (const url of blocked) {
      const check = validateAuthorizedMediaUrl(url);
      assert.equal(check.valid, false, `Expected URL to be blocked: ${url}`);
    }
    const ok = validateAuthorizedMediaUrl('https://cdn.example.com/video/authorized.mp4');
    assert.equal(ok.valid, true);
  });

  test('sanitizes download filenames safely', () => {
    assert.equal(
      buildSafeFilename('My Video: Demo / 2026! \r\n', 'mp4', 'fallback'),
      'My_Video_Demo_2026.mp4'
    );
    assert.equal(buildSafeFilename('', 'webm', 'mrx_media'), 'mrx_media.webm');
  });
});

describe('socialService end-to-end inspection & streaming download (local authorized test server)', () => {
  let server: http.Server;
  let baseUrl: string;
  let lastRedirectAuthHeader: string | undefined;

  before(async () => {
    server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');

      if (req.method === 'POST' && reqUrl.pathname === '/inspect') {
        const auth = req.headers.authorization;
        if (auth !== `Bearer ${VALID_API_KEY}`) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Unauthorized' }));
          return;
        }
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          const payload = JSON.parse(body || '{}') as { url?: string };
          const target = payload.url || '';

          if (target.includes('mode=notfound')) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Not found' }));
            return;
          }
          if (target.includes('mode=ratelimit')) {
            res.writeHead(429, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Rate limit' }));
            return;
          }
          if (target.includes('mode=error')) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Server error' }));
            return;
          }
          if (target.includes('mode=timeout')) {
            setTimeout(() => {
              if (!res.writableEnded) {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ authorized: false, options: [] }));
              }
            }, 600);
            return;
          }
          if (target.includes('mode=unauthorized')) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                authorized: false,
                title: 'Private Video',
                options: [],
              })
            );
            return;
          }
          if (target.includes('mode=badurl')) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                authorized: true,
                title: 'Unsafe Link',
                options: [
                  {
                    id: 'bad-1',
                    format: 'mp4',
                    quality: '720p',
                    mimeType: 'video/mp4',
                    downloadUrl: 'http://169.254.169.254/latest/meta-data/',
                    authorized: true,
                  },
                ],
              })
            );
            return;
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              authorized: true,
              title: 'Authorized Demo Clip',
              authorName: 'Mr.X Creator',
              width: 1280,
              height: 720,
              durationSeconds: 42,
              options: [
                {
                  id: 'mp4-720',
                  label: 'MP4 Video (720p)',
                  format: 'mp4',
                  quality: '720p',
                  mimeType: 'video/mp4',
                  fileSizeBytes: SAMPLE_BYTES.length,
                  downloadUrl: `${baseUrl}/media/sample.mp4`,
                  authorized: true,
                },
              ],
            })
          );
        });
        return;
      }

      if (req.method === 'GET' && reqUrl.pathname === '/media/sample.mp4') {
        res.writeHead(200, {
          'Content-Type': 'video/mp4',
          'Content-Length': String(SAMPLE_BYTES.length),
        });
        res.end(SAMPLE_BYTES);
        return;
      }

      if (req.method === 'GET' && reqUrl.pathname === '/media/oversized.mp4') {
        res.writeHead(200, {
          'Content-Type': 'video/mp4',
          'Content-Length': String(200 * 1024 * 1024),
        });
        res.end();
        return;
      }

      if (req.method === 'GET' && reqUrl.pathname === '/media/redirect-ssrf') {
        res.writeHead(302, { Location: 'http://169.254.169.254/secret' });
        res.end();
        return;
      }

      if (req.method === 'GET' && reqUrl.pathname === '/media/redirect-safe') {
        res.writeHead(302, { Location: `${baseUrl}/media/redirect-target` });
        res.end();
        return;
      }

      if (req.method === 'GET' && reqUrl.pathname === '/media/redirect-target') {
        lastRedirectAuthHeader = req.headers.authorization;
        res.writeHead(200, {
          'Content-Type': 'video/mp4',
          'Content-Length': String(SAMPLE_BYTES.length),
        });
        res.end(SAMPLE_BYTES);
        return;
      }

      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  });

  const makeProvider = (apiKey: string | null): AuthorizedProviderConfig => ({
    id: 'prov-test',
    name: 'Local Authorized Test Provider',
    baseUrl,
    apiKey,
    timeoutMs: 2000,
    rateLimitPerMinute: 60,
  });

  test('returns API_KEY_MISSING when authorized provider lacks API key', async () => {
    await assert.rejects(
      () =>
        inspectSocialMedia({
          rawUrl: 'https://www.youtube.com/watch?v=test123',
          expectedPlatform: 'youtube',
          platformRecord: YT_PLATFORM,
          authorizedProvider: makeProvider(null),
          urlOptions: { allowInsecureLoopback: true },
        }),
      (err: unknown) => err instanceof SocialApiError && err.code === 'API_KEY_MISSING'
    );
  });

  test('returns API_KEY_MISSING for non-oEmbed platform when no provider configured', async () => {
    const { result, verifiedOptions } = await inspectSocialMedia({
      rawUrl: 'https://www.facebook.com/watch/?v=123',
      expectedPlatform: 'facebook',
      platformRecord: FB_PLATFORM,
      authorizedProvider: null,
    });
    assert.equal(result.ok, false);
    assert.equal(result.downloadAuthorized, false);
    assert.equal(result.errorCode, 'API_KEY_MISSING');
    assert.equal(verifiedOptions.length, 0);
  });

  test('returns API_AUTH_FAILED on invalid API key', async () => {
    await assert.rejects(
      () =>
        inspectSocialMedia({
          rawUrl: 'https://www.youtube.com/watch?v=test123',
          expectedPlatform: 'youtube',
          platformRecord: YT_PLATFORM,
          authorizedProvider: makeProvider('wrong-key'),
          urlOptions: { allowInsecureLoopback: true },
        }),
      (err: unknown) => err instanceof SocialApiError && err.code === 'API_AUTH_FAILED'
    );
  });

  test('maps provider 404, 429, 500, and timeout to explicit error codes', async () => {
    const cases: Array<[string, string, number]> = [
      ['https://www.youtube.com/watch?v=1&mode=notfound', 'CONTENT_UNAVAILABLE', 2000],
      ['https://www.youtube.com/watch?v=1&mode=ratelimit', 'RATE_LIMIT_EXCEEDED', 2000],
      ['https://www.youtube.com/watch?v=1&mode=error', 'PROVIDER_UNAVAILABLE', 2000],
      ['https://www.youtube.com/watch?v=1&mode=timeout', 'DOWNLOAD_TIMEOUT', 120],
    ];
    for (const [url, expectedCode, timeoutMs] of cases) {
      await assert.rejects(
        () =>
          inspectSocialMedia({
            rawUrl: url,
            expectedPlatform: 'youtube',
            platformRecord: YT_PLATFORM,
            authorizedProvider: makeProvider(VALID_API_KEY),
            timeoutMs,
            urlOptions: { allowInsecureLoopback: true },
          }),
        (err: unknown) => err instanceof SocialApiError && err.code === expectedCode,
        `Expected ${expectedCode} for ${url}`
      );
    }
  });

  test('returns DOWNLOAD_NOT_AUTHORIZED when provider marks item unauthorized', async () => {
    const { result, verifiedOptions } = await inspectSocialMedia({
      rawUrl: 'https://www.youtube.com/watch?v=1&mode=unauthorized',
      expectedPlatform: 'youtube',
      platformRecord: YT_PLATFORM,
      authorizedProvider: makeProvider(VALID_API_KEY),
      urlOptions: { allowInsecureLoopback: true },
    });
    assert.equal(result.downloadAuthorized, false);
    assert.equal(result.errorCode, 'DOWNLOAD_NOT_AUTHORIZED');
    assert.equal(verifiedOptions.length, 0);
  });

  test('rejects unsafe provider-returned downloadUrl in production mode', async () => {
    const { result, verifiedOptions } = await inspectSocialMedia({
      rawUrl: 'https://www.youtube.com/watch?v=1&mode=badurl',
      expectedPlatform: 'youtube',
      platformRecord: YT_PLATFORM,
      authorizedProvider: makeProvider(VALID_API_KEY),
      urlOptions: { allowInsecureLoopback: true },
    });
    // Wait: allowInsecureLoopback only permits localhost/127.0.0.1, NOT 169.254.169.254
    assert.equal(result.downloadAuthorized, false);
    assert.equal(result.errorCode, 'DOWNLOAD_URL_INVALID');
    assert.equal(verifiedOptions.length, 0);
  });

  test('performs full authorized inspection and streams exact media bytes end-to-end', async () => {
    const { result, verifiedOptions } = await inspectSocialMedia({
      rawUrl: 'https://www.youtube.com/watch?v=demo123',
      expectedPlatform: 'youtube',
      platformRecord: YT_PLATFORM,
      authorizedProvider: makeProvider(VALID_API_KEY),
      urlOptions: { allowInsecureLoopback: true },
    });

    assert.equal(result.ok, true);
    assert.equal(result.downloadAuthorized, true);
    assert.equal(result.downloadOptions.length, 1);
    assert.equal('downloadUrl' in result.downloadOptions[0], false); // never leak raw upstream URL to client
    assert.equal(verifiedOptions.length, 1);

    const media = await openAuthorizedMediaStream({
      downloadUrl: verifiedOptions[0].downloadUrl,
      title: result.metadata?.title,
      format: verifiedOptions[0].format,
      expectedMimeType: verifiedOptions[0].mimeType,
      apiKey: VALID_API_KEY,
      urlOptions: { allowInsecureLoopback: true },
    });

    assert.equal(media.contentType, 'video/mp4');
    assert.equal(media.contentLength, SAMPLE_BYTES.length);
    assert.equal(media.filename, 'Authorized_Demo_Clip.mp4');

    const chunks: Uint8Array[] = [];
    const reader = media.stream.getReader();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    const received = Buffer.concat(chunks.map((c) => Buffer.from(c)));
    assert.deepEqual(received, SAMPLE_BYTES);
  });

  test('blocks redirect hops to metadata IP and strips Bearer token on redirects', async () => {
    await assert.rejects(
      () =>
        openAuthorizedMediaStream({
          downloadUrl: `${baseUrl}/media/redirect-ssrf`,
          format: 'mp4',
          apiKey: VALID_API_KEY,
          urlOptions: { allowInsecureLoopback: true },
        }),
      (err: unknown) => err instanceof SocialApiError && err.code === 'DOWNLOAD_URL_INVALID'
    );

    const media = await openAuthorizedMediaStream({
      downloadUrl: `${baseUrl}/media/redirect-safe`,
      format: 'mp4',
      apiKey: VALID_API_KEY,
      urlOptions: { allowInsecureLoopback: true },
    });
    await media.stream.cancel();
    assert.equal(lastRedirectAuthHeader, undefined);
  });

  test('rejects oversized Content-Length before streaming', async () => {
    await assert.rejects(
      () =>
        openAuthorizedMediaStream({
          downloadUrl: `${baseUrl}/media/oversized.mp4`,
          format: 'mp4',
          apiKey: VALID_API_KEY,
          maxBytes: 1024 * 1024,
          urlOptions: { allowInsecureLoopback: true },
        }),
      (err: unknown) => err instanceof SocialApiError && err.code === 'DOWNLOAD_NOT_AUTHORIZED'
    );
  });
});
