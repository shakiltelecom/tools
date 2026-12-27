// Pure, decoupled calculation, validation, and formatting engines for Mr.X Tools.
// Zero DOM or server imports so they can be verified directly with node:test.

export interface ImeiAnalysis {
  cleaned: string;
  validLength: boolean;
  luhnValid: boolean;
  tac: string;
  serial: string;
  checkDigit: string;
  expectedCheckDigit: number | null;
  vendorHint: string;
  notes: string;
}

const PUBLIC_TAC_PREFIXES: Record<string, string> = {
  '35326305': 'Apple Inc. (Public TAC Series)',
  '35391110': 'Apple Inc. (Public TAC Series)',
  '35693803': 'Apple Inc. (Public TAC Series)',
  '35468211': 'Samsung Electronics',
  '35902910': 'Samsung Electronics',
  '35213610': 'Samsung Electronics',
  '86431004': 'Xiaomi Communications',
  '86712305': 'Xiaomi Communications',
  '35847609': 'Google LLC (Pixel Series)',
  '35161511': 'Google LLC (Pixel Series)',
  '86991203': 'OnePlus Technology',
  '35402109': 'Motorola Mobility',
};

export function computeLuhnCheckDigit(first14: string): number {
  let sum = 0;
  for (let i = 0; i < first14.length; i++) {
    let digit = Number(first14[i]);
    // Standard IMEI Luhn doubles digits at odd 0-based indices (2nd, 4th, ..., 14th)
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return (10 - (sum % 10)) % 10;
}

export function analyzeImei(rawInput: string): ImeiAnalysis {
  const cleaned = rawInput.replace(/[\s-]/g, '');
  const numericOnly = /^\d+$/.test(cleaned);
  const validLength = cleaned.length === 15 && numericOnly;

  if (!validLength) {
    return {
      cleaned,
      validLength: false,
      luhnValid: false,
      tac: cleaned.slice(0, 8),
      serial: cleaned.slice(8, 14),
      checkDigit: cleaned.slice(14, 15),
      expectedCheckDigit:
        cleaned.length >= 14 && /^\d{14}/.test(cleaned)
          ? computeLuhnCheckDigit(cleaned.slice(0, 14))
          : null,
      vendorHint: 'Enter a valid 15-digit numeric IMEI',
      notes: 'Only structural check-digit validation and public TAC lookup are performed.',
    };
  }

  const tac = cleaned.slice(0, 8);
  const serial = cleaned.slice(8, 14);
  const checkDigit = cleaned[14];
  const expected = computeLuhnCheckDigit(cleaned.slice(0, 14));
  const luhnValid = Number(checkDigit) === expected;
  const vendorHint =
    PUBLIC_TAC_PREFIXES[tac] ??
    (tac.startsWith('35')
      ? 'GSMA / BABT Allocated Range (configure GSMA API for exact model)'
      : tac.startsWith('86')
        ? 'China TAF Allocated Range (configure authorized TAC API for exact model)'
        : tac.startsWith('01')
          ? 'PTCRB / North America Range (configure authorized TAC API for exact model)'
          : 'Unmapped local TAC prefix — connect an authorized TAC provider in Admin');

  return {
    cleaned,
    validLength: true,
    luhnValid,
    tac,
    serial,
    checkDigit,
    expectedCheckDigit: expected,
    vendorHint,
    notes:
      'No private subscriber data, carrier lock bypass, or unauthorized unlocking information is accessed or provided.',
  };
}

export interface AgeResult {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  totalWeeks: number;
  totalHours: number;
  nextBirthdayDays: number;
  nextBirthdayWeekday: string;
}

export function calculateAge(birthIso: string, referenceIso?: string): AgeResult | null {
  const birth = new Date(`${birthIso}T00:00:00Z`);
  const ref = referenceIso ? new Date(`${referenceIso}T00:00:00Z`) : new Date();
  const refUtc = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate()));

  if (Number.isNaN(birth.getTime()) || Number.isNaN(refUtc.getTime()) || birth > refUtc) {
    return null;
  }

  let years = refUtc.getUTCFullYear() - birth.getUTCFullYear();
  let months = refUtc.getUTCMonth() - birth.getUTCMonth();
  let days = refUtc.getUTCDate() - birth.getUTCDate();

  if (days < 0) {
    months -= 1;
    const prevMonthEnd = new Date(Date.UTC(refUtc.getUTCFullYear(), refUtc.getUTCMonth(), 0));
    days += prevMonthEnd.getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const diffMs = refUtc.getTime() - birth.getTime();
  const totalDays = Math.floor(diffMs / 86_400_000);
  const totalWeeks = Math.floor(totalDays / 7);
  const totalHours = totalDays * 24;

  let nextBday = new Date(Date.UTC(refUtc.getUTCFullYear(), birth.getUTCMonth(), birth.getUTCDate()));
  if (nextBday < refUtc) {
    nextBday = new Date(Date.UTC(refUtc.getUTCFullYear() + 1, birth.getUTCMonth(), birth.getUTCDate()));
  }
  const nextBirthdayDays = Math.round((nextBday.getTime() - refUtc.getTime()) / 86_400_000);
  const nextBirthdayWeekday = nextBday.toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: 'UTC',
  });

  return {
    years,
    months,
    days,
    totalDays,
    totalWeeks,
    totalHours,
    nextBirthdayDays,
    nextBirthdayWeekday,
  };
}

