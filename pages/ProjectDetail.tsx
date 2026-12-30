import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, RefreshCw, WifiOff, X } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { SEO, syncManagedHeadTags } from '../components/SEO';
import { ProjectEditorialView } from '../components/ProjectEditorialView';
import { fetchPublishedProjectBySlug } from '../services/projectsService';
import type { ProjectRecord, ProjectPhoto } from '../types/projects';
import { resolveDescriptionSection } from '../types/projects';
import { stripHtmlToPlainText } from '../utils/editorialHtml';
import { getOptimizedImageUrl, rewriteUrlToR2 } from '../utils/formatters';
import { formatBrandTitle } from '../utils/seo';
import { buildProjectOgImageUrl } from '../utils/projectSeo';
import { scrollToTopInstant } from '../utils/scroll';

export const ProjectDetail: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [allPublished, setAllPublished] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxLoaded, setLightboxLoaded] = useState(false);
  const lightboxImgRef = React.useRef<HTMLImageElement | null>(null);
  const requestIdRef = React.useRef(0);

  const loadProject = useCallback(() => {
    if (!slug) return;
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setLoadError(false);
    fetchPublishedProjectBySlug(slug, { throwOnError: true })
      .then((res) => {
        if (reqId !== requestIdRef.current) return;
        setProject(res.project);
        setAllPublished(res.allPublished);
      })
      .catch((err) => {
        if (reqId !== requestIdRef.current) return;
        console.error('Failed to load project:', err);
        setLoadError(true);
      })
      .finally(() => {
        if (reqId === requestIdRef.current) setLoading(false);
      });
  }, [slug]);

  useEffect(() => {
    scrollToTopInstant();
    loadProject();
    return () => {
      requestIdRef.current += 1;
    };
  }, [loadProject]);

  useEffect(() => {
    if (!loadError) return;
    const handleOnline = () => loadProject();
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [loadError, loadProject]);

  useEffect(() => {
    if (!project) return;
    const frame = requestAnimationFrame(() => syncManagedHeadTags());
    return () => cancelAnimationFrame(frame);
  }, [project]);

  const sortedPhotos = useMemo(
    () => (project ? [...project.photos].sort((a, b) => a.order - b.order) : []),
    [project]
  );

  const lightboxPhoto =
    lightboxIndex !== null && lightboxIndex >= 0 && lightboxIndex < sortedPhotos.length
      ? sortedPhotos[lightboxIndex]
      : null;

  const openLightbox = useCallback(
    (photo: ProjectPhoto) => {
      let idx = sortedPhotos.findIndex((p) => p.id && p.id === photo.id);
      if (idx < 0) {
        idx = sortedPhotos.findIndex((p) => p.url === photo.url);
      }
      if (idx >= 0) setLightboxIndex(idx);
    },
    [sortedPhotos]
  );

  const closeLightbox = useCallback(() => setLightboxIndex(null), []);

  const goLightbox = useCallback(
    (delta: number) => {
      if (sortedPhotos.length <= 1) return;
      setLightboxIndex((prev) => {
        const current = prev ?? 0;
        return (current + delta + sortedPhotos.length) % sortedPhotos.length;
      });
    },
    [sortedPhotos.length]
  );

  useEffect(() => {
    if (lightboxIndex === null) return;
    // Reset fade state for the newly selected image, or mark ready if already cached
    setLightboxLoaded(false);
    const frame = requestAnimationFrame(() => {
      if (lightboxImgRef.current?.complete && lightboxImgRef.current.naturalWidth > 0) {
        setLightboxLoaded(true);
      }
    });

    // Preload adjacent images so arrow navigation fades in smoothly without delay
    if (sortedPhotos.length > 1) {
      const prevIdx = (lightboxIndex - 1 + sortedPhotos.length) % sortedPhotos.length;
      const nextIdx = (lightboxIndex + 1) % sortedPhotos.length;
      [prevIdx, nextIdx].forEach((idx) => {
        const target = sortedPhotos[idx];
        if (!target?.url) return;
        const preload = new Image();
        preload.referrerPolicy = 'no-referrer';
        preload.src = getOptimizedImageUrl(rewriteUrlToR2(target.url), 1920, undefined, 88);
      });
    }

    return () => cancelAnimationFrame(frame);
  }, [lightboxIndex, sortedPhotos]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeLightbox();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goLightbox(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goLightbox(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxIndex, closeLightbox, goLightbox]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0c0e11] text-[#1E1B18] dark:text-[#F4F0E8]">
        <PublicHeader activeNav="projects" />
        <div className="max-w-5xl mx-auto px-6 py-24 space-y-8 animate-pulse">
          <div className="h-3 w-24 bg-[#EAE4D9] dark:bg-slate-800/70 mx-auto" />
          <div className="h-12 w-2/3 bg-[#EAE4D9] dark:bg-slate-800/70 mx-auto" />
          <div className="aspect-[16/9] bg-[#EAE4D9] dark:bg-slate-800/70" />
        </div>
      </div>
    );
  }

  if (loadError && !project) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0c0e11] text-[#1E1B18] dark:text-[#F4F0E8]">
        <PublicHeader activeNav="projects" />
        <div className="max-w-xl mx-auto px-6 py-32 text-center space-y-5">
          <div className="w-12 h-12 rounded-full bg-[#EFEAE0] dark:bg-slate-800/80 flex items-center justify-center mx-auto">
            <WifiOff className="w-5 h-5 text-[#8E7B67] dark:text-[#CBB59B]" />
          </div>
          <p className="text-[11px] uppercase tracking-[0.26em] text-[#8E7B67] dark:text-[#CBB59B]">
            Connection Issue
          </p>
          <h1 className="font-serif text-4xl font-light text-[#1E1B18] dark:text-[#FAF8F5]">
            Unable to load project
          </h1>
          <p className="text-sm font-light text-[#6D655E] dark:text-slate-400">
            Your connection may be slow or interrupted. Please try again.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={loadProject}
              className="inline-flex items-center gap-2 px-7 py-3 bg-[#1E1B18] text-[#FAF8F5] dark:bg-[#FAF8F5] dark:text-[#0c0e11] text-[11px] font-medium uppercase tracking-[0.2em] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Try Again
            </button>
            <Link
              to="/projects"
              className="inline-flex items-center gap-2 px-7 py-3 border border-[#1E1B18] dark:border-[#FAF8F5] text-[#1E1B18] dark:text-[#FAF8F5] text-[11px] font-medium uppercase tracking-[0.2em] hover:bg-[#1E1B18] hover:text-[#FAF8F5] dark:hover:bg-[#FAF8F5] dark:hover:text-[#0c0e11] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Projects
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0c0e11] text-[#1E1B18] dark:text-[#F4F0E8]">
        <PublicHeader activeNav="projects" />
        <div className="max-w-xl mx-auto px-6 py-32 text-center space-y-5">
          <p className="text-[11px] uppercase tracking-[0.26em] text-[#8E7B67] dark:text-[#CBB59B]">
            Exhibition Unavailable
          </p>
          <h1 className="font-serif text-4xl font-light text-[#1E1B18] dark:text-[#FAF8F5]">
            Project not found
          </h1>
          <p className="text-sm font-light text-[#6D655E] dark:text-slate-400">
            This project may have been moved, unpublished, or is still in preparation.
          </p>
          <div className="pt-2">
            <Link
              to="/projects"
              className="inline-flex items-center gap-2 px-7 py-3 border border-[#1E1B18] dark:border-[#FAF8F5] text-[#1E1B18] dark:text-[#FAF8F5] text-[11px] font-medium uppercase tracking-[0.2em] hover:bg-[#1E1B18] hover:text-[#FAF8F5] dark:hover:bg-[#FAF8F5] dark:hover:text-[#0c0e11] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Projects
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const coverUrl =
    project.coverImage || sortedPhotos.find((p) => p.isCover)?.url || sortedPhotos[0]?.url || '';
  const rawShareImage = project.seo?.ogImage?.trim() || coverUrl;
  const shareImageUrl = rawShareImage
    ? buildProjectOgImageUrl(rewriteUrlToR2(rawShareImage))
    : undefined;
  const seoTitle = formatBrandTitle(
    project.seo?.metaTitle || project.title,
    'Project | Mwabonje Photography'
  );
  const descSection = resolveDescriptionSection(project);
  const seoDesc =
    project.seo?.metaDescription?.trim() ||
    project.excerpt?.trim() ||
    stripHtmlToPlainText(descSection.content).slice(0, 155) ||
    stripHtmlToPlainText(project.description).slice(0, 155) ||
    `Explore ${project.title} by Mwabonje Photography.`;
  const canonicalUrl =
    project.seo?.canonicalUrl?.trim() || `https://mwabonje.co.ke/projects/${project.slug}`;

  const currentIndex = allPublished.findIndex((p) => p.id === project.id);
  const prevProject = currentIndex > 0 ? allPublished[currentIndex - 1] : null;
  const nextProject =
    currentIndex >= 0 && currentIndex < allPublished.length - 1
      ? allPublished[currentIndex + 1]
      : null;

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0c0e11] text-[#1E1B18] dark:text-[#F4F0E8] transition-colors duration-300">
      <SEO
        title={seoTitle}
        description={seoDesc}
        url={canonicalUrl}
        type="article"
        publishDate={project.publishedAt || project.updatedAt || undefined}
        image={shareImageUrl}
        imageAlt={project.title}
        imageWidth={1200}
        imageHeight={630}
        imageType="image/jpeg"
        noindex={Boolean(project.seo?.noIndex)}
      />

      <PublicHeader activeNav="projects" />

      <div className="max-w-[1680px] mx-auto px-5 sm:px-8 lg:px-12 pt-7">
        <Link
          to="/projects"
          className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.2em] text-[#6D655E] hover:text-[#1E1B18] dark:text-slate-400 dark:hover:text-[#FAF8F5] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Projects
        </Link>
      </div>

      <article>
        <ProjectEditorialView project={project} onPhotoClick={openLightbox} />

        {(prevProject || nextProject) && (
          <nav
            aria-label="More projects"
            className="border-t border-[#E6DFD3] dark:border-slate-800/80 py-14 sm:py-20 px-6 sm:px-10 lg:px-14"
          >
            <div className="max-w-[1320px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-8">
              {prevProject ? (
                <Link
                  to={`/projects/${prevProject.slug}`}
                  className="group flex flex-col gap-1.5 text-left"
                >
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.22em] text-[#8E7B67] dark:text-[#CBB59B]">
                    <ArrowLeft className="w-3 h-3 transition-transform group-hover:-translate-x-0.5" />
                    Previous Project
                  </span>
                  <span className="font-serif text-2xl sm:text-3xl font-light text-[#1E1B18] dark:text-[#FAF8F5] group-hover:opacity-70 transition-opacity">
                    {prevProject.title}
                  </span>
                </Link>
              ) : (
                <span />
              )}

              {nextProject && (
                <Link
                  to={`/projects/${nextProject.slug}`}
                  className="group flex flex-col gap-1.5 sm:items-end text-left sm:text-right"
                >
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.22em] text-[#8E7B67] dark:text-[#CBB59B]">
                    Next Project
                    <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                  <span className="font-serif text-2xl sm:text-3xl font-light text-[#1E1B18] dark:text-[#FAF8F5] group-hover:opacity-70 transition-opacity">
                    {nextProject.title}
                  </span>
                </Link>
              )}
            </div>
          </nav>
        )}
      </article>

      {lightboxPhoto && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photograph viewer"
          onClick={closeLightbox}
          className="fixed inset-0 z-[200] bg-[#12100E]/95 flex items-center justify-center p-4 sm:px-20 sm:py-8 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              closeLightbox();
            }}
            className="absolute top-5 right-5 z-20 w-11 h-11 rounded-full bg-black/50 border border-white/25 text-white hover:bg-black/75 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close photo preview"
          >
            <X className="w-5 h-5" />
          </button>

          {sortedPhotos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goLightbox(-1);
                }}
                className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/50 border border-white/25 text-white hover:bg-black/75 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Previous photograph"
              >
                <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goLightbox(1);
                }}
                className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/50 border border-white/25 text-white hover:bg-black/75 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Next photograph"
              >
                <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>
            </>
          )}

          <div className="relative z-10 max-w-5xl max-h-full flex flex-col items-center gap-3.5 pointer-events-none">
            <img
              ref={lightboxImgRef}
              key={lightboxPhoto.id || lightboxIndex}
              src={getOptimizedImageUrl(rewriteUrlToR2(lightboxPhoto.url), 1920, undefined, 88)}
              onLoad={() => setLightboxLoaded(true)}
              onError={(e) => {
                const direct = rewriteUrlToR2(lightboxPhoto.url);
                if (direct && e.currentTarget.src !== direct) {
                  e.currentTarget.src = direct;
                } else {
                  setLightboxLoaded(true);
                }
              }}
              onClick={(e) => e.stopPropagation()}
              alt={lightboxPhoto.alt || project.title}
              referrerPolicy="no-referrer"
              className={`max-h-[82vh] w-auto object-contain pointer-events-auto cursor-default select-none transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                lightboxLoaded ? 'opacity-100 scale-100 lightbox-image-fade' : 'opacity-0 scale-[0.988]'
              }`}
            />
            <div
              className="flex flex-col items-center gap-1 text-center pointer-events-auto transition-opacity duration-300"
              onClick={(e) => e.stopPropagation()}
            >
              {lightboxPhoto.caption && (
                <p className="text-sm italic font-serif text-white/85">{lightboxPhoto.caption}</p>
              )}
              {sortedPhotos.length > 1 && (
                <p className="text-[11px] uppercase tracking-[0.22em] text-white/60 tabular-nums">
                  {lightboxIndex + 1} / {sortedPhotos.length}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
