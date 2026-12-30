import React, { useState } from 'react';
import { X, Monitor, Smartphone, Eye } from 'lucide-react';
import type { ProjectRecord } from '../types/projects';
import { ProjectEditorialView } from './ProjectEditorialView';

interface ProjectPreviewModalProps {
  project: ProjectRecord | null;
  isOpen: boolean;
  onClose: () => void;
}

const getStatusLabel = (status: ProjectRecord['status']) => {
  if (status === 'published') return 'Published';
  if (status === 'archived') return 'Archived';
  return 'Draft';
};

export const ProjectPreviewModal: React.FC<ProjectPreviewModalProps> = ({
  project,
  isOpen,
  onClose,
}) => {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  if (!isOpen || !project) return null;

  return (
    <div className="fixed inset-0 z-[130] bg-[#18110E]/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5">
      <div className="w-full max-w-[1260px] h-[94vh] bg-[#F7F4EE] rounded-2xl border border-[#E8E2D2] shadow-2xl flex flex-col overflow-hidden">
        {/* Preview Chrome */}
        <div className="px-4 sm:px-6 py-3 bg-[#221815] text-[#FDFBF7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D8BE9B]">
              <Eye className="w-3.5 h-3.5" />
              Live Preview
            </span>
            <span className="text-white/25" aria-hidden="true">·</span>
            <span className="hidden sm:inline text-sm text-[#FDFBF7]/90 truncate">
              {project.title || 'Untitled Project'}
            </span>
            <span className="hidden sm:inline text-white/25" aria-hidden="true">·</span>
            <span className="text-[11px] uppercase tracking-[0.14em] text-[#CBBDB8]">
              {getStatusLabel(project.status)}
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
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center bg-[#EAE3D7]">
          <article
            className={`w-full bg-[#FAF8F5] shadow-md border border-[#E2DACB] overflow-hidden h-fit transition-all ${
              viewport === 'mobile' ? 'max-w-[390px] rounded-2xl' : 'max-w-[1160px] rounded-sm'
            }`}
          >
            <ProjectEditorialView project={project} viewport={viewport} isPreview />
          </article>
        </div>
      </div>
    </div>
  );
};