export interface DateDiffResult {
  totalDays: number;
  businessDays: number;
  weekendDays: number;
  weeks: number;
  remainderDays: number;
  hours: number;
  reversed: boolean;
}

export function calculateDateDifference(startIso: string, endIso: string): DateDiffResult | null {
  const startRaw = new Date(`${startIso}T00:00:00Z`);
  const endRaw = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(startRaw.getTime()) || Number.isNaN(endRaw.getTime())) {
    return null;
  }
  const reversed = startRaw > endRaw;
  const start = reversed ? endRaw : startRaw;
  const end = reversed ? startRaw : endRaw;

  const totalDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  let businessDays = 0;
  let weekendDays = 0;

  const cursor = new Date(start.getTime());
  for (let i = 0; i < totalDays; i++) {
    const dow = cursor.getUTCDay();
    if (dow === 0 || dow === 6) weekendDays++;
    else businessDays++;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return {
    totalDays,
    businessDays,
    weekendDays,
    weeks: Math.floor(totalDays / 7),
    remainderDays: totalDays % 7,
    hours: totalDays * 24,
    reversed,
  };
}

export interface GstResult {
  baseAmount: number;
  taxAmount: number;
  grossAmount: number;
  halfTax: number;
}

export function calculateGstVat(
  amount: number,
  ratePercent: number,
  mode: 'exclusive' | 'inclusive'
): GstResult {
  const safeAmount = Number.isFinite(amount) && amount >= 0 ? amount : 0;
  const safeRate = Number.isFinite(ratePercent) && ratePercent >= 0 ? ratePercent : 0;

  if (mode === 'exclusive') {
    const taxAmount = safeAmount * (safeRate / 100);
    return {
      baseAmount: round2(safeAmount),
      taxAmount: round2(taxAmount),
      grossAmount: round2(safeAmount + taxAmount),
      halfTax: round2(taxAmount / 2),
    };
  }
  const baseAmount = safeAmount / (1 + safeRate / 100);
  const taxAmount = safeAmount - baseAmount;
  return {
    baseAmount: round2(baseAmount),
    taxAmount: round2(taxAmount),
    grossAmount: round2(safeAmount),
    halfTax: round2(taxAmount / 2),
  };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface StorageResult {
  advertisedGb: number;
  usableGib: number;
  osReservedGb: number;
  availableForUserGb: number;
  photos12Mp: number;
  video4kMinutes: number;
  video1080pMinutes: number;
  averageApps: number;
}

export function calculateStorageCapacity(
  advertisedGb: number,
  osReservePercent = 12
): StorageResult {
  const gb = Math.max(0, advertisedGb);
  // 1 GB = 1,000,000,000 bytes; 1 GiB = 1,073,741,824 bytes
  const usableGib = (gb * 1_000_000_000) / 1_073_741_824;
  const osReservedGb = usableGib * (Math.min(Math.max(osReservePercent, 0), 60) / 100);
  const availableForUserGb = Math.max(0, usableGib - osReservedGb);
  const availableMb = availableForUserGb * 1024;

  return {
    advertisedGb: round2(gb),
    usableGib: round2(usableGib),
    osReservedGb: round2(osReservedGb),
    availableForUserGb: round2(availableForUserGb),
    photos12Mp: Math.floor(availableMb / 3.5),
    video4kMinutes: Math.floor(availableMb / 400),
    video1080pMinutes: Math.floor(availableMb / 130),
    averageApps: Math.floor(availableMb / 280),
  };
}

export function calculateRecommendedRam(profile: {
  osOverheadGb: number;
  browserTabs: number;
  heavyApps: number;
  gamingOrEditing: boolean;
  localAi: boolean;
}): { estimatedUsageGb: number; recommendedGb: number; tierLabel: string } {
  const usage =
    Math.max(1.5, profile.osOverheadGb) +
    Math.max(0, profile.browserTabs) * 0.16 +
    Math.max(0, profile.heavyApps) * 1.4 +
    (profile.gamingOrEditing ? 4.5 : 0) +
    (profile.localAi ? 6.0 : 0);

  const rounded = round2(usage);
  const tiers = [4, 6, 8, 12, 16, 24, 32, 48, 64];
  const recommendedGb = tiers.find((t) => t >= usage * 1.15) ?? 64;
  const tierLabel =
    recommendedGb <= 6
      ? 'Essential Everyday'
      : recommendedGb <= 12
        ? 'Smooth Multitasking'
        : recommendedGb <= 24
          ? 'Power User / Creator'
          : 'Workstation / Local AI';

  return { estimatedUsageGb: rounded, recommendedGb, tierLabel };
}

export type UnitCategory = 'length' | 'weight' | 'temperature' | 'data' | 'speed' | 'area';

const LINEAR_UNITS: Record<Exclude<UnitCategory, 'temperature'>, Record<string, number>> = {
  length: {
    mm: 0.001,
    cm: 0.01,
    m: 1,
    km: 1000,
    in: 0.0254,
    ft: 0.3048,
    yd: 0.9144,
    mi: 1609.344,
  },
  weight: {
    mg: 0.000001,
    g: 0.001,
    kg: 1,
    t: 1000,
    oz: 0.028349523125,
    lb: 0.45359237,
  },
  data: {
    B: 1,
    KB: 1000,
    MB: 1_000_000,
    GB: 1_000_000_000,
    TB: 1_000_000_000_000,
    KiB: 1024,
    MiB: 1_048_576,
    GiB: 1_073_741_824,
    TiB: 1_099_511_627_776,
  },
  speed: {
    'm/s': 1,
    'km/h': 1 / 3.6,
    mph: 0.44704,
    knot: 0.514444,
  },
  area: {
    'sq m': 1,
    'sq km': 1_000_000,
    'sq ft': 0.09290304,
    acre: 4046.8564224,
    hectare: 10000,
  },
};

export function getUnitOptions(category: UnitCategory): string[] {
  if (category === 'temperature') return ['C', 'F', 'K'];
  return Object.keys(LINEAR_UNITS[category]);
}

export function convertUnit(
  value: number,
  category: UnitCategory,
  fromUnit: string,
  toUnit: string
): number {
  if (!Number.isFinite(value)) return 0;
  if (fromUnit === toUnit) return value;

  if (category === 'temperature') {
    let celsius = value;
    if (fromUnit === 'F') celsius = ((value - 32) * 5) / 9;
    else if (fromUnit === 'K') celsius = value - 273.15;

    if (toUnit === 'F') return (celsius * 9) / 5 + 32;
    if (toUnit === 'K') return celsius + 273.15;
    return celsius;
  }

  const table = LINEAR_UNITS[category];
  const fromFactor = table[fromUnit];
  const toFactor = table[toUnit];
  if (!fromFactor || !toFactor) return 0;
  return (value * fromFactor) / toFactor;
}

export function estimatePasswordEntropy(password: string): {
  bits: number;
  label: 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
} {
  if (!password) return { bits: 0, label: 'Weak' };
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 32;
  const bits = Math.round(password.length * Math.log2(Math.max(pool, 1)));
  if (bits < 40) return { bits, label: 'Weak' };
  if (bits < 60) return { bits, label: 'Fair' };
  if (bits < 80) return { bits, label: 'Strong' };
  return { bits, label: 'Very Strong' };
}

export function generateSecurePassword(options: {
  length: number;
  upper: boolean;
  lower: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous?: boolean;
}): string {
  const length = Math.min(Math.max(Math.floor(options.length), 4), 128);
  let lower = 'abcdefghijklmnopqrstuvwxyz';
  let upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let numbers = '0123456789';
  const symbols = '!@#$%^&*()-_=+[]{}|;:,.<>?';
  if (options.excludeAmbiguous) {
    lower = lower.replace(/[lo]/g, '');
    upper = upper.replace(/[IO]/g, '');
    numbers = numbers.replace(/[01]/g, '');
  }
  const charset = [
    options.lower ? lower : '',
    options.upper ? upper : '',
    options.numbers ? numbers : '',
    options.symbols ? symbols : '',
  ].join('');
  const pool = charset.length > 0 ? charset : lower + numbers;

  const bytes = new Uint32Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let result = '';
  for (let i = 0; i < length; i++) {
    result += pool[bytes[i] % pool.length];
  }
  return result;
}

export interface JsonAnalysis {
  valid: boolean;
  formatted: string;
  minified: string;
  error?: string;
  stats?: {
    type: string;
    keys: number;
    maxDepth: number;
    bytes: number;
  };
}

function measureJson(val: unknown, depth = 1): { keys: number; maxDepth: number } {
  if (val === null || typeof val !== 'object') {
    return { keys: 0, maxDepth: depth };
  }
  if (Array.isArray(val)) {
    let keys = 0;
    let maxDepth = depth;
    for (const item of val) {
      const m = measureJson(item, depth + 1);
      keys += m.keys;
      if (m.maxDepth > maxDepth) maxDepth = m.maxDepth;
    }
    return { keys, maxDepth };
  }
  const entries = Object.entries(val as Record<string, unknown>);
  let keys = entries.length;
  let maxDepth = depth;
  for (const [, v] of entries) {
    const m = measureJson(v, depth + 1);
    keys += m.keys;
    if (m.maxDepth > maxDepth) maxDepth = m.maxDepth;
  }
  return { keys, maxDepth };
}

function sortObjectKeys(val: unknown): unknown {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(sortObjectKeys);
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(val as Record<string, unknown>).sort()) {
    out[key] = sortObjectKeys((val as Record<string, unknown>)[key]);
  }
  return out;
}

