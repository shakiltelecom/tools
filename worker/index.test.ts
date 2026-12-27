import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import worker, { type WorkerEnv } from './index.ts';

function createMockEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    ASSETS: {
      async fetch(req: Request) {
        const u = new URL(req.url);
        return new Response(`ASSET:${u.pathname}`, {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        });
      },
    },
    ...overrides,
  };
}

describe('Cloudflare Worker entry point', () => {
  test('serves /api/health with security headers', async () => {
    const res = await worker.fetch(
      new Request('https://mrx.example.com/api/health'),
      createMockEnv({ ENCRYPTION_KEY: 'a'.repeat(64) })
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    const body = (await res.json()) as {
      ok: boolean;
      service: string;
      encryptionConfigured: boolean;
    };
    assert.equal(body.ok, true);
    assert.equal(body.service, 'mrx-tools-worker');
    assert.equal(body.encryptionConfigured, true);
  });

  test('serves /api/tools, /api/categories, and /api/firmware', async () => {
    const env = createMockEnv();
    const catsRes = await worker.fetch(new Request('https://mrx.example.com/api/categories'), env);
    assert.equal(catsRes.status, 200);
    const cats = (await catsRes.json()) as { categories: unknown[] };
    assert.equal(cats.categories.length, 8);

    const toolsRes = await worker.fetch(
      new Request('https://mrx.example.com/api/tools?category=social'),
      env
    );
    assert.equal(toolsRes.status, 200);
    const tools = (await toolsRes.json()) as { tools: unknown[] };
    assert.equal(tools.tools.length, 6);

    const fwRes = await worker.fetch(
      new Request('https://mrx.example.com/api/firmware?brand=Google'),
      env
    );
    assert.equal(fwRes.status, 200);
    const fw = (await fwRes.json()) as { total: number };
    assert.ok(fw.total >= 1);
  });

  test('serves /api/social/providers and enforces explicit error codes', async () => {
    const env = createMockEnv();
    const provRes = await worker.fetch(
      new Request('https://mrx.example.com/api/social/providers'),
      env
    );
    assert.equal(provRes.status, 200);
    const prov = (await provRes.json()) as {
      ok: boolean;
      downloadProviderConfigured: boolean;
      platforms: unknown[];
    };
    assert.equal(prov.ok, true);
    assert.equal(prov.downloadProviderConfigured, false);
    assert.equal(prov.platforms.length, 6);

    const badRes = await worker.fetch(
      new Request('https://mrx.example.com/api/social/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://example.com/video' }),
      }),
      env
    );
    assert.equal(badRes.status, 400);
    const bad = (await badRes.json()) as { errorCode: string };
    assert.equal(bad.errorCode, 'UNSUPPORTED_PLATFORM');

    const dlRes = await worker.fetch(
      new Request('https://mrx.example.com/api/social/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://www.youtube.com/watch?v=test', platform: 'youtube' }),
      }),
      env
    );
    assert.equal(dlRes.status, 503);
    const dl = (await dlRes.json()) as { errorCode: string };
    assert.equal(dl.errorCode, 'API_KEY_MISSING');
  });

  test('returns JSON 404 for unknown /api/* routes and delegates SPA routes to ASSETS', async () => {
    const env = createMockEnv();
    const notFound = await worker.fetch(
      new Request('https://mrx.example.com/api/does-not-exist'),
      env
    );
    assert.equal(notFound.status, 404);
    assert.ok(notFound.headers.get('content-type')?.includes('application/json'));

    const spa = await worker.fetch(new Request('https://mrx.example.com/social-youtube'), env);
    assert.equal(spa.status, 200);
    assert.equal(await spa.text(), 'ASSET:/social-youtube');
  });

  test('returns 501 clearly for DB-backed routes when Neon binding is not wired', async () => {
    const env = createMockEnv();
    const res = await worker.fetch(
      new Request('https://mrx.example.com/api/auth/me'),
      env
    );
    assert.equal(res.status, 501);
    const body = (await res.json()) as { requiresDatabase: boolean };
    assert.equal(body.requiresDatabase, true);
  });

  test('serves speedtest download across >64KB chunk boundary', async () => {
    const env = createMockEnv();
    const res = await worker.fetch(
      new Request('https://mrx.example.com/api/speedtest/download?kb=128'),
      env
    );
    assert.equal(res.status, 200);
    const buf = await res.arrayBuffer();
    assert.equal(buf.byteLength, 128 * 1024);
  });
});
