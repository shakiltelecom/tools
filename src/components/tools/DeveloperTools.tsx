import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, RefreshCw } from 'lucide-react';
import {
  decodeBase64Utf8,
  encodeBase64Utf8,
  formatBytes,
  formatHtml,
  minifyCss,
  minifyJs,
  processJson,
} from '../../lib/toolEngines';
import { CopyButton, downloadText } from '../ui/Icon';

export function DeveloperToolRunner({ slug }: { slug: string }) {
  switch (slug) {
    case 'json-formatter':
    case 'json-validator':
      return <JsonTool validatorOnly={slug === 'json-validator'} />;
    case 'html-formatter':
      return <HtmlFormatterTool />;
    case 'css-minifier':
      return <MinifierTool kind="css" />;
    case 'js-minifier':
      return <MinifierTool kind="js" />;
    case 'base64-codec':
      return <Base64Tool />;
    case 'url-codec':
      return <UrlCodecTool />;
    case 'qr-code-generator':
      return <QrCodeTool />;
    case 'uuid-generator':
      return <UuidTool />;
    case 'hash-generator':
      return <HashTool />;
    default:
      return null;
  }
}

function JsonTool({ validatorOnly }: { validatorOnly: boolean }) {
  const [input, setInput] = useState(
    '{"platform":"Mr.X Tools","version":1,"categories":["mobile","daily","developer","ai"],"active":true}'
  );
  const [indent, setIndent] = useState(2);
  const [sortKeys, setSortKeys] = useState(false);
  const [minifiedView, setMinifiedView] = useState(false);

  const analysis = processJson(input, indent, sortKeys);
  const output = analysis.valid ? (minifiedView ? analysis.minified : analysis.formatted) : '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {!validatorOnly && (
            <>
              <select
                aria-label="Indentation spaces"
                value={indent}
                onChange={(e) => setIndent(Number(e.target.value))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-xs"
              >
                <option value={2}>2 spaces</option>
                <option value={4}>4 spaces</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={sortKeys}
                  onChange={(e) => setSortKeys(e.target.checked)}
                  className="accent-blue-600"
                />
                <span>Sort keys</span>
              </label>
              <button
                type="button"
                onClick={() => setMinifiedView((v) => !v)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-navy-800 cursor-pointer"
              >
                {minifiedView ? 'Show Formatted' : 'Minify'}
              </button>
            </>
          )}
        </div>
        <div className="flex gap-2">
          <CopyButton value={output} label="Copy Output" />
          <button
            type="button"
            disabled={!output}
            onClick={() => downloadText(output, 'formatted.json', 'application/json')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-navy-800 disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1.5">Input JSON</label>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={13}
            spellCheck={false}
            className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1.5">
            {analysis.valid ? 'Valid JSON Output' : 'Validation Error'}
          </label>
          {analysis.valid ? (
            <textarea
              readOnly
              value={output}
              rows={13}
              spellCheck={false}
              className="w-full p-3.5 rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-slate-50 dark:bg-navy-950 font-mono text-xs text-slate-900 dark:text-slate-100"
            />
          ) : (
            <div className="p-4 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-sm text-red-700 dark:text-red-300 font-mono">
              {analysis.error}
            </div>
          )}
        </div>
      </div>

      {analysis.stats && (
        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          Type: {analysis.stats.type} · Keys: {analysis.stats.keys} · Max depth:{' '}
          {analysis.stats.maxDepth} · Input size: {formatBytes(analysis.stats.bytes)}
        </p>
      )}
    </div>
  );
}

function HtmlFormatterTool() {
  const [input, setInput] = useState(
    '<section class="hero"><h1>Mr.X Tools</h1><p>Fast utilities.<br/></p></section>'
  );
  const formatted = formatHtml(input, 2);

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2">
        <CopyButton value={formatted} label="Copy HTML" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={12}
          spellCheck={false}
          aria-label="Input HTML"
          className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 font-mono text-xs"
        />
        <textarea
          readOnly
          value={formatted}
          rows={12}
          spellCheck={false}
          aria-label="Formatted HTML output"
          className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 font-mono text-xs"
        />
      </div>
    </div>
  );
}

function MinifierTool({ kind }: { kind: 'css' | 'js' }) {
  const [input, setInput] = useState(
    kind === 'css'
      ? '/* Primary card */\n.card {\n  background: #0b1120;\n  padding: 24px;\n  border-radius: 12px;\n}'
      : '// Utility helper\nfunction greet(name) {\n  const msg = "Hello, " + name; /* inline note */\n  return msg;\n}'
  );
  const minified = kind === 'css' ? minifyCss(input) : minifyJs(input);
  const savings =
    input.length > 0 ? (((input.length - minified.length) / input.length) * 100).toFixed(1) : '0.0';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500 tabular-nums">
          {input.length} B → {minified.length} B ({savings}% saved)
        </span>
        <CopyButton value={minified} label={`Copy ${kind.toUpperCase()}`} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={11}
          spellCheck={false}
          aria-label={`Source ${kind.toUpperCase()}`}
          className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 font-mono text-xs"
        />
        <textarea
          readOnly
          value={minified}
          rows={11}
          spellCheck={false}
          aria-label={`Minified ${kind.toUpperCase()}`}
          className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 font-mono text-xs"
        />
      </div>
    </div>
  );
}