export function processJson(
  input: string,
  indent = 2,
  sortKeys = false
): JsonAnalysis {
  const bytes = new TextEncoder().encode(input).length;
  if (!input.trim()) {
    return { valid: false, formatted: '', minified: '', error: 'Input is empty.' };
  }
  try {
    const parsed = JSON.parse(input);
    const value = sortKeys ? sortObjectKeys(parsed) : parsed;
    const stats = measureJson(value);
    return {
      valid: true,
      formatted: JSON.stringify(value, null, indent),
      minified: JSON.stringify(value),
      stats: {
        type: Array.isArray(value) ? 'array' : typeof value,
        keys: stats.keys,
        maxDepth: stats.maxDepth,
        bytes,
      },
    };
  } catch (err) {
    return {
      valid: false,
      formatted: '',
      minified: '',
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }
}

export function formatHtml(html: string, indentSize = 2): string {
  const pad = ' '.repeat(indentSize);
  const voidTags = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
  ]);
  const tokens = html
    .replace(/>\s+</g, '><')
    .trim()
    .split(/(<[^>]+>)/g)
    .filter((t) => t.trim().length > 0);

  let depth = 0;
  const lines: string[] = [];

  for (const token of tokens) {
    const trimmed = token.trim();
    if (trimmed.startsWith('</')) {
      depth = Math.max(0, depth - 1);
      lines.push(pad.repeat(depth) + trimmed);
    } else if (trimmed.startsWith('<!--') || trimmed.startsWith('<!')) {
      lines.push(pad.repeat(depth) + trimmed);
    } else if (trimmed.startsWith('<')) {
      lines.push(pad.repeat(depth) + trimmed);
      const tagMatch = /^<([a-zA-Z0-9-]+)/.exec(trimmed);
      const tagName = tagMatch ? tagMatch[1].toLowerCase() : '';
      const selfClosing = trimmed.endsWith('/>') || voidTags.has(tagName);
      if (!selfClosing) depth++;
    } else {
      lines.push(pad.repeat(depth) + trimmed);
    }
  }
  return lines.join('\n');
}

