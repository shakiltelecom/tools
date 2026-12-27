import React, { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { formatBytes } from '../../lib/toolEngines';
import { downloadBlob } from '../ui/Icon';

export function MediaToolRunner({ slug }: { slug: string }) {
  switch (slug) {
    case 'video-metadata':
      return <VideoMetadataTool />;
    case 'video-to-mp3':
    case 'audio-converter':
    case 'audio-trimmer':
      return <AudioWorkbench mode={slug} />;
    case 'video-compressor':
    case 'video-trimmer':
    case 'video-converter':
      return <VideoRecorderWorkbench mode={slug} />;
    default:
      return null;
  }
}

function encodeWavFromAudioBuffer(buffer: AudioBuffer, startSec = 0, endSec?: number): Blob {
  const sampleRate = buffer.sampleRate;
  const numChannels = Math.min(buffer.numberOfChannels, 2);
  const startSample = Math.max(0, Math.floor(startSec * sampleRate));
  const endSample = Math.min(
    buffer.length,
    endSec !== undefined ? Math.floor(endSec * sampleRate) : buffer.length
  );
  const frameCount = Math.max(1, endSample - startSample);
  const dataLength = frameCount * numChannels * 2;
  const out = new ArrayBuffer(44 + dataLength);
  const view = new DataView(out);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }
  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][startSample + i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([out], { type: 'audio/wav' });
}

