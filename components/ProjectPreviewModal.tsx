import React, { useState } from 'react';
import { X, Monitor, Smartphone, MapPin, Calendar, User, Sparkles } from 'lucide-react';
import type { ProjectRecord, ProjectPhoto, ProjectEditorialBlock } from '../types/projects';
import { getOptimizedImageUrl, rewriteUrlToR2 } from '../utils/formatters';

interface ProjectPreviewModalProps {
  project: ProjectRecord | null;
  isOpen: boolean;
  onClose: () => void;
}

const getStatusBadge = (status: ProjectRecord['status']) => {
  if (status === 'published') {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (status === 'archived') {
    return 'bg-slate-100 text-slate-600 border-slate-200';
  }
  return 'bg-amber-50 text-amber-800 border-amber-200';
};

export const ProjectPreviewModal: React.FC<ProjectPreviewModalProps> = ({
  project,
  isOpen,
  onClose,
}) => {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  if (!isOpen || !project) return null;

  const sortedPhotos = [...project.photos].sort((a, b) => a.order - b.order);
  const photoMap = new Map<string, ProjectPhoto>(sortedPhotos.map((p) => [p.id, p]));
  const sortedBlocks = [...project.editorialBlocks].sort((a, b) => a.order - b.order);

  const usedPhotoIds = new Set<string>();
  sortedBlocks.forEach((b) => b.photoIds.forEach((id) => usedPhotoIds.add(id)));
  const remainingPhotos = sortedPhotos.filter((p) => !usedPhotoIds.has(p.id));

  const coverUrl = project.coverImage || sortedPhotos.find((p) => p.isCover)?.url || sortedPhotos[0]?.url || '';
  const safeCover = coverUrl ? getOptimizedImageUrl(rewriteUrlToR2(coverUrl), 1440, undefined, 84) : '';

  const renderBlock = (block: ProjectEditorialBlock) => {
    if (block.type === 'text') {
      return (
        <div key={block.id} className="max-w-2xl mx-auto py-6 text-center space-y-3">
          {block.heading && (
            <h3
              className="text-2xl sm:text-3xl text-[#1F1714] leading-snug"
              style={{ fontFamily: 'Playfair Display, Georgia, serif' }}
            >
              {block.heading}
            </h3>
          )}
          {block.body && (
            <p className="text-sm sm:text-[15px] text-[#564B45] leading-relaxed whitespace-pre-line font-light">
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
        <figure key={block.id} className="space-y-2.5">
          <div className="w-full aspect-[16/10] sm:aspect-[16/9] overflow-hidden bg-[#EDE8DE] rounded-sm">
            <img
              src={getOptimizedImageUrl(rewriteUrlToR2(p.url), 1440, undefined, 82)}
              alt={p.alt || project.title}
              className="w-full h-full object-cover"
            />
          </div>
          {(block.caption || p.caption) && (
            <figcaption className="text-center text-xs italic text-[#7A6E68] font-serif">
              {block.caption || p.caption}
            </figcaption>
          )}
        </figure>
      );
    }

    if (block.type === '2-col') {
      return (
        <div key={block.id} className="space-y-2.5">
          <div className={`grid gap-3 sm:gap-5 ${viewport === 'mobile' ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
            {blockPhotos.slice(0, 2).map((p) => (
              <figure key={p.id} className="space-y-2">
                <div className="w-full aspect-[4/5] overflow-hidden bg-[#EDE8DE] rounded-sm">
                  <img
                    src={getOptimizedImageUrl(rewriteUrlToR2(p.url), 900, undefined, 82)}
                    alt={p.alt || project.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                {p.caption && (
                  <figcaption className="text-center text-xs italic text-[#7A6E68] font-serif">
                    {p.caption}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
          {block.caption && (
            <p className="text-center text-[11px] uppercase tracking-[0.18em] text-[#7A6E68]">
              {block.caption}
            </p>
          )}
        </div>
      );
    }

    if (block.type === '3-col') {
      return (
        <div key={block.id} className="space-y-2.5">
          <div className={`grid gap-2.5 sm:gap-4 ${viewport === 'mobile' ? 'grid-cols-3' : 'grid-cols-1 sm:grid-cols-3'}`}>
            {blockPhotos.slice(0, 3).map((p) => (
              <figure key={p.id} className="space-y-1.5">
                <div className="w-full aspect-[3/4] overflow-hidden bg-[#EDE8DE] rounded-sm">
                  <img
                    src={getOptimizedImageUrl(rewriteUrlToR2(p.url), 720, undefined, 82)}
                    alt={p.alt || project.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                {p.caption && (
                  <figcaption className="text-center text-[11px] italic text-[#7A6E68] font-serif">
                    {p.caption}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
          {block.caption && (
            <p className="text-center text-[11px] uppercase tracking-[0.18em] text-[#7A6E68]">
              {block.caption}
            </p>
          )}
        </div>
      );
    }

    // Mosaic layout
    const [lead, sideA, sideB] = blockPhotos;
    return (
      <div key={block.id} className="space-y-2.5">
        <div className="grid grid-cols-12 gap-2.5 sm:gap-4 items-stretch">
          <div className={sideA || sideB ? 'col-span-7' : 'col-span-12'}>
            <div className="w-full h-full min-h-[220px] sm:min-h-[380px] overflow-hidden bg-[#EDE8DE] rounded-sm">
              <img
                src={getOptimizedImageUrl(rewriteUrlToR2(lead.url), 1080, undefined, 82)}
                alt={lead.alt || project.title}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          {(sideA || sideB) && (
            <div className="col-span-5 flex flex-col gap-2.5 sm:gap-4">
              {sideA && (
                <div className="flex-1 aspect-[4/3] overflow-hidden bg-[#EDE8DE] rounded-sm">
                  <img
                    src={getOptimizedImageUrl(rewriteUrlToR2(sideA.url), 720, undefined, 82)}
                    alt={sideA.alt || project.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              {sideB && (
                <div className="flex-1 aspect-[4/3] overflow-hidden bg-[#EDE8DE] rounded-sm">
                  <img
                    src={getOptimizedImageUrl(rewriteUrlToR2(sideB.url), 720, undefined, 82)}
                    alt={sideB.alt || project.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
          )}
        </div>
        {block.caption && (
          <p className="text-center text-[11px] uppercase tracking-[0.18em] text-[#7A6E68]">
            {block.caption}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[130] bg-[#18110E]/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5">
      <div className="w-full max-w-[1160px] h-[94vh] bg-[#F7F4EE] rounded-2xl border border-[#E8E2D2] shadow-2xl flex flex-col overflow-hidden">
        {/* Preview Chrome */}
        <div className="px-4 sm:px-6 py-3 bg-[#221815] text-[#FDFBF7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D8BE9B]">
              <Sparkles className="w-3.5 h-3.5" />
              Preview
            </span>
            <span className="hidden sm:inline text-sm text-[#FDFBF7]/90 truncate">
              {project.title || 'Untitled Project'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${getStatusBadge(project.status)}`}
            >
              {project.status}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center bg-[#312420] rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                  viewport === 'desktop' ? 'bg-[#B58B5C] text-white' : 'text-[#CBBDB8] hover:text-white'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                  viewport === 'mobile' ? 'bg-[#B58B5C] text-white' : 'text-[#CBBDB8] hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Mobile
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#CBBDB8] hover:text-white hover:bg-[#312420] transition-colors cursor-pointer"
              aria-label="Close preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Preview Canvas */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center bg-[#EDE8DE]/60">
          <article
            className={`w-full bg-[#FAF8F5] shadow-sm border border-[#E8E2D2] rounded-xl overflow-hidden h-fit transition-all ${
              viewport === 'mobile' ? 'max-w-[390px]' : 'max-w-[960px]'
            }`}
          >
            {/* Cover */}
            {safeCover && (
              <div className={`w-full bg-slate-900 overflow-hidden ${viewport === 'mobile' ? 'aspect-[4/5]' : 'aspect-[16/9]'}`}>
                <img
                  src={safeCover}
                  alt={project.title || 'Project cover'}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className={viewport === 'mobile' ? 'px-5 py-8 space-y-8' : 'px-8 sm:px-14 py-12 space-y-12'}>
              {/* Header & Meta */}
              <header className="max-w-2xl mx-auto text-center space-y-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#B58B5C]">
                  {project.category || 'Editorial'}
                </p>
                <h1
                  className={`${viewport === 'mobile' ? 'text-3xl' : 'text-4xl sm:text-5xl'} font-normal text-[#1F1714] tracking-tight leading-tight`}
                  style={{ fontFamily: 'Playfair Display, Georgia, serif' }}
                >
                  {project.title || 'Untitled Project'}
                </h1>

                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#6D635D]">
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
                  <p className="text-sm sm:text-base italic font-serif text-[#564B45] leading-relaxed pt-2">
                    {project.excerpt}
                  </p>
                )}

                {project.description && (
                  <div className="pt-4 border-t border-[#E8E2D2]">
                    <p className="text-sm text-[#4A403A] leading-relaxed whitespace-pre-line font-light text-left">
                      {project.description}
                    </p>
                  </div>
                )}
              </header>

              {/* Editorial Layout Blocks */}
              {sortedBlocks.length > 0 && (
                <section className="space-y-8 sm:space-y-10">
                  {sortedBlocks.map(renderBlock)}
                </section>
              )}

              {/* Remaining Unplaced Gallery Photos */}
              {remainingPhotos.length > 0 && (
                <section className="space-y-4">
                  {sortedBlocks.length > 0 && (
                    <p className="text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A6E68]">
                      Gallery
                    </p>
                  )}
                  <div className={`grid gap-3 sm:gap-4 ${viewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3'}`}>
                    {remainingPhotos.map((p) => (
                      <figure key={p.id} className="space-y-1.5">
                        <div className="w-full aspect-[4/5] overflow-hidden bg-[#EDE8DE] rounded-sm">
                          <img
                            src={getOptimizedImageUrl(rewriteUrlToR2(p.url), 800, undefined, 82)}
                            alt={p.alt || project.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        {p.caption && (
                          <figcaption className="text-xs italic text-[#7A6E68] font-serif text-center">
                            {p.caption}
                          </figcaption>
                        )}
                      </figure>
                    ))}
                  </div>
                </section>
              )}

              {/* Credits */}
              {project.credits.filter((c) => c.role || c.name).length > 0 && (
                <footer className="pt-8 border-t border-[#E8E2D2]">
                  <h2 className="text-center text-[11px] font-bold uppercase tracking-[0.2em] text-[#7A6E68] mb-5">
                    Credits
                  </h2>
                  <div className={`grid gap-x-8 gap-y-3 max-w-xl mx-auto ${viewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-2'}`}>
                    {project.credits
                      .filter((c) => c.role || c.name)
                      .map((c) => (
                        <div key={c.id} className="flex items-baseline justify-between gap-3 text-xs border-b border-[#EFEAE0] pb-2">
                          <span className="uppercase tracking-[0.12em] text-[#7A6E68]">{c.role}</span>
                          {c.url ? (
                            <a
                              href={c.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium text-[#1F1714] underline underline-offset-2"
                            >
                              {c.name}
                            </a>
                          ) : (
                            <span className="font-medium text-[#1F1714]">{c.name}</span>
                          )}
                        </div>
                      ))}
                  </div>
                </footer>
              )}
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};
