import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Flame,
  Search,
  Sparkles,
  Star,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ToolIcon } from './ui/Icon';
import type { CategorySlug, ToolDefinition } from '../lib/toolRegistry';

interface DashboardHomeProps {
  mode?: 'home' | 'all-tools';
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectCategory: (slug: CategorySlug) => void;
  onSelectTool: (slug: string) => void;
}

const POPULAR_SLUGS = [
  'image-compressor',
  'pdf-merger',
  'json-formatter',
  'password-generator',
  'imei-checker',
  'ai-text-generator',
];

const RECENTLY_ADDED_SLUGS = [
  'firmware-database',
  'ai-youtube-description',
  'video-to-mp3',
  'pdf-page-organizer',
];

const RECOMMENDED_SLUGS = [
  'qr-code-generator',
  'invoice-generator',
  'image-resizer',
  'currency-converter',
];

const TRENDING_SLUGS = [
  'ai-content-rewriter',
  'png-to-jpg',
  'speed-test',
  'social-youtube',
];

const LATEST_UPDATES = [
  {
    id: 'upd-security',
    title: 'Web Crypto AES-256-GCM Secret Protection',
    summary:
      'Custom API provider credentials now use unique 12-byte random IVs, separate authentication tags, and strict 256-bit ENCRYPTION_KEY validation for Cloudflare Workers compatibility.',
    dateLabel: 'Security Update · Today',
    actionLabel: 'Inspect Admin Console',
    target: { kind: 'category' as const, slug: 'developer' as CategorySlug },
  },
  {
    id: 'upd-firmware',
    title: 'Official Android 15 Firmware References Expanded',
    summary:
      'Browse verified build numbers, device codes, regions, and SHA-256 checksums for Google Pixel, Samsung Galaxy, OnePlus, and Xiaomi devices.',
    dateLabel: 'Database Update · Recent',
    actionLabel: 'Open Firmware Database',
    target: { kind: 'tool' as const, slug: 'firmware-database' },
  },
  {
    id: 'upd-ai',
    title: 'Server-Side AI Studio Ready for Creators',
    summary:
      'Generate structured emails, captions, hashtags, articles, translations, and YouTube descriptions from one simple workspace with no API setup required in the browser.',
    dateLabel: 'AI Studio · Recent',
    actionLabel: 'Browse AI Tools',
    target: { kind: 'category' as const, slug: 'ai' as CategorySlug },
  },
];

