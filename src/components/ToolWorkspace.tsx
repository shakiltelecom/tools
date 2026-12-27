import React from 'react';
import { ArrowLeft, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCategoryBySlug, type CategorySlug } from '../lib/toolRegistry';
import { ToolIcon } from './ui/Icon';
import { MobileToolRunner } from './tools/MobileTools';
import { DailyToolRunner } from './tools/DailyTools';
import { ImageToolRunner } from './tools/ImageTools';
import { PdfToolRunner } from './tools/PdfTools';
import { MediaToolRunner } from './tools/MediaTools';
import { DeveloperToolRunner } from './tools/DeveloperTools';
import { AiToolRunner } from './tools/AiTools';
import { SocialToolRunner } from './tools/SocialTools';

export function ToolWorkspace({
  slug,
  onBackToCategory,
}: {
  slug: string;
  onBackToCategory: (cat: CategorySlug) => void;
}) {
  const { tools, favorites, toggleFavorite } = useApp();
  const tool = tools.find((t) => t.slug === slug);

  if (!tool) {
    return (
      <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-850 text-center">
        <p className="text-lg font-semibold text-slate-900 dark:text-white">Tool not found</p>
      </div>
    );
  }

  const category = getCategoryBySlug(tool.categorySlug);
  const isFav = favorites.includes(tool.slug);

  const renderRunner = () => {
    if (tool.status === 'disabled') {
      return (
        <div className="p-8 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-sm text-amber-900 dark:text-amber-200">
          This tool is currently disabled by an administrator.
        </div>
      );
    }
    switch (tool.categorySlug) {
      case 'mobile':
        return <MobileToolRunner slug={tool.slug} />;
      case 'daily':
        return <DailyToolRunner slug={tool.slug} />;
      case 'image':
        return <ImageToolRunner slug={tool.slug} />;
      case 'pdf':
        return <PdfToolRunner slug={tool.slug} />;
      case 'media':
        return <MediaToolRunner slug={tool.slug} />;
      case 'developer':
        return <DeveloperToolRunner slug={tool.slug} />;
      case 'ai':
        return <AiToolRunner slug={tool.slug} />;
      case 'social':
        return <SocialToolRunner slug={tool.slug} />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-5 fb-card flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onBackToCategory(tool.categorySlug)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1877F2] dark:text-[#58a6ff] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to {category?.shortName ?? 'Category'}</span>
          </button>

          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-full bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff] flex items-center justify-center shrink-0">
              <ToolIcon name={tool.icon} className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#1c1e21] dark:text-white tracking-tight">
                {tool.name}
              </h1>
              <p className="text-xs text-[#65676b] dark:text-[#b0b3b8] mt-0.5">
                {category?.name} ·{' '}
                {tool.executionMode === 'browser'
                  ? 'Runs locally in browser'
                  : tool.executionMode === 'hybrid'
                    ? 'Hybrid API'
                    : 'Runs on Mr.X Tools server'}
              </p>
            </div>
          </div>

          <p className="text-sm text-[#65676b] dark:text-[#b0b3b8] max-w-2xl">
            {tool.description}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void toggleFavorite(tool.slug)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
            isFav
              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700'
              : 'bg-[#e4e6eb] dark:bg-[#3a3b3c] text-[#1c1e21] dark:text-[#e4e6eb] hover:bg-[#d8dadf] dark:hover:bg-[#4e4f50]'
          }`}
        >
          <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400 text-amber-500' : ''}`} />
          <span>{isFav ? 'Saved' : 'Save Favorite'}</span>
        </button>
      </div>

      <section className="p-5 sm:p-6 rounded-2xl border border-[#dadde1] dark:border-[#3a3b3c] bg-white dark:bg-[#242526] fb-card">
        {renderRunner()}
      </section>
    </div>
  );
}
