import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { SEO } from '../components/SEO';
import { ProjectEditorialView } from '../components/ProjectEditorialView';
import { fetchPublishedProjectBySlug } from '../services/projectsService';
import type { ProjectRecord, ProjectPhoto } from '../types/projects';
import { resolveDescriptionSection } from '../types/projects';
import { stripHtmlToPlainText } from '../utils/editorialHtml';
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

  const sortedPhotos = useMemo(
    () => (project ? [...project.photos].sort((a, b) => a.order - b.order) : []),
    [project]
  );

  const lightboxIndex = useMemo(() => {
    if (!lightboxPhoto) return -1;
    return sortedPhotos.findIndex((p) => p.id === lightboxPhoto.id);
  }, [lightboxPhoto, sortedPhotos]);

  const goLightbox = useCallback(
    (delta: number) => {
      if (sortedPhotos.length === 0 || lightboxIndex < 0) return;
      const nextIdx = (lightboxIndex + delta + sortedPhotos.length) % sortedPhotos.length;
      setLightboxPhoto(sortedPhotos[nextIdx]);
    },
    [sortedPhotos, lightboxIndex]
  );

  useEffect(() => {
    if (!lightboxPhoto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhoto(null);
      else if (e.key === 'ArrowRight') goLightbox(1);
      else if (e.key === 'ArrowLeft') goLightbox(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhoto, goLightbox]);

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
  const descSection = resolveDescriptionSection(project);
  const seoDesc =
    project.seo?.metaDescription ||
    project.excerpt ||
    stripHtmlToPlainText(descSection.content).slice(0, 155) ||
    stripHtmlToPlainText(project.description).slice(0, 155);

  const currentIndex = allPublished.findIndex((p) => p.id === project.id);
  const prevProject = currentIndex > 0 ? allPublished[currentIndex - 1] : null;
  const nextProject =
    currentIndex >= 0 && currentIndex < allPublished.length - 1
      ? allPublished[currentIndex + 1]
      : null;

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0c0e11] text-[#1E1B18] dark:text-[#F4F0E8] transition-colors duration-300">
      <SEO
        title={project.seo?.metaTitle || `${project.title} | Mwabonje Photography`}
        description={seoDesc}
        url={project.seo?.canonicalUrl || `https://mwabonje.co.ke/projects/${project.slug}`}
        image={project.seo?.ogImage || coverUrl || undefined}
        imageAlt={project.title}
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
        <ProjectEditorialView project={project} onPhotoClick={setLightboxPhoto} />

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

      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photograph viewer"
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-[120] bg-[#12100E]/95 flex items-center justify-center p-4 sm:p-8 cursor-zoom-out"
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-5 right-5 w-11 h-11 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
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
                className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Previous photograph"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goLightbox(1);
                }}
                className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Next photograph"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div
            className="max-w-5xl max-h-full flex flex-col items-center gap-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={getOptimizedImageUrl(rewriteUrlToR2(lightboxPhoto.url), 1920, undefined, 88)}
              alt={lightboxPhoto.alt || project.title}
              referrerPolicy="no-referrer"
              className="max-h-[82vh] w-auto object-contain"
            />
            <div className="flex flex-col items-center gap-1 text-center">
              {lightboxPhoto.caption && (
                <p className="text-sm italic font-serif text-white/85">{lightboxPhoto.caption}</p>
              )}
              {sortedPhotos.length > 1 && lightboxIndex >= 0 && (
                <p className="text-[11px] uppercase tracking-[0.22em] text-white/50 tabular-nums">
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