export function minifyCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>~+])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

export function minifyJs(code: string): string {
  // Token-aware comment and whitespace stripper preserving string & regex literals
  let out = '';
  let i = 0;
  const len = code.length;
  let lastNonSpace = '';

  while (i < len) {
    const ch = code[i];
    const next = code[i + 1];

    // String literals
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      out += ch;
      i++;
      while (i < len) {
        const c = code[i];
        out += c;
        if (c === '\\' && i + 1 < len) {
          i++;
          out += code[i];
        } else if (c === quote) {
          i++;
          break;
        }
        i++;
      }
      lastNonSpace = quote;
      continue;
    }

    // Single-line comment
    if (ch === '/' && next === '/') {
      while (i < len && code[i] !== '\n') i++;
      continue;
    }

    // Multi-line comment
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    // Collapse whitespace safely
    if (/\s/.test(ch)) {
      while (i < len && /\s/.test(code[i])) i++;
      const upcoming = code[i] ?? '';
      const needSpace =
        /[a-zA-Z0-9_$]/.test(lastNonSpace) && /[a-zA-Z0-9_$]/.test(upcoming);
      if (needSpace) out += ' ';
      continue;
    }

    out += ch;
    lastNonSpace = ch;
    i++;
  }
  return out.trim();
}

export function encodeBase64Utf8(text: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary);
  return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
}

