import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout, type ActiveRoute } from './components/Layout';
import { DashboardHome, ToolCard } from './components/DashboardHome';
import { ToolWorkspace } from './components/ToolWorkspace';
import { UserDashboard } from './components/UserDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { getCategoryBySlug, type CategorySlug } from './lib/toolRegistry';

function MrXToolsShell() {
  const { tools, favorites, toggleFavorite, recordRecentTool } = useApp();
  const [route, setRoute] = useState<ActiveRoute>({ view: 'home' });
  const [searchQuery, setSearchQuery] = useState('');

  const selectCategory = (slug: CategorySlug) => {
    setRoute({ view: 'category', slug });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectTool = (slug: string) => {
    recordRecentTool(slug);
    setRoute({ view: 'tool', slug });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderMain = () => {
    if (route.view === 'home' || route.view === 'all-tools') {
      return (
        <DashboardHome
          mode={route.view}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelectCategory={selectCategory}
          onSelectTool={selectTool}
        />
      );
    }

    if (route.view === 'category') {
      const category = getCategoryBySlug(route.slug);
      const list = tools.filter((t) => t.categorySlug === route.slug && t.status !== 'disabled');
      return (
        <div className="space-y-4">
          <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-5 fb-card">
            <p className="text-xs font-semibold text-[#1877F2] dark:text-[#58a6ff]">
              Tool Category · {list.length} active
            </p>
            <h1 className="text-2xl font-bold text-[#1c1e21] dark:text-white tracking-tight mt-1">
              {category?.name ?? 'Category'}
            </h1>
            <p className="text-sm text-[#65676b] dark:text-[#b0b3b8] mt-1 max-w-2xl">
              {category?.description}
            </p>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#242526] border border-[#dadde1] dark:border-[#3a3b3c] p-4 sm:p-5 fb-card">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {list.map((tool) => (
                <ToolCard
                  key={tool.slug}
                  tool={tool}
                  isFavorite={favorites.includes(tool.slug)}
                  onOpen={() => selectTool(tool.slug)}
                  onToggleFavorite={() => void toggleFavorite(tool.slug)}
                />
              ))}
            </div>
          </section>
        </div>
      );
    }

    if (route.view === 'tool') {
      return <ToolWorkspace slug={route.slug} onBackToCategory={selectCategory} />;
    }

    if (route.view === 'user') {
      return (
        <UserDashboard
          initialTab={route.tab ?? 'favorites'}
          onSelectTool={selectTool}
        />
      );
    }

    return <AdminDashboard onBackHome={() => setRoute({ view: 'home' })} />;
  };

  return (
    <Layout
      route={route}
      onNavigate={setRoute}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    >
      {renderMain()}
      <AuthModal />
    </Layout>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MrXToolsShell />
    </AppProvider>
  );
}
