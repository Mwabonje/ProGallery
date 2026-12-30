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

      <main className="max-w-[1280px] mx-auto px-6 md:px-10 pt-10 pb-16 md:pt-12 md:pb-20">
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8 md:mb-10 pb-6 border-b border-[#E6DFD3] dark:border-slate-800/80">
          <div className="max-w-xl space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-[#8E7B67] dark:text-[#CBB59B]">
              Editorial Monographs
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl font-light text-[#1E1B18] dark:text-[#FAF8F5] tracking-[-0.02em] leading-[1.06]">
              Projects
            </h1>
            <p className="text-[#6D655E] dark:text-slate-400 text-sm leading-relaxed font-light pt-0.5">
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-3 animate-pulse">
                <div className="aspect-[4/3] bg-[#EAE4D9] dark:bg-slate-800/70" />
                <div className="h-3 w-24 bg-[#EAE4D9] dark:bg-slate-800/70" />
                <div className="h-5 w-2/3 bg-[#EAE4D9] dark:bg-slate-800/70" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-24 border border-[#E6DFD3] dark:border-slate-800/80 bg-[#FDFBF7] dark:bg-slate-900/30 space-y-4">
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
        ) : filtered.length === 1 ? (
          (() => {
            const project = filtered[0];
            const cover =
              project.coverImage ||
              project.photos.find((p) => p.isCover)?.url ||
              project.photos[0]?.url ||
              '';
            const directCover = cover ? rewriteUrlToR2(cover) : '';
            const optimizedCover = directCover
              ? getOptimizedImageUrl(directCover, 1200, undefined, 84)
              : '';
            const metaParts = [project.category, project.location, project.year].filter(Boolean);

            return (
              <div className="-mx-6 md:mx-0">
                <Link
                  to={`/projects/${project.slug}`}
                  className="group block md:grid md:grid-cols-12 md:gap-10 md:items-center max-w-4xl focus:outline-none"
                >
                  {/* Image container */}
                  <div className="relative aspect-[4/5] md:col-span-6 md:aspect-[4/3] max-h-[380px] w-full overflow-hidden bg-[#EDE7DC] dark:bg-slate-900">
                    {optimizedCover ? (
                      <img
                        src={optimizedCover}
                        onError={(e) => {
                          if (directCover && e.currentTarget.src !== directCover) {
                            e.currentTarget.src = directCover;
                          }
                        }}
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

                  {/* Desktop quiet editorial text beside image */}
                  <div className="hidden md:flex md:col-span-6 flex-col items-start space-y-3">
                    {metaParts.length > 0 && (
                      <p className="text-[10.5px] uppercase tracking-[0.2em] text-[#8E7B67] dark:text-[#CBB59B] tabular-nums">
                        {metaParts.join('  ·  ')}
                      </p>
                    )}
                    <h2 className="font-serif text-3xl lg:text-4xl font-light text-[#1E1B18] dark:text-[#FAF8F5] tracking-[-0.015em] leading-[1.12] group-hover:opacity-70 transition-opacity">
                      {project.title}
                    </h2>
                    {project.excerpt && (
                      <p className="text-sm font-light text-[#6D655E] dark:text-slate-400 leading-relaxed max-w-md line-clamp-3">
                        {project.excerpt}
                      </p>
                    )}
                    <span className="inline-flex items-center gap-1.5 pt-2 text-[11px] font-medium uppercase tracking-[0.2em] text-[#1E1B18] dark:text-[#FAF8F5] border-b border-[#1E1B18]/40 dark:border-[#FAF8F5]/40 pb-1 group-hover:border-[#1E1B18] dark:group-hover:border-[#FAF8F5] transition-colors">
                      View Story
                      <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                </Link>
              </div>
            );
          })()
        ) : (
          <div className="-mx-6 flex flex-col gap-0 md:mx-0 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-x-8 md:gap-y-12">
            {filtered.map((project) => {
              const cover =
                project.coverImage ||
                project.photos.find((p) => p.isCover)?.url ||
                project.photos[0]?.url ||
                '';
              const directCover = cover ? rewriteUrlToR2(cover) : '';
              const optimizedCover = directCover
                ? getOptimizedImageUrl(directCover, 1000, undefined, 84)
                : '';
              const metaParts = [project.category, project.location, project.year].filter(Boolean);

              return (
                <Link
                  key={project.id}
                  to={`/projects/${project.slug}`}
                  className="group block focus:outline-none"
                >
                  {/* Image container */}
                  <div className="relative aspect-[4/5] md:aspect-[4/3] w-full overflow-hidden bg-[#EDE7DC] dark:bg-slate-900">
                    {optimizedCover ? (
                      <img
                        src={optimizedCover}
                        onError={(e) => {
                          if (directCover && e.currentTarget.src !== directCover) {
                            e.currentTarget.src = directCover;
                          }
                        }}
                        alt={project.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-[50%_28%] md:object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#EFEAE1] dark:bg-slate-900 text-[#6D655E] dark:text-slate-300 font-serif text-xl font-light p-6 text-center">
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
                  <div className="hidden md:flex items-baseline justify-between gap-3 pt-4">
                    <div className="min-w-0 space-y-1">
                      {metaParts.length > 0 && (
                        <p className="text-[10px] uppercase tracking-[0.2em] text-[#8E7B67] dark:text-[#CBB59B] tabular-nums">
                          {metaParts.join('  ·  ')}
                        </p>
                      )}
                      <h2 className="font-serif text-xl lg:text-2xl font-light text-[#1E1B18] dark:text-[#FAF8F5] tracking-[-0.01em] group-hover:opacity-70 transition-opacity">
                        {project.title}
                      </h2>
                      {project.excerpt && (
                        <p className="text-xs font-light text-[#6D655E] dark:text-slate-400 line-clamp-2 max-w-md leading-relaxed pt-0.5">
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
