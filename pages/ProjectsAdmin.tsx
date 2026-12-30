import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  Archive,
  RotateCcw,
  ArrowLeft,
  Save,
  Upload,
  Image as ImageIcon,
  LayoutGrid,
  Users,
  Globe,
  FileText,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Star,
  X,
  Check,
  Loader2,
  Send,
  EyeOff,
  FolderOpen,
  Link as LinkIcon,
  Copy,
  AlignLeft,
  Sparkles,
  AlertTriangle,
  ExternalLink,
  AlignCenter,
  AlignRight,
  Columns2,
  Maximize2,
  BookOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  fetchProjectsStore,
  saveProjectsStore,
  uploadProjectImage,
  deleteProjectStorageFiles,
  deleteProjectFolder,
  loadExistingGalleryPhotos,
  syncPublishedProjectsIfNeeded,
  type GalleryPhotoOption,
} from '../services/projectsService';
import {
  createEmptyProject,
  resolveDescriptionSection,
  PROJECT_CATEGORIES,
  PROJECT_BLOCK_META,
  DEFAULT_CREDIT_ROLES,
  type ProjectRecord,
  type ProjectPhoto,
  type ProjectCredit,
  type ProjectEditorialBlock,
  type ProjectLayoutBlockType,
  type ProjectStatus,
  type ProjectDescriptionSection,
  type ProjectTextAlign,
  type ProjectContentWidth,
  type ProjectParagraphSpacing,
  type ProjectBlockWidth,
} from '../types/projects';
import { EDITORIAL_LAYOUT_CONFIGS, type EditorialGridLayout } from '../utils/editorialGrid';
import {
  hasEditorialContent,
  normalizeEditorialHtml,
  stripHtmlToPlainText,
} from '../utils/editorialHtml';
import { generateSlug } from '../utils/slug';
import { getOptimizedImageUrl, rewriteUrlToR2, formatDate } from '../utils/formatters';
import { formatFileSize } from '../utils/imageCompressor';
import { ProjectPreviewModal } from '../components/ProjectPreviewModal';
import { ProjectRichTextEditor } from '../components/ProjectRichTextEditor';

interface ProjectsAdminProps {
  userId: string;
  userEmail?: string | null;
}

const STATUS_STYLES: Record<ProjectStatus, { badge: string; dot: string; label: string }> = {
  published: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    label: 'Published',
  },
  draft: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    label: 'Draft',
  },
  archived: {
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    label: 'Archived',
  },
};

