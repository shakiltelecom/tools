import React, { useState } from 'react';
import { Sparkles, AlertCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CopyButton } from '../ui/Icon';

export function AiToolRunner({ slug }: { slug: string }) {
  const { apiFetch, publicSettings } = useApp();
  const [prompt, setPrompt] = useState('');
  const [tone, setTone] = useState('Professional');
  const [targetLanguage, setTargetLanguage] = useState('Spanish');
  const [platform, setPlatform] = useState('LinkedIn');
  const [output, setOutput] = useState('');
  const [meta, setMeta] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError('');
    setOutput('');
    setMeta('');

    try {
      const data = await apiFetch<{
        output: string;
        provider: string;
        model: string;
        aiUsedToday: number;
        aiDailyLimit: number;
      }>(`/api/tools/${encodeURIComponent(slug)}/execute`, {
        method: 'POST',
        body: JSON.stringify({
          prompt,
          tone:
            slug === 'ai-article-writer' ||
            slug === 'ai-content-rewriter' ||
            slug === 'ai-email-writer' ||
            slug === 'ai-social-caption'
              ? tone
              : undefined,
          targetLanguage: slug === 'ai-translator' ? targetLanguage : undefined,
          platform: slug === 'ai-social-caption' || slug === 'ai-hashtag-generator' ? platform : undefined,
        }),
      });
      setOutput(data.output);
      setMeta(`${data.provider} · Today: ${data.aiUsedToday}/${data.aiDailyLimit} requests`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {!publicSettings.geminiConfigured && (
        <div className="flex items-start gap-3 p-4 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-sm text-amber-900 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <p>
            Google Gemini server configuration is not detected yet. Add{' '}
            <code className="font-mono text-xs">GEMINI_API_KEY</code> in Settings → Secrets to activate server-side AI generation.
          </p>
        </div>
      )}

      <form onSubmit={handleRun} className="space-y-4">
        <div className="flex flex-wrap gap-3">
          {(slug === 'ai-article-writer' ||
            slug === 'ai-content-rewriter' ||
            slug === 'ai-email-writer' ||
            slug === 'ai-social-caption') && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tone
              </label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm"
              >
                <option>Professional</option>
                <option>Friendly</option>
                <option>Concise</option>
                <option>Technical</option>
                <option>Persuasive</option>
              </select>
            </div>
          )}

          {slug === 'ai-translator' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Target Language
              </label>
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm"
              >
                <option>Spanish</option>
                <option>French</option>
                <option>German</option>
                <option>Arabic</option>
                <option>Hindi</option>
                <option>Bengali</option>
                <option>Urdu</option>
                <option>Japanese</option>
                <option>Chinese (Simplified)</option>
                <option>Portuguese</option>
              </select>
            </div>
          )}

          {(slug === 'ai-social-caption' || slug === 'ai-hashtag-generator') && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Platform
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-900 text-sm"
              >
                <option>LinkedIn</option>
                <option>Instagram</option>
                <option>YouTube</option>
                <option>TikTok</option>
                <option>X (Twitter)</option>
                <option>Facebook</option>
              </select>
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="ai-prompt"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
          >
            Your Prompt / Source Content
          </label>
          <textarea
            id="ai-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={5}
            required
            placeholder="Describe what you want to generate, rewrite, translate, or draft..."
            className="w-full p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navy-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/40"
          />
        </div>

        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:opacity-50 text-white text-sm font-medium cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          <span>{loading ? 'Generating...' : 'Generate with Gemini'}</span>
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/60 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {output && (
        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">{meta}</span>
            <CopyButton value={output} label="Copy Result" />
          </div>
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-navy-950 text-sm text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
            {output}
          </div>
        </div>
      )}
    </div>
  );
}
