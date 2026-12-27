import React, { useEffect, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Download, Upload } from 'lucide-react';
import { formatBytes } from '../../lib/toolEngines';
import { downloadBlob } from '../ui/Icon';

export function ImageToolRunner({ slug }: { slug: string }) {
  if (slug === 'image-to-pdf' || slug === 'pdf-from-images') {
    return <ImageToPdfTool />;
  }
  return <CanvasImageWorkbench mode={slug} />;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file.'));
    };
    img.src = url;
  });
}

function CanvasImageWorkbench({ mode }: { mode: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [quality, setQuality] = useState(0.75);
  const [targetFormat, setTargetFormat] = useState<'image/jpeg' | 'image/png' | 'image/webp'>(
    mode === 'jpg-to-png' || mode === 'image-bg-remover'
      ? 'image/png'
      : mode === 'png-to-jpg'
        ? 'image/jpeg'
        : 'image/webp'
  );
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(600);
  const [lockRatio, setLockRatio] = useState(true);
  const [bgColor, setBgColor] = useState('#ffffff');
  const [tolerance, setTolerance] = useState(32);
  const [cropRatio, setCropRatio] = useState<'free' | '1:1' | '4:3' | '16:9'>('1:1');
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (mode === 'jpg-to-png' || mode === 'image-bg-remover') setTargetFormat('image/png');
    else if (mode === 'png-to-jpg') setTargetFormat('image/jpeg');
    else if (mode === 'image-compressor') setTargetFormat('image/webp');
  }, [mode]);

  const handleFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const img = await loadImage(f);
      setFile(f);
      setImgEl(img);
      setWidth(img.naturalWidth);
      setHeight(img.naturalHeight);
      setOutputBlob(null);
      setPreviewUrl('');
      setStatus(`Loaded ${img.naturalWidth} × ${img.naturalHeight}px (${formatBytes(f.size)})`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to read image.');
    }
  };

  const processImage = async () => {
    if (!imgEl || !file) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let sx = 0;
    let sy = 0;
    let sw = imgEl.naturalWidth;
    let sh = imgEl.naturalHeight;
    let dw = mode === 'image-resizer' ? Math.max(1, width) : sw;
    let dh = mode === 'image-resizer' ? Math.max(1, height) : sh;

    if (mode === 'image-cropper' && cropRatio !== 'free') {
      const [rw, rh] = cropRatio.split(':').map(Number);
      const targetAspect = rw / rh;
      const curAspect = sw / sh;
      if (curAspect > targetAspect) {
        const nextW = Math.round(sh * targetAspect);
        sx = Math.round((sw - nextW) / 2);
        sw = nextW;
      } else {
        const nextH = Math.round(sw / targetAspect);
        sy = Math.round((sh - nextH) / 2);
        sh = nextH;
      }
      dw = sw;
      dh = sh;
    }

    canvas.width = dw;
    canvas.height = dh;

    if (targetFormat === 'image/jpeg') {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, dw, dh);
    }

    ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, dw, dh);

    // Local solid-background removal using corner sample + RGB Euclidean tolerance
    if (mode === 'image-bg-remover') {
      const imageData = ctx.getImageData(0, 0, dw, dh);
      const data = imageData.data;
      const refR = data[0];
      const refG = data[1];
      const refB = data[2];
      for (let i = 0; i < data.length; i += 4) {
        const dist = Math.hypot(data[i] - refR, data[i + 1] - refG, data[i + 2] - refB);
        if (dist <= tolerance) {
          data[i + 3] = 0;
        }
      }
      ctx.putImageData(imageData, 0, 0);
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, targetFormat, quality)
    );
    if (!blob) {
      setStatus('Export failed.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const url = URL.createObjectURL(blob);
    setOutputBlob(blob);
    setPreviewUrl(url);
    const delta = ((1 - blob.size / file.size) * 100).toFixed(1);
    setStatus(
      `Ready: ${dw} × ${dh}px · ${formatBytes(blob.size)} (${Number(delta) >= 0 ? `${delta}% smaller` : `${Math.abs(Number(delta))}% larger`})`
    );
  };

  const ext = targetFormat === 'image/png' ? 'png' : targetFormat === 'image/webp' ? 'webp' : 'jpg';

  return (
    <div className="space-y-6">
      <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 hover:border-blue-500 transition-colors cursor-pointer text-center">
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
        <span className="text-sm font-medium text-slate-900 dark:text-white">
          {file ? file.name : 'Drop or click to select an image (PNG, JPG, WebP)'}
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Processed locally via HTML5 Canvas — your image never leaves your browser.
        </span>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => void handleFile(e.target.files?.[0])}
          className="hidden"
        />
      </label>

      {imgEl && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-900">
          {mode === 'image-resizer' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Width (px)
                </label>
                <input
                  type="number"
                  min={1}
                  max={8000}
                  value={width}
                  onChange={(e) => {
                    const nextW = Number(e.target.value);
                    setWidth(nextW);
                    if (lockRatio && imgEl.naturalWidth > 0) {
                      setHeight(Math.round((nextW * imgEl.naturalHeight) / imgEl.naturalWidth));
                    }
                  }}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-800 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Height (px)
                </label>
                <input
                  type="number"
                  min={1}
                  max={8000}
                  value={height}
                  onChange={(e) => {
                    const nextH = Number(e.target.value);
                    setHeight(nextH);
                    if (lockRatio && imgEl.naturalHeight > 0) {
                      setWidth(Math.round((nextH * imgEl.naturalWidth) / imgEl.naturalHeight));
                    }
                  }}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-800 font-mono text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 mt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lockRatio}
                  onChange={(e) => setLockRatio(e.target.checked)}
                  className="accent-blue-600"
                />
                <span>Lock aspect ratio</span>
              </label>
            </>
          )}

          {mode === 'image-cropper' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Aspect Ratio (Center Crop)
              </label>
              <select
                value={cropRatio}
                onChange={(e) => setCropRatio(e.target.value as 'free' | '1:1' | '4:3' | '16:9')}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-800 text-sm"
              >
                <option value="1:1">1:1 Square</option>
                <option value="4:3">4:3 Standard</option>
                <option value="16:9">16:9 Widescreen</option>
                <option value="free">Original</option>
              </select>
            </div>
          )}

          {mode === 'image-bg-remover' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Color Tolerance ({tolerance})
              </label>
              <input
                type="range"
                min={5}
                max={140}
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
                className="w-full accent-blue-600 mt-2"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Samples top-left pixel to erase matching solid backgrounds.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Output Format
            </label>
            <select
              value={targetFormat}
              onChange={(e) =>
                setTargetFormat(e.target.value as 'image/jpeg' | 'image/png' | 'image/webp')
              }
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-navy-800 text-sm"
            >
              <option value="image/webp">WebP</option>
              <option value="image/jpeg">JPEG</option>
              <option value="image/png">PNG</option>
            </select>
          </div>

          {targetFormat !== 'image/png' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Quality ({Math.round(quality * 100)}%)
              </label>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full accent-blue-600 mt-2"
              />
            </div>
          )}

          {targetFormat === 'image/jpeg' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Transparency Fill Color
              </label>
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="w-14 h-9 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
              />
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void processImage()}
          disabled={!imgEl}
          className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
        >
          Process Image
        </button>
        {outputBlob && (
          <button
            type="button"
            onClick={() => downloadBlob(outputBlob, `mrx-${mode}.${ext}`)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 text-sm font-medium cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download .{ext.toUpperCase()}</span>
          </button>
        )}
        {status && <span className="text-xs text-slate-500 dark:text-slate-400">{status}</span>}
      </div>

      {previewUrl && (
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-[repeating-conic-gradient(#cbd5e1_0%_25%,transparent_0%_50%)] dark:bg-[repeating-conic-gradient(#1e293b_0%_25%,transparent_0%_50%)] bg-[length:16px_16px] flex justify-center">
          <img
            src={previewUrl}
            alt="Processed output preview"
            className="max-h-96 object-contain rounded"
          />
        </div>
      )}
    </div>
  );
}

function ImageToPdfTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [building, setBuilding] = useState(false);
  const [status, setStatus] = useState('');

  const buildPdf = async () => {
    if (files.length === 0) return;
    setBuilding(true);
    setStatus('Building PDF...');
    try {
      const pdf = await PDFDocument.create();
      for (const file of files) {
        const bytes = await file.arrayBuffer();
        const isPng = file.type === 'image/png';
        let embedded;
        if (isPng) {
          embedded = await pdf.embedPng(bytes);
        } else {
          // Convert WebP/other images through canvas to JPEG
          const img = await loadImage(file);
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          const jpgBlob = await new Promise<Blob>((resolve) =>
            canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.92)
          );
          embedded = await pdf.embedJpg(await jpgBlob.arrayBuffer());
        }
        const page = pdf.addPage([embedded.width, embedded.height]);
        page.drawImage(embedded, {
          x: 0,
          y: 0,
          width: embedded.width,
          height: embedded.height,
        });
      }
      const pdfBytes = await pdf.save();
      const copy = new Uint8Array(pdfBytes);
      downloadBlob(new Blob([copy], { type: 'application/pdf' }), 'mrx-images.pdf');
      setStatus(`Exported ${files.length}-page PDF (${formatBytes(copy.byteLength)}).`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="space-y-5">
      <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 hover:border-blue-500 cursor-pointer text-center">
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
        <span className="text-sm font-medium text-slate-900 dark:text-white">
          Select one or more images (PNG, JPG, WebP)
        </span>
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          className="hidden"
        />
      </label>

      {files.length > 0 && (
        <ul className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 text-sm">
          {files.map((f, idx) => (
            <li key={`${f.name}-${idx}`} className="py-2.5 px-4 flex justify-between">
              <span className="truncate text-slate-800 dark:text-slate-200">{f.name}</span>
              <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0 ml-4">
                {formatBytes(f.size)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void buildPdf()}
          disabled={files.length === 0 || building}
          className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
        >
          {building ? 'Generating...' : 'Export PDF'}
        </button>
        {status && <span className="text-xs text-slate-500 dark:text-slate-400">{status}</span>}
      </div>
    </div>
  );
}
