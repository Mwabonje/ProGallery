import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, MapPin, Calendar, User, X } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { SEO } from '../components/SEO';
import { fetchPublishedProjectBySlug } from '../services/projectsService';
import type { ProjectRecord, ProjectPhoto, ProjectEditorialBlock } from '../types/projects';
import { getOptimizedImageUrl, rewriteUrlToR2 } from '../utils/formatters';
import { scrollToTopInstant } from '../utils/scroll';

export const ProjectDetail: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [allPublished, setAllPublished] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [lightboxPhoto, setLightboxPhoto] = useState<ProjectPhoto | null>(null);

  useEffect(() => {
    scrollToTopInstant();
    if (!slug) return;
    let active = true;
    setLoading(true);
    fetchPublishedProjectBySlug(slug)
      .then((res) => {
        if (!active) return;
        setProject(res.project);
        setAllPublished(res.allPublished);
      })
      .catch((err) => console.error('Failed to load project:', err))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100">
        <PublicHeader />
        <div className="max-w-5xl mx-auto px-6 py-24 space-y-6 animate-pulse">
          <div className="aspect-[16/9] bg-slate-200/70 dark:bg-slate-800/60 rounded-xl" />
          <div className="h-10 w-2/3 bg-slate-200/70 dark:bg-slate-800/60 rounded mx-auto" />
          <div className="h-4 w-1/2 bg-slate-200/70 dark:bg-slate-800/60 rounded mx-auto" />
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100">
        <PublicHeader />
        <div className="max-w-2xl mx-auto px-6 py-32 text-center space-y-4">
          <h1 className="font-serif text-3xl text-slate-900 dark:text-white">Project not found</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            This project may have been moved, unpublished, or is still a draft.
          </p>
          <Link
            to="/projects"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold uppercase tracking-[0.14em]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Projects
          </Link>
        </div>
      </div>
    );
  }

  const sortedPhotos = [...project.photos].sort((a, b) => a.order - b.order);
  const photoMap = new Map<string, ProjectPhoto>(sortedPhotos.map((p) => [p.id, p]));
  const sortedBlocks = [...project.editorialBlocks].sort((a, b) => a.order - b.order);
  const usedPhotoIds = new Set<string>();
  sortedBlocks.forEach((b) => b.photoIds.forEach((id) => usedPhotoIds.add(id)));
  const remainingPhotos = sortedPhotos.filter((p) => !usedPhotoIds.has(p.id));

  const coverUrl =
    project.coverImage || sortedPhotos.find((p) => p.isCover)?.url || sortedPhotos[0]?.url || '';
  const heroSrc = coverUrl ? getOptimizedImageUrl(rewriteUrlToR2(coverUrl), 1600, undefined, 85) : '';

  const currentIndex = allPublished.findIndex((p) => p.id === project.id);
  const prevProject = currentIndex > 0 ? allPublished[currentIndex - 1] : null;
  const nextProject =
    currentIndex >= 0 && currentIndex < allPublished.length - 1
      ? allPublished[currentIndex + 1]
      : null;

  const renderBlock = (block: ProjectEditorialBlock) => {
    if (block.type === 'text') {
      return (
        <div key={block.id} className="max-w-2xl mx-auto py-8 text-center space-y-3">
          {block.heading && (
            <h2 className="font-serif text-2xl sm:text-3xl text-slate-900 dark:text-white leading-snug">
              {block.heading}
            </h2>
          )}
          {block.body && (
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line font-light">
              {block.body}
            </p>
          )}
        </div>
      );
    }

    const blockPhotos = block.photoIds
      .map((id) => photoMap.get(id))
      .filter((p): p is ProjectPhoto => Boolean(p));

    if (blockPhotos.length === 0) return null;

    if (block.type === 'full-width') {
      const p = blockPhotos[0];
      return (
        <figure key={block.id} className="space-y-3">
          <button
            type="button"
            onClick={() => setLightboxPhoto(p)}
            className="block w-full aspect-[16/10] sm:aspect-[16/9] overflow-hidden bg-slate-200 dark:bg-slate-800 rounded-sm cursor-zoom-in"
          >
            <img
              src={getOptimizedImageUrl(rewriteUrlToR2(p.url), 1600, undefined, 84)}
              alt={p.alt || project.title}
              loading="lazy"
              className="w-full h-full object-cover hover:scale-[1.01] transition-transform duration-700"
            />
          </button>
          {(block.caption || p.caption) && (
            <figcaption className="text-center text-xs italic font-serif text-slate-500 dark:text-slate-400">
              {block.caption || p.caption}
            </figcaption>
          )}
        </figure>
      );
    }

    if (block.type === '2-col') {
      return (
        <div key={block.id} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
            {blockPhotos.slice(0, 2).map((p) => (
              <figure key={p.id} className="space-y-2">
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(p)}
                  className="block w-full aspect-[4/5] overflow-hidden bg-slate-200 dark:bg-slate-800 rounded-sm cursor-zoom-in"
                >
                  <img
                    src={getOptimizedImageUrl(rewriteUrlToR2(p.url), 1000, undefined, 82)}
                    alt={p.alt || project.title}
                    loading="lazy"
                    className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-700"
                  />
                </button>
                {p.caption && (
                  <figcaption className="text-center text-xs italic font-serif text-slate-500 dark:text-slate-400">
                    {p.caption}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
          {block.caption && (
            <p className="text-center text-[11px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              {block.caption}
            </p>
          )}
        </div>
      );
    }

    if (block.type === '3-col') {
      return (
        <div key={block.id} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-5">
            {blockPhotos.slice(0, 3).map((p) => (
              <figure key={p.id} className="space-y-2">
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(p)}
                  className="block w-full aspect-[3/4] overflow-hidden bg-slate-200 dark:bg-slate-800 rounded-sm cursor-zoom-in"
                >
                  <img
                    src={getOptimizedImageUrl(rewriteUrlToR2(p.url), 800, undefined, 82)}
                    alt={p.alt || project.title}
                    loading="lazy"
                    className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-700"
                  />
                </button>
                {p.caption && (
                  <figcaption className="text-center text-xs italic font-serif text-slate-500 dark:text-slate-400">
                    {p.caption}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
          {block.caption && (
            <p className="text-center text-[11px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              {block.caption}
            </p>
          )}
        </div>
      );
    }

    const [lead, sideA, sideB] = blockPhotos;
    return (
      <div key={block.id} className="space-y-3">
        <div className="grid grid-cols-12 gap-3 sm:gap-5 items-stretch">
          <div className={sideA || sideB ? 'col-span-12 sm:col-span-7' : 'col-span-12'}>
            <button
              type="button"
              onClick={() => setLightboxPhoto(lead)}
              className="block w-full h-full min-h-[280px] sm:min-h-[460px] overflow-hidden bg-slate-200 dark:bg-slate-800 rounded-sm cursor-zoom-in"
            >
              <img
                src={getOptimizedImageUrl(rewriteUrlToR2(lead.url), 1200, undefined, 82)}
                alt={lead.alt || project.title}
                loading="lazy"
                className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-700"
              />
            </button>
          </div>
          {(sideA || sideB) && (
            <div className="col-span-12 sm:col-span-5 grid grid-cols-2 sm:flex sm:flex-col gap-3 sm:gap-5">
              {sideA && (
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(sideA)}
                  className="block flex-1 aspect-[4/3] overflow-hidden bg-slate-200 dark:bg-slate-800 rounded-sm cursor-zoom-in"
                >
                  <img
                    src={getOptimizedImageUrl(rewriteUrlToR2(sideA.url), 800, undefined, 82)}
                    alt={sideA.alt || project.title}
                    loading="lazy"
                    className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-700"
                  />
                </button>
              )}
              {sideB && (
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(sideB)}
                  className="block flex-1 aspect-[4/3] overflow-hidden bg-slate-200 dark:bg-slate-800 rounded-sm cursor-zoom-in"
                >
                  <img
                    src={getOptimizedImageUrl(rewriteUrlToR2(sideB.url), 800, undefined, 82)}
                    alt={sideB.alt || project.title}
                    loading="lazy"
                    className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-700"
                  />
                </button>
              )}
            </div>
          )}
        </div>
        {block.caption && (
          <p className="text-center text-[11px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
            {block.caption}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <SEO
        title={project.seo?.metaTitle || `${project.title} | Mwabonje Photography`}
        description={project.seo?.metaDescription || project.excerpt || project.description?.slice(0, 155)}
        url={project.seo?.canonicalUrl || `https://mwabonje.co.ke/projects/${project.slug}`}
        image={project.seo?.ogImage || coverUrl || undefined}
        imageAlt={project.title}
        noindex={Boolean(project.seo?.noIndex)}
      />

      <PublicHeader />

      <article className="max-w-5xl mx-auto px-5 sm:px-8 md:px-10 pt-8 pb-24 space-y-12">
        <Link
          to="/projects"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-slate-500 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Projects
        </Link>

        {heroSrc && (
          <div className="w-full aspect-[4/5] sm:aspect-[16/9] rounded-xl overflow-hidden bg-slate-900 shadow-sm">
            <img src={heroSrc} alt={project.title} className="w-full h-full object-cover" />
          </div>
        )}

        <header className="max-w-2xl mx-auto text-center space-y-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B58B5C]">
            {project.category || 'Editorial'}
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-normal text-slate-900 dark:text-white tracking-tight leading-tight">
            {project.title}
          </h1>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            {project.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#B58B5C]" />
                {project.location}
              </span>
            )}
            {project.year && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#B58B5C]" />
                {project.year}
              </span>
            )}
            {project.client && (
              <span className="inline-flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#B58B5C]" />
                {project.client}
              </span>
            )}
          </div>

          {project.excerpt && (
            <p className="text-base italic font-serif text-slate-600 dark:text-slate-300 leading-relaxed pt-2">
              {project.excerpt}
            </p>
          )}

          {project.description && (
            <div className="pt-5 border-t border-slate-200/70 dark:border-slate-800">
              <p className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line font-light text-left">
                {project.description}
              </p>
            </div>
          )}
        </header>

        {sortedBlocks.length > 0 && (
          <section className="space-y-10 sm:space-y-14">
            {sortedBlocks.map(renderBlock)}
          </section>
        )}

        {remainingPhotos.length > 0 && (
          <section className="space-y-5">
            {sortedBlocks.length > 0 && (
              <p className="text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
                Gallery
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {remainingPhotos.map((p) => (
                <figure key={p.id} className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(p)}
                    className="block w-full aspect-[4/5] overflow-hidden bg-slate-200 dark:bg-slate-800 rounded-sm cursor-zoom-in"
                  >
                    <img
                      src={getOptimizedImageUrl(rewriteUrlToR2(p.url), 900, undefined, 82)}
                      alt={p.alt || project.title}
                      loading="lazy"
                      className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-700"
                    />
                  </button>
                  {p.caption && (
                    <figcaption className="text-xs italic font-serif text-slate-500 dark:text-slate-400 text-center">
                      {p.caption}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          </section>
        )}

        {project.credits.filter((c) => c.role || c.name).length > 0 && (
          <footer className="pt-10 border-t border-slate-200/70 dark:border-slate-800">
            <h2 className="text-center text-[11px] font-bold uppercase tracking-[0.22em] text-slate-400 dark:text-slate-500 mb-6">
              Credits
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-3 max-w-xl mx-auto">
              {project.credits
                .filter((c) => c.role || c.name)
                .map((c) => (
                  <div
                    key={c.id}
                    className="flex items-baseline justify-between gap-3 text-xs border-b border-slate-200/60 dark:border-slate-800 pb-2"
                  >
                    <span className="uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                      {c.role}
                    </span>
                    {c.url ? (
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-slate-900 dark:text-white underline underline-offset-2"
                      >
                        {c.name}
                      </a>
                    ) : (
                      <span className="font-medium text-slate-900 dark:text-white">{c.name}</span>
                    )}
                  </div>
                ))}
            </div>
          </footer>
        )}

        {(prevProject || nextProject) && (
          <nav
            aria-label="More projects"
            className="pt-10 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-4"
          >
            {prevProject ? (
              <Link
                to={`/projects/${prevProject.slug}`}
                className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="truncate max-w-[180px] sm:max-w-xs">{prevProject.title}</span>
              </Link>
            ) : (
              <span />
            )}

            {nextProject && (
              <Link
                to={`/projects/${nextProject.slug}`}
                className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white transition-colors text-right"
              >
                <span className="truncate max-w-[180px] sm:max-w-xs">{nextProject.title}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </nav>
        )}
      </article>

      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-[120] bg-black/92 flex items-center justify-center p-4 sm:p-8 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-5 right-5 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="Close photo preview"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="max-w-5xl max-h-full flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <img
              src={getOptimizedImageUrl(rewriteUrlToR2(lightboxPhoto.url), 1920, undefined, 88)}
              alt={lightboxPhoto.alt || project.title}
              className="max-h-[82vh] w-auto object-contain rounded-sm"
            />
            {lightboxPhoto.caption && (
              <p className="text-xs italic font-serif text-white/80 text-center">
                {lightboxPhoto.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
