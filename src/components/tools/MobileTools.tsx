import React, { useEffect, useState } from 'react';
import { ExternalLink, Gauge, Search, ShieldCheck } from 'lucide-react';
import {
  analyzeImei,
  calculateRecommendedRam,
  calculateStorageCapacity,
} from '../../lib/toolEngines';
import { ANDROID_VERSIONS, PHONE_SPECS } from '../../lib/referenceData';
import { CopyButton } from '../ui/Icon';

export function MobileToolRunner({ slug }: { slug: string }) {
  switch (slug) {
    case 'imei-checker':
      return <ImeiChecker />;
    case 'android-versions':
      return <AndroidVersionsTool />;
    case 'phone-specs':
      return <PhoneSpecsTool />;
    case 'storage-calculator':
      return <StorageCalculatorTool />;
    case 'ram-calculator':
      return <RamCalculatorTool />;
    case 'speed-test':
      return <SpeedTestTool />;
    case 'device-compatibility':
      return <DeviceCompatibilityTool />;
    case 'firmware-database':
      return <FirmwareDatabaseTool />;
    default:
      return null;
  }
}

function ImeiChecker() {
  const [imei, setImei] = useState('353263051234565');
  const result = analyzeImei(imei);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <label
          htmlFor="imei-input"
          className="block text-sm font-medium text-slate-700 dark:text-slate-300"
        >
          15-Digit IMEI Number
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="imei-input"
            type="text"
            inputMode="numeric"
            value={imei}
            onChange={(e) => setImei(e.target.value)}
            placeholder="e.g. 353263051234565"
            className="flex-1 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
          <CopyButton value={result.cleaned} label="Copy IMEI" className="h-[42px] px-4" />
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Dial *#06# on a mobile device to inspect its IMEI. Validation runs locally in your browser.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Luhn Checksum</p>
          <p
            className={`mt-1 text-base font-semibold ${
              result.luhnValid
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {result.validLength ? (result.luhnValid ? 'Valid' : 'Invalid Check Digit') : 'Incomplete'}
          </p>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">TAC (Digits 1–8)</p>
          <p className="mt-1 text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            {result.tac || '—'}
          </p>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Serial (Digits 9–14)</p>
          <p className="mt-1 text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            {result.serial || '—'}
          </p>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Check Digit (15th)</p>
          <p className="mt-1 text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            {result.checkDigit || '—'}
            {result.expectedCheckDigit !== null && !result.luhnValid && (
              <span className="text-xs font-sans text-slate-500 ml-2">
                (expected {result.expectedCheckDigit})
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>Public TAC Lookup</span>
        </div>
        <p className="text-sm text-slate-700 dark:text-slate-300">{result.vendorHint}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{result.notes}</p>
      </div>
    </div>
  );
}

function AndroidVersionsTool() {
  const [query, setQuery] = useState('');
  const filtered = ANDROID_VERSIONS.filter(
    (v) =>
      v.version.toLowerCase().includes(query.toLowerCase()) ||
      v.codename.toLowerCase().includes(query.toLowerCase()) ||
      String(v.apiLevel).includes(query)
  );

  return (
    <div className="space-y-5">
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Android version, codename, or API level..."
          className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        />
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-100 dark:bg-navy-900 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="py-3 px-4 font-medium">Version</th>
              <th className="py-3 px-4 font-medium">API</th>
              <th className="py-3 px-4 font-medium">Codename</th>
              <th className="py-3 px-4 font-medium">Released</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium">Key Features</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((v) => (
              <tr key={v.apiLevel} className="hover:bg-slate-50 dark:hover:bg-navy-900/60">
                <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                  {v.version}
                </td>
                <td className="py-3 px-4 font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {v.apiLevel}
                </td>
                <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{v.codename}</td>
                <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {v.releaseDate}
                </td>
                <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {v.status}
                </td>
                <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                  {v.highlights.join(' · ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PhoneSpecsTool() {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(PHONE_SPECS[0].id);

  const filtered = PHONE_SPECS.filter(
    (p) =>
      p.brand.toLowerCase().includes(query.toLowerCase()) ||
      p.model.toLowerCase().includes(query.toLowerCase()) ||
      p.chipset.toLowerCase().includes(query.toLowerCase())
  );
  const selected = PHONE_SPECS.find((p) => p.id === selectedId) ?? PHONE_SPECS[0];

  return (
    <div className="space-y-6">
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search model, brand, or chipset..."
          className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-2">
          {filtered.map((phone) => (
            <button
              key={phone.id}
              type="button"
              onClick={() => setSelectedId(phone.id)}
              className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                selected.id === phone.id
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-600/15'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {phone.brand} {phone.model}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {phone.year} · {phone.chipset}
              </p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900 p-5">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            {selected.brand} {selected.model}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Release year {selected.year} · Reference specification sheet
          </p>
          <dl className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
            {[
              ['Display', selected.display],
              ['Chipset', selected.chipset],
              ['RAM', selected.ram],
              ['Storage', selected.storage],
              ['Cameras', selected.camera],
              ['Battery', selected.battery],
              ['OS', selected.os],
              ['Connectivity', selected.connectivity],
            ].map(([label, val]) => (
              <div key={label} className="py-2.5 grid grid-cols-3 gap-4">
                <dt className="text-slate-500 dark:text-slate-400 font-medium">{label}</dt>
                <dd className="col-span-2 text-slate-900 dark:text-slate-100">{val}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
}

function StorageCalculatorTool() {
  const [advertisedGb, setAdvertisedGb] = useState(256);
  const [osReserve, setOsReserve] = useState(12);
  const res = calculateStorageCapacity(advertisedGb, osReserve);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Advertised Capacity (GB)
          </label>
          <input
            type="number"
            min={8}
            max={8192}
            value={advertisedGb}
            onChange={(e) => setAdvertisedGb(Number(e.target.value))}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm text-slate-900 dark:text-white"
          />
          <div className="flex flex-wrap gap-2 mt-2">
            {[64, 128, 256, 512, 1024].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAdvertisedGb(preset)}
                className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-navy-800 cursor-pointer tabular-nums"
              >
                {preset >= 1024 ? '1 TB' : `${preset} GB`}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            OS & System Reserve ({osReserve}%)
          </label>
          <input
            type="range"
            min={0}
            max={40}
            value={osReserve}
            onChange={(e) => setOsReserve(Number(e.target.value))}
            className="w-full accent-blue-600 mt-3"
          />
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Typical mobile OS installs reserve 10%–18% of binary formatted capacity.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatBox label="Decimal Listed" value={`${res.advertisedGb} GB`} />
        <StatBox label="Binary Formatted" value={`${res.usableGib} GiB`} />
        <StatBox label="System Reserved" value={`${res.osReservedGb} GiB`} />
        <StatBox label="Usable Free Space" value={`${res.availableForUserGb} GiB`} accent />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
        <StatBox label="12 MP Photos (~3.5 MB)" value={res.photos12Mp.toLocaleString()} />
        <StatBox label="4K Video (~400 MB/min)" value={`${res.video4kMinutes.toLocaleString()} min`} />
        <StatBox label="1080p Video (~130 MB/min)" value={`${res.video1080pMinutes.toLocaleString()} min`} />
        <StatBox label="Average Apps (~280 MB)" value={res.averageApps.toLocaleString()} />
      </div>
    </div>
  );
}

function RamCalculatorTool() {
  const [osOverheadGb, setOsOverheadGb] = useState(3.5);
  const [browserTabs, setBrowserTabs] = useState(20);
  const [heavyApps, setHeavyApps] = useState(2);
  const [gamingOrEditing, setGamingOrEditing] = useState(false);
  const [localAi, setLocalAi] = useState(false);

  const rec = calculateRecommendedRam({
    osOverheadGb,
    browserTabs,
    heavyApps,
    gamingOrEditing,
    localAi,
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            OS Baseline ({osOverheadGb} GB)
          </label>
          <select
            value={osOverheadGb}
            onChange={(e) => setOsOverheadGb(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm text-slate-900 dark:text-white"
          >
            <option value={2.5}>Mobile / Android / iOS (~2.5 GB)</option>
            <option value={3.5}>Lightweight Desktop / ChromeOS (~3.5 GB)</option>
            <option value={5.0}>Windows 11 / macOS (~5.0 GB)</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Active Browser Tabs ({browserTabs})
          </label>
          <input
            type="range"
            min={0}
            max={100}
            value={browserTabs}
            onChange={(e) => setBrowserTabs(Number(e.target.value))}
            className="w-full accent-blue-600 mt-3"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Heavy Apps Open ({heavyApps})
          </label>
          <input
            type="range"
            min={0}
            max={8}
            value={heavyApps}
            onChange={(e) => setHeavyApps(Number(e.target.value))}
            className="w-full accent-blue-600 mt-3"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-6">
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={gamingOrEditing}
            onChange={(e) => setGamingOrEditing(e.target.checked)}
            className="rounded accent-blue-600"
          />
          <span>3D gaming or video editing (+4.5 GB)</span>
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={localAi}
            onChange={(e) => setLocalAi(e.target.checked)}
            className="rounded accent-blue-600"
          />
          <span>On-device / local AI models (+6.0 GB)</span>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatBox label="Estimated Peak Load" value={`${rec.estimatedUsageGb} GB`} />
        <StatBox label="Recommended RAM" value={`${rec.recommendedGb} GB`} accent />
        <StatBox label="Usage Profile" value={rec.tierLabel} />
      </div>
    </div>
  );
}

function SpeedTestTool() {
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState('');
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [jitterMs, setJitterMs] = useState<number | null>(null);
  const [downloadMbps, setDownloadMbps] = useState<number | null>(null);
  const [uploadMbps, setUploadMbps] = useState<number | null>(null);
  const [error, setError] = useState('');

  const runTest = async () => {
    setRunning(true);
    setError('');
    setPingMs(null);
    setJitterMs(null);
    setDownloadMbps(null);
    setUploadMbps(null);

    try {
      // 1. Latency & jitter (5 pings)
      setPhase('Measuring latency...');
      const pings: number[] = [];
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        await fetch(`/api/speedtest/ping?i=${i}`, { cache: 'no-store' });
        pings.push(performance.now() - t0);
      }
      const avgPing = pings.reduce((a, b) => a + b, 0) / pings.length;
      const jitter =
        pings.slice(1).reduce((acc, v, i) => acc + Math.abs(v - pings[i]), 0) /
        Math.max(1, pings.length - 1);
      setPingMs(Number(avgPing.toFixed(1)));
      setJitterMs(Number(jitter.toFixed(1)));

      // 2. Download throughput (2 MB)
      setPhase('Testing download throughput (2 MB payload)...');
      const d0 = performance.now();
      const dResp = await fetch('/api/speedtest/download?kb=2048', { cache: 'no-store' });
      const blob = await dResp.arrayBuffer();
      const dSec = (performance.now() - d0) / 1000;
      const dMbps = ((blob.byteLength * 8) / dSec) / 1_000_000;
      setDownloadMbps(Number(dMbps.toFixed(2)));

      // 3. Upload throughput (1 MB)
      setPhase('Testing upload throughput (1 MB payload)...');
      const payload = new Uint8Array(1024 * 1024);
      const u0 = performance.now();
      await fetch('/api/speedtest/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: payload,
      });
      const uSec = (performance.now() - u0) / 1000;
      const uMbps = ((payload.byteLength * 8) / uSec) / 1_000_000;
      setUploadMbps(Number(uMbps.toFixed(2)));
      setPhase('Complete');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Speed test failed.');
      setPhase('');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Runs real HTTP ping, 2 MB download, and 1 MB upload probes against the Mr.X Tools API server.
          </p>
          {phase && <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">{phase}</p>}
        </div>
        <button
          type="button"
          onClick={() => void runTest()}
          disabled={running}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
        >
          <Gauge className="w-4 h-4" />
          <span>{running ? 'Testing...' : 'Start Speed Test'}</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/60 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatBox label="Ping Latency" value={pingMs !== null ? `${pingMs} ms` : '—'} />
        <StatBox label="Jitter" value={jitterMs !== null ? `${jitterMs} ms` : '—'} />
        <StatBox label="Download" value={downloadMbps !== null ? `${downloadMbps} Mbps` : '—'} accent />
        <StatBox label="Upload" value={uploadMbps !== null ? `${uploadMbps} Mbps` : '—'} />
      </div>
    </div>
  );
}

function DeviceCompatibilityTool() {
  const [info, setInfo] = useState<{ label: string; value: string }[]>([]);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    const webgl = Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
    const video = document.createElement('video');
    const rows: { label: string; value: string }[] = [
      { label: 'Viewport / Screen', value: `${window.screen.width} × ${window.screen.height} (DPR ${window.devicePixelRatio})` },
      { label: 'Logical CPU Cores', value: String(navigator.hardwareConcurrency || 'Unavailable') },
      { label: 'Platform / Language', value: `${navigator.platform || 'Unknown'} · ${navigator.language}` },
      { label: 'WebGL / WebGL2', value: webgl ? 'Supported' : 'Not detected' },
      { label: 'Web Crypto API', value: window.crypto?.subtle ? 'Supported' : 'Unavailable' },
      { label: 'Clipboard API', value: navigator.clipboard ? 'Supported' : 'Fallback only' },
      { label: 'MediaRecorder API', value: typeof MediaRecorder !== 'undefined' ? 'Supported' : 'Unavailable' },
      { label: 'MP4 (H.264) Playback', value: video.canPlayType('video/mp4; codecs="avc1.42E01E"') || 'no' },
      { label: 'WebM (VP9) Playback', value: video.canPlayType('video/webm; codecs="vp9"') || 'no' },
      { label: 'Touch Points', value: String(navigator.maxTouchPoints ?? 0) },
      { label: 'Color Scheme Pref', value: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'Dark' : 'Light' },
      { label: 'Online Status', value: navigator.onLine ? 'Connected' : 'Offline' },
    ];
    setInfo(rows);
  }, []);

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
      <table className="w-full text-sm text-left">
        <thead className="bg-slate-100 dark:bg-navy-900 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
          <tr>
            <th className="py-3 px-4 font-medium">Capability</th>
            <th className="py-3 px-4 font-medium">Detected Value</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          {info.map((row) => (
            <tr key={row.label}>
              <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300">
                {row.label}
              </td>
              <td className="py-2.5 px-4 font-mono text-xs text-slate-900 dark:text-white">
                {row.value}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface FirmwareItem {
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
  status: string;
}

function FirmwareDatabaseTool() {
  const [items, setItems] = useState<FirmwareItem[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [brand, setBrand] = useState('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (brand !== 'all') params.set('brand', brand);
    fetch(`/api/firmware?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Failed to load firmware records'))))
      .then((data) => {
        setItems(data.firmware ?? []);
        setBrands(data.brands ?? []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Load failed'))
      .finally(() => setLoading(false));
  }, [query, brand]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search brand, model, device code, or build number..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-slate-900 dark:text-white"
          />
        </div>
        <select
          aria-label="Filter by brand"
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-slate-900 dark:text-white"
        >
          <option value="all">All Brands</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">Loading firmware database...</div>
      ) : items.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 border border-slate-200 dark:border-slate-800 rounded-lg">
          No firmware entries matched your query.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 dark:bg-navy-900 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-medium">Device</th>
                <th className="py-3 px-4 font-medium">Code</th>
                <th className="py-3 px-4 font-medium">OS / Build</th>
                <th className="py-3 px-4 font-medium">Region</th>
                <th className="py-3 px-4 font-medium">Size</th>
                <th className="py-3 px-4 font-medium">Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {items.map((fw) => (
                <tr key={fw.id} className="hover:bg-slate-50 dark:hover:bg-navy-900/60">
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {fw.brand} {fw.model}
                    </p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                      {fw.checksum}
                    </p>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">
                    {fw.deviceCode}
                  </td>
                  <td className="py-3 px-4">
                    <p className="text-slate-900 dark:text-slate-100">{fw.androidVersion} · {fw.firmwareVersion}</p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{fw.buildNumber}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{fw.region}</td>
                  <td className="py-3 px-4 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {fw.fileSize}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <a
                      href={fw.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <span>Official Source</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StatBox({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`p-4 rounded-lg border ${
        accent
          ? 'border-blue-300 dark:border-blue-700/70 bg-blue-50 dark:bg-blue-600/10'
          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900'
      }`}
    >
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p
        className={`mt-1 text-xl font-bold tabular-nums ${
          accent ? 'text-blue-700 dark:text-blue-300' : 'text-slate-900 dark:text-white'
        }`}
      >
        {value}
      </p>
    </div>
  );
}
