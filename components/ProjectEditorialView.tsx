import React from 'react';
import type { ProjectRecord, ProjectPhoto, ProjectEditorialBlock } from '../types/projects';
import { resolveDescriptionSection } from '../types/projects';
import {
  hasEditorialContent,
  sanitizeEditorialHtml,
  sanitizeSafeUrl,
} from '../utils/editorialHtml';
import { getOptimizedImageUrl, rewriteUrlToR2 } from '../utils/formatters';

interface ProjectEditorialViewProps {
  project: ProjectRecord;
  /** Preview mode simulates mobile/desktop framing cleanly inside a modal container */
  viewport?: 'desktop' | 'mobile';
  onPhotoClick?: (photo: ProjectPhoto) => void;
  /** Show subtle label when running inside the admin preview */
  isPreview?: boolean;
}

const alignTextClass = (align?: 'left' | 'center' | 'right') => {
  if (align === 'center') return 'text-center';
  if (align === 'right') return 'text-right';
  return 'text-left';
};

const widthContainerClass = (width?: 'narrow' | 'wide' | 'full', isMobile?: boolean) => {
  if (isMobile) return 'max-w-full px-5';
  if (width === 'full') return 'max-w-none px-0';
  if (width === 'wide') return 'max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14';
  return 'max-w-[1040px] mx-auto px-6 sm:px-10';
};

const textWidthClass = (width?: 'narrow' | 'wide' | 'full', isMobile?: boolean) => {
  if (isMobile) return 'max-w-full';
  if (width === 'wide') return 'max-w-[920px] mx-auto';
  return 'max-w-[660px] mx-auto';
};