export function DashboardHome({
  mode = 'home',
  searchQuery,
  onSearchChange,
  onSelectCategory,
  onSelectTool,
}: DashboardHomeProps) {
  const { categories, tools, favorites, toggleFavorite, user, catalogLoading } = useApp();
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'browser' | 'server'>('all');

  const activeTools = useMemo(
    () => tools.filter((t) => t.status !== 'disabled'),
    [tools]
  );

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeTools.filter((t) => {
      if (selectedFilter === 'browser' && t.executionMode !== 'browser') return false;
      if (selectedFilter === 'server' && t.executionMode === 'browser') return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.categorySlug.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.includes(q))
      );
    });
  }, [activeTools, searchQuery, selectedFilter]);

  const pickTools = (slugs: string[]) =>
    slugs
      .map((s) => activeTools.find((t) => t.slug === s))
      .filter((t): t is ToolDefinition => Boolean(t));

  const popularTools = useMemo(() => pickTools(POPULAR_SLUGS), [activeTools]);
  const recentAddedTools = useMemo(() => pickTools(RECENTLY_ADDED_SLUGS), [activeTools]);
  const recommendedTools = useMemo(() => pickTools(RECOMMENDED_SLUGS), [activeTools]);
  const trendingTools = useMemo(() => pickTools(TRENDING_SLUGS), [activeTools]);

  const isFiltering =
    mode === 'all-tools' || searchQuery.trim().length > 0 || selectedFilter !== 'all';

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Welcome Card with Clean Bright Blue Visual */}
      {mode === 'home' && (
        <section className="relative overflow-hidden rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] fb-card">
          <img
            src="/src/assets/images/mrx_light_welcome_banner_1798359530424.jpg"
            alt="Soft geometric blue glass shapes welcoming users to Mr.X Tools"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-right opacity-90 dark:opacity-20 pointer-events-none"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-white via-white/95 to-white/15 dark:from-[#242526] dark:via-[#242526]/95 dark:to-[#242526]/65"
            aria-hidden="true"
          />
          <div className="relative z-10 p-5 sm:p-6 space-y-4">
            <div className="max-w-lg space-y-1.5">
              <p className="text-xs font-semibold text-[#1877F2] dark:text-[#58a6ff]">
                Welcome back{user ? `, ${user.name.split(' ')[0]}` : ''} · {activeTools.length} tools ready
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1c1e21] dark:text-white text-balance">
                Everything you need, in one familiar place.
              </h1>
              <p className="text-sm text-[#65676b] dark:text-[#b0b3b8] leading-relaxed max-w-md">
                Pick a tool below or search instantly. Most utilities work right in your browser with zero uploads.
              </p>
            </div>

            {/* Large Search Box */}
            <div className="relative max-w-2xl">
              <Search
                className="w-5 h-5 text-[#65676b] dark:text-[#b0b3b8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none z-10"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search tools — try PDF, image compressor, IMEI, password, AI..."
                aria-label="Search all tools"
                className="w-full h-12 pl-12 pr-4 rounded-full bg-white dark:bg-[#3a3b3c] border border-[#dadde1] dark:border-[#4e4f50] text-[15px] text-[#1c1e21] dark:text-[#e4e6eb] placeholder:text-[#65676b] dark:placeholder:text-[#b0b3b8] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/40 shadow-sm"
              />
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {[
                { label: 'AI Studio', slug: 'ai' as CategorySlug },
                { label: 'Image Tools', slug: 'image' as CategorySlug },
                { label: 'PDF Tools', slug: 'pdf' as CategorySlug },
                { label: 'Developer', slug: 'developer' as CategorySlug },
                { label: 'Mobile Tech', slug: 'mobile' as CategorySlug },
              ].map((item) => (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => onSelectCategory(item.slug)}
                  className="px-3.5 py-1.5 rounded-full bg-[#e7f3ff] dark:bg-[#263951] hover:bg-[#d6eaff] dark:hover:bg-[#314a69] text-[#1877F2] dark:text-[#58a6ff] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* All Tools / Search Mode Header & Filter Tabs */}
      {isFiltering && (
        <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-4 sm:p-5 space-y-4 fb-card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-[#1c1e21] dark:text-white">
                {searchQuery.trim() ? `Results for "${searchQuery.trim()}"` : 'All Tools'}
              </h1>
              <p className="text-xs text-[#65676b] dark:text-[#b0b3b8] mt-0.5 tabular-nums">
                Showing {filteredTools.length} of {activeTools.length} available tools
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Filter tools by execution mode"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#f0f2f5] dark:bg-[#3a3b3c]"
            >
              {[
                { id: 'all', label: 'All' },
                { id: 'browser', label: 'On Device' },
                { id: 'server', label: 'Server & AI' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={selectedFilter === tab.id}
                  type="button"
                  onClick={() => setSelectedFilter(tab.id as 'all' | 'browser' | 'server')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedFilter === tab.id
                      ? 'bg-white dark:bg-[#242526] text-[#1877F2] dark:text-[#58a6ff] shadow-sm'
                      : 'text-[#65676b] dark:text-[#b0b3b8] hover:text-[#1c1e21] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search
              className="w-4 h-4 text-[#65676b] dark:text-[#b0b3b8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter by name, category, or keyword..."
              aria-label="Filter tools"
              className="w-full h-11 pl-10 pr-4 rounded-full bg-[#f0f2f5] dark:bg-[#3a3b3c] text-sm text-[#1c1e21] dark:text-[#e4e6eb] placeholder:text-[#65676b] dark:placeholder:text-[#b0b3b8] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/40"
            />
          </div>

          {catalogLoading ? (
            <ToolGridSkeleton count={6} />
          ) : filteredTools.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-base font-semibold text-[#1c1e21] dark:text-white">
                No matching tools found
              </p>
              <p className="text-sm text-[#65676b] dark:text-[#b0b3b8]">
                Try a simpler word like PDF, JSON, resize, password, or translate.
              </p>
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  setSelectedFilter('all');
                }}
                className="mt-2 px-4 py-2 rounded-lg bg-[#1877F2] hover:bg-[#166fe5] text-white text-sm font-semibold cursor-pointer"
              >
                Clear Search
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredTools.map((tool) => (
                <ToolCard
                  key={tool.slug}
                  tool={tool}
                  isFavorite={favorites.includes(tool.slug)}
                  onOpen={() => onSelectTool(tool.slug)}
                  onToggleFavorite={() => void toggleFavorite(tool.slug)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Full Home Feed Sections */}
      {!isFiltering && (
        <>
          {/* Popular Tools */}
          <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-4 sm:p-5 space-y-3.5 fb-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-bold text-[#1c1e21] dark:text-white flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#1877F2]" />
                <span>Popular Tools</span>
              </h2>
              <span className="text-xs text-[#65676b] dark:text-[#b0b3b8]">
                Most used everyday utilities
              </span>
            </div>
            {catalogLoading ? (
              <ToolGridSkeleton count={4} />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {popularTools.map((tool) => (
                  <ToolCard
                    key={tool.slug}
                    tool={tool}
                    isFavorite={favorites.includes(tool.slug)}
                    onOpen={() => onSelectTool(tool.slug)}
                    onToggleFavorite={() => void toggleFavorite(tool.slug)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Tool Category Cards */}
          <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-4 sm:p-5 space-y-3.5 fb-card">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold text-[#1c1e21] dark:text-white">
                Browse Tool Categories
              </h2>
              <span className="text-xs tabular-nums text-[#65676b] dark:text-[#b0b3b8]">
                {categories.length} categories
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {categories.map((cat) => (
                <button
                  key={cat.slug}
                  type="button"
                  onClick={() => onSelectCategory(cat.slug)}
                  className="group p-3.5 rounded-xl bg-[#f0f2f5]/80 dark:bg-[#3a3b3c]/60 hover:bg-[#e7f3ff] dark:hover:bg-[#263951] border border-transparent hover:border-[#1877F2]/30 text-left transition-colors cursor-pointer space-y-2.5"
                >
                  <span className="w-9 h-9 rounded-full bg-white dark:bg-[#242526] text-[#1877F2] dark:text-[#58a6ff] flex items-center justify-center shadow-xs">
                    <ToolIcon name={cat.icon} className="w-4 h-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#1c1e21] dark:text-white group-hover:text-[#1877F2] dark:group-hover:text-[#58a6ff] truncate">
                      {cat.shortName}
                    </p>
                    <p className="text-[11px] text-[#65676b] dark:text-[#b0b3b8] tabular-nums">
                      {cat.toolCount ?? 0} tools
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Recently Added & Recommended */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-4 sm:p-5 space-y-3 fb-card">
              <h2 className="text-[16px] font-bold text-[#1c1e21] dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#1877F2]" />
                <span>Recently Added Tools</span>
              </h2>
              <div className="space-y-1.5">
                {recentAddedTools.map((tool) => (
                  <CompactToolRow
                    key={tool.slug}
                    tool={tool}
                    onOpen={() => onSelectTool(tool.slug)}
                  />
                ))}
              </div>
            </section>

            <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-4 sm:p-5 space-y-3 fb-card">
              <h2 className="text-[16px] font-bold text-[#1c1e21] dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                <span>Recommended Tools</span>
              </h2>
              <div className="space-y-1.5">
                {recommendedTools.map((tool) => (
                  <CompactToolRow
                    key={tool.slug}
                    tool={tool}
                    onOpen={() => onSelectTool(tool.slug)}
                  />
                ))}
              </div>
            </section>
          </div>

          {/* Trending Tools */}
          <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-4 sm:p-5 space-y-3.5 fb-card">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold text-[#1c1e21] dark:text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Trending Tools</span>
              </h2>
              <span className="text-xs text-[#65676b] dark:text-[#b0b3b8]">
                Fast one-click launchers
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {trendingTools.map((tool) => (
                <ToolCard
                  key={tool.slug}
                  tool={tool}
                  isFavorite={favorites.includes(tool.slug)}
                  onOpen={() => onSelectTool(tool.slug)}
                  onToggleFavorite={() => void toggleFavorite(tool.slug)}
                />
              ))}
            </div>
          </section>

          {/* Latest Updates Feed */}
          <section className="space-y-3">
            <h2 className="px-1 text-[17px] font-bold text-[#1c1e21] dark:text-white">
              Latest Updates
            </h2>
            {LATEST_UPDATES.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-4 sm:p-5 space-y-2.5 fb-card"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-[#1877F2] text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                    X
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#1c1e21] dark:text-white">
                      Mr.X Tools
                    </p>
                    <p className="text-xs text-[#65676b] dark:text-[#b0b3b8]">{item.dateLabel}</p>
                  </div>
                </div>
                <h3 className="text-[15px] font-semibold text-[#1c1e21] dark:text-white">
                  {item.title}
                </h3>
                <p className="text-sm text-[#65676b] dark:text-[#b0b3b8] leading-relaxed">
                  {item.summary}
                </p>
                <div className="pt-2 border-t border-[#dadde1]/70 dark:border-[#3a3b3c]">
                  <button
                    type="button"
                    onClick={() =>
                      item.target.kind === 'tool'
                        ? onSelectTool(item.target.slug)
                        : onSelectCategory(item.target.slug)
                    }
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1877F2] dark:text-[#58a6ff] hover:underline cursor-pointer"
                  >
                    <span>{item.actionLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}

export function ToolCard({
  tool,
  isFavorite,
  onOpen,
  onToggleFavorite,
}: {
  tool: ToolDefinition;
  isFavorite: boolean;
  onOpen: () => void;
  onToggleFavorite: () => void;
}) {
  return (
    <article className="group p-4 rounded-xl border border-[#dadde1] dark:border-[#3a3b3c] bg-[#f8f9fa] dark:bg-[#2d2e30]/70 hover:bg-white dark:hover:bg-[#333436] hover:border-[#1877F2]/50 transition-colors flex flex-col justify-between gap-3">
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={onOpen}
            className="flex items-center gap-3 text-left cursor-pointer min-w-0"
          >
            <span className="w-10 h-10 rounded-full bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff] flex items-center justify-center shrink-0">
              <ToolIcon name={tool.icon} className="w-4 h-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold text-[#1c1e21] dark:text-white group-hover:text-[#1877F2] dark:group-hover:text-[#58a6ff] truncate">
                {tool.name}
              </span>
              <span className="block text-xs text-[#65676b] dark:text-[#b0b3b8] mt-0.5">
                {tool.executionMode === 'browser'
                  ? 'On Device'
                  : tool.executionMode === 'hybrid'
                    ? 'Hybrid API'
                    : 'Server API'}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? `Remove ${tool.name} from favorites` : `Save ${tool.name} to favorites`}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isFavorite
                ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                : 'text-[#65676b] dark:text-[#b0b3b8] hover:bg-[#e4e6eb] dark:hover:bg-[#3a3b3c]'
            }`}
          >
            <Star className={`w-4 h-4 ${isFavorite ? 'fill-amber-400' : ''}`} />
          </button>
        </div>

        <p className="text-[13px] text-[#65676b] dark:text-[#b0b3b8] leading-relaxed line-clamp-2">
          {tool.description}
        </p>
      </div>

      <button
        type="button"
        onClick={onOpen}
        className="w-full py-2 px-3 rounded-lg bg-[#e7f3ff] dark:bg-[#263951] hover:bg-[#1877F2] dark:hover:bg-[#1877F2] text-[#1877F2] dark:text-[#58a6ff] hover:text-white dark:hover:text-white text-xs font-semibold transition-colors cursor-pointer"
      >
        Open Tool
      </button>
    </article>
  );
}

function CompactToolRow({ tool, onOpen }: { tool: ToolDefinition; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-xl hover:bg-[#f0f2f5] dark:hover:bg-[#3a3b3c]/70 transition-colors text-left cursor-pointer"
    >
      <span className="flex items-center gap-3 min-w-0">
        <span className="w-9 h-9 rounded-full bg-[#e7f3ff] dark:bg-[#263951] text-[#1877F2] dark:text-[#58a6ff] flex items-center justify-center shrink-0">
          <ToolIcon name={tool.icon} className="w-4 h-4" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-[#1c1e21] dark:text-white truncate">
            {tool.name}
          </span>
          <span className="block text-xs text-[#65676b] dark:text-[#b0b3b8] truncate">
            {tool.executionMode === 'browser' ? 'Runs in browser' : 'Server powered'}
          </span>
        </span>
      </span>
      <ArrowRight className="w-4 h-4 text-[#65676b] dark:text-[#b0b3b8] shrink-0" />
    </button>
  );
}

export function ToolGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" aria-hidden="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="p-4 rounded-xl border border-[#dadde1] dark:border-[#3a3b3c] bg-[#f8f9fa] dark:bg-[#2d2e30]/50 space-y-3 animate-pulse"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#e4e6eb] dark:bg-[#3a3b3c]" />
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-2/3 rounded bg-[#e4e6eb] dark:bg-[#3a3b3c]" />
              <div className="h-2.5 w-1/3 rounded bg-[#e4e6eb] dark:bg-[#3a3b3c]" />
            </div>
          </div>
          <div className="h-3 w-full rounded bg-[#e4e6eb] dark:bg-[#3a3b3c]" />
          <div className="h-8 w-full rounded-lg bg-[#e4e6eb] dark:bg-[#3a3b3c]" />
        </div>
      ))}
    </div>
  );
}
