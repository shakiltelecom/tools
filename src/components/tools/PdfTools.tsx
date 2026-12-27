import React, { useState } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import { ArrowDown, ArrowUp, Download, RotateCw, Trash2, Upload } from 'lucide-react';
import { formatBytes, parsePageRanges } from '../../lib/toolEngines';
import { CopyButton, downloadBlob } from '../ui/Icon';
import { ImageToolRunner } from './ImageTools';

export function PdfToolRunner({ slug }: { slug: string }) {
  switch (slug) {
    case 'pdf-merger':
      return <PdfMergerTool />;
    case 'pdf-splitter':
      return <PdfSplitterTool />;
    case 'pdf-compressor':
      return <PdfCompressorTool />;
    case 'pdf-page-organizer':
      return <PdfOrganizerTool />;
    case 'pdf-from-images':
      return <ImageToolRunner slug="pdf-from-images" />;
    case 'pdf-converter':
    case 'pdf-to-image':
      return <PdfInspectorConverterTool mode={slug} />;
    default:
      return null;
  }
}

function PdfMergerTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const merge = async () => {
    if (files.length < 2) return;
    setBusy(true);
    setStatus('Merging PDFs...');
    try {
      const merged = await PDFDocument.create();
      for (const f of files) {
        const src = await PDFDocument.load(await f.arrayBuffer());
        const pages = await merged.copyPages(src, src.getPageIndices());
        for (const p of pages) merged.addPage(p);
      }
      const bytes = new Uint8Array(await merged.save());
      downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'mrx-merged.pdf');
      setStatus(`Merged ${files.length} files (${merged.getPageCount()} pages · ${formatBytes(bytes.byteLength)}).`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Merge failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 hover:border-blue-500 cursor-pointer text-center">
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
        <span className="text-sm font-medium text-slate-900 dark:text-white">
          Select 2 or more PDF files to merge
        </span>
        <span className="text-xs text-slate-500 mt-1">Processed locally via pdf-lib.</span>
        <input
          type="file"
          accept="application/pdf"
          multiple
          onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          className="hidden"
        />
      </label>

      {files.length > 0 && (
        <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 text-sm">
          {files.map((f, idx) => (
            <li key={`${f.name}-${idx}`} className="py-2.5 px-4 flex items-center justify-between gap-4">
              <span className="truncate">{idx + 1}. {f.name}</span>
              <span className="text-xs font-mono text-slate-500 shrink-0">{formatBytes(f.size)}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void merge()}
          disabled={files.length < 2 || busy}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>{busy ? 'Merging...' : 'Merge & Download'}</span>
        </button>
        {status && <span className="text-xs text-slate-500 dark:text-slate-400">{status}</span>}
      </div>
    </div>
  );
}

function PdfSplitterTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [rangeSpec, setRangeSpec] = useState('1-2');
  const [status, setStatus] = useState('');

  const loadPdf = async (f: File | undefined) => {
    if (!f) return;
    try {
      const doc = await PDFDocument.load(await f.arrayBuffer());
      setFile(f);
      setPageCount(doc.getPageCount());
      setRangeSpec(doc.getPageCount() >= 2 ? '1-2' : '1');
      setStatus(`Loaded ${doc.getPageCount()} pages.`);
    } catch {
      setStatus('Could not parse PDF file.');
    }
  };

  const split = async () => {
    if (!file) return;
    const indices = parsePageRanges(rangeSpec, pageCount);
    if (indices.length === 0) {
      setStatus('Enter valid page numbers within range.');
      return;
    }
    const src = await PDFDocument.load(await file.arrayBuffer());
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, indices);
    for (const p of pages) out.addPage(p);
    const bytes = new Uint8Array(await out.save());
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'mrx-split.pdf');
    setStatus(`Extracted ${indices.length} pages (${formatBytes(bytes.byteLength)}).`);
  };

  return (
    <div className="space-y-5">
      <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 hover:border-blue-500 cursor-pointer text-center">
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
        <span className="text-sm font-medium text-slate-900 dark:text-white">
          {file ? `${file.name} (${pageCount} pages)` : 'Select a PDF to split'}
        </span>
        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => void loadPdf(e.target.files?.[0])}
          className="hidden"
        />
      </label>

      {pageCount > 0 && (
        <div className="max-w-sm">
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Pages to Extract (1–{pageCount})
          </label>
          <input
            type="text"
            value={rangeSpec}
            onChange={(e) => setRangeSpec(e.target.value)}
            placeholder="e.g. 1-3, 5"
            className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm"
          />
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void split()}
          disabled={!file}
          className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
        >
          Extract Pages
        </button>
        {status && <span className="text-xs text-slate-500 dark:text-slate-400">{status}</span>}
      </div>
    </div>
  );
}

function PdfCompressorTool() {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState('');

  const compress = async () => {
    if (!file) return;
    setStatus('Optimizing PDF structure...');
    try {
      const src = await PDFDocument.load(await file.arrayBuffer());
      src.setTitle('');
      src.setAuthor('');
      src.setSubject('');
      src.setKeywords([]);
      src.setCreator('Mr.X Tools');
      const bytes = new Uint8Array(await src.save({ useObjectStreams: true }));
      downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `mrx-optimized-${file.name}`);
      const delta = ((1 - bytes.byteLength / file.size) * 100).toFixed(1);
      setStatus(
        `Original: ${formatBytes(file.size)} → Optimized: ${formatBytes(bytes.byteLength)} (${delta}% change)`
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Optimization failed.');
    }
  };

  return (
    <div className="space-y-5">
      <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 hover:border-blue-500 cursor-pointer text-center">
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
        <span className="text-sm font-medium text-slate-900 dark:text-white">
          {file ? `${file.name} (${formatBytes(file.size)})` : 'Select a PDF to optimize'}
        </span>
        <span className="text-xs text-slate-500 mt-1">
          Repacks with object streams and strips redundant metadata locally.
        </span>
        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="hidden"
        />
      </label>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void compress()}
          disabled={!file}
          className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
        >
          Optimize & Download
        </button>
        {status && <span className="text-xs text-slate-500 dark:text-slate-400">{status}</span>}
      </div>
    </div>
  );
}

