import React, { useEffect, useState } from 'react';
import { Plus, Printer, RefreshCw, Trash2 } from 'lucide-react';
import {
  calculateAge,
  calculateDateDifference,
  calculateGstVat,
  convertUnit,
  estimatePasswordEntropy,
  generateSecurePassword,
  getUnitOptions,
  type UnitCategory,
} from '../../lib/toolEngines';
import { COMMON_CURRENCIES, WORLD_TIMEZONES } from '../../lib/referenceData';
import { CopyButton } from '../ui/Icon';

export function DailyToolRunner({ slug }: { slug: string }) {
  switch (slug) {
    case 'age-calculator':
      return <AgeCalculatorTool />;
    case 'date-difference':
      return <DateDiffTool />;
    case 'currency-converter':
      return <CurrencyConverterTool />;
    case 'unit-converter':
      return <UnitConverterTool />;
    case 'password-generator':
      return <PasswordGeneratorTool />;
    case 'invoice-generator':
      return <InvoiceGeneratorTool />;
    case 'gst-vat-calculator':
      return <GstVatTool />;
    case 'timezone-converter':
      return <TimeZoneConverterTool />;
    default:
      return null;
  }
}

function AgeCalculatorTool() {
  const [birthDate, setBirthDate] = useState('1998-05-14');
  const [refDate, setRefDate] = useState(new Date().toISOString().slice(0, 10));
  const res = calculateAge(birthDate, refDate);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Date of Birth
          </label>
          <input
            type="date"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Calculate As Of
          </label>
          <input
            type="date"
            value={refDate}
            onChange={(e) => setRefDate(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {!res ? (
        <p className="text-sm text-red-600 dark:text-red-400">
          Choose a date of birth earlier than or equal to the reference date.
        </p>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard label="Exact Age" value={`${res.years}y ${res.months}m ${res.days}d`} accent />
          <MetricCard label="Total Days" value={res.totalDays.toLocaleString()} />
          <MetricCard label="Total Weeks" value={res.totalWeeks.toLocaleString()} />
          <MetricCard
            label="Next Birthday"
            value={res.nextBirthdayDays === 0 ? 'Today!' : `In ${res.nextBirthdayDays} days`}
            sub={res.nextBirthdayWeekday}
          />
        </div>
      )}
    </div>
  );
}

function DateDiffTool() {
  const [start, setStart] = useState('2026-01-01');
  const [end, setEnd] = useState('2026-12-31');
  const diff = calculateDateDifference(start, end);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Start Date
          </label>
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            End Date
          </label>
          <input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {diff && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard label="Calendar Days" value={diff.totalDays.toLocaleString()} accent />
          <MetricCard label="Business Days (Mon–Fri)" value={diff.businessDays.toLocaleString()} />
          <MetricCard label="Weekend Days" value={diff.weekendDays.toLocaleString()} />
          <MetricCard
            label="Weeks + Days"
            value={`${diff.weeks}w ${diff.remainderDays}d`}
            sub={`${diff.hours.toLocaleString()} hours`}
          />
        </div>
      )}
    </div>
  );
}