function Base64Tool() {
  const [input, setInput] = useState('Mr.X Tools — All Your Digital Tools in One Place.');
  const [mode, setMode] = useState<'encode' | 'decode'>('encode');
  const [urlSafe, setUrlSafe] = useState(false);

  let output = '';
  let error = '';
  try {
    output = mode === 'encode' ? encodeBase64Utf8(input, urlSafe) : decodeBase64Utf8(input);
  } catch {
    error = 'Invalid Base64 input.';
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-lg p-1 bg-slate-100 dark:bg-navy-900">
            {(['encode', 'decode'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                  mode === m
                    ? 'bg-white dark:bg-navy-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          {mode === 'encode' && (
            <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={urlSafe}
                onChange={(e) => setUrlSafe(e.target.checked)}
                className="accent-blue-600"
              />
              <span>URL-safe</span>
            </label>
          )}
        </div>
        <CopyButton value={output} />
      </div>

      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        rows={5}
        className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 font-mono text-xs"
      />
      {error ? (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : (
        <textarea
          readOnly
          value={output}
          rows={5}
          className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 font-mono text-xs"
        />
      )}
    </div>
  );
}

function UrlCodecTool() {
  const [input, setInput] = useState('https://mrxtools.app/search?q=json formatter & pdf');
  const [mode, setMode] = useState<'encode' | 'decode'>('encode');

  let output = '';
  try {
    output = mode === 'encode' ? encodeURIComponent(input) : decodeURIComponent(input);
  } catch {
    output = 'Invalid percent-encoded sequence.';
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="inline-flex rounded-lg p-1 bg-slate-100 dark:bg-navy-900">
          {(['encode', 'decode'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-3 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                mode === m ? 'bg-white dark:bg-navy-800 shadow-sm' : 'text-slate-500'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <CopyButton value={output} />
      </div>
      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        rows={4}
        className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 font-mono text-xs"
      />
      <textarea
        readOnly
        value={output}
        rows={4}
        className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 font-mono text-xs"
      />
    </div>
  );
}

function QrCodeTool() {
  const [text, setText] = useState('https://mrxtools.app');
  const [size, setSize] = useState(280);
  const [darkColor, setDarkColor] = useState('#0b1120');
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    if (!text.trim()) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(text, {
      width: size,
      margin: 2,
      color: { dark: darkColor, light: '#ffffff' },
    })
      .then(setDataUrl)
      .catch(() => setDataUrl(''));
  }, [text, size, darkColor]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Text or URL
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Size ({size}px)
            </label>
            <input
              type="range"
              min={160}
              max={640}
              step={40}
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="w-full accent-blue-600 mt-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Foreground Color</label>
            <input
              type="color"
              value={darkColor}
              onChange={(e) => setDarkColor(e.target.value)}
              className="w-16 h-9 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center gap-4 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900">
        {dataUrl ? (
          <>
            <img src={dataUrl} alt="Generated QR code" className="rounded-lg bg-white p-2 shadow-sm" />
            <a
              href={dataUrl}
              download="mrx-qrcode.png"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
            >
              <Download className="w-4 h-4" />
              <span>Download PNG</span>
            </a>
          </>
        ) : (
          <p className="text-sm text-slate-500 py-12">Enter content to generate a QR code.</p>
        )}
      </div>
    </div>
  );
}

function UuidTool() {
  const [count, setCount] = useState(5);
  const [uppercase, setUppercase] = useState(false);
  const makeBatch = (n: number, upper: boolean) =>
    Array.from({ length: n }, () => {
      const id = crypto.randomUUID();
      return upper ? id.toUpperCase() : id;
    }).join('\n');

  const [output, setOutput] = useState(() => makeBatch(5, false));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <input
            type="number"
            min={1}
            max={50}
            value={count}
            onChange={(e) => setCount(Math.min(50, Math.max(1, Number(e.target.value))))}
            aria-label="Number of UUIDs"
            className="w-20 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm"
          />
          <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={uppercase}
              onChange={(e) => setUppercase(e.target.checked)}
              className="accent-blue-600"
            />
            <span>Uppercase</span>
          </label>
          <button
            type="button"
            onClick={() => setOutput(makeBatch(count, uppercase))}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Generate</span>
          </button>
        </div>
        <CopyButton value={output} label="Copy All" />
      </div>
      <textarea
        readOnly
        value={output}
        rows={8}
        className="w-full p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 font-mono text-sm"
      />
    </div>
  );
}

function HashTool() {
  const [input, setInput] = useState('Mr.X Tools');
  const [hashes, setHashes] = useState<Record<string, string>>({});

  useEffect(() => {
    const data = new TextEncoder().encode(input);
    const algos = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
    Promise.all(
      algos.map(async (algo) => {
        const digest = await crypto.subtle.digest(algo, data);
        const hex = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        return [algo, hex] as const;
      })
    )
      .then((entries) => setHashes(Object.fromEntries(entries)))
      .catch(() => setHashes({}));
  }, [input]);

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
          Input Text
        </label>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={4}
          className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 font-mono text-sm"
        />
      </div>

      <div className="space-y-3">
        {Object.entries(hashes).map(([algo, hex]) => (
          <div
            key={algo}
            className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">{algo}</p>
              <p className="text-xs font-mono text-slate-800 dark:text-slate-200 break-all mt-1">
                {hex}
              </p>
            </div>
            <CopyButton value={hex} label="Copy" />
          </div>
        ))}
      </div>
    </div>
  );
}