export const ProjectEditorialView: React.FC<ProjectEditorialViewProps> = ({
  project,
  viewport,
  onPhotoClick,
  isPreview = false,
}) => {
  const isMobilePreview = viewport === 'mobile';
  const sortedPhotos = [...project.photos].sort((a, b) => a.order - b.order);
  const photoMap = new Map<string, ProjectPhoto>(sortedPhotos.map((p) => [p.id, p]));
  const activeBlocks = [...project.editorialBlocks]
    .sort((a, b) => a.order - b.order)
    .filter((b) => b.enabled !== false);

  const usedPhotoIds = new Set<string>();
  activeBlocks.forEach((b) => {
    if (b.type !== 'text' && b.type !== 'description' && b.type !== 'gallery' && b.type !== 'credits') {
      b.photoIds.forEach((id) => usedPhotoIds.add(id));
    }
  });
  const remainingPhotos = sortedPhotos.filter((p) => !usedPhotoIds.has(p.id));

  const coverPhoto =
    sortedPhotos.find((p) => p.url === project.coverImage) ||
    sortedPhotos.find((p) => p.isCover) ||
    sortedPhotos[0] ||
    null;
  const coverUrl = project.coverImage || coverPhoto?.url || '';
  const heroSrc = coverUrl ? getOptimizedImageUrl(rewriteUrlToR2(coverUrl), 1800, undefined, 86) : '';

  const descSection = resolveDescriptionSection(project);
  const descriptionHasText = hasEditorialContent(descSection.content);
  const shouldShowDescription = descSection.enabled && descriptionHasText;
  const sanitizedDescriptionHtml = shouldShowDescription
    ? sanitizeEditorialHtml(descSection.content)
    : '';

  const validCredits = project.credits.filter((c) => c.role?.trim() || c.name?.trim());

  const hasDescriptionBlock = activeBlocks.some((b) => b.type === 'description');
  const hasGalleryBlock = activeBlocks.some((b) => b.type === 'gallery');
  const hasCreditsBlock = activeBlocks.some((b) => b.type === 'credits');

  const metaParts = [project.location?.trim(), project.year?.trim(), project.client?.trim()].filter(
    Boolean
  ) as string[];

  const renderPhotoFrame = (
    photo: ProjectPhoto,
    opts: {
      aspectClass?: string;
      preserveAspect?: boolean;
      width?: number;
      showCaption?: boolean;
      className?: string;
      captionAlign?: 'left' | 'center' | 'right';
    } = {}
  ) => {
    const {
      aspectClass = 'aspect-[4/5]',
      preserveAspect = false,
      width = 1400,
      showCaption = true,
      className = '',
      captionAlign = 'left',
    } = opts;

    const optimized = getOptimizedImageUrl(rewriteUrlToR2(photo.url), width, undefined, 85);
    const interactive = Boolean(onPhotoClick);

    const imgEl = (
      <img
        src={optimized}
        alt={photo.alt || project.title || 'Project photograph'}
        loading="lazy"
        referrerPolicy="no-referrer"
        className={
          preserveAspect
            ? 'w-full h-auto block transition-transform duration-700 ease-out group-hover:scale-[1.015]'
            : 'w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]'
        }
      />
    );

    const frameClasses = preserveAspect
      ? 'block w-full overflow-hidden bg-[#EFEAE1] dark:bg-slate-900'
      : `block w-full overflow-hidden bg-[#EFEAE1] dark:bg-slate-900 ${aspectClass}`;

    return (
      <figure key={photo.id} className={`m-0 ${className}`}>
        {interactive ? (
          <button
            type="button"
            onClick={() => onPhotoClick?.(photo)}
            className={`group ${frameClasses} cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1B18] dark:focus-visible:ring-white`}
            aria-label={photo.alt || `View photograph: ${project.title}`}
          >
            {imgEl}
          </button>
        ) : (
          <div className={`group ${frameClasses}`}>{imgEl}</div>
        )}
        {showCaption && photo.caption?.trim() && (
          <figcaption
            className={`mt-3 text-[12px] font-serif italic text-[#6D655E] dark:text-slate-400 tracking-[0.01em] ${alignTextClass(
              captionAlign
            )}`}
          >
            {photo.caption}
          </figcaption>
        )}
      </figure>
    );
  };

  const renderDescriptionSection = (override?: {
    key?: string;
    heading?: string;
    sectionTitle?: string;
    alignment?: 'left' | 'center' | 'right';
    width?: 'narrow' | 'wide' | 'full';
  }) => {
    if (!shouldShowDescription) return null;

    const headingText = (override?.heading?.trim() || descSection.heading?.trim() || '');
    const kicker = override?.sectionTitle?.trim() || '';
    const alignment = override?.alignment || descSection.alignment || 'left';
    const contentWidth = override?.width === 'wide' || (!override?.width && descSection.width === 'wide')
      ? 'wide'
      : 'narrow';

    return (
      <section
        key={override?.key || 'project-description'}
        className={`${isMobilePreview ? 'py-10 px-5' : 'py-14 sm:py-20 md:py-24 px-6 sm:px-10'} editorial-reveal`}
      >
        <div
          className={`${textWidthClass(contentWidth, isMobilePreview)} ${alignTextClass(alignment)}`}
        >
          {(kicker || headingText) && (
            <div className="mb-7 space-y-2.5">
              {kicker && (
                <p className="text-[10.5px] font-medium uppercase tracking-[0.26em] text-[#8E7B67] dark:text-[#CBB59B]">
                  {kicker}
                </p>
              )}
              {headingText && (
                <h2 className="font-serif text-3xl sm:text-4xl font-light text-[#1E1B18] dark:text-[#FAF8F5] tracking-[-0.01em] leading-[1.18] [text-wrap:balance]">
                  {headingText}
                </h2>
              )}
            </div>
          )}

          <div
            className="project-editorial-prose"
            data-spacing={descSection.paragraphSpacing || 'relaxed'}
            style={{ textAlign: alignment }}
            dangerouslySetInnerHTML={{ __html: sanitizedDescriptionHtml }}
          />
        </div>
      </section>
    );
  };

  const renderGallerySection = (override?: { key?: string; sectionTitle?: string; preserveAspect?: boolean }) => {
    if (remainingPhotos.length === 0) return null;

    const kicker = override?.sectionTitle?.trim() || (activeBlocks.some((b) => b.type !== 'description' && b.type !== 'credits' && b.type !== 'gallery') ? 'Selected Plates' : '');

    return (
      <section
        key={override?.key || 'project-remaining-gallery'}
        className={`${isMobilePreview ? 'py-8 px-5' : 'py-12 sm:py-16 md:py-20 px-6 sm:px-10 lg:px-14'}`}
      >
        <div className={isMobilePreview ? 'max-w-full' : 'max-w-[1320px] mx-auto'}>
          {kicker && (
            <p className="text-center text-[10.5px] font-medium uppercase tracking-[0.26em] text-[#8E7B67] dark:text-[#CBB59B] mb-10">
              {kicker}
            </p>
          )}
          <div
            className={
              isMobilePreview
                ? 'grid grid-cols-1 gap-8'
                : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 lg:gap-x-8 gap-y-12'
            }
          >
            {remainingPhotos.map((p) =>
              renderPhotoFrame(p, {
                aspectClass: 'aspect-[4/5]',
                preserveAspect: Boolean(override?.preserveAspect),
                width: 960,
                captionAlign: 'center',
              })
            )}
          </div>
        </div>
      </section>
    );
  };

  const renderCreditsSection = (override?: { key?: string; sectionTitle?: string }) => {
    if (validCredits.length === 0) return null;

    return (
      <section
        key={override?.key || 'project-credits'}
        className={`${isMobilePreview ? 'py-12 px-5' : 'py-16 sm:py-24 px-6 sm:px-10'} border-t border-[#E6DFD3] dark:border-slate-800/80`}
      >
        <div className="max-w-2xl mx-auto">
          <p className="text-center text-[10.5px] font-medium uppercase tracking-[0.28em] text-[#8E7B67] dark:text-[#CBB59B] mb-10">
            {override?.sectionTitle?.trim() || 'Credits'}
          </p>
          <div
            className={`grid gap-x-14 gap-y-4 ${
              isMobilePreview ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
            }`}
          >
            {validCredits.map((c) => {
              const safeUrl = sanitizeSafeUrl(c.url);
              return (
                <div
                  key={c.id}
                  className="flex items-baseline justify-between gap-4 pb-3 border-b border-[#EAE3D8] dark:border-slate-800/80"
                >
                  <span className="text-[10.5px] uppercase tracking-[0.18em] text-[#7A7168] dark:text-slate-400">
                    {c.role}
                  </span>
                  {safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-serif text-[#1E1B18] dark:text-[#FAF8F5] underline decoration-[#1E1B18]/30 dark:decoration-white/30 underline-offset-4 hover:decoration-[#1E1B18] dark:hover:decoration-white transition-colors"
                    >
                      {c.name}
                    </a>
                  ) : (
                    <span className="text-sm font-serif text-[#1E1B18] dark:text-[#FAF8F5]">
                      {c.name}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  };

  const renderBlock = (block: ProjectEditorialBlock) => {
    if (block.type === 'description') {
      return renderDescriptionSection({
        key: block.id,
        heading: block.heading,
        sectionTitle: block.sectionTitle,
        alignment: block.alignment,
        width: block.width,
      });
    }

    if (block.type === 'gallery') {
      return renderGallerySection({
        key: block.id,
        sectionTitle: block.sectionTitle,
        preserveAspect: block.preserveAspect,
      });
    }

    if (block.type === 'credits') {
      return renderCreditsSection({
        key: block.id,
        sectionTitle: block.sectionTitle,
      });
    }

    if (block.type === 'text') {
      const hasBody = hasEditorialContent(block.body);
      const hasHeading = Boolean(block.heading?.trim());
      const hasKicker = Boolean(block.sectionTitle?.trim());
      if (!hasBody && !hasHeading && !hasKicker) return null;

      const align = block.alignment || 'center';
      const sanitized = hasBody ? sanitizeEditorialHtml(block.body) : '';

      return (
        <section
          key={block.id}
          className={`${isMobilePreview ? 'py-10 px-5' : 'py-14 sm:py-20 md:py-24 px-6 sm:px-10'} editorial-reveal`}
        >
          <div className={`${textWidthClass(block.width || 'narrow', isMobilePreview)} ${alignTextClass(align)}`}>
            {hasKicker && (
              <p className="text-[10.5px] font-medium uppercase tracking-[0.26em] text-[#8E7B67] dark:text-[#CBB59B] mb-3">
                {block.sectionTitle}
              </p>
            )}
            {hasHeading && (
              <h2 className="font-serif text-3xl sm:text-4xl font-light text-[#1E1B18] dark:text-[#FAF8F5] tracking-[-0.01em] leading-[1.2] mb-6 [text-wrap:balance]">
                {block.heading}
              </h2>
            )}
            {hasBody && (
              <div
                className="project-editorial-prose"
                data-spacing={block.paragraphSpacing || 'relaxed'}
                style={{ textAlign: align }}
                dangerouslySetInnerHTML={{ __html: sanitized }}
              />
            )}
          </div>
        </section>
      );
    }

    const blockPhotos = block.photoIds
      .map((id) => photoMap.get(id))
      .filter((p): p is ProjectPhoto => Boolean(p));

    if (blockPhotos.length === 0) return null;

    if (block.type === 'image-text') {
      const photo = blockPhotos[0];
      const mediaRight = block.mediaSide === 'right';
      const hasBody = hasEditorialContent(block.body);
      const sanitized = hasBody ? sanitizeEditorialHtml(block.body) : '';

      return (
        <section
          key={block.id}
          className={`${isMobilePreview ? 'py-10 px-5' : 'py-14 sm:py-20 md:py-24 px-6 sm:px-10 lg:px-14'} editorial-reveal`}
        >
          <div
            className={`${isMobilePreview ? 'flex flex-col gap-7' : 'max-w-[1320px] mx-auto grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-14 lg:gap-20 items-center'}`}
          >
            <div
              className={
                isMobilePreview
                  ? ''
                  : `md:col-span-6 ${mediaRight ? 'md:order-2' : 'md:order-1'}`
              }
            >
              {renderPhotoFrame(photo, {
                aspectClass: 'aspect-[4/5]',
                preserveAspect: block.preserveAspect !== false,
                width: 1200,
                captionAlign: 'left',
              })}
            </div>
            <div
              className={
                isMobilePreview
                  ? ''
                  : `md:col-span-6 ${mediaRight ? 'md:order-1' : 'md:order-2'} ${alignTextClass(
                      block.alignment || 'left'
                    )}`
              }
            >
              <div className={isMobilePreview ? '' : 'max-w-[480px] mx-auto md:mx-0'}>
                {block.sectionTitle?.trim() && (
                  <p className="text-[10.5px] font-medium uppercase tracking-[0.26em] text-[#8E7B67] dark:text-[#CBB59B] mb-3">
                    {block.sectionTitle}
                  </p>
                )}
                {block.heading?.trim() && (
                  <h2 className="font-serif text-3xl sm:text-4xl font-light text-[#1E1B18] dark:text-[#FAF8F5] tracking-[-0.01em] leading-[1.18] mb-5 [text-wrap:balance]">
                    {block.heading}
                  </h2>
                )}
                {hasBody && (
                  <div
                    className="project-editorial-prose"
                    data-spacing={block.paragraphSpacing || 'relaxed'}
                    style={{ textAlign: block.alignment || 'left' }}
                    dangerouslySetInnerHTML={{ __html: sanitized }}
                  />
                )}
                {block.caption?.trim() && (
                  <p className="mt-6 text-[11px] uppercase tracking-[0.2em] text-[#8A8077] dark:text-slate-400">
                    {block.caption}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      );
    }

    if (block.type === 'full-width') {
      const p = blockPhotos[0];
      const isFullBleed = block.width === 'full' || !block.width;
      return (
        <section
          key={block.id}
          className={`${isMobilePreview ? 'py-6' : 'py-10 sm:py-16'} editorial-reveal`}
        >
          {block.sectionTitle?.trim() && (
            <p className="text-center text-[10.5px] font-medium uppercase tracking-[0.26em] text-[#8E7B67] dark:text-[#CBB59B] mb-6 px-6">
              {block.sectionTitle}
            </p>
          )}
          <div className={widthContainerClass(isFullBleed ? 'full' : block.width, isFullBleed && isMobilePreview ? true : isMobilePreview)}>
            <div className={isFullBleed && isMobilePreview ? '-mx-5' : ''}>
              {renderPhotoFrame(p, {
                aspectClass: isFullBleed ? 'aspect-[4/5] sm:aspect-[16/10] lg:aspect-[16/9]' : 'aspect-[16/10]',
                preserveAspect: block.preserveAspect !== false,
                width: 1800,
                showCaption: !block.caption?.trim(),
                captionAlign: 'center',
              })}
            </div>
          </div>
          {block.caption?.trim() && (
            <p className="mt-4 px-6 text-center text-xs font-serif italic text-[#6D655E] dark:text-slate-400 tracking-[0.01em]">
              {block.caption}
            </p>
          )}
        </section>
      );
    }

    if (block.type === '2-col') {
      return (
        <section
          key={block.id}
          className={`${isMobilePreview ? 'py-8' : 'py-12 sm:py-16 md:py-20'} editorial-reveal`}
        >
          <div className={widthContainerClass(block.width || 'wide', isMobilePreview)}>
            {block.sectionTitle?.trim() && (
              <p className="text-center text-[10.5px] font-medium uppercase tracking-[0.26em] text-[#8E7B67] dark:text-[#CBB59B] mb-8">
                {block.sectionTitle}
              </p>
            )}
            <div
              className={
                isMobilePreview
                  ? 'grid grid-cols-2 gap-3'
                  : 'grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-8 lg:gap-10 items-start'
              }
            >
              {blockPhotos.slice(0, 2).map((p) =>
                renderPhotoFrame(p, {
                  aspectClass: 'aspect-[4/5]',
                  preserveAspect: Boolean(block.preserveAspect),
                  width: 1100,
                  captionAlign: 'center',
                })
              )}
            </div>
            {block.caption?.trim() && (
              <p className="mt-5 text-center text-xs font-serif italic text-[#6D655E] dark:text-slate-400">
                {block.caption}
              </p>
            )}
          </div>
        </section>
      );
    }

    if (block.type === '3-col') {
      return (
        <section
          key={block.id}
          className={`${isMobilePreview ? 'py-8' : 'py-12 sm:py-16 md:py-20'} editorial-reveal`}
        >
          <div className={widthContainerClass(block.width || 'wide', isMobilePreview)}>
            {block.sectionTitle?.trim() && (
              <p className="text-center text-[10.5px] font-medium uppercase tracking-[0.26em] text-[#8E7B67] dark:text-[#CBB59B] mb-8">
                {block.sectionTitle}
              </p>
            )}
            <div
              className={
                isMobilePreview
                  ? 'grid grid-cols-3 gap-2'
                  : 'grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 lg:gap-8 items-start'
              }
            >
              {blockPhotos.slice(0, 3).map((p) =>
                renderPhotoFrame(p, {
                  aspectClass: 'aspect-[3/4]',
                  preserveAspect: Boolean(block.preserveAspect),
                  width: 900,
                  captionAlign: 'center',
                })
              )}
            </div>
            {block.caption?.trim() && (
              <p className="mt-5 text-center text-xs font-serif italic text-[#6D655E] dark:text-slate-400">
                {block.caption}
              </p>
            )}
          </div>
        </section>
      );
    }

    if (block.type === 'asymmetric') {
      const [primary, secondary] = blockPhotos;
      const flipped = block.mediaSide === 'right';
      return (
        <section
          key={block.id}
          className={`${isMobilePreview ? 'py-8' : 'py-14 sm:py-20 md:py-24'} editorial-reveal`}
        >
          <div className={widthContainerClass(block.width || 'wide', isMobilePreview)}>
            {block.sectionTitle?.trim() && (
              <p className="text-center text-[10.5px] font-medium uppercase tracking-[0.26em] text-[#8E7B67] dark:text-[#CBB59B] mb-10">
                {block.sectionTitle}
              </p>
            )}
            <div
              className={
                isMobilePreview
                  ? 'flex flex-col gap-6'
                  : 'grid grid-cols-12 gap-6 sm:gap-10 lg:gap-14 items-end'
              }
            >
              <div
                className={
                  isMobilePreview
                    ? 'w-full'
                    : secondary
                    ? `col-span-12 md:col-span-7 ${flipped ? 'md:order-2' : 'md:order-1'}`
                    : 'col-span-12 md:col-span-10 md:col-start-2'
                }
              >
                {renderPhotoFrame(primary, {
                  aspectClass: 'aspect-[4/5]',
                  preserveAspect: block.preserveAspect !== false,
                  width: 1300,
                  captionAlign: 'left',
                })}
              </div>
              {secondary && (
                <div
                  className={
                    isMobilePreview
                      ? 'w-[72%] self-end'
                      : `col-span-12 md:col-span-4 ${
                          flipped
                            ? 'md:order-1 md:mb-16'
                            : 'md:order-2 md:col-start-9 md:mb-16'
                        }`
                  }
                >
                  {renderPhotoFrame(secondary, {
                    aspectClass: 'aspect-[4/5]',
                    preserveAspect: block.preserveAspect !== false,
                    width: 900,
                    captionAlign: 'left',
                  })}
                </div>
              )}
            </div>
            {block.caption?.trim() && (
              <p className="mt-6 text-center text-xs font-serif italic text-[#6D655E] dark:text-slate-400">
                {block.caption}
              </p>
            )}
          </div>
        </section>
      );
    }

    // Mosaic layout (supports lead on left or right)
    const [lead, sideA, sideB] = blockPhotos;
    const leadRight = block.mediaSide === 'right';
    return (
      <section
        key={block.id}
        className={`${isMobilePreview ? 'py-8' : 'py-12 sm:py-16 md:py-20'} editorial-reveal`}
      >
        <div className={widthContainerClass(block.width || 'wide', isMobilePreview)}>
          {block.sectionTitle?.trim() && (
            <p className="text-center text-[10.5px] font-medium uppercase tracking-[0.26em] text-[#8E7B67] dark:text-[#CBB59B] mb-8">
              {block.sectionTitle}
            </p>
          )}
          <div className="grid grid-cols-12 gap-3 sm:gap-5 lg:gap-7 items-stretch">
            <div
              className={
                sideA || sideB
                  ? `col-span-12 sm:col-span-7 ${leadRight ? 'sm:order-2' : 'sm:order-1'}`
                  : 'col-span-12'
              }
            >
              {renderPhotoFrame(lead, {
                aspectClass: 'aspect-[4/5] sm:aspect-auto sm:h-full',
                preserveAspect: Boolean(block.preserveAspect),
                width: 1300,
                className: 'h-full',
                showCaption: Boolean(lead.caption?.trim()),
              })}
            </div>
            {(sideA || sideB) && (
              <div
                className={`col-span-12 sm:col-span-5 grid grid-cols-2 sm:flex sm:flex-col gap-3 sm:gap-5 lg:gap-7 ${
                  leadRight ? 'sm:order-1' : 'sm:order-2'
                }`}
              >
                {sideA &&
                  renderPhotoFrame(sideA, {
                    aspectClass: 'aspect-[4/5] sm:aspect-[4/3]',
                    preserveAspect: Boolean(block.preserveAspect),
                    width: 860,
                    className: 'sm:flex-1',
                  })}
                {sideB &&
                  renderPhotoFrame(sideB, {
                    aspectClass: 'aspect-[4/5] sm:aspect-[4/3]',
                    preserveAspect: Boolean(block.preserveAspect),
                    width: 860,
                    className: 'sm:flex-1',
                  })}
              </div>
            )}
          </div>
          {block.caption?.trim() && (
            <p className="mt-5 text-center text-xs font-serif italic text-[#6D655E] dark:text-slate-400">
              {block.caption}
            </p>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="w-full bg-[#FAF8F5] dark:bg-[#0c0e11] text-[#1E1B18] dark:text-[#F4F0E8] transition-colors duration-300">
      {/* Exhibition Hero Header — editorial serif, unboxed metadata, full-bleed cover */}
      <header className={isMobilePreview ? 'pt-6 pb-8' : 'pt-10 sm:pt-14 md:pt-16 pb-10 sm:pb-14'}>
        <div
          className={`${
            isMobilePreview ? 'px-5 text-center' : 'max-w-4xl mx-auto px-6 sm:px-10 text-center'
          } space-y-5`}
        >
          {project.category && (
            <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-[#8E7B67] dark:text-[#CBB59B]">
              {project.category}
            </p>
          )}

          <h1
            className={`font-serif font-light text-[#1E1B18] dark:text-[#FAF8F5] tracking-[-0.02em] leading-[1.06] [text-wrap:balance] ${
              isMobilePreview
                ? 'text-[2.2rem]'
                : 'text-[clamp(2.6rem,5.2vw,4.75rem)]'
            }`}
          >
            {project.title || 'Untitled Project'}
          </h1>

          {metaParts.length > 0 && (
            <p className="text-[11.5px] font-normal uppercase tracking-[0.18em] text-[#6D655E] dark:text-slate-400 tabular-nums">
              {metaParts.join('  ·  ')}
            </p>
          )}

          {project.excerpt?.trim() && (
            <p
              className={`font-serif italic font-light text-[#4B433C] dark:text-slate-300 leading-[1.6] mx-auto pt-2 [text-wrap:balance] ${
                isMobilePreview ? 'text-base max-w-sm' : 'text-lg sm:text-[1.32rem] max-w-2xl'
              }`}
            >
              {project.excerpt}
            </p>
          )}
        </div>

        {/* Full-Bleed Hero Photograph */}
        {heroSrc && (
          <div className={isMobilePreview ? 'mt-8 w-full' : 'mt-12 sm:mt-16 w-full max-w-[1680px] mx-auto sm:px-6 lg:px-10'}>
            {onPhotoClick && coverPhoto ? (
              <button
                type="button"
                onClick={() => onPhotoClick(coverPhoto)}
                className={`group block w-full overflow-hidden bg-[#EDE7DC] dark:bg-slate-900 cursor-zoom-in ${
                  isMobilePreview ? 'aspect-[4/5]' : 'aspect-[4/5] sm:aspect-[16/10] lg:aspect-[16/9]'
                }`}
              >
                <img
                  src={heroSrc}
                  alt={project.title || 'Project hero photograph'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center transition-transform duration-1000 ease-out group-hover:scale-[1.015]"
                />
              </button>
            ) : (
              <div
                className={`w-full overflow-hidden bg-[#EDE7DC] dark:bg-slate-900 ${
                  isMobilePreview ? 'aspect-[4/5]' : 'aspect-[4/5] sm:aspect-[16/10] lg:aspect-[16/9]'
                }`}
              >
                <img
                  src={heroSrc}
                  alt={project.title || 'Project hero photograph'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            )}
          </div>
        )}
      </header>

      {/* Auto-render Description directly after hero when not placed manually inside the page composer */}
      {!hasDescriptionBlock && shouldShowDescription && renderDescriptionSection()}

      {/* Flexible Reorderable Editorial Sections */}
      {activeBlocks.length > 0 && <div>{activeBlocks.map(renderBlock)}</div>}

      {/* Auto-render any remaining unplaced gallery photos */}
      {!hasGalleryBlock && remainingPhotos.length > 0 && renderGallerySection()}

      {/* Auto-render Credits when not placed manually */}
      {!hasCreditsBlock && validCredits.length > 0 && renderCreditsSection()}

      {/* Quiet empty hint only inside Admin Preview */}
      {isPreview &&
        !heroSrc &&
        !shouldShowDescription &&
        activeBlocks.length === 0 &&
        remainingPhotos.length === 0 && (
          <div className="py-24 px-6 text-center text-sm font-serif italic text-[#7A7168]">
            Add photographs or write an editorial story to preview your project exhibition.
          </div>
        )}
    </div>
  );
};