interface PageItem {
  originalIndex: number;
  rotation: number;
}

function PdfOrganizerTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [status, setStatus] = useState('');

  const loadPdf = async (f: File | undefined) => {
    if (!f) return;
    const doc = await PDFDocument.load(await f.arrayBuffer());
    setFile(f);
    setPages(doc.getPageIndices().map((i) => ({ originalIndex: i, rotation: 0 })));
    setStatus(`Loaded ${doc.getPageCount()} pages.`);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const next = idx + dir;
    if (next < 0 || next >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      [copy[idx], copy[next]] = [copy[next], copy[idx]];
      return copy;
    });
  };

  const exportOrganized = async () => {
    if (!file || pages.length === 0) return;
    const src = await PDFDocument.load(await file.arrayBuffer());
    const out = await PDFDocument.create();
    const copied = await out.copyPages(
      src,
      pages.map((p) => p.originalIndex)
    );
    copied.forEach((p, idx) => {
      const rot = pages[idx].rotation;
      if (rot) p.setRotation(degrees(rot));
      out.addPage(p);
    });
    const bytes = new Uint8Array(await out.save());
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'mrx-organized.pdf');
    setStatus(`Saved ${pages.length} organized pages (${formatBytes(bytes.byteLength)}).`);
  };

  return (
    <div className="space-y-5">
      <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 hover:border-blue-500 cursor-pointer text-center">
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
        <span className="text-sm font-medium text-slate-900 dark:text-white">
          {file ? file.name : 'Select a PDF to reorder, rotate, or delete pages'}
        </span>
        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => void loadPdf(e.target.files?.[0])}
          className="hidden"
        />
      </label>

      {pages.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {pages.map((p, idx) => (
            <div
              key={`${p.originalIndex}-${idx}`}
              className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900 text-center space-y-2"
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Page {p.originalIndex + 1}
              </p>
              <p className="text-[11px] font-mono text-slate-500">{p.rotation}°</p>
              <div className="flex items-center justify-center gap-1">
                <button
                  type="button"
                  onClick={() => move(idx, -1)}
                  aria-label="Move page earlier"
                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-navy-700 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, 1)}
                  aria-label="Move page later"
                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-navy-700 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPages((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, rotation: (item.rotation + 90) % 360 } : item
                      )
                    )
                  }
                  aria-label="Rotate page 90 degrees"
                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-navy-700 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPages((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove page"
                  className="p-1 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void exportOrganized()}
          disabled={pages.length === 0}
          className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
        >
          Save Organized PDF
        </button>
        {status && <span className="text-xs text-slate-500 dark:text-slate-400">{status}</span>}
      </div>
    </div>
  );
}

function PdfInspectorConverterTool({ mode }: { mode: string }) {
  const [output, setOutput] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [status, setStatus] = useState('');

  const handleFile = async (f: File | undefined) => {
    if (!f) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const url = URL.createObjectURL(f);
    setPreviewUrl(url);
    try {
      const doc = await PDFDocument.load(await f.arrayBuffer());
      const pages = doc.getPages().map((p, idx) => ({
        page: idx + 1,
        widthPt: Math.round(p.getWidth()),
        heightPt: Math.round(p.getHeight()),
        rotation: p.getRotation().angle,
      }));
      const report = {
        fileName: f.name,
        fileSize: formatBytes(f.size),
        pageCount: doc.getPageCount(),
        title: doc.getTitle() || null,
        author: doc.getAuthor() || null,
        subject: doc.getSubject() || null,
        creator: doc.getCreator() || null,
        producer: doc.getProducer() || null,
        pages,
      };
      setOutput(JSON.stringify(report, null, 2));
      setStatus(
        mode === 'pdf-to-image'
          ? 'Document preview loaded below. High-DPI raster export requires a server-side PDF renderer (Poppler/Chromium).'
          : `Inspected ${doc.getPageCount()} pages.`
      );
    } catch {
      setStatus('Could not inspect PDF document.');
    }
  };

  return (
    <div className="space-y-5">
      <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 hover:border-blue-500 cursor-pointer text-center">
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
        <span className="text-sm font-medium text-slate-900 dark:text-white">
          Select a PDF file to {mode === 'pdf-to-image' ? 'preview & inspect' : 'convert metadata to JSON'}
        </span>
        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => void handleFile(e.target.files?.[0])}
          className="hidden"
        />
      </label>

      {status && <p className="text-xs text-slate-500 dark:text-slate-400">{status}</p>}

      {output && (
        <div className="space-y-2">
          <div className="flex justify-end">
            <CopyButton value={output} label="Copy JSON" />
          </div>
          <pre className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-950 font-mono text-xs overflow-x-auto max-h-80">
            {output}
          </pre>
        </div>
      )}

      {previewUrl && mode === 'pdf-to-image' && (
        <iframe
          src={previewUrl}
          title="PDF preview"
          className="w-full h-[500px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
        />
      )}
    </div>
  );
}