function VideoMetadataTool() {
  const [meta, setMeta] = useState<{ label: string; value: string }[]>([]);
  const [previewUrl, setPreviewUrl] = useState('');

  const handleFile = (f: File | undefined) => {
    if (!f) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const url = URL.createObjectURL(f);
    setPreviewUrl(url);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const dur = video.duration;
      const estBitrateMbps = dur > 0 ? ((f.size * 8) / dur / 1_000_000).toFixed(2) : 'N/A';
      setMeta([
        { label: 'File Name', value: f.name },
        { label: 'MIME Type', value: f.type || 'Unknown' },
        { label: 'File Size', value: formatBytes(f.size) },
        { label: 'Resolution', value: `${video.videoWidth} × ${video.videoHeight} px` },
        {
          label: 'Aspect Ratio',
          value: video.videoHeight ? (video.videoWidth / video.videoHeight).toFixed(2) : 'N/A',
        },
        { label: 'Duration', value: `${dur.toFixed(2)} seconds` },
        { label: 'Est. Average Bitrate', value: `${estBitrateMbps} Mbps` },
        { label: 'Last Modified', value: new Date(f.lastModified).toISOString() },
      ]);
    };
    video.src = url;
  };

  return (
    <div className="space-y-5">
      <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 hover:border-blue-500 cursor-pointer text-center">
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
        <span className="text-sm font-medium text-slate-900 dark:text-white">
          Select a video file to inspect locally
        </span>
        <input
          type="file"
          accept="video/*"
          onChange={(e) => handleFile(e.target.files?.[0])}
          className="hidden"
        />
      </label>

      {meta.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-sm text-left">
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {meta.map((row) => (
                <tr key={row.label}>
                  <td className="py-2.5 px-4 font-medium text-slate-600 dark:text-slate-400 w-52">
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
      )}

      {previewUrl && (
        <video src={previewUrl} controls className="w-full max-h-80 rounded-lg bg-black" />
      )}
    </div>
  );
}

function AudioWorkbench({ mode }: { mode: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(10);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [outputUrl, setOutputUrl] = useState('');
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [status, setStatus] = useState('');

  const loadMedia = async (f: File | undefined) => {
    if (!f) return;
    setStatus('Decoding audio track in browser...');
    try {
      const arrayBuf = await f.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      await ctx.close();
      setFile(f);
      setAudioBuffer(decoded);
      setDuration(decoded.duration);
      setStartSec(0);
      setEndSec(Number(decoded.duration.toFixed(1)));
      setStatus(
        `Decoded ${decoded.duration.toFixed(1)}s · ${decoded.sampleRate} Hz · ${decoded.numberOfChannels} ch`
      );
    } catch {
      setStatus('Browser could not decode the audio track in this file format.');
    }
  };

  const exportWav = () => {
    if (!audioBuffer) return;
    const blob = encodeWavFromAudioBuffer(
      audioBuffer,
      mode === 'audio-trimmer' ? startSec : 0,
      mode === 'audio-trimmer' ? endSec : audioBuffer.duration
    );
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    setOutputBlob(blob);
    setOutputUrl(URL.createObjectURL(blob));
    setStatus(`Ready: 16-bit PCM WAV (${formatBytes(blob.size)})`);
  };

  return (
    <div className="space-y-5">
      <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 hover:border-blue-500 cursor-pointer text-center">
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
        <span className="text-sm font-medium text-slate-900 dark:text-white">
          {file
            ? file.name
            : mode === 'video-to-mp3'
              ? 'Select a video file to extract its audio track'
              : 'Select an audio file (MP3, WAV, OGG, M4A)'}
        </span>
        <span className="text-xs text-slate-500 mt-1">
          Uses Web Audio API locally. Exports lossless 16-bit PCM WAV (server FFmpeg required for MP3 encoding).
        </span>
        <input
          type="file"
          accept={mode === 'video-to-mp3' ? 'video/*,audio/*' : 'audio/*'}
          onChange={(e) => void loadMedia(e.target.files?.[0])}
          className="hidden"
        />
      </label>

      {audioBuffer && mode === 'audio-trimmer' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Start Time (seconds, max {duration.toFixed(1)})
            </label>
            <input
              type="number"
              min={0}
              max={duration}
              step={0.1}
              value={startSec}
              onChange={(e) => setStartSec(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              End Time (seconds, max {duration.toFixed(1)})
            </label>
            <input
              type="number"
              min={0}
              max={duration}
              step={0.1}
              value={endSec}
              onChange={(e) => setEndSec(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm"
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={exportWav}
          disabled={!audioBuffer}
          className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
        >
          {mode === 'audio-trimmer' ? 'Trim & Export WAV' : 'Extract / Convert to WAV'}
        </button>
        {outputBlob && (
          <button
            type="button"
            onClick={() => downloadBlob(outputBlob, `mrx-${mode}.wav`)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 text-sm font-medium cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download .WAV</span>
          </button>
        )}
        {status && <span className="text-xs text-slate-500 dark:text-slate-400">{status}</span>}
      </div>

      {outputUrl && <audio src={outputUrl} controls className="w-full" />}
    </div>
  );
}

function VideoRecorderWorkbench({ mode }: { mode: string }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(5);
  const [bitrateKbps, setBitrateKbps] = useState(1200);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  const handleFile = (f: File | undefined) => {
    if (!f) return;
    if (srcUrl) URL.revokeObjectURL(srcUrl);
    const url = URL.createObjectURL(f);
    setFile(f);
    setSrcUrl(url);
    setStatus(`Loaded ${f.name} (${formatBytes(f.size)})`);
  };

  const runCapture = async () => {
    const video = videoRef.current;
    if (!video || !file) return;
    if (typeof MediaRecorder === 'undefined' || !('captureStream' in video)) {
      setStatus('This browser does not support video captureStream re-encoding.');
      return;
    }

    setBusy(true);
    setStatus('Re-encoding segment in real time via MediaRecorder...');
    try {
      const start = mode === 'video-trimmer' ? Math.max(0, startSec) : 0;
      const stop = mode === 'video-trimmer' ? Math.min(duration, Math.max(start + 0.5, endSec)) : duration;
      video.currentTime = start;
      await new Promise((r) => (video.onseeked = r));

      const stream = (video as HTMLVideoElement & { captureStream: () => MediaStream }).captureStream();
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: bitrateKbps * 1000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });
      recorder.start();
      await video.play();

      const timer = setInterval(() => {
        if (video.currentTime >= stop || video.ended) {
          clearInterval(timer);
          video.pause();
          recorder.stop();
        }
      }, 100);

      const blob = await done;
      downloadBlob(blob, `mrx-${mode}.webm`);
      setStatus(`Exported WebM (${formatBytes(blob.size)}).`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Video processing failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 hover:border-blue-500 cursor-pointer text-center">
        <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400 mb-2" />
        <span className="text-sm font-medium text-slate-900 dark:text-white">
          {file ? file.name : 'Select a video file to process locally'}
        </span>
        <span className="text-xs text-slate-500 mt-1">
          Real-time WebM re-encode via MediaRecorder. Works entirely offline in supported browsers.
        </span>
        <input
          type="file"
          accept="video/*"
          onChange={(e) => handleFile(e.target.files?.[0])}
          className="hidden"
        />
      </label>

      {srcUrl && (
        <video
          ref={videoRef}
          src={srcUrl}
          controls
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            setDuration(d);
            setEndSec(Number(Math.min(d, 5).toFixed(1)));
          }}
          className="w-full max-h-72 rounded-lg bg-black"
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Target Bitrate ({bitrateKbps} kbps)
          </label>
          <input
            type="range"
            min={300}
            max={4000}
            step={100}
            value={bitrateKbps}
            onChange={(e) => setBitrateKbps(Number(e.target.value))}
            className="w-full accent-blue-600 mt-2"
          />
        </div>
        {mode === 'video-trimmer' && (
          <>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Start (s)
              </label>
              <input
                type="number"
                min={0}
                max={duration}
                value={startSec}
                onChange={(e) => setStartSec(Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                End (s)
              </label>
              <input
                type="number"
                min={0}
                max={duration}
                value={endSec}
                onChange={(e) => setEndSec(Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 font-mono text-sm"
              />
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void runCapture()}
          disabled={!file || busy}
          className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
        >
          {busy ? 'Recording Output...' : 'Encode & Download .WebM'}
        </button>
        {status && <span className="text-xs text-slate-500 dark:text-slate-400">{status}</span>}
      </div>
    </div>
  );
}
