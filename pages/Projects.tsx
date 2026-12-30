import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin, Calendar } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { SEO } from '../components/SEO';
import { fetchPublishedProjects } from '../services/projectsService';
import type { ProjectRecord } from '../types/projects';
import { getOptimizedImageUrl, rewriteUrlToR2 } from '../utils/formatters';
import { scrollToTopInstant } from '../utils/scroll';

export const Projects: React.FC = () => {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  useEffect(() => {
    scrollToTopInstant();
    let active = true;
    fetchPublishedProjects()
      .then((items) => {
        if (active) setProjects(items);
      })
      .catch((err) => console.error('Failed to load published projects:', err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['ALL', ...Array.from(set)];
  }, [projects]);

  const filtered = useMemo(() => {
    if (selectedCategory === 'ALL') return projects;
    return projects.filter((p) => p.category === selectedCategory);
  }, [projects, selectedCategory]);

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <SEO
        title="Projects | Mwabonje Photography"
        description="Editorial commissions, wedding stories, hospitality photography, and visual narratives across the Kenyan coast."
        url="https://mwabonje.co.ke/projects"
      />

      <PublicHeader />

      <main className="max-w-7xl mx-auto px-6 md:px-12 pt-14 pb-24 md:py-24">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10 pb-6 border-b border-slate-200/70 dark:border-slate-800">
          <div className="max-w-xl">
            <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B58B5C] block mb-2">
              Editorial Commissions
            </span>
            <h1 className="font-serif text-4xl md:text-5xl font-normal text-slate-900 dark:text-white tracking-tight">
              Projects
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm md:text-base mt-3 leading-relaxed">
              Curated visual stories, collaborations, and long-form editorial projects captured across Kenya&apos;s coast and beyond.
            </p>
          </div>

          {categories.length > 2 && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2" role="group" aria-label="Filter projects by category">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`relative whitespace-nowrap pt-2 pb-1.5 text-[11px] tracking-[0.14em] uppercase transition-colors cursor-pointer after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[1.5px] after:bg-slate-900 dark:after:bg-white after:transition-transform after:origin-left ${
                      active
                        ? 'text-slate-950 dark:text-white font-bold after:scale-x-100'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white font-semibold after:scale-x-0 hover:after:scale-x-100'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="aspect-[4/5] bg-slate-200/70 dark:bg-slate-800/60 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-24 rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40">
            <h2 className="font-serif text-2xl text-slate-800 dark:text-slate-200 mb-2">
              New projects coming soon
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
              Explore our curated portfolio galleries while we publish new stories.
            </p>
            <Link
              to="/#work"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold uppercase tracking-[0.14em]"
            >
              Explore Portfolio
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <div className="-mx-6 flex flex-col gap-0 md:mx-0 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-8">
            {filtered.map((project) => {
              const cover =
                project.coverImage ||
                project.photos.find((p) => p.isCover)?.url ||
                project.photos[0]?.url ||
                '';
              const optimizedCover = cover
                ? getOptimizedImageUrl(rewriteUrlToR2(cover), 960, 1200, 82)
                : '';

              return (
                <Link
                  key={project.id}
                  to={`/projects/${project.slug}`}
                  className="group relative block aspect-[4/5] w-full overflow-hidden rounded-none bg-slate-900 md:rounded-xl md:border md:border-slate-200/40 dark:md:border-slate-800 md:shadow-sm md:hover:shadow-xl transition-all duration-500"
                >
                  {optimizedCover ? (
                    <img
                      src={optimizedCover}
                      alt={project.title}
                      loading="lazy"
                      className="w-full h-full object-cover object-[50%_28%] md:object-center transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-800 text-slate-300 font-serif text-xl p-6 text-center">
                      {project.title}
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent pointer-events-none" />

                  <div className="hidden md:flex absolute top-4 left-4 right-4 z-10 items-center justify-between pointer-events-none">
                    <span className="inline-block px-3 py-1 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-md text-[10px] font-bold tracking-widest uppercase text-slate-900 dark:text-white">
                      {project.category || 'PROJECT'}
                    </span>
                    {project.year && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900/75 backdrop-blur-md text-[10px] font-medium text-white">
                        <Calendar className="w-2.5 h-2.5" />
                        {project.year}
                      </span>
                    )}
                  </div>

                  {/* Mobile editorial overlay */}
                  <div className="md:hidden absolute inset-0 z-10 flex items-end justify-center px-4 pb-10 min-[390px]:pb-12">
                    <div className="flex flex-col items-center gap-2 text-center max-w-[260px]">
                      <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-white/90">
                        {project.category || 'Project'}
                      </span>
                      <h2 className="font-sans text-[22px] font-extrabold uppercase leading-[1.02] tracking-[0.02em] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] [text-wrap:balance]">
                        {project.title}
                      </h2>
                      <span className="inline-flex min-h-[28px] items-center justify-center border border-white/90 bg-black/20 px-4 py-1 font-sans text-[8px] font-medium uppercase tracking-[0.2em] text-white backdrop-blur-[2px]">
                        Discover
                      </span>
                    </div>
                  </div>

                  {/* Desktop card footer */}
                  <div className="hidden md:flex absolute bottom-0 inset-x-0 p-6 z-10 items-end justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="font-serif text-2xl font-medium text-white tracking-wide group-hover:translate-x-1 transition-transform duration-300 truncate">
                        {project.title}
                      </h2>
                      {project.location && (
                        <p className="inline-flex items-center gap-1 text-slate-300 text-xs mt-1">
                          <MapPin className="w-3 h-3" />
                          {project.location}
                        </p>
                      )}
                    </div>
                    <div className="w-10 h-10 shrink-0 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white group-hover:bg-white group-hover:text-slate-900 transition-all duration-300">
                      <ArrowUpRight className="w-5 h-5" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
