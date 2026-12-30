import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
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
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0c0e11] text-[#1E1B18] dark:text-[#F4F0E8] transition-colors duration-300">
      <SEO
        title="Projects | Mwabonje Photography"
        description="Editorial commissions, wedding stories, hospitality photography, and visual narratives across the Kenyan coast."
        url="https://mwabonje.co.ke/projects"
      />

      <PublicHeader activeNav="projects" />

      <main className="max-w-[1360px] mx-auto px-6 md:px-12 pt-14 pb-24 md:py-24">
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-14 pb-8 border-b border-[#E6DFD3] dark:border-slate-800/80">
          <div className="max-w-xl space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-[#8E7B67] dark:text-[#CBB59B]">
              Editorial Monographs
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl font-light text-[#1E1B18] dark:text-[#FAF8F5] tracking-[-0.02em] leading-[1.06]">
              Projects
            </h1>
            <p className="text-[#6D655E] dark:text-slate-400 text-sm md:text-[15px] leading-relaxed font-light pt-1">
              Curated visual stories, collaborations, and long-form editorial projects captured across Kenya&apos;s coast and beyond.
            </p>
          </div>

          {categories.length > 2 && (
            <div
              className="flex flex-wrap items-center gap-x-6 gap-y-2"
              role="group"
              aria-label="Filter projects by category"
            >
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`relative whitespace-nowrap pt-2 pb-1.5 text-[11px] tracking-[0.18em] uppercase transition-colors cursor-pointer after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[1px] after:bg-[#1E1B18] dark:after:bg-[#FAF8F5] after:transition-transform after:origin-left ${
                      active
                        ? 'text-[#1E1B18] dark:text-[#FAF8F5] font-semibold after:scale-x-100'
                        : 'text-[#7A7168] dark:text-slate-400 hover:text-[#1E1B18] dark:hover:text-[#FAF8F5] font-normal after:scale-x-0 hover:after:scale-x-100'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}
        </header>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-4 animate-pulse">
                <div className="aspect-[4/5] bg-[#EAE4D9] dark:bg-slate-800/70" />
                <div className="h-3 w-24 bg-[#EAE4D9] dark:bg-slate-800/70" />
                <div className="h-6 w-2/3 bg-[#EAE4D9] dark:bg-slate-800/70" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-28 border border-[#E6DFD3] dark:border-slate-800/80 bg-[#FDFBF7] dark:bg-slate-900/30 space-y-4">
            <h2 className="font-serif text-3xl font-light text-[#1E1B18] dark:text-[#FAF8F5]">
              New projects coming soon
            </h2>
            <p className="text-sm font-light text-[#6D655E] dark:text-slate-400">
              Explore our curated portfolio galleries while new exhibitions are prepared.
            </p>
            <div className="pt-2">
              <Link
                to="/#work"
                className="inline-flex items-center gap-2 px-7 py-3 border border-[#1E1B18] dark:border-[#FAF8F5] text-[#1E1B18] dark:text-[#FAF8F5] text-[11px] font-medium uppercase tracking-[0.2em] hover:bg-[#1E1B18] hover:text-[#FAF8F5] dark:hover:bg-[#FAF8F5] dark:hover:text-[#0c0e11] transition-colors"
              >
                Explore Portfolio
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="-mx-6 flex flex-col gap-0 md:mx-0 md:grid md:grid-cols-2 lg:grid-cols-12 md:gap-x-10 md:gap-y-16">
            {filtered.map((project, index) => {
              const cover =
                project.coverImage ||
                project.photos.find((p) => p.isCover)?.url ||
                project.photos[0]?.url ||
                '';
              const optimizedCover = cover
                ? getOptimizedImageUrl(rewriteUrlToR2(cover), 1400, undefined, 84)
                : '';
              const metaParts = [project.category, project.location, project.year].filter(Boolean);
              // Subtle asymmetric editorial cadence on desktop: lead feature spans 7 cols
              const isLead = filtered.length >= 2 && index % 4 === 0;
              const colSpan = isLead ? 'lg:col-span-7' : filtered.length >= 2 && index % 4 === 1 ? 'lg:col-span-5' : 'lg:col-span-6';
              const desktopAspect = isLead ? 'md:aspect-[4/3]' : 'md:aspect-[4/5]';

              return (
                <Link
                  key={project.id}
                  to={`/projects/${project.slug}`}
                  className={`group block ${colSpan} focus:outline-none`}
                >
                  {/* Image container */}
                  <div
                    className={`relative aspect-[4/5] ${desktopAspect} w-full overflow-hidden bg-[#EDE7DC] dark:bg-slate-900`}
                  >
                    {optimizedCover ? (
                      <img
                        src={optimizedCover}
                        alt={project.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-[50%_28%] md:object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#EFEAE1] dark:bg-slate-900 text-[#6D655E] dark:text-slate-300 font-serif text-2xl font-light p-6 text-center">
                        {project.title}
                      </div>
                    )}

                    {/* Mobile editorial full-bleed overlay */}
                    <div className="md:hidden absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent pointer-events-none" />
                    <div className="md:hidden absolute inset-0 z-10 flex items-end justify-center px-4 pb-10 min-[390px]:pb-12">
                      <div className="flex flex-col items-center gap-2 text-center max-w-[280px]">
                        <span className="text-[9px] font-medium uppercase tracking-[0.24em] text-white/90">
                          {project.category || 'Project'}
                        </span>
                        <h2 className="font-serif text-[26px] font-light leading-[1.08] tracking-[-0.01em] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.55)] [text-wrap:balance]">
                          {project.title}
                        </h2>
                        <span className="inline-flex min-h-[28px] items-center justify-center border border-white/85 bg-black/20 px-4 py-1 font-sans text-[8px] font-medium uppercase tracking-[0.22em] text-white backdrop-blur-[2px]">
                          View Story
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Desktop quiet unboxed editorial caption beneath photograph */}
                  <div className="hidden md:flex items-baseline justify-between gap-4 pt-5">
                    <div className="min-w-0 space-y-1.5">
                      {metaParts.length > 0 && (
                        <p className="text-[10.5px] uppercase tracking-[0.2em] text-[#8E7B67] dark:text-[#CBB59B] tabular-nums">
                          {metaParts.join('  ·  ')}
                        </p>
                      )}
                      <h2 className="font-serif text-2xl lg:text-3xl font-light text-[#1E1B18] dark:text-[#FAF8F5] tracking-[-0.01em] group-hover:opacity-70 transition-opacity">
                        {project.title}
                      </h2>
                      {project.excerpt && (
                        <p className="text-xs font-light text-[#6D655E] dark:text-slate-400 line-clamp-2 max-w-lg leading-relaxed pt-0.5">
                          {project.excerpt}
                        </p>
                      )}
                    </div>
                    <ArrowUpRight className="w-4 h-4 shrink-0 text-[#8E7B67] dark:text-[#CBB59B] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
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
