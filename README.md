# Mr.X Tools

**All Your Digital Tools in One Place.**

Mr.X Tools is a responsive full-stack SaaS utilities platform with 62 working tools across 8 categories, dual Dark/Light mode (Deep Navy, Blue, and Purple identity), authentication with role-based access control, API provider management, firmware database management, and authorized social media lookup adapters.

## Tool Categories (62 Tools)

1. **Mobile Technology Tools (8)**: IMEI Information Checker (Luhn & public TAC), Android Version Information, Phone Specifications Finder, Storage Calculator, RAM Calculator, Internet Speed Test (real HTTP ping/download/upload), Device Compatibility Checker, Firmware Information Database.
2. **Daily Life Tools (8)**: Age Calculator, Date Difference Calculator, Currency Converter (live Frankfurter ECB feed with clear fallback labeling), Unit Converter, Password Generator (Web Crypto CSPRNG + entropy), Invoice Generator (printable PDF), GST/VAT Calculator, Time Zone Converter.
3. **Image Tools (8)**: Image Compressor, Image Resizer, Image Converter, Image Background Remover (local solid-color sampling), Image to PDF, PNG to JPG, JPG to PNG, Image Cropper.
4. **PDF Tools (7)**: PDF Merger, PDF Splitter, PDF Compressor (object streams + metadata cleanup), PDF to Image (preview & metadata), Image to PDF, PDF Converter (JSON report), PDF Page Organizer (reorder/rotate/delete).
5. **Video & Audio Tools (7)**: Video Compressor, Video Trimmer, Video Converter (WebM MediaRecorder), Video to Audio (WAV extraction), Audio Converter (PCM WAV), Audio Trimmer (WAV), Video Metadata Viewer.
6. **Developer Tools (10)**: JSON Formatter, JSON Validator, HTML Formatter, CSS Minifier, JavaScript Minifier, Base64 Encoder/Decoder, URL Encoder/Decoder, QR Code Generator, UUID Generator, Hash Generator (SHA-1/256/384/512).
7. **AI Tools (8)**: Text Generator, Article Writer, Content Rewriter, Translator, YouTube Description Generator, Social Media Caption Generator, Hashtag Generator, Email Writer (powered server-side by `@google/genai` Interactions API).
8. **Social Media Downloader (6 authorized adapters)**: YouTube, Facebook, Instagram, TikTok, X (Twitter), and Pinterest. Validates URLs strictly, queries official public oEmbed endpoints where supported, and never bypasses DRM, private accounts, or platform terms.

## Project Structure

- `server.ts` — Full-stack Express API + Vite dev middleware (`npm run dev`).
- `server/security.ts` — `scrypt` password hashing, AES-256-GCM secret encryption, SSRF host guard, security headers, rate limiting.
- `server/store.ts` — Runtime server store mirroring all 13 relational tables.
- `src/lib/toolRegistry.ts` — Centralized registry for categories and 62 tools.
- `src/lib/toolEngines.ts` — Pure calculation/validation/formatting engines tested by `node:test`.
- `src/lib/toolEngines.test.ts` — Unit tests (`npx --yes tsx --test src/lib/toolEngines.test.ts`).
- `db/migrations/0001_init.sql` — Production Neon PostgreSQL SQL migration covering all 13 tables, constraints, and indexes.
- `worker/index.ts` — Cloudflare Workers entry point (pure Web Standard APIs, zero Node/Express dependencies).
- `wrangler.toml` — Cloudflare Workers + Static Assets deployment configuration (`main = "worker/index.ts"`, SPA fallback, `/api/*` routed to Worker).

## Running Locally

```bash
npm install
npx --yes tsx --test src/lib/toolEngines.test.ts server/crypto.test.ts server/socialService.test.ts worker/index.test.ts
npm run dev
```

## Security Safeguards

- Passwords are hashed server-side with `crypto.scryptSync` and unique per-user salts, verified with `crypto.timingSafeEqual`.
- Bearer session tokens are kept strictly in React memory (never written to `localStorage`).
- API keys for custom third-party providers are encrypted server-side with AES-256-GCM and never returned in full after saving.
- `GEMINI_API_KEY` and AWS S3 credentials are read strictly from server environment variables.
- Request payloads are validated with Zod; external URL checks enforce strict host/scheme allowlists to block private/loopback addresses.

## Deploying to Cloudflare Workers (Frontend + API)

```bash
npm install
npx wrangler@latest login
npx wrangler@latest secret put GEMINI_API_KEY
npx wrangler@latest secret put ENCRYPTION_KEY
# Optional secrets:
# npx wrangler@latest secret put SOCIAL_DOWNLOAD_API_KEY
# npx wrangler@latest secret put NEON_DATABASE_URL
# npx wrangler@latest secret put AWS_ACCESS_KEY_ID
# npx wrangler@latest secret put AWS_SECRET_ACCESS_KEY
npm run deploy:cf
```

Cloudflare Dashboard (Git deploy) settings:
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler@latest deploy`
- Note: Static-only **Cloudflare Pages** builds serve only `./dist` (client-side tools) without `/api/*` routes. Use **Cloudflare Workers** (`wrangler.toml` above) to deploy both the frontend and `/api/*` together.
- Note on stateful auth/admin/file storage: In the preview environment Cloud SQL was declined, so auth/admin/S3 routes run on the Express server (`server.ts`) with in-memory state. In Cloudflare Workers, `/api/auth/*`, `/api/admin/*`, and `/api/files*` return HTTP `501` until connected to Neon PostgreSQL (`db/migrations/0001_init.sql` + `0002_encrypted_secrets.sql`).