export function decodeBase64Utf8(input: string): string {
  let normalized = input.trim().replace(/-/g, '+').replace(/_/g, '/');
  while (normalized.length % 4 !== 0) normalized += '=';
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export type SocialPlatform = 'youtube' | 'facebook' | 'instagram' | 'tiktok' | 'x' | 'pinterest';

export interface SocialUrlValidation {
  valid: boolean;
  platform: SocialPlatform | null;
  normalizedUrl: string;
  reason?: string;
}

const PLATFORM_HOSTS: Record<SocialPlatform, string[]> = {
  youtube: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'],
  facebook: ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.watch'],
  instagram: ['instagram.com', 'www.instagram.com'],
  tiktok: ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com'],
  x: ['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com'],
  pinterest: ['pinterest.com', 'www.pinterest.com', 'pin.it'],
};

export function validateSocialUrl(
  rawUrl: string,
  expectedPlatform?: SocialPlatform
): SocialUrlValidation {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, platform: null, normalizedUrl: '', reason: 'Enter a public URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, platform: null, normalizedUrl: '', reason: 'Enter a valid https:// URL.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      platform: null,
      normalizedUrl: '',
      reason: 'Only http:// and https:// URLs are permitted.',
    };
  }
  const host = parsed.hostname.toLowerCase();
  const matchedPlatform = (Object.keys(PLATFORM_HOSTS) as SocialPlatform[]).find((p) =>
    PLATFORM_HOSTS[p].includes(host)
  );
  if (!matchedPlatform) {
    return {
      valid: false,
      platform: null,
      normalizedUrl: parsed.toString(),
      reason: `Unsupported host (${host}). Supported: YouTube, Facebook, Instagram, TikTok, X, Pinterest.`,
    };
  }
  if (expectedPlatform && matchedPlatform !== expectedPlatform) {
    return {
      valid: false,
      platform: matchedPlatform,
      normalizedUrl: parsed.toString(),
      reason: `This URL belongs to ${matchedPlatform}, not ${expectedPlatform}.`,
    };
  }
  return {
    valid: true,
    platform: matchedPlatform,
    normalizedUrl: parsed.toString(),
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

export function parsePageRanges(spec: string, totalPages: number): number[] {
  const result = new Set<number>();
  const parts = spec
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    if (rangeMatch) {
      const a = Math.max(1, Number(rangeMatch[1]));
      const b = Math.min(totalPages, Number(rangeMatch[2]));
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      for (let i = start; i <= end; i++) result.add(i - 1);
    } else if (/^\d+$/.test(part)) {
      const n = Number(part);
      if (n >= 1 && n <= totalPages) result.add(n - 1);
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}