function CurrencyConverterTool() {
  const [amount, setAmount] = useState(100);
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('EUR');
  const [rates, setRates] = useState<Record<string, number>>({});
  const [meta, setMeta] = useState<{ source: string; provider: string; date: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/currency/rates?base=${encodeURIComponent(from)}`)
      .then((r) => r.json())
      .then((data) => {
        setRates(data.rates ?? {});
        setMeta({
          source: data.source ?? 'reference',
          provider: data.provider ?? 'Reference rates',
          date: data.date ?? '',
        });
      })
      .catch(() => setRates({}))
      .finally(() => setLoading(false));
  }, [from]);

  const rate = rates[to] ?? 0;
  const converted = rate ? amount * rate : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Amount
          </label>
          <input
            type="number"
            min={0}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            From
          </label>
          <select
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm text-slate-900 dark:text-white"
          >
            {COMMON_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            To
          </label>
          <select
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm text-slate-900 dark:text-white"
          >
            {COMMON_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="p-5 rounded-lg border border-blue-300 dark:border-blue-700/70 bg-blue-50 dark:bg-blue-600/10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {amount.toLocaleString()} {from} equals
          </p>
          <p className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {loading ? 'Loading...' : rate ? `${converted.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${to}` : 'Rate unavailable'}
          </p>
          {rate > 0 && (
            <p className="text-xs font-mono text-slate-600 dark:text-slate-400 mt-1">
              1 {from} = {rate} {to}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setFrom(to);
            setTo(from);
          }}
          className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 text-sm font-medium cursor-pointer"
        >
          Swap Currencies
        </button>
      </div>

      {meta && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Source: {meta.provider} · Updated {meta.date}
          {meta.source === 'reference' ? ' (connect to internet or configure FX API in Admin for live quotes)' : ''}
        </p>
      )}
    </div>
  );
}

function UnitConverterTool() {
  const [category, setCategory] = useState<UnitCategory>('length');
  const options = getUnitOptions(category);
  const [fromUnit, setFromUnit] = useState(options[2] || options[0]);
  const [toUnit, setToUnit] = useState(options[3] || options[1] || options[0]);
  const [value, setValue] = useState(1);

  useEffect(() => {
    const opts = getUnitOptions(category);
    setFromUnit(opts[0]);
    setToUnit(opts[1] || opts[0]);
  }, [category]);

  const result = convertUnit(value, category, fromUnit, toUnit);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5">
        {(['length', 'weight', 'temperature', 'data', 'speed', 'area'] as UnitCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize cursor-pointer border ${
              category === cat
                ? 'bg-blue-600 text-white border-blue-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Value
          </label>
          <input
            type="number"
            value={value}
            onChange={(e) => setValue(Number(e.target.value))}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm text-slate-900 dark:text-white"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            From Unit
          </label>
          <select
            value={fromUnit}
            onChange={(e) => setFromUnit(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm text-slate-900 dark:text-white"
          >
            {options.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            To Unit
          </label>
          <select
            value={toUnit}
            onChange={(e) => setToUnit(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm text-slate-900 dark:text-white"
          >
            {options.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
      </div>

      <MetricCard
        label={`${value} ${fromUnit} =`}
        value={`${Number(result.toPrecision(8))} ${toUnit}`}
        accent
      />
    </div>
  );
}

function PasswordGeneratorTool() {
  const [length, setLength] = useState(20);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(false);
  const [password, setPassword] = useState(() =>
    generateSecurePassword({ length: 20, upper: true, lower: true, numbers: true, symbols: true })
  );

  const regen = () => {
    setPassword(
      generateSecurePassword({ length, upper, lower, numbers, symbols, excludeAmbiguous })
    );
  };

  const entropy = estimatePasswordEntropy(password);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <input
          type="text"
          readOnly
          value={password}
          aria-label="Generated password"
          className="flex-1 px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-base text-slate-900 dark:text-white"
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={regen}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Generate</span>
          </button>
          <CopyButton value={password} className="px-4 py-2.5" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">Length</span>
            <span className="font-mono font-semibold tabular-nums">{length} chars</span>
          </div>
          <input
            type="range"
            min={8}
            max={64}
            value={length}
            onChange={(e) => {
              const nextLen = Number(e.target.value);
              setLength(nextLen);
              setPassword(
                generateSecurePassword({
                  length: nextLen,
                  upper,
                  lower,
                  numbers,
                  symbols,
                  excludeAmbiguous,
                })
              );
            }}
            className="w-full accent-blue-600"
          />
          <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 text-sm">
            {[
              { label: 'Uppercase (A–Z)', val: upper, set: setUpper },
              { label: 'Lowercase (a–z)', val: lower, set: setLower },
              { label: 'Numbers (0–9)', val: numbers, set: setNumbers },
              { label: 'Symbols (!@#$)', val: symbols, set: setSymbols },
              { label: 'No ambiguous (O/0/l/1)', val: excludeAmbiguous, set: setExcludeAmbiguous },
            ].map((opt) => (
              <label key={opt.label} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={opt.val}
                  onChange={(e) => opt.set(e.target.checked)}
                  className="accent-blue-600"
                />
                <span className="text-slate-700 dark:text-slate-300">{opt.label}</span>
              </label>
            ))}
          </div>
        </div>

        <MetricCard
          label="Estimated Entropy"
          value={`${entropy.bits} bits · ${entropy.label}`}
          sub="Generated via Web Crypto CSPRNG (stays strictly on your device)."
          accent={entropy.bits >= 60}
        />
      </div>
    </div>
  );
}

interface InvoiceLine {
  id: string;
  description: string;
  qty: number;
  price: number;
}

function InvoiceGeneratorTool() {
  const [businessName, setBusinessName] = useState('Mr.X Digital Studio');
  const [clientName, setClientName] = useState('Acme Corporation');
  const [invoiceNo, setInvoiceNo] = useState('INV-2026-001');
  const [taxRate, setTaxRate] = useState(10);
  const [currency, setCurrency] = useState('$');
  const [lines, setLines] = useState<InvoiceLine[]>([
    { id: '1', description: 'Web application architecture & build', qty: 1, price: 1200 },
    { id: '2', description: 'Security audit & deployment setup', qty: 2, price: 350 },
  ]);

  const subtotal = lines.reduce((sum, l) => sum + l.qty * l.price, 0);
  const tax = subtotal * (taxRate / 100);
  const total = subtotal + tax;

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      { id: String(Date.now()), description: 'New service item', qty: 1, price: 100 },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <input
          type="text"
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          placeholder="Your business"
          aria-label="Business name"
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm"
        />
        <input
          type="text"
          value={clientName}
          onChange={(e) => setClientName(e.target.value)}
          placeholder="Client name"
          aria-label="Client name"
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm"
        />
        <input
          type="text"
          value={invoiceNo}
          onChange={(e) => setInvoiceNo(e.target.value)}
          placeholder="Invoice #"
          aria-label="Invoice number"
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm"
        />
        <input
          type="number"
          min={0}
          max={50}
          value={taxRate}
          onChange={(e) => setTaxRate(Number(e.target.value))}
          placeholder="Tax %"
          aria-label="Tax percent"
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm"
        />
        <select
          aria-label="Currency symbol"
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm"
        >
          <option value="$">USD ($)</option>
          <option value="€">EUR (€)</option>
          <option value="£">GBP (£)</option>
          <option value="₹">INR (₹)</option>
          <option value="৳">BDT (৳)</option>
        </select>
      </div>

      <div className="space-y-2">
        {lines.map((line) => (
          <div key={line.id} className="grid grid-cols-12 gap-2 items-center">
            <input
              type="text"
              value={line.description}
              onChange={(e) =>
                setLines((prev) =>
                  prev.map((l) => (l.id === line.id ? { ...l, description: e.target.value } : l))
                )
              }
              className="col-span-6 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm"
            />
            <input
              type="number"
              min={1}
              value={line.qty}
              onChange={(e) =>
                setLines((prev) =>
                  prev.map((l) => (l.id === line.id ? { ...l, qty: Number(e.target.value) } : l))
                )
              }
              className="col-span-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm text-right"
            />
            <input
              type="number"
              min={0}
              value={line.price}
              onChange={(e) =>
                setLines((prev) =>
                  prev.map((l) => (l.id === line.id ? { ...l, price: Number(e.target.value) } : l))
                )
              }
              className="col-span-3 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm text-right"
            />
            <button
              type="button"
              onClick={() => setLines((prev) => prev.filter((l) => l.id !== line.id))}
              aria-label="Remove line item"
              className="col-span-1 flex justify-center p-2 text-slate-400 hover:text-red-500 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={addLine}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer pt-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add line item</span>
        </button>
      </div>

      {/* Live Preview */}
      <div className="p-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-950 space-y-4">
        <div className="flex flex-wrap justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <p className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {businessName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Billed to: {clientName}
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
              {invoiceNo}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {new Date().toLocaleDateString()}
            </p>
          </div>
        </div>
        <div className="flex justify-end">
          <dl className="w-64 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Subtotal</dt>
              <dd className="tabular-nums font-mono">{currency}{subtotal.toFixed(2)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Tax ({taxRate}%)</dt>
              <dd className="tabular-nums font-mono">{currency}{tax.toFixed(2)}</dd>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 font-bold text-base">
              <dt>Total Due</dt>
              <dd className="tabular-nums font-mono text-blue-600 dark:text-blue-400">
                {currency}{total.toFixed(2)}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium cursor-pointer"
      >
        <Printer className="w-4 h-4" />
        <span>Print / Save as PDF</span>
      </button>
    </div>
  );
}

function GstVatTool() {
  const [amount, setAmount] = useState(1000);
  const [rate, setRate] = useState(18);
  const [mode, setMode] = useState<'exclusive' | 'inclusive'>('exclusive');
  const res = calculateGstVat(amount, rate, mode);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Amount
          </label>
          <input
            type="number"
            min={0}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            GST/VAT Rate (%)
          </label>
          <input
            type="number"
            min={0}
            max={100}
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Calculation Mode
          </label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'exclusive' | 'inclusive')}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm"
          >
            <option value="exclusive">Add Tax (Exclusive)</option>
            <option value="inclusive">Remove Tax (Inclusive)</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Net Base Amount" value={res.baseAmount.toFixed(2)} />
        <MetricCard label={`Total Tax (${rate}%)`} value={res.taxAmount.toFixed(2)} />
        <MetricCard label="CGST / SGST (Half Each)" value={res.halfTax.toFixed(2)} />
        <MetricCard label="Gross Total" value={res.grossAmount.toFixed(2)} accent />
      </div>
    </div>
  );
}

function TimeZoneConverterTool() {
  const [sourceZone, setSourceZone] = useState('UTC');
  const [timeStr, setTimeStr] = useState(() => new Date().toISOString().slice(0, 16));

  const baseDate = new Date(timeStr ? `${timeStr}:00Z` : Date.now());
  const formatInZone = (zone: string) => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      }).format(Number.isNaN(baseDate.getTime()) ? new Date() : baseDate);
    } catch {
      return 'Invalid zone';
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Reference Date & Time (UTC input)
          </label>
          <input
            type="datetime-local"
            value={timeStr}
            onChange={(e) => setTimeStr(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Highlight Zone
          </label>
          <select
            value={sourceZone}
            onChange={(e) => setSourceZone(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm"
          >
            {WORLD_TIMEZONES.map((z) => (
              <option key={z.zone} value={z.zone}>
                {z.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {WORLD_TIMEZONES.map((z) => (
          <div
            key={z.zone}
            className={`p-3.5 rounded-lg border ${
              z.zone === sourceZone
                ? 'border-blue-400 dark:border-blue-600 bg-blue-50 dark:bg-blue-600/10'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900'
            }`}
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{z.label}</p>
            <p className="text-sm font-mono font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
              {formatInZone(z.zone)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  accent = false,
}: {
  label: string;
  value: string;
  sub?: string;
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
      {sub && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{sub}</p>}
    </div>
  );
}