const makeId = (prefix: string) =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `${prefix}_${crypto.randomUUID().slice(0, 8)}`
    : `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

export const ProjectsAdmin: React.FC<ProjectsAdminProps> = ({ userId }) => {
  const [storeRecordId, setStoreRecordId] = useState('');
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Refs keep latest state during async uploads & sequential auto-saves
  const storeRecordIdRef = useRef('');
  const projectsRef = useRef<ProjectRecord[]>([]);
  const editingProjectRef = useRef<ProjectRecord | null>(null);

  useEffect(() => {
    storeRecordIdRef.current = storeRecordId;
  }, [storeRecordId]);
  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  // List filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'year'>('updated');

  // Editor state
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);
  const [isNewProject, setIsNewProject] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'photos' | 'layouts' | 'seo'>('details');
  const [slugTouched, setSlugTouched] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  useEffect(() => {
    editingProjectRef.current = editingProject;
  }, [editingProject]);

  // Photo upload & import state
  const photoFileInputRef = useRef<HTMLInputElement>(null);
  const [isDraggingPhotos, setIsDraggingPhotos] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [draggedPhotoId, setDraggedPhotoId] = useState<string | null>(null);
  const [manualPhotoUrl, setManualPhotoUrl] = useState('');
  const [isGalleryPickerOpen, setIsGalleryPickerOpen] = useState(false);
  const [galleryPickerItems, setGalleryPickerItems] = useState<GalleryPhotoOption[]>([]);
  const [loadingGalleryPicker, setLoadingGalleryPicker] = useState(false);
  const [galleryPickerSearch, setGalleryPickerSearch] = useState('');
  const [selectedPickerUrls, setSelectedPickerUrls] = useState<Set<string>>(new Set());
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<Set<string>>(new Set());
  const [deletingPhotos, setDeletingPhotos] = useState(false);

  // Preview & confirm modals
  const [previewProject, setPreviewProject] = useState<ProjectRecord | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<ProjectRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Initial load from existing Supabase project
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await fetchProjectsStore(userId);
        if (!active) return;
        storeRecordIdRef.current = res.id;
        projectsRef.current = res.projects;
        setStoreRecordId(res.id);
        setProjects(res.projects);
        if (res.projects.some((p) => p.status === 'published')) {
          syncPublishedProjectsIfNeeded(userId);
        }
      } catch (err: any) {
        console.error('Failed to load projects:', err);
        if (active) toast.error(err?.message || 'Could not load projects.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [userId]);

  const counts = useMemo(() => {
    return {
      all: projects.length,
      published: projects.filter((p) => p.status === 'published').length,
      draft: projects.filter((p) => p.status === 'draft').length,
      archived: projects.filter((p) => p.status === 'archived').length,
    };
  }, [projects]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(PROJECT_CATEGORIES);
    projects.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects
      .filter((p) => (statusFilter === 'all' ? true : p.status === statusFilter))
      .filter((p) => (categoryFilter === 'all' ? true : p.category === categoryFilter))
      .filter((p) => {
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          (p.location || '').toLowerCase().includes(q) ||
          (p.client || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        if (sortBy === 'year') return (b.year || '').localeCompare(a.year || '');
        return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
      });
  }, [projects, searchQuery, statusFilter, categoryFilter, sortBy]);

  const persistList = async (nextList: ProjectRecord[], successMsg?: string) => {
    setSaving(true);
    try {
      const saved = await saveProjectsStore(userId, storeRecordIdRef.current, nextList);
      storeRecordIdRef.current = saved.id;
      projectsRef.current = saved.projects;
      setStoreRecordId(saved.id);
      setProjects(saved.projects);
      if (successMsg) toast.success(successMsg);
      return true;
    } catch (err: any) {
      console.error('Failed to save projects:', err);
      toast.error(err?.message || 'Failed to save projects.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const persistProjectChanges = async (
    nextProject: ProjectRecord,
    successMsg?: string
  ): Promise<boolean> => {
    if (!nextProject.title.trim()) {
      setHasUnsavedChanges(true);
      return false;
    }
    const normalized = buildNormalizedProject(nextProject);
    const currentList = projectsRef.current;
    const exists = currentList.some((p) => p.id === normalized.id);
    const nextList = exists
      ? currentList.map((p) => (p.id === normalized.id ? normalized : p))
      : [normalized, ...currentList];

    const ok = await persistList(nextList, successMsg);
    if (ok) {
      editingProjectRef.current = normalized;
      setEditingProject(normalized);
      setIsNewProject(false);
      setHasUnsavedChanges(false);
    } else {
      setHasUnsavedChanges(true);
    }
    return ok;
  };

  const openCreateProject = () => {
    const fresh = createEmptyProject();
    setEditingProject(fresh);
    setIsNewProject(true);
    setSlugTouched(false);
    setActiveTab('details');
    setHasUnsavedChanges(false);
  };

  const openEditProject = (proj: ProjectRecord, tab: 'details' | 'photos' | 'layouts' | 'seo' = 'details') => {
    const cloned = structuredClone(proj);
    cloned.descriptionSection = resolveDescriptionSection(cloned);
    if (cloned.descriptionSection.content) {
      cloned.descriptionSection.content = normalizeEditorialHtml(cloned.descriptionSection.content);
    }
    setEditingProject(cloned);
    setIsNewProject(false);
    setSlugTouched(Boolean(proj.slug));
    setActiveTab(tab);
    setHasUnsavedChanges(false);
  };

  const updateEditing = (patch: Partial<ProjectRecord>) => {
    setEditingProject((prev) => (prev ? { ...prev, ...patch } : prev));
    setHasUnsavedChanges(true);
  };

  const updateDescriptionSection = (patch: Partial<ProjectDescriptionSection>) => {
    setEditingProject((prev) => {
      if (!prev) return prev;
      const current = resolveDescriptionSection(prev);
      const next = { ...current, ...patch };
      return {
        ...prev,
        descriptionSection: next,
        description: stripHtmlToPlainText(next.content),
      };
    });
    setHasUnsavedChanges(true);
  };

  const handleTitleChange = (val: string) => {
    setEditingProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        title: val,
        slug: slugTouched ? prev.slug : generateSlug(val),
      };
    });
    setHasUnsavedChanges(true);
  };

  const buildNormalizedProject = (proj: ProjectRecord, statusOverride?: ProjectStatus): ProjectRecord => {
    const now = new Date().toISOString();
    const nextStatus = statusOverride || proj.status;
    const baseSlug = generateSlug(proj.slug || proj.title) || `project-${proj.id.slice(0, 6)}`;

    // Ensure unique slug across projects
    let uniqueSlug = baseSlug;
    let suffix = 2;
    while (projectsRef.current.some((p) => p.id !== proj.id && p.slug === uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${suffix++}`;
    }

    const orderedPhotos = [...proj.photos]
      .sort((a, b) => a.order - b.order)
      .map((p, idx) => ({ ...p, order: idx }));

    const coverUrl =
      proj.coverImage ||
      orderedPhotos.find((p) => p.isCover)?.url ||
      orderedPhotos[0]?.url ||
      '';

    const orderedBlocks = [...proj.editorialBlocks]
      .sort((a, b) => a.order - b.order)
      .map((b, idx) => ({ ...b, order: idx }));

    const resolvedDesc = resolveDescriptionSection(proj);
    const cleanedDescContent = hasEditorialContent(resolvedDesc.content) ? resolvedDesc.content : '';

    return {
      ...proj,
      title: proj.title.trim() || 'Untitled Project',
      slug: uniqueSlug,
      descriptionSection: {
        ...resolvedDesc,
        content: cleanedDescContent,
      },
      description: stripHtmlToPlainText(cleanedDescContent),
      coverImage: coverUrl,
      photos: orderedPhotos.map((p) => ({
        ...p,
        isCover: Boolean(coverUrl) && p.url === coverUrl,
      })),
      editorialBlocks: orderedBlocks,
      status: nextStatus,
      updatedAt: now,
      publishedAt:
        nextStatus === 'published'
          ? proj.publishedAt || now
          : nextStatus === 'draft'
            ? proj.publishedAt || null
            : proj.publishedAt || null,
    };
  };

  const handleSaveEditor = async (statusOverride?: ProjectStatus) => {
    if (!editingProject) return;
    if (!editingProject.title.trim()) {
      toast.error('Please enter a project title before saving.');
      setActiveTab('details');
      return;
    }

    const normalized = buildNormalizedProject(editingProject, statusOverride);
    const exists = projects.some((p) => p.id === normalized.id);
    const nextList = exists
      ? projects.map((p) => (p.id === normalized.id ? normalized : p))
      : [normalized, ...projects];

    const label =
      statusOverride === 'published'
        ? 'Project published'
        : statusOverride === 'draft'
          ? 'Draft saved'
          : statusOverride === 'archived'
            ? 'Project archived'
            : 'Project saved';

    const ok = await persistList(nextList, label);
    if (ok) {
      setEditingProject(normalized);
      setIsNewProject(false);
      setHasUnsavedChanges(false);
    }
  };

  const handleQuickStatusChange = async (proj: ProjectRecord, nextStatus: ProjectStatus) => {
    const updated = buildNormalizedProject(proj, nextStatus);
    const nextList = projects.map((p) => (p.id === proj.id ? updated : p));
    const message =
      nextStatus === 'published'
        ? `"${proj.title}" published.`
        : nextStatus === 'draft'
          ? `"${proj.title}" moved to drafts.`
          : `"${proj.title}" archived.`;
    await persistList(nextList, message);
  };

  const handleConfirmDelete = async () => {
    if (!projectToDelete) return;
    setDeleting(true);
    try {
      const target = projectToDelete;
      const storagePaths = target.photos.map((p) => p.filePath);
      const storageUrls = target.photos.map((p) => p.url);

      const nextList = projects.filter((p) => p.id !== target.id);
      const ok = await persistList(nextList, `"${target.title}" deleted.`);
      if (ok) {
        // Purge the entire project folder in Cloudflare R2 (handles orphans & replaced uploads)
        const [folderRes, filesRes] = await Promise.all([
          deleteProjectFolder(target.id),
          deleteProjectStorageFiles(storagePaths, storageUrls),
        ]);
        if (!folderRes.ok && !filesRes.ok) {
          toast.warning('Project deleted, but some files could not be removed from Cloudflare storage.');
        }
        if (editingProject?.id === target.id) {
          setEditingProject(null);
          setSelectedPhotoIds(new Set());
          setHasUnsavedChanges(false);
        }
        setProjectToDelete(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  // --- Photo Upload & Management (reuses existing R2 endpoint + compressor) ---
  const isImageFile = (file: File) =>
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(file.name);

  const handleUploadPhotoFiles = async (fileList: FileList | File[]) => {
    const activeProject = editingProjectRef.current;
    if (!activeProject) return;
    const files = Array.from(fileList).filter(isImageFile);
    if (files.length === 0) {
      toast.error('Please select valid image files (JPEG, PNG, WebP).');
      return;
    }

    setUploadingCount(files.length);
    const uploadedPhotos: ProjectPhoto[] = [];
    const errorMessages: string[] = [];
    let totalOriginal = 0;
    let totalCompressed = 0;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadProgressText(
          `Compressing & uploading ${i + 1} of ${files.length}: ${file.name} (${formatFileSize(file.size)})`
        );
        try {
          const result = await uploadProjectImage(activeProject.id, file);
          totalOriginal += result.originalSize;
          totalCompressed += result.compressedSize;
          uploadedPhotos.push({
            id: makeId('img'),
            url: result.url,
            filePath: result.filePath,
            alt: file.name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim(),
            caption: '',
            order: 0,
            source: 'upload',
          });
        } catch (err: any) {
          console.error('Upload error for', file.name, err);
          errorMessages.push(err?.message || `Failed to upload ${file.name}`);
        }
      }

      if (uploadedPhotos.length > 0) {
        const latest = editingProjectRef.current || activeProject;
        const startOrder = latest.photos.length;
        const merged = [
          ...latest.photos,
          ...uploadedPhotos.map((p, idx) => ({ ...p, order: startOrder + idx })),
        ];
        const cover = latest.coverImage || merged[0]?.url || '';
        const nextProject: ProjectRecord = {
          ...latest,
          coverImage: cover,
          photos: merged.map((p) => ({ ...p, isCover: Boolean(cover) && p.url === cover })),
        };
        editingProjectRef.current = nextProject;
        setEditingProject(nextProject);

        const savedPct =
          totalOriginal > totalCompressed && totalOriginal > 0
            ? Math.round(((totalOriginal - totalCompressed) / totalOriginal) * 100)
            : 0;
        const sizeNote =
          savedPct > 0
            ? ` · Compressed ${formatFileSize(totalOriginal)} → ${formatFileSize(totalCompressed)} (saved ${savedPct}%)`
            : ` · ${formatFileSize(totalCompressed)}`;

        const savedOk = await persistProjectChanges(nextProject);
        if (savedOk) {
          toast.success(
            `Uploaded & saved ${uploadedPhotos.length} photo${uploadedPhotos.length === 1 ? '' : 's'}${sizeNote}.`
          );
        } else if (!nextProject.title.trim()) {
          toast.info(
            `Uploaded ${uploadedPhotos.length} photo${uploadedPhotos.length === 1 ? '' : 's'}${sizeNote}. Enter a project title and click Save.`
          );
        }
      }
      if (errorMessages.length > 0) {
        const count = errorMessages.length;
        toast.error(
          count === 1
            ? errorMessages[0]
            : `${count} files failed to upload. First error: ${errorMessages[0]}`
        );
      }
    } finally {
      setUploadingCount(0);
      setUploadProgressText('');
      if (photoFileInputRef.current) photoFileInputRef.current.value = '';
    }
  };

  const handleAddPhotoByUrl = async () => {
    const activeProject = editingProjectRef.current;
    if (!activeProject) return;
    const trimmed = manualPhotoUrl.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      toast.error('Please enter a valid http:// or https:// image URL.');
      return;
    }
    const newPhoto: ProjectPhoto = {
      id: makeId('img'),
      url: rewriteUrlToR2(trimmed),
      alt: activeProject.title || 'Project photograph',
      caption: '',
      order: activeProject.photos.length,
      source: 'url',
    };
    const cover = activeProject.coverImage || newPhoto.url;
    const nextProject: ProjectRecord = {
      ...activeProject,
      coverImage: cover,
      photos: [...activeProject.photos, newPhoto].map((p) => ({
        ...p,
        isCover: Boolean(cover) && p.url === cover,
      })),
    };
    editingProjectRef.current = nextProject;
    setEditingProject(nextProject);
    setManualPhotoUrl('');

    const savedOk = await persistProjectChanges(nextProject, 'Image added & saved.');
    if (!savedOk && !nextProject.title.trim()) {
      toast.success('Image added from URL. Enter a project title and click Save.');
    }
  };

  const openGalleryPicker = async () => {
    setIsGalleryPickerOpen(true);
    setSelectedPickerUrls(new Set());
    if (galleryPickerItems.length > 0) return;
    setLoadingGalleryPicker(true);
    try {
      const items = await loadExistingGalleryPhotos(userId);
      setGalleryPickerItems(items);
    } catch (err) {
      console.error('Failed to load gallery photos:', err);
      toast.error('Could not load existing gallery images.');
    } finally {
      setLoadingGalleryPicker(false);
    }
  };

  const handleConfirmGalleryImport = async () => {
    const activeProject = editingProjectRef.current;
    if (!activeProject || selectedPickerUrls.size === 0) return;
    const chosen = galleryPickerItems.filter((item) => selectedPickerUrls.has(item.url));
    const existingUrls = new Set(activeProject.photos.map((p) => p.url));
    const newOnes = chosen
      .filter((c) => !existingUrls.has(c.url))
      .map((c, idx) => ({
        id: makeId('img'),
        url: c.url,
        alt: `${c.galleryName} photograph`,
        caption: '',
        order: activeProject.photos.length + idx,
        source: 'gallery' as const,
      }));
    setIsGalleryPickerOpen(false);
    if (newOnes.length === 0) {
      toast.info('Selected photos are already in this project.');
      return;
    }
    const merged = [...activeProject.photos, ...newOnes];
    const cover = activeProject.coverImage || merged[0]?.url || '';
    const nextProject: ProjectRecord = {
      ...activeProject,
      coverImage: cover,
      photos: merged.map((p) => ({ ...p, isCover: Boolean(cover) && p.url === cover })),
    };
    editingProjectRef.current = nextProject;
    setEditingProject(nextProject);

    const savedOk = await persistProjectChanges(
      nextProject,
      `Added & saved ${newOnes.length} photo${newOnes.length === 1 ? '' : 's'} from your galleries.`
    );
    if (!savedOk && !nextProject.title.trim()) {
      toast.success(`Added ${newOnes.length} photo${newOnes.length === 1 ? '' : 's'}. Enter a title and click Save.`);
    }
  };

  const handleSetCoverPhoto = async (url: string) => {
    const activeProject = editingProjectRef.current;
    if (!activeProject) return;
    const nextProject: ProjectRecord = {
      ...activeProject,
      coverImage: url,
      photos: activeProject.photos.map((p) => ({ ...p, isCover: p.url === url })),
    };
    editingProjectRef.current = nextProject;
    setEditingProject(nextProject);

    const savedOk = await persistProjectChanges(nextProject, 'Cover image saved.');
    if (!savedOk && !nextProject.title.trim()) {
      toast.success('Cover image selected. Enter a title and click Save.');
    }
  };

  const handleUpdatePhotoField = (photoId: string, patch: Partial<ProjectPhoto>) => {
    setEditingProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        photos: prev.photos.map((p) => (p.id === photoId ? { ...p, ...patch } : p)),
      };
    });
    setHasUnsavedChanges(true);
  };

  const removePhotosAndPurgeR2 = async (targets: ProjectPhoto[]) => {
    const activeProject = editingProjectRef.current;
    if (!activeProject || targets.length === 0) return;
    setDeletingPhotos(true);
    try {
      const targetIds = new Set(targets.map((t) => t.id));
      const targetUrls = new Set(targets.map((t) => t.url));

      const remaining = activeProject.photos
        .filter((p) => !targetIds.has(p.id))
        .sort((a, b) => a.order - b.order)
        .map((p, idx) => ({ ...p, order: idx }));

      const nextCover =
        activeProject.coverImage && targetUrls.has(activeProject.coverImage)
          ? remaining[0]?.url || ''
          : activeProject.coverImage;

      const nextBlocks = activeProject.editorialBlocks.map((b) => ({
        ...b,
        photoIds: b.photoIds.filter((id) => !targetIds.has(id)),
      }));

      const nextProject: ProjectRecord = {
        ...activeProject,
        coverImage: nextCover,
        photos: remaining.map((p) => ({ ...p, isCover: Boolean(nextCover) && p.url === nextCover })),
        editorialBlocks: nextBlocks,
      };

      editingProjectRef.current = nextProject;
      setEditingProject(nextProject);
      setSelectedPhotoIds((prev) => {
        const next = new Set(prev);
        targetIds.forEach((id) => next.delete(id));
        return next;
      });

      // Remove uploaded project objects from Cloudflare R2 (never touches imported gallery images)
      const r2Result = await deleteProjectStorageFiles(
        targets.map((p) => p.filePath),
        targets.map((p) => p.url)
      );

      // Persist immediately when project already exists so deleted image URLs never stay live
      const existsInStore = projectsRef.current.some((p) => p.id === nextProject.id);
      if (existsInStore && nextProject.title.trim()) {
        await persistProjectChanges(nextProject);
      } else {
        setHasUnsavedChanges(true);
      }

      const countLabel = targets.length === 1 ? 'Photo' : `${targets.length} photos`;
      if (!r2Result.ok) {
        toast.warning(`${countLabel} removed, but Cloudflare cleanup could not finish.`);
      } else if (r2Result.deletedCount > 0) {
        toast.success(`${countLabel} removed from project and Cloudflare storage.`);
      } else {
        toast.success(`${countLabel} removed from project.`);
      }
    } finally {
      setDeletingPhotos(false);
    }
  };

  const handleDeletePhoto = async (photo: ProjectPhoto) => {
    await removePhotosAndPurgeR2([photo]);
  };

  const handleDeleteSelectedPhotos = async () => {
    if (!editingProject || selectedPhotoIds.size === 0) return;
    const targets = editingProject.photos.filter((p) => selectedPhotoIds.has(p.id));
    await removePhotosAndPurgeR2(targets);
  };

  const togglePhotoSelection = (photoId: string) => {
    setSelectedPhotoIds((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) next.delete(photoId);
      else next.add(photoId);
      return next;
    });
  };

  const movePhoto = (photoId: string, direction: -1 | 1) => {
    setEditingProject((prev) => {
      if (!prev) return prev;
      const sorted = [...prev.photos].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((p) => p.id === photoId);
      const targetIdx = idx + direction;
      if (idx === -1 || targetIdx < 0 || targetIdx >= sorted.length) return prev;
      const [moved] = sorted.splice(idx, 1);
      sorted.splice(targetIdx, 0, moved);
      return { ...prev, photos: sorted.map((p, i) => ({ ...p, order: i })) };
    });
    setHasUnsavedChanges(true);
  };

  const handleDropPhotoReorder = (targetPhotoId: string) => {
    if (!draggedPhotoId || draggedPhotoId === targetPhotoId) {
      setDraggedPhotoId(null);
      return;
    }
    setEditingProject((prev) => {
      if (!prev) return prev;
      const sorted = [...prev.photos].sort((a, b) => a.order - b.order);
      const fromIdx = sorted.findIndex((p) => p.id === draggedPhotoId);
      const toIdx = sorted.findIndex((p) => p.id === targetPhotoId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const [moved] = sorted.splice(fromIdx, 1);
      sorted.splice(toIdx, 0, moved);
      return { ...prev, photos: sorted.map((p, i) => ({ ...p, order: i })) };
    });
    setDraggedPhotoId(null);
    setHasUnsavedChanges(true);
  };

  // --- Credits Management ---
  const addCredit = () => {
    const newCredit: ProjectCredit = { id: makeId('cred'), role: '', name: '', url: '' };
    setEditingProject((prev) => (prev ? { ...prev, credits: [...prev.credits, newCredit] } : prev));
    setHasUnsavedChanges(true);
  };

  const updateCredit = (creditId: string, patch: Partial<ProjectCredit>) => {
    setEditingProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        credits: prev.credits.map((c) => (c.id === creditId ? { ...c, ...patch } : c)),
      };
    });
    setHasUnsavedChanges(true);
  };

  const removeCredit = (creditId: string) => {
    setEditingProject((prev) =>
      prev ? { ...prev, credits: prev.credits.filter((c) => c.id !== creditId) } : prev
    );
    setHasUnsavedChanges(true);
  };

  // --- Editorial Layout Blocks ---
  const addEditorialBlock = (type: ProjectLayoutBlockType) => {
    setEditingProject((prev) => {
      if (!prev) return prev;
      const hasBody = type === 'text' || type === 'image-text';
      const nextBlock: ProjectEditorialBlock = {
        id: makeId('blk'),
        type,
        photoIds: [],
        caption: '',
        sectionTitle:
          type === 'credits'
            ? 'Credits'
            : type === 'gallery'
            ? 'Selected Plates'
            : '',
        heading: hasBody || type === 'description' ? '' : undefined,
        body: hasBody ? '' : undefined,
        enabled: true,
        alignment: type === 'text' ? 'center' : 'left',
        width: type === 'full-width' ? 'full' : type === 'text' || type === 'description' ? 'narrow' : 'wide',
        mediaSide: type === 'image-text' && prev.editorialBlocks.filter((b) => b.type === 'image-text').length % 2 === 1 ? 'right' : 'left',
        preserveAspect: type === 'full-width' || type === 'asymmetric' || type === 'image-text',
        paragraphSpacing: 'relaxed',
        order: prev.editorialBlocks.length,
      };
      return { ...prev, editorialBlocks: [...prev.editorialBlocks, nextBlock] };
    });
    setHasUnsavedChanges(true);
  };

  const applyEditorialTemplate = (template: 'photo-only' | 'magazine' | 'monograph') => {
    if (!editingProject) return;
    const sorted = [...editingProject.photos].sort((a, b) => a.order - b.order);
    const take = (start: number, count: number) => sorted.slice(start, start + count).map((p) => p.id);

    if (template === 'photo-only') {
      const blocks: ProjectEditorialBlock[] = [];
      let cursor = 0;
      const seq: ProjectLayoutBlockType[] = ['full-width', '2-col', 'asymmetric', '3-col'];
      let i = 0;
      while (cursor < sorted.length) {
        const type = seq[i % seq.length];
        const count = PROJECT_BLOCK_META[type].maxPhotos;
        blocks.push({
          id: makeId('blk'),
          type,
          photoIds: take(cursor, count),
          caption: '',
          enabled: true,
          width: type === 'full-width' ? 'full' : 'wide',
          preserveAspect: type === 'full-width' || type === 'asymmetric',
          order: blocks.length,
        });
        cursor += Math.min(count, sorted.length - cursor);
        i++;
      }
      if (editingProject.credits.some((c) => c.name.trim())) {
        blocks.push({
          id: makeId('blk'),
          type: 'credits',
          photoIds: [],
          sectionTitle: 'Credits',
          enabled: true,
          order: blocks.length,
        });
      }
      updateDescriptionSection({ enabled: false });
      updateEditing({ editorialBlocks: blocks });
      toast.success('Applied Photography-Only layout (description hidden).');
      return;
    }

    if (template === 'magazine') {
      const blocks: ProjectEditorialBlock[] = [];
      if (sorted[0]) {
        blocks.push({
          id: makeId('blk'),
          type: 'full-width',
          photoIds: take(0, 1),
          enabled: true,
          width: 'full',
          preserveAspect: true,
          order: blocks.length,
        });
      }
      blocks.push({
        id: makeId('blk'),
        type: 'description',
        photoIds: [],
        enabled: true,
        alignment: 'left',
        width: 'narrow',
        order: blocks.length,
      });
      if (sorted.length > 1) {
        blocks.push({
          id: makeId('blk'),
          type: '2-col',
          photoIds: take(1, 2),
          enabled: true,
          width: 'wide',
          preserveAspect: false,
          order: blocks.length,
        });
      }
      if (sorted.length > 3) {
        blocks.push({
          id: makeId('blk'),
          type: 'image-text',
          photoIds: take(3, 1),
          sectionTitle: 'Behind the Scenes',
          heading: 'On Location',
          body: '',
          enabled: true,
          mediaSide: 'left',
          alignment: 'left',
          preserveAspect: true,
          order: blocks.length,
        });
      }
      if (sorted.length > 4) {
        blocks.push({
          id: makeId('blk'),
          type: 'asymmetric',
          photoIds: take(4, 2),
          enabled: true,
          width: 'wide',
          preserveAspect: true,
          order: blocks.length,
        });
      }
      blocks.push({
        id: makeId('blk'),
        type: 'gallery',
        photoIds: [],
        sectionTitle: 'Selected Plates',
        enabled: true,
        order: blocks.length,
      });
      blocks.push({
        id: makeId('blk'),
        type: 'credits',
        photoIds: [],
        sectionTitle: 'Credits',
        enabled: true,
        order: blocks.length,
      });
      updateDescriptionSection({ enabled: true });
      updateEditing({ editorialBlocks: blocks });
      toast.success('Applied Magazine Story layout. Edit or toggle any section freely.');
      return;
    }

    // Monograph template
    const blocks: ProjectEditorialBlock[] = [
      {
        id: makeId('blk'),
        type: 'description',
        photoIds: [],
        sectionTitle: 'Introduction',
        enabled: true,
        alignment: 'center',
        width: 'narrow',
        order: 0,
      },
    ];
    let cursor = 0;
    const seq: ProjectLayoutBlockType[] = ['asymmetric', 'full-width', 'mosaic', '2-col'];
    let i = 0;
    while (cursor < sorted.length && i < 6) {
      const type = seq[i % seq.length];
      const count = PROJECT_BLOCK_META[type].maxPhotos;
      blocks.push({
        id: makeId('blk'),
        type,
        photoIds: take(cursor, count),
        enabled: true,
        width: type === 'full-width' ? 'full' : 'wide',
        mediaSide: i % 2 === 1 ? 'right' : 'left',
        preserveAspect: type === 'full-width' || type === 'asymmetric',
        order: blocks.length,
      });
      cursor += Math.min(count, sorted.length - cursor);
      i++;
    }
    blocks.push({
      id: makeId('blk'),
      type: 'credits',
      photoIds: [],
      sectionTitle: 'Credits',
      enabled: true,
      order: blocks.length,
    });
    updateDescriptionSection({ enabled: true });
    updateEditing({ editorialBlocks: blocks });
    toast.success('Applied Editorial Monograph layout.');
  };

  const updateEditorialBlock = (blockId: string, patch: Partial<ProjectEditorialBlock>) => {
    setEditingProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        editorialBlocks: prev.editorialBlocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
      };
    });
    setHasUnsavedChanges(true);
  };

  const togglePhotoInBlock = (blockId: string, photoId: string, maxCount: number) => {
    setEditingProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        editorialBlocks: prev.editorialBlocks.map((b) => {
          if (b.id !== blockId) return b;
          const exists = b.photoIds.includes(photoId);
          if (exists) {
            return { ...b, photoIds: b.photoIds.filter((id) => id !== photoId) };
          }
          if (b.photoIds.length >= maxCount) {
            toast.info(`This layout fits up to ${maxCount} photo${maxCount === 1 ? '' : 's'}. Remove one first.`);
            return b;
          }
          return { ...b, photoIds: [...b.photoIds, photoId] };
        }),
      };
    });
    setHasUnsavedChanges(true);
  };

  const moveEditorialBlock = (blockId: string, direction: -1 | 1) => {
    setEditingProject((prev) => {
      if (!prev) return prev;
      const sorted = [...prev.editorialBlocks].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((b) => b.id === blockId);
      const targetIdx = idx + direction;
      if (idx === -1 || targetIdx < 0 || targetIdx >= sorted.length) return prev;
      const [moved] = sorted.splice(idx, 1);
      sorted.splice(targetIdx, 0, moved);
      return { ...prev, editorialBlocks: sorted.map((b, i) => ({ ...b, order: i })) };
    });
    setHasUnsavedChanges(true);
  };

  const duplicateEditorialBlock = (block: ProjectEditorialBlock) => {
    setEditingProject((prev) => {
      if (!prev) return prev;
      const sorted = [...prev.editorialBlocks].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((b) => b.id === block.id);
      const copy: ProjectEditorialBlock = {
        ...block,
        id: makeId('blk'),
        photoIds: [...block.photoIds],
      };
      sorted.splice(idx + 1, 0, copy);
      return { ...prev, editorialBlocks: sorted.map((b, i) => ({ ...b, order: i })) };
    });
    setHasUnsavedChanges(true);
  };

  const removeEditorialBlock = (blockId: string) => {
    setEditingProject((prev) => {
      if (!prev) return prev;
      const next = prev.editorialBlocks
        .filter((b) => b.id !== blockId)
        .sort((a, b) => a.order - b.order)
        .map((b, i) => ({ ...b, order: i }));
      return { ...prev, editorialBlocks: next };
    });
    setHasUnsavedChanges(true);
  };

  const autoPopulateEditorialLayouts = () => {
    if (!editingProject || editingProject.photos.length === 0) {
      toast.error('Upload or add photos first before auto-generating a layout.');
      return;
    }
    const sorted = [...editingProject.photos].sort((a, b) => a.order - b.order);
    const blocks: ProjectEditorialBlock[] = [];
    const sequence: EditorialGridLayout[] = ['full-width', '2-col', 'mosaic', '3-col'];
    let cursor = 0;
    let seqIdx = 0;
    while (cursor < sorted.length) {
      const type = sequence[seqIdx % sequence.length];
      const count = EDITORIAL_LAYOUT_CONFIGS[type].recommendedCount;
      const slice = sorted.slice(cursor, cursor + count);
      blocks.push({
        id: makeId('blk'),
        type,
        photoIds: slice.map((p) => p.id),
        caption: '',
        order: blocks.length,
      });
      cursor += slice.length;
      seqIdx++;
    }
    updateEditing({ editorialBlocks: blocks });
    toast.success(`Generated ${blocks.length} editorial layout section${blocks.length === 1 ? '' : 's'}.`);
  };

  const filteredPickerPhotos = useMemo(() => {
    const q = galleryPickerSearch.trim().toLowerCase();
    if (!q) return galleryPickerItems;
    return galleryPickerItems.filter(
      (item) =>
        item.galleryName.toLowerCase().includes(q) ||
        item.galleryCategory.toLowerCase().includes(q)
    );
  }, [galleryPickerItems, galleryPickerSearch]);

  // =====================================================================
  // RENDER: EDITOR VIEW
  // =====================================================================
  if (editingProject) {
    const sortedPhotos = [...editingProject.photos].sort((a, b) => a.order - b.order);
    const sortedBlocks = [...editingProject.editorialBlocks].sort((a, b) => a.order - b.order);
    const statusInfo = STATUS_STYLES[editingProject.status];

    return (
      <div className="max-w-[1280px] mx-auto p-5 sm:p-8 space-y-6">
        {/* Sticky Editor Header */}
        <div className="bg-white rounded-2xl border border-[#E8E2D2] shadow-xs px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setEditingProject(null);
                setHasUnsavedChanges(false);
              }}
              className="p-2 rounded-xl border border-[#E8E2D2] text-[#6D635D] hover:text-[#1F1714] hover:bg-[#FAF7F2] transition-colors cursor-pointer shrink-0"
              title="Back to Projects"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  className="text-xl sm:text-2xl text-[#1F1714] truncate"
                  style={{ fontFamily: 'Playfair Display, Georgia, serif' }}
                >
                  {editingProject.title || (isNewProject ? 'New Project' : 'Untitled Project')}
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusInfo.badge}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dot}`} />
                  {statusInfo.label}
                </span>
                {hasUnsavedChanges && (
                  <span className="text-[11px] font-medium text-amber-700">Unsaved changes</span>
                )}
              </div>
              <p className="text-xs text-[#7A6E68] mt-0.5 truncate">
                {editingProject.slug ? `/projects/${editingProject.slug}` : 'Auto-generates slug from title'}
                {editingProject.photos.length > 0 ? ` · ${editingProject.photos.length} photos` : ''}
                {editingProject.editorialBlocks.length > 0
                  ? ` · ${editingProject.editorialBlocks.length} layout blocks`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewProject(editingProject)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-xs font-semibold text-[#1F1714] hover:bg-[#F0EBE0] transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>

            {editingProject.status === 'published' && editingProject.slug && (
              <a
                href={`/projects/${editingProject.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View Live
              </a>
            )}

            {editingProject.status === 'published' ? (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveEditor('published')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B58B5C] text-white text-xs font-semibold hover:bg-[#A07A4F] transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save Changes
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveEditor('draft')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  Unpublish
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveEditor('draft')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E8E2D2] bg-white text-xs font-semibold text-[#1F1714] hover:bg-[#FAF7F2] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveEditor('published')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B58B5C] text-white text-xs font-semibold hover:bg-[#A07A4F] transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  Publish
                </button>
              </>
            )}

            {!isNewProject && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    handleSaveEditor(editingProject.status === 'archived' ? 'draft' : 'archived')
                  }
                  className="p-2 rounded-xl border border-[#E8E2D2] text-[#6D635D] hover:text-[#1F1714] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
                  title={editingProject.status === 'archived' ? 'Restore to Draft' : 'Archive Project'}
                >
                  {editingProject.status === 'archived' ? (
                    <RotateCcw className="w-4 h-4" />
                  ) : (
                    <Archive className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setProjectToDelete(editingProject)}
                  className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  title="Delete Project"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-xl border border-[#E8E2D2] w-fit">
          {[
            { id: 'details', label: 'Details & Credits', icon: FileText },
            { id: 'photos', label: `Photos (${editingProject.photos.length})`, icon: ImageIcon },
            { id: 'layouts', label: `Editorial Layouts (${editingProject.editorialBlocks.length})`, icon: LayoutGrid },
            { id: 'seo', label: 'SEO', icon: Globe },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#221815] text-[#FDFBF7] shadow-xs'
                    : 'text-[#6D635D] hover:text-[#1F1714] hover:bg-[#FAF7F2]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: DETAILS & CREDITS */}
        {activeTab === 'details' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-6">
              <div className="bg-white rounded-2xl border border-[#E8E2D2] p-6 space-y-5">
                <h2 className="text-base font-bold text-[#1F1714]">Project Details</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1.5">
                      Project Title *
                    </label>
                    <input
                      type="text"
                      value={editingProject.title}
                      onChange={(e) => handleTitleChange(e.target.value)}
                      placeholder="e.g. A Coastal Wedding in Lamu"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1.5">
                      URL Slug
                    </label>
                    <input
                      type="text"
                      value={editingProject.slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        updateEditing({ slug: generateSlug(e.target.value) });
                      }}
                      placeholder="coastal-wedding-lamu"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm font-mono text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1.5">
                      Category
                    </label>
                    <select
                      value={editingProject.category}
                      onChange={(e) => updateEditing({ category: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                    >
                      {availableCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1.5">
                      Client / Brand
                    </label>
                    <input
                      type="text"
                      value={editingProject.client || ''}
                      onChange={(e) => updateEditing({ client: e.target.value })}
                      placeholder="e.g. Kilele House"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1.5">
                        Location
                      </label>
                      <input
                        type="text"
                        value={editingProject.location || ''}
                        onChange={(e) => updateEditing({ location: e.target.value })}
                        placeholder="Watamu, Kenya"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1.5">
                        Year
                      </label>
                      <input
                        type="text"
                        value={editingProject.year || ''}
                        onChange={(e) => updateEditing({ year: e.target.value })}
                        placeholder="2026"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1.5">
                    Short Editorial Excerpt
                  </label>
                  <textarea
                    rows={2}
                    value={editingProject.excerpt}
                    onChange={(e) => updateEditing({ excerpt: e.target.value })}
                    placeholder="One or two evocative sentences summarizing the project..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                  />
                </div>

                {/* Optional Editorial Storytelling / Rich Text Description */}
                {(() => {
                  const descSection = resolveDescriptionSection(editingProject);
                  const descIsEmpty = !hasEditorialContent(descSection.content);

                  return (
                    <div className="pt-5 border-t border-[#EFEAE0] space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-[#1F1714]">
                              Project Description <span className="font-normal text-[#7A6E68]">(Optional)</span>
                            </h3>
                            <span
                              className={`text-[10.5px] font-semibold uppercase tracking-wider ${
                                !descSection.enabled
                                  ? 'text-[#8C8078]'
                                  : descIsEmpty
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {!descSection.enabled
                                ? '· Hidden'
                                : descIsEmpty
                                ? '· Empty (auto-hidden live)'
                                : '· Shown'}
                            </span>
                          </div>
                          <p className="text-xs text-[#7A6E68] mt-0.5">
                            Leave blank for a photography-only presentation — empty sections are hidden automatically with zero extra spacing.
                          </p>
                        </div>

                        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E8E2D2] bg-[#FAF7F2] text-xs font-semibold text-[#1F1714] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={descSection.enabled}
                            onChange={(e) => updateDescriptionSection({ enabled: e.target.checked })}
                            className="accent-[#B58B5C] w-3.5 h-3.5"
                          />
                          {descSection.enabled ? 'Section Enabled' : 'Section Disabled'}
                        </label>
                      </div>

                      <div className={`space-y-3.5 transition-opacity ${descSection.enabled ? 'opacity-100' : 'opacity-55'}`}>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                          <div className="sm:col-span-5">
                            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1">
                              Section Heading (Optional)
                            </label>
                            <input
                              type="text"
                              value={descSection.heading}
                              onChange={(e) => updateDescriptionSection({ heading: e.target.value })}
                              placeholder="e.g. The Story, Concept & Direction..."
                              className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1">
                              Alignment
                            </label>
                            <div className="flex rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] p-0.5">
                              {(['left', 'center', 'right'] as ProjectTextAlign[]).map((align) => (
                                <button
                                  key={align}
                                  type="button"
                                  onClick={() => updateDescriptionSection({ alignment: align })}
                                  className={`flex-1 py-1.5 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                                    descSection.alignment === align
                                      ? 'bg-[#221815] text-white'
                                      : 'text-[#6D635D] hover:text-[#1F1714]'
                                  }`}
                                  title={`Align ${align}`}
                                >
                                  {align === 'left' ? (
                                    <AlignLeft className="w-3.5 h-3.5" />
                                  ) : align === 'center' ? (
                                    <AlignCenter className="w-3.5 h-3.5" />
                                  ) : (
                                    <AlignRight className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1">
                              Width
                            </label>
                            <select
                              value={descSection.width}
                              onChange={(e) =>
                                updateDescriptionSection({ width: e.target.value as ProjectContentWidth })
                              }
                              className="w-full px-2.5 py-2 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                            >
                              <option value="narrow">Narrow</option>
                              <option value="wide">Wide</option>
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[10.5px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1">
                              Spacing
                            </label>
                            <select
                              value={descSection.paragraphSpacing}
                              onChange={(e) =>
                                updateDescriptionSection({
                                  paragraphSpacing: e.target.value as ProjectParagraphSpacing,
                                })
                              }
                              className="w-full px-2.5 py-2 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                            >
                              <option value="compact">Compact</option>
                              <option value="relaxed">Relaxed</option>
                              <option value="airy">Airy</option>
                            </select>
                          </div>
                        </div>

                        <ProjectRichTextEditor
                          value={descSection.content}
                          onChange={(html) => updateDescriptionSection({ content: html })}
                          defaultAlign={descSection.alignment}
                          paragraphSpacing={descSection.paragraphSpacing}
                          placeholder="Share the introduction, inspiration, creative concept, artistic direction, or production notes..."
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Credits */}
              <div className="bg-white rounded-2xl border border-[#E8E2D2] p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#1F1714] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#B58B5C]" />
                      Project Credits
                    </h2>
                    <p className="text-xs text-[#7A6E68] mt-0.5">
                      Credit collaborators, venues, planners, stylists, or brands.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addCredit}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF4E8] border border-[#EEDFCA] text-xs font-semibold text-[#8C6436] hover:bg-[#F3E7D2] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Credit
                  </button>
                </div>

                {editingProject.credits.length === 0 ? (
                  <p className="text-xs italic text-[#7A6E68] py-4 text-center border border-dashed border-[#E8E2D2] rounded-xl">
                    No credits added yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {editingProject.credits.map((credit) => (
                      <div
                        key={credit.id}
                        className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2.5 items-center bg-[#FAF7F2] p-3 rounded-xl border border-[#EFEAE0]"
                      >
                        <input
                          type="text"
                          list="project-credit-roles"
                          value={credit.role}
                          onChange={(e) => updateCredit(credit.id, { role: e.target.value })}
                          placeholder="Role (e.g. Styling)"
                          className="px-3 py-2 rounded-lg border border-[#E8E2D2] bg-white text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                        />
                        <input
                          type="text"
                          value={credit.name}
                          onChange={(e) => updateCredit(credit.id, { name: e.target.value })}
                          placeholder="Name or Studio"
                          className="px-3 py-2 rounded-lg border border-[#E8E2D2] bg-white text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                        />
                        <input
                          type="url"
                          value={credit.url || ''}
                          onChange={(e) => updateCredit(credit.id, { url: e.target.value })}
                          placeholder="Optional link (https://...)"
                          className="px-3 py-2 rounded-lg border border-[#E8E2D2] bg-white text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                        />
                        <button
                          type="button"
                          onClick={() => removeCredit(credit.id)}
                          className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer justify-self-end"
                          aria-label="Remove credit"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <datalist id="project-credit-roles">
                      {DEFAULT_CREDIT_ROLES.map((role) => (
                        <option key={role} value={role} />
                      ))}
                    </datalist>
                  </div>
                )}
              </div>
            </div>

            {/* Right Sidebar: Cover & Summary */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white rounded-2xl border border-[#E8E2D2] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#1F1714]">Cover Photograph</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('photos')}
                    className="text-xs font-semibold text-[#B58B5C] hover:underline cursor-pointer"
                  >
                    Manage Photos
                  </button>
                </div>

                {editingProject.coverImage ? (
                  <div className="aspect-[4/5] rounded-xl overflow-hidden border border-[#E8E2D2] bg-slate-900">
                    <img
                      src={getOptimizedImageUrl(rewriteUrlToR2(editingProject.coverImage), 800, undefined, 82)}
                      onError={(e) => {
                        const direct = rewriteUrlToR2(editingProject.coverImage);
                        if (direct && e.currentTarget.src !== direct) {
                          e.currentTarget.src = direct;
                        }
                      }}
                      alt={editingProject.title || 'Cover preview'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveTab('photos')}
                    className="w-full aspect-[4/5] rounded-xl border-2 border-dashed border-[#DFD7C8] bg-[#FAF7F2] flex flex-col items-center justify-center gap-2 text-[#7A6E68] hover:border-[#B58B5C] hover:text-[#1F1714] transition-colors cursor-pointer"
                  >
                    <ImageIcon className="w-8 h-8 opacity-60" />
                    <span className="text-xs font-semibold">Add photos to choose a cover</span>
                  </button>
                )}

                {editingProject.coverImage && (
                  <button
                    type="button"
                    onClick={() => updateEditing({ coverImage: '' })}
                    className="w-full py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  >
                    Clear Cover
                  </button>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#E8E2D2] p-5 space-y-3 text-xs text-[#6D635D]">
                <h3 className="text-sm font-bold text-[#1F1714]">Summary</h3>
                <div className="flex justify-between py-1.5 border-b border-[#F2ECE1]">
                  <span>Status</span>
                  <span className="font-semibold text-[#1F1714] capitalize">{editingProject.status}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F2ECE1]">
                  <span>Photographs</span>
                  <span className="font-semibold text-[#1F1714]">{editingProject.photos.length}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F2ECE1]">
                  <span>Layout Blocks</span>
                  <span className="font-semibold text-[#1F1714]">{editingProject.editorialBlocks.length}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F2ECE1]">
                  <span>Credits</span>
                  <span className="font-semibold text-[#1F1714]">
                    {editingProject.credits.filter((c) => c.name.trim()).length}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span>Last Updated</span>
                  <span className="font-medium text-[#1F1714]">
                    {formatDate(editingProject.updatedAt)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PHOTOS (UPLOAD, IMPORT, ARRANGE) */}
        {activeTab === 'photos' && (
          <div className="space-y-6">
            {/* Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingPhotos(true);
              }}
              onDragLeave={() => setIsDraggingPhotos(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingPhotos(false);
                if (e.dataTransfer.files?.length) {
                  handleUploadPhotoFiles(e.dataTransfer.files);
                }
              }}
              className={`bg-white rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                isDraggingPhotos ? 'border-[#B58B5C] bg-[#FAF4E8]' : 'border-[#DFD7C8]'
              }`}
            >
              <input
                ref={photoFileInputRef}
                type="file"
                accept="image/*,.jpg,.jpeg,.png,.webp,.gif,.avif,.heic,.heif"
                multiple
                className="hidden"
                onChange={(e) => e.target.files && handleUploadPhotoFiles(e.target.files)}
              />

              {uploadingCount > 0 ? (
                <div className="flex flex-col items-center gap-3 py-3">
                  <Loader2 className="w-8 h-8 animate-spin text-[#B58B5C]" />
                  <p className="text-sm font-semibold text-[#1F1714]">{uploadProgressText}</p>
                  <p className="text-xs text-[#7A6E68]">
                    Compressing &amp; uploading directly to your existing Cloudflare R2 storage…
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#FAF4E8] border border-[#EEDFCA] text-[#B58B5C] flex items-center justify-center mx-auto">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#1F1714]">
                      Drag &amp; drop project photographs here
                    </p>
                    <p className="text-xs text-[#7A6E68] mt-1">
                      Automatically compressed (max ~300 KB, up to 1920px) to save Cloudflare storage. Deleting images or a project also removes them from Cloudflare.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => photoFileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#221815] text-white text-xs font-semibold hover:bg-[#312420] transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Photos
                    </button>
                    <button
                      type="button"
                      onClick={openGalleryPicker}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-xs font-semibold text-[#1F1714] hover:bg-[#F0EBE0] transition-colors cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#B58B5C]" />
                      Import from Existing Galleries
                    </button>
                  </div>

                  {/* Add by URL */}
                  <div className="max-w-md mx-auto flex gap-2 pt-2">
                    <input
                      type="url"
                      value={manualPhotoUrl}
                      onChange={(e) => setManualPhotoUrl(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddPhotoByUrl()}
                      placeholder="Or paste an image URL (https://...)"
                      className="flex-1 px-3 py-2 rounded-lg border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                    />
                    <button
                      type="button"
                      onClick={handleAddPhotoByUrl}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#E8E2D2] bg-white text-xs font-semibold text-[#1F1714] hover:bg-[#FAF7F2] cursor-pointer"
                    >
                      <LinkIcon className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Sortable Photo Grid */}
            {sortedPhotos.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E8E2D2] p-12 text-center">
                <ImageIcon className="w-10 h-10 text-[#CBBDB8] mx-auto mb-3" />
                <p className="text-sm font-medium text-[#1F1714]">No photographs in this project yet</p>
                <p className="text-xs text-[#7A6E68] mt-1">
                  Upload images, import from your existing galleries, or paste a URL above.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-xs font-medium text-[#6D635D]">
                      Drag cards or use the arrows to arrange ({sortedPhotos.length} photos).
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedPhotoIds.size === sortedPhotos.length) {
                          setSelectedPhotoIds(new Set());
                        } else {
                          setSelectedPhotoIds(new Set(sortedPhotos.map((p) => p.id)));
                        }
                      }}
                      className="text-[11px] font-semibold text-[#8C6436] hover:underline cursor-pointer"
                    >
                      {selectedPhotoIds.size === sortedPhotos.length ? 'Clear selection' : 'Select all'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedPhotoIds.size > 0 && (
                      <button
                        type="button"
                        disabled={deletingPhotos}
                        onClick={handleDeleteSelectedPhotos}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {deletingPhotos ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        Delete Selected ({selectedPhotoIds.size})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        autoPopulateEditorialLayouts();
                        setActiveTab('layouts');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF4E8] border border-[#EEDFCA] text-xs font-semibold text-[#8C6436] hover:bg-[#F3E7D2] transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Auto-Build Layouts
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {sortedPhotos.map((photo, idx) => {
                    const isCover = editingProject.coverImage === photo.url;
                    const isChecked = selectedPhotoIds.has(photo.id);
                    return (
                      <div
                        key={photo.id}
                        draggable
                        onDragStart={() => setDraggedPhotoId(photo.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropPhotoReorder(photo.id)}
                        className={`bg-white rounded-2xl border overflow-hidden transition-all ${
                          draggedPhotoId === photo.id
                            ? 'opacity-50 border-[#B58B5C]'
                            : isChecked
                              ? 'border-rose-500 ring-2 ring-rose-500/25'
                              : isCover
                                ? 'border-[#B58B5C] ring-1 ring-[#B58B5C]/30'
                                : 'border-[#E8E2D2]'
                        }`}
                      >
                        <div className="relative aspect-[4/5] bg-slate-900 overflow-hidden group">
                          <img
                            src={getOptimizedImageUrl(rewriteUrlToR2(photo.url), 640, undefined, 80)}
                            onError={(e) => {
                              const direct = rewriteUrlToR2(photo.url);
                              if (direct && e.currentTarget.src !== direct) {
                                e.currentTarget.src = direct;
                              }
                            }}
                            alt={photo.alt || 'Project photograph'}
                            className="w-full h-full object-cover"
                          />

                          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => togglePhotoSelection(photo.id)}
                              aria-label={`Select photo ${idx + 1}`}
                              className="w-4 h-4 accent-rose-600 rounded cursor-pointer shadow-xs"
                            />
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/65 backdrop-blur-xs text-[10px] font-bold text-white cursor-grab active:cursor-grabbing">
                              <GripVertical className="w-3 h-3" />#{idx + 1}
                            </span>
                            {isCover && (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#B58B5C] text-[10px] font-bold text-white uppercase tracking-wider">
                                <Star className="w-2.5 h-2.5 fill-white" />
                                Cover
                              </span>
                            )}
                          </div>

                          <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => movePhoto(photo.id, -1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded-lg bg-black/65 text-white hover:bg-black disabled:opacity-30 cursor-pointer"
                              title="Move earlier"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => movePhoto(photo.id, 1)}
                              disabled={idx === sortedPhotos.length - 1}
                              className="p-1.5 rounded-lg bg-black/65 text-white hover:bg-black disabled:opacity-30 cursor-pointer"
                              title="Move later"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="p-3.5 space-y-2.5">
                          <input
                            type="text"
                            value={photo.alt}
                            onChange={(e) => handleUpdatePhotoField(photo.id, { alt: e.target.value })}
                            placeholder="Alt text (for SEO & accessibility)"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                          />
                          <input
                            type="text"
                            value={photo.caption || ''}
                            onChange={(e) => handleUpdatePhotoField(photo.id, { caption: e.target.value })}
                            placeholder="Optional editorial caption"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                          />
                          <div className="flex items-center justify-between pt-1">
                            <button
                              type="button"
                              onClick={() => handleSetCoverPhoto(photo.url)}
                              disabled={isCover}
                              className={`text-[11px] font-semibold cursor-pointer ${
                                isCover ? 'text-[#B58B5C]' : 'text-[#6D635D] hover:text-[#1F1714]'
                              }`}
                            >
                              {isCover ? 'Selected as cover' : 'Set as cover'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingPhotos}
                              onClick={() => handleDeletePhoto(photo)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: FLEXIBLE EDITORIAL PAGE COMPOSER */}
        {activeTab === 'layouts' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-[#E8E2D2] p-5 sm:p-6 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-[#1F1714]">Flexible Editorial Page Composer</h2>
                  <p className="text-xs text-[#7A6E68] mt-0.5">
                    Add, remove, hide, and reorder sections freely to curate each project like a bespoke monograph.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => applyEditorialTemplate('photo-only')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-[11px] font-semibold text-[#1F1714] hover:border-[#B58B5C] hover:bg-[#FAF4E8] transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3 h-3 text-[#B58B5C]" />
                    Photo-Only
                  </button>
                  <button
                    type="button"
                    onClick={() => applyEditorialTemplate('magazine')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-[11px] font-semibold text-[#1F1714] hover:border-[#B58B5C] hover:bg-[#FAF4E8] transition-colors cursor-pointer"
                  >
                    <Columns2 className="w-3 h-3 text-[#B58B5C]" />
                    Magazine Story
                  </button>
                  <button
                    type="button"
                    onClick={() => applyEditorialTemplate('monograph')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-[11px] font-semibold text-[#1F1714] hover:border-[#B58B5C] hover:bg-[#FAF4E8] transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3 h-3 text-[#B58B5C]" />
                    Monograph
                  </button>
                  <button
                    type="button"
                    onClick={autoPopulateEditorialLayouts}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FAF4E8] border border-[#EEDFCA] text-[11px] font-semibold text-[#8C6436] hover:bg-[#F3E7D2] transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    Auto-Arrange Photos
                  </button>
                </div>
              </div>

              {/* Section palette grouped by purpose */}
              <div className="space-y-3 pt-1">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#7A6E68] mb-2">
                    Photographic Layouts
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                    {(['full-width', '2-col', '3-col', 'asymmetric', 'mosaic'] as ProjectLayoutBlockType[]).map((key) => {
                      const meta = PROJECT_BLOCK_META[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => addEditorialBlock(key)}
                          className="p-3 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] hover:border-[#B58B5C] hover:bg-[#FAF4E8] text-left transition-all cursor-pointer"
                        >
                          <div className="text-xs font-bold text-[#1F1714]">+ {meta.shortLabel}</div>
                          <div className="text-[10.5px] text-[#7A6E68] mt-0.5 leading-snug">
                            {meta.maxPhotos} {meta.maxPhotos === 1 ? 'photo' : 'photos'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#7A6E68] mb-2">
                    Storytelling &amp; Reusable Sections
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                    {(['image-text', 'text', 'description', 'gallery', 'credits'] as ProjectLayoutBlockType[]).map((key) => {
                      const meta = PROJECT_BLOCK_META[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => addEditorialBlock(key)}
                          className="p-3 rounded-xl border border-[#E8E2D2] bg-[#FDFBF7] hover:border-[#B58B5C] hover:bg-[#FAF4E8] text-left transition-all cursor-pointer"
                        >
                          <div className="text-xs font-bold text-[#1F1714]">+ {meta.shortLabel}</div>
                          <div className="text-[10.5px] text-[#7A6E68] mt-0.5 leading-snug line-clamp-2">
                            {meta.category === 'section' ? 'Place section here' : meta.maxPhotos === 1 ? '1 photo + text' : 'Rich text block'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {sortedBlocks.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E8E2D2] p-12 text-center space-y-2">
                <LayoutGrid className="w-10 h-10 text-[#CBBDB8] mx-auto" />
                <p className="text-sm font-medium text-[#1F1714]">No custom sections configured yet</p>
                <p className="text-xs text-[#7A6E68] max-w-md mx-auto leading-relaxed">
                  Your project will still display the hero photograph, optional description (if written), gallery photos, and credits automatically. Add sections or pick a starter layout above to curate the exact order.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {sortedBlocks.map((block, idx) => {
                  const meta = PROJECT_BLOCK_META[block.type] || PROJECT_BLOCK_META['full-width'];
                  const isDisabled = block.enabled === false;
                  const maxPhotos = meta.maxPhotos;
                  const isText = block.type === 'text';
                  const isImageText = block.type === 'image-text';
                  const isPhotoBlock = maxPhotos > 0;
                  const isSpecialSection =
                    block.type === 'description' || block.type === 'gallery' || block.type === 'credits';

                  return (
                    <div
                      key={block.id}
                      className={`bg-white rounded-2xl border p-5 space-y-4 transition-all ${
                        isDisabled
                          ? 'border-[#E8E2D2]/80 opacity-65'
                          : 'border-[#E8E2D2]'
                      }`}
                    >
                      {/* Section Header Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F2ECE1]">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${
                              isDisabled
                                ? 'bg-[#EAE4D9] text-[#6D635D]'
                                : 'bg-[#221815] text-white'
                            }`}
                          >
                            {idx + 1}. {meta.label}
                          </span>
                          {isDisabled && (
                            <span className="text-[11px] font-semibold text-[#8C8078]">Hidden</span>
                          )}
                          {isPhotoBlock && (
                            <span className="text-xs text-[#7A6E68]">
                              {block.photoIds.length}/{maxPhotos} photo{maxPhotos === 1 ? '' : 's'}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateEditorialBlock(block.id, { enabled: isDisabled ? true : false })
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                              isDisabled
                                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-[#E8E2D2] text-[#6D635D] hover:text-[#1F1714]'
                            }`}
                            title={isDisabled ? 'Enable section' : 'Hide section without deleting'}
                          >
                            {isDisabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            <span className="hidden sm:inline">{isDisabled ? 'Hidden' : 'Visible'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => moveEditorialBlock(block.id, -1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded-lg border border-[#E8E2D2] text-[#6D635D] hover:text-[#1F1714] disabled:opacity-30 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveEditorialBlock(block.id, 1)}
                            disabled={idx === sortedBlocks.length - 1}
                            className="p-1.5 rounded-lg border border-[#E8E2D2] text-[#6D635D] hover:text-[#1F1714] disabled:opacity-30 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => duplicateEditorialBlock(block)}
                            className="p-1.5 rounded-lg border border-[#E8E2D2] text-[#6D635D] hover:text-[#1F1714] cursor-pointer"
                            title="Duplicate section"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeEditorialBlock(block.id)}
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Remove section"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Common Section Options Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-5">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1">
                            Optional Section Label
                          </label>
                          <input
                            type="text"
                            value={block.sectionTitle || ''}
                            onChange={(e) =>
                              updateEditorialBlock(block.id, { sectionTitle: e.target.value })
                            }
                            placeholder={
                              block.type === 'credits'
                                ? 'Credits'
                                : block.type === 'gallery'
                                ? 'Selected Plates'
                                : 'e.g. Behind the Scenes, Art Direction...'
                            }
                            className="w-full px-3 py-1.5 rounded-lg border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                          />
                        </div>

                        {block.type !== 'credits' && block.type !== 'gallery' && (
                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1">
                              Width
                            </label>
                            <select
                              value={block.width || (block.type === 'full-width' ? 'full' : block.type === 'text' || block.type === 'description' ? 'narrow' : 'wide')}
                              onChange={(e) =>
                                updateEditorialBlock(block.id, {
                                  width: e.target.value as ProjectBlockWidth,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                            >
                              <option value="narrow">Narrow</option>
                              <option value="wide">Wide</option>
                              {(block.type === 'full-width' || block.type === '2-col' || block.type === '3-col') && (
                                <option value="full">Full Bleed</option>
                              )}
                            </select>
                          </div>
                        )}

                        {(block.type === 'image-text' || block.type === 'asymmetric' || block.type === 'mosaic') && (
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1">
                              {block.type === 'image-text' ? 'Image Side' : 'Lead Side'}
                            </label>
                            <select
                              value={block.mediaSide || 'left'}
                              onChange={(e) =>
                                updateEditorialBlock(block.id, {
                                  mediaSide: e.target.value as 'left' | 'right',
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                            >
                              <option value="left">Left</option>
                              <option value="right">Right</option>
                            </select>
                          </div>
                        )}

                        {(isText || isImageText || block.type === 'description') && (
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1">
                              Text Align
                            </label>
                            <select
                              value={block.alignment || (isText ? 'center' : 'left')}
                              onChange={(e) =>
                                updateEditorialBlock(block.id, {
                                  alignment: e.target.value as ProjectTextAlign,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                            >
                              <option value="left">Left</option>
                              <option value="center">Center</option>
                              <option value="right">Right</option>
                            </select>
                          </div>
                        )}

                        {(isPhotoBlock || block.type === 'gallery') && (
                          <div className="sm:col-span-2 flex items-end pb-1">
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#564B45] cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={Boolean(block.preserveAspect)}
                                onChange={(e) =>
                                  updateEditorialBlock(block.id, { preserveAspect: e.target.checked })
                                }
                                className="accent-[#B58B5C] w-3.5 h-3.5"
                              />
                              Don&apos;t crop
                            </label>
                          </div>
                        )}
                      </div>

                      {/* Special Section Notice */}
                      {isSpecialSection && (
                        <div className="px-4 py-3 rounded-xl bg-[#FAF7F2] border border-[#EFEAE0] flex flex-wrap items-center justify-between gap-2 text-xs text-[#6D635D]">
                          <span>
                            {block.type === 'description'
                              ? 'Renders your optional Project Description at this exact position. Hidden automatically if disabled or empty.'
                              : block.type === 'gallery'
                              ? 'Automatically displays all uploaded photographs not already placed in another layout section above.'
                              : 'Renders your project credits list here (hidden automatically if no credits are added).'}
                          </span>
                          {block.type === 'description' && (
                            <button
                              type="button"
                              onClick={() => setActiveTab('details')}
                              className="text-[#8C6436] font-semibold underline underline-offset-2 cursor-pointer"
                            >
                              Edit Description
                            </button>
                          )}
                        </div>
                      )}

                      {/* Photo Selector Strip */}
                      {isPhotoBlock && (
                        <div className="space-y-3">
                          {sortedPhotos.length === 0 ? (
                            <p className="text-xs italic text-[#7A6E68]">
                              Upload photos in the Photos tab to place them inside this section.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {sortedPhotos.map((p, pIdx) => {
                                const selectedIdx = block.photoIds.indexOf(p.id);
                                const isSelected = selectedIdx !== -1;
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => togglePhotoInBlock(block.id, p.id, maxPhotos)}
                                    className={`relative w-16 h-20 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                                      isSelected
                                        ? 'border-[#B58B5C] ring-2 ring-[#B58B5C]/30'
                                        : 'border-transparent opacity-65 hover:opacity-100'
                                    }`}
                                    title={`Photo #${pIdx + 1}: ${p.alt || ''}`}
                                  >
                                    <img
                                      src={getOptimizedImageUrl(rewriteUrlToR2(p.url), 240, undefined, 75)}
                                      alt={p.alt || ''}
                                      className="w-full h-full object-cover"
                                    />
                                    {isSelected && (
                                      <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#B58B5C] text-white text-[10px] font-bold flex items-center justify-center">
                                        {selectedIdx + 1}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {!isImageText && (
                            <input
                              type="text"
                              value={block.caption || ''}
                              onChange={(e) => updateEditorialBlock(block.id, { caption: e.target.value })}
                              placeholder="Optional subtle caption beneath this layout"
                              className="w-full px-3 py-2 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                            />
                          )}
                        </div>
                      )}

                      {/* Rich Text Content for Text / Image+Text blocks */}
                      {(isText || isImageText) && (
                        <div className="space-y-3">
                          <input
                            type="text"
                            value={block.heading || ''}
                            onChange={(e) => updateEditorialBlock(block.id, { heading: e.target.value })}
                            placeholder={
                              isImageText
                                ? 'Optional heading beside the photograph'
                                : 'Optional chapter heading or title'
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-base font-serif text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                          />
                          <ProjectRichTextEditor
                            value={block.body || ''}
                            onChange={(html) => updateEditorialBlock(block.id, { body: html })}
                            defaultAlign={block.alignment || (isText ? 'center' : 'left')}
                            paragraphSpacing={block.paragraphSpacing || 'relaxed'}
                            minHeightClass="min-h-[140px]"
                            placeholder={
                              isImageText
                                ? 'Write editorial commentary, concept notes, or behind-the-scenes details...'
                                : 'Write narrative text for this pause in the exhibition...'
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SEO */}
        {activeTab === 'seo' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E8E2D2] p-6 space-y-5">
              <h2 className="text-base font-bold text-[#1F1714]">Search &amp; Social Metadata</h2>

              <div>
                <div className="flex justify-between mb-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#7A6E68]">
                    SEO Title
                  </label>
                  <span className="text-[11px] text-[#7A6E68]">
                    {(editingProject.seo.metaTitle || editingProject.title).length}/60
                  </span>
                </div>
                <input
                  type="text"
                  value={editingProject.seo.metaTitle}
                  onChange={(e) =>
                    updateEditing({ seo: { ...editingProject.seo, metaTitle: e.target.value } })
                  }
                  placeholder={editingProject.title || 'Project Title | Mwabonje Photography'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#7A6E68]">
                    Meta Description
                  </label>
                  <span className="text-[11px] text-[#7A6E68]">
                    {(editingProject.seo.metaDescription || editingProject.excerpt).length}/160
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={editingProject.seo.metaDescription}
                  onChange={(e) =>
                    updateEditing({ seo: { ...editingProject.seo, metaDescription: e.target.value } })
                  }
                  placeholder={editingProject.excerpt || 'Concise summary shown in search results...'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1.5">
                    Focus Keyword
                  </label>
                  <input
                    type="text"
                    value={editingProject.seo.focusKeyword || ''}
                    onChange={(e) =>
                      updateEditing({ seo: { ...editingProject.seo, focusKeyword: e.target.value } })
                    }
                    placeholder="e.g. Lamu wedding photographer"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1.5">
                    Canonical URL
                  </label>
                  <input
                    type="url"
                    value={editingProject.seo.canonicalUrl || ''}
                    onChange={(e) =>
                      updateEditing({ seo: { ...editingProject.seo, canonicalUrl: e.target.value } })
                    }
                    placeholder={`https://mwabonje.co.ke/projects/${editingProject.slug || 'your-project'}`}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#7A6E68] mb-1.5">
                  Social Share Image URL (OpenGraph)
                </label>
                <input
                  type="url"
                  value={editingProject.seo.ogImage || ''}
                  onChange={(e) =>
                    updateEditing({ seo: { ...editingProject.seo, ogImage: e.target.value } })
                  }
                  placeholder="Defaults to the project cover photograph"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                />
              </div>

              <label className="flex items-center gap-3 p-3.5 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingProject.seo.noIndex)}
                  onChange={(e) =>
                    updateEditing({ seo: { ...editingProject.seo, noIndex: e.target.checked } })
                  }
                  className="w-4 h-4 accent-[#B58B5C]"
                />
                <div>
                  <div className="text-xs font-bold text-[#1F1714]">Hide from search engines (noindex)</div>
                  <div className="text-[11px] text-[#7A6E68]">
                    Keep this project out of search engine indexes even when published.
                  </div>
                </div>
              </label>
            </div>

            {/* Live Search Preview */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white rounded-2xl border border-[#E8E2D2] p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#1F1714]">Search Result Preview</h3>
                <div className="p-4 rounded-xl border border-[#EFEAE0] bg-[#FAF8F5] space-y-1">
                  <div className="text-[11px] text-emerald-700 truncate">
                    mwabonje.co.ke › projects › {editingProject.slug || 'project-slug'}
                  </div>
                  <div className="text-base font-medium text-[#1a0dab] leading-snug line-clamp-2">
                    {editingProject.seo.metaTitle || editingProject.title || 'Project Title | Mwabonje Photography'}
                  </div>
                  <p className="text-xs text-[#4d5156] leading-relaxed line-clamp-3">
                    {editingProject.seo.metaDescription ||
                      editingProject.excerpt ||
                      'Add a meta description or project excerpt to control how this project appears in search results.'}
                  </p>
                </div>
              </div>

              {(editingProject.seo.ogImage || editingProject.coverImage) && (
                <div className="bg-white rounded-2xl border border-[#E8E2D2] p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#1F1714]">Social Share Card</h3>
                  <div className="rounded-xl overflow-hidden border border-[#E8E2D2] bg-[#FAF8F5]">
                    <div className="aspect-[1200/630] bg-slate-900 overflow-hidden">
                      <img
                        src={getOptimizedImageUrl(
                          rewriteUrlToR2(editingProject.seo.ogImage || editingProject.coverImage || ''),
                          960,
                          504,
                          80
                        )}
                        alt="Social share preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[#7A6E68]">mwabonje.co.ke</div>
                      <div className="text-sm font-semibold text-[#1F1714] truncate">
                        {editingProject.seo.metaTitle || editingProject.title || 'Project Title'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modals inside editor */}
        <ProjectPreviewModal
          project={previewProject}
          isOpen={Boolean(previewProject)}
          onClose={() => setPreviewProject(null)}
        />

        {/* Import from Existing Galleries Modal */}
        {isGalleryPickerOpen && (
          <div className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-4xl max-h-[88vh] bg-white rounded-2xl border border-[#E8E2D2] shadow-2xl flex flex-col overflow-hidden">
              <div className="px-6 py-4 bg-[#FAF7F2] border-b border-[#E8E2D2] flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#1F1714]">Import from Existing Galleries</h3>
                  <p className="text-xs text-[#7A6E68]">
                    Select photographs already uploaded to your portfolio galleries (no re-uploading required).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsGalleryPickerOpen(false)}
                  className="p-1.5 rounded-lg text-[#6D635D] hover:bg-[#EFEAE0] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-6 py-3 border-b border-[#F2ECE1]">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#8F7E78] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={galleryPickerSearch}
                    onChange={(e) => setGalleryPickerSearch(e.target.value)}
                    placeholder="Filter by gallery name or category…"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E8E2D2] bg-[#FAF7F2] text-xs text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                {loadingGalleryPicker ? (
                  <div className="flex items-center justify-center py-16 text-[#7A6E68] gap-2 text-sm">
                    <Loader2 className="w-5 h-5 animate-spin text-[#B58B5C]" />
                    Loading gallery photographs…
                  </div>
                ) : filteredPickerPhotos.length === 0 ? (
                  <div className="text-center py-16 text-sm text-[#7A6E68]">
                    No matching gallery images found.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {filteredPickerPhotos.map((item) => {
                      const selected = selectedPickerUrls.has(item.url);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSelectedPickerUrls((prev) => {
                              const next = new Set(prev);
                              if (next.has(item.url)) next.delete(item.url);
                              else next.add(item.url);
                              return next;
                            });
                          }}
                          className={`group relative aspect-[4/5] rounded-xl overflow-hidden border-2 text-left cursor-pointer transition-all ${
                            selected ? 'border-[#B58B5C] ring-2 ring-[#B58B5C]/30' : 'border-transparent'
                          }`}
                        >
                          <img
                            src={getOptimizedImageUrl(item.url, 400, undefined, 76)}
                            alt={item.galleryName}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-2">
                            <p className="text-[10px] font-semibold text-white truncate">{item.galleryName}</p>
                            <p className="text-[9px] text-white/75 uppercase">{item.galleryCategory}</p>
                          </div>
                          {selected && (
                            <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#B58B5C] text-white flex items-center justify-center shadow-sm">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="px-6 py-4 bg-[#FAF7F2] border-t border-[#E8E2D2] flex items-center justify-between">
                <span className="text-xs font-medium text-[#6D635D]">
                  {selectedPickerUrls.size} selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsGalleryPickerOpen(false)}
                    className="px-4 py-2 rounded-xl border border-[#E8E2D2] bg-white text-xs font-semibold text-[#6D635D] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={selectedPickerUrls.size === 0}
                    onClick={handleConfirmGalleryImport}
                    className="px-4 py-2 rounded-xl bg-[#B58B5C] text-white text-xs font-semibold hover:bg-[#A07A4F] disabled:opacity-40 cursor-pointer"
                  >
                    Add Selected Photos
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {projectToDelete && (
          <div className="fixed inset-0 z-[140] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-2xl border border-[#E8E2D2] p-6 shadow-2xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1F1714]">Delete project?</h3>
                  <p className="text-xs text-[#7A6E68]">
                    “{projectToDelete.title}” and all of its uploaded images will be permanently removed from your site and Cloudflare R2 storage. (Photos imported from existing galleries stay safe.)
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setProjectToDelete(null)}
                  className="px-4 py-2 rounded-xl border border-[#E8E2D2] text-xs font-semibold text-[#6D635D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Delete Project
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =====================================================================
  // RENDER: ALL PROJECTS LIST VIEW
  // =====================================================================
  return (
    <div className="max-w-[1320px] mx-auto p-6 sm:p-8 lg:p-10 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold tracking-[0.2em] text-[#7A6E68] uppercase">
            Studio Archive
          </span>
          <h1
            className="text-3xl sm:text-4xl font-normal text-[#1F1714] tracking-tight mt-1"
            style={{ fontFamily: 'Playfair Display, Georgia, serif' }}
          >
            Projects
          </h1>
          <p className="text-[#6D635D] text-sm mt-1.5">
            Curate editorial projects, arrange photography layouts, manage credits, SEO, and publishing status.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateProject}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#B58B5C] text-white text-xs font-semibold tracking-wide hover:bg-[#A07A4F] transition-colors shadow-xs cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Total Projects', value: counts.all, filter: 'all' as const },
          { label: 'Published', value: counts.published, filter: 'published' as const },
          { label: 'Drafts', value: counts.draft, filter: 'draft' as const },
          { label: 'Archived', value: counts.archived, filter: 'archived' as const },
        ].map((kpi) => {
          const active = statusFilter === kpi.filter;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => setStatusFilter(kpi.filter)}
              className={`bg-white rounded-2xl border p-4 sm:p-5 text-left transition-all cursor-pointer ${
                active
                  ? 'border-[#B58B5C] ring-1 ring-[#B58B5C]/25 shadow-xs'
                  : 'border-[#E8E2D2] hover:border-[#D4C5AE]'
              }`}
            >
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7A6E68]">
                {kpi.label}
              </div>
              <div
                className="text-2xl sm:text-3xl text-[#1F1714] mt-1"
                style={{ fontFamily: 'Playfair Display, Georgia, serif' }}
              >
                {kpi.value}
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl border border-[#E8E2D2] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8F7E78] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects by title, client, or location…"
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-sm text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-xs font-semibold text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
          >
            <option value="all">All Categories</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-3 py-2 rounded-xl border border-[#E8E2D2] bg-[#FAF7F2] text-xs font-semibold text-[#1F1714] focus:outline-none focus:ring-2 focus:ring-[#B58B5C]/40"
          >
            <option value="updated">Sort: Recently Updated</option>
            <option value="title">Sort: Title (A–Z)</option>
            <option value="year">Sort: Year (Newest)</option>
          </select>
        </div>
      </div>

      {/* Projects List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-[#E8E2D2] p-16 flex flex-col items-center justify-center gap-3 text-[#7A6E68]">
          <Loader2 className="w-6 h-6 animate-spin text-[#B58B5C]" />
          <span className="text-sm">Loading projects…</span>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E8E2D2] p-16 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF4E8] border border-[#EEDFCA] text-[#B58B5C] flex items-center justify-center mx-auto">
            <LayoutGrid className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg text-[#1F1714]" style={{ fontFamily: 'Playfair Display, Georgia, serif' }}>
              {projects.length === 0 ? 'Create your first editorial project' : 'No matching projects'}
            </h3>
            <p className="text-xs text-[#7A6E68] mt-1 max-w-md mx-auto">
              {projects.length === 0
                ? 'Organize photos, design magazine-style layouts, add credits, configure SEO, and save drafts before publishing.'
                : 'Try adjusting your search or status filter.'}
            </p>
          </div>
          {projects.length === 0 && (
            <button
              type="button"
              onClick={openCreateProject}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#221815] text-white text-xs font-semibold hover:bg-[#312420] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Project
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredProjects.map((proj) => {
            const st = STATUS_STYLES[proj.status];
            const cover = proj.coverImage || proj.photos[0]?.url || '';
            return (
              <div
                key={proj.id}
                className="bg-white rounded-2xl border border-[#E8E2D2] overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col"
              >
                <div
                  onClick={() => openEditProject(proj)}
                  className="relative aspect-[4/3] bg-[#EDE8DE] overflow-hidden cursor-pointer group"
                >
                  {cover ? (
                    <img
                      src={getOptimizedImageUrl(rewriteUrlToR2(cover), 720, undefined, 80)}
                      alt={proj.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[#9B8E85] gap-1.5">
                      <ImageIcon className="w-8 h-8 opacity-50" />
                      <span className="text-[11px] uppercase tracking-wider">No Cover</span>
                    </div>
                  )}

                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border backdrop-blur-xs ${st.badge}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                      {st.label}
                    </span>
                  </div>

                  <div className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-black/60 backdrop-blur-xs text-[10px] font-semibold text-white">
                    {proj.category}
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col gap-3">
                  <div className="flex-1">
                    <h3
                      onClick={() => openEditProject(proj)}
                      className="text-xl text-[#1F1714] leading-snug cursor-pointer hover:text-[#B58B5C] transition-colors"
                      style={{ fontFamily: 'Playfair Display, Georgia, serif' }}
                    >
                      {proj.title}
                    </h3>
                    <p className="text-xs text-[#7A6E68] mt-1">
                      {[proj.location, proj.year, proj.client].filter(Boolean).join(' · ') || 'No metadata set'}
                    </p>
                    {proj.excerpt && (
                      <p className="text-xs text-[#564B45] mt-2 line-clamp-2 leading-relaxed">
                        {proj.excerpt}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[11px] text-[#7A6E68] pt-3 border-t border-[#F2ECE1]">
                    <span>{proj.photos.length} photos</span>
                    <span>·</span>
                    <span>{proj.editorialBlocks.length} layouts</span>
                    <span>·</span>
                    <span>{formatDate(proj.updatedAt)}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditProject(proj)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#221815] text-white text-[11px] font-semibold hover:bg-[#312420] cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewProject(proj)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8E2D2] bg-[#FAF7F2] text-[11px] font-semibold text-[#1F1714] hover:bg-[#F0EBE0] cursor-pointer"
                        title="Preview"
                      >
                        <Eye className="w-3 h-3" />
                      </button>
                      {proj.status === 'published' && proj.slug && (
                        <a
                          href={`/projects/${proj.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                          title="View Live on Website"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {proj.status === 'published' ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleQuickStatusChange(proj, 'draft')}
                          className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50 cursor-pointer"
                          title="Unpublish (Move to Draft)"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleQuickStatusChange(proj, 'published')}
                          className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                          title="Publish"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          handleQuickStatusChange(proj, proj.status === 'archived' ? 'draft' : 'archived')
                        }
                        className="p-1.5 rounded-lg text-[#6D635D] hover:bg-[#FAF7F2] cursor-pointer"
                        title={proj.status === 'archived' ? 'Restore to Draft' : 'Archive'}
                      >
                        {proj.status === 'archived' ? (
                          <RotateCcw className="w-3.5 h-3.5" />
                        ) : (
                          <Archive className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setProjectToDelete(proj)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      <ProjectPreviewModal
        project={previewProject}
        isOpen={Boolean(previewProject)}
        onClose={() => setPreviewProject(null)}
      />

      {/* Delete Confirmation Modal */}
      {projectToDelete && (
        <div className="fixed inset-0 z-[140] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E8E2D2] p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#1F1714]">Delete project?</h3>
                <p className="text-xs text-[#7A6E68]">
                  “{projectToDelete.title}” and all of its uploaded images will be permanently removed from your site and Cloudflare R2 storage. (Photos imported from existing galleries stay safe.)
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProjectToDelete(null)}
                className="px-4 py-2 rounded-xl border border-[#E8E2D2] text-xs font-semibold text-[#6D635D] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
