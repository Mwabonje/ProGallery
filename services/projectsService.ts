import { supabase } from './supabase';
import { getApiUrl } from '../utils/api';
import { compressImageUnderTargetSize } from '../utils/imageCompressor';
import { getCleanGalleryTitle, rewriteUrlToR2 } from '../utils/formatters';
import type { ProjectRecord } from '../types/projects';

const PROJECTS_RECORD_CATEGORY = 'PROJECTS';
const PROJECTS_RECORD_NAME = '__PROJECTS__';

interface ProjectsStoreRow {
  id: string;
  projects: ProjectRecord[];
}

const sortByUpdatedDesc = (items: ProjectRecord[]) =>
  [...items].sort(
    (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
  );

const parseProjectsPayload = (rawTitle?: string | null): ProjectRecord[] => {
  if (!rawTitle) return [];
  try {
    const parsed = JSON.parse(rawTitle);
    if (Array.isArray(parsed)) return parsed as ProjectRecord[];
    if (parsed && Array.isArray(parsed.projects)) return parsed.projects as ProjectRecord[];
    return [];
  } catch {
    return [];
  }
};

/**
 * Loads the photographer's projects from the existing Supabase `galleries` table
 * using the reserved `__PROJECTS__` system record (matching `__ABOUT__`, `__FAQ__`, `SITE_SETTINGS`).
 * Kept private (`link_enabled: false`) so drafts and internal records never appear publicly.
 */
export async function fetchProjectsStore(userId: string): Promise<ProjectsStoreRow> {
  const { data, error } = await supabase
    .from('galleries')
    .select('id, title, created_at')
    .eq('photographer_id', userId)
    .eq('category', PROJECTS_RECORD_CATEGORY)
    .eq('client_name', PROJECTS_RECORD_NAME)
    .order('created_at', { ascending: false })
    .limit(1);

  if (error) throw error;

  if (data && data.length > 0) {
    return {
      id: data[0].id,
      projects: sortByUpdatedDesc(parseProjectsPayload(data[0].title)),
    };
  }

  return { id: '', projects: [] };
}

/**
 * Persists the updated projects array back to the existing Supabase project
 * under the authenticated photographer's ownership (enforced by existing RLS).
 */
export async function saveProjectsStore(
  userId: string,
  recordId: string,
  projects: ProjectRecord[]
): Promise<ProjectsStoreRow> {
  const ordered = sortByUpdatedDesc(projects);
  const payload = JSON.stringify({
    version: 1,
    updatedAt: new Date().toISOString(),
    projects: ordered,
  });

  if (recordId) {
    const { data, error } = await supabase
      .from('galleries')
      .update({
        title: payload,
        link_enabled: false,
      })
      .eq('id', recordId)
      .eq('photographer_id', userId)
      .select('id')
      .single();

    if (error) throw error;
    return { id: data.id, projects: ordered };
  }

  const { data, error } = await supabase
    .from('galleries')
    .insert({
      photographer_id: userId,
      client_name: PROJECTS_RECORD_NAME,
      category: PROJECTS_RECORD_CATEGORY,
      title: payload,
      link_enabled: false,
      selection_enabled: false,
      selection_status: 'completed',
    })
    .select('id')
    .single();

  if (error) throw error;
  return { id: data.id, projects: ordered };
}

export interface UploadedProjectMedia {
  url: string;
  filePath: string;
  originalSize: number;
  compressedSize: number;
  wasCompressed: boolean;
}

/**
 * Uploads a project photograph using the existing `/api/upload-url` presigned R2 endpoint
 * and the existing client-side image compression utility (no duplicate upload backend).
 */
export async function uploadProjectImage(
  projectId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedProjectMedia> {
  const compression = await compressImageUnderTargetSize(file, 450 * 1024);
  const fileToUpload = compression.file;

  const safeProjectFolder = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sanitizedName = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${fileToUpload.name.replace(/[^a-zA-Z0-9.\_-]/g, '_')}`;

  const presignRes = await fetch(getApiUrl('/api/upload-url'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: sanitizedName,
      fileType: fileToUpload.type || 'image/jpeg',
      folderPath: `projects/${safeProjectFolder}`,
    }),
  });

  if (!presignRes.ok) {
    const errText = await presignRes.text();
    throw new Error(`Failed to initialize upload: ${errText}`);
  }

  const { presignedUrl, publicUrl, filePath } = await presignRes.json();

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    if (onProgress) {
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      });
    }

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Storage upload failed (HTTP ${xhr.status})`));
      }
    });

    xhr.addEventListener('error', () => reject(new Error('Network error during file upload')));
    xhr.addEventListener('abort', () => reject(new Error('Upload was cancelled')));

    xhr.open('PUT', presignedUrl);
    xhr.setRequestHeader('Content-Type', fileToUpload.type || 'image/jpeg');
    xhr.send(fileToUpload);
  });

  return {
    url: rewriteUrlToR2(publicUrl),
    filePath,
    originalSize: compression.originalSize,
    compressedSize: compression.compressedSize,
    wasCompressed: compression.wasCompressed,
  };
}

/**
 * Deletes uploaded project image objects from existing storage via `/api/delete-file`.
 * Only deletes keys scoped under `projects/` so existing portfolio gallery files are never touched.
 */
export async function deleteProjectStorageFiles(filePaths: string[]): Promise<void> {
  const safePaths = filePaths.filter((p) => typeof p === 'string' && p.startsWith('projects/'));
  if (safePaths.length === 0) return;

  try {
    await fetch(getApiUrl('/api/delete-file'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePaths: safePaths }),
    });
  } catch (err) {
    console.warn('Could not clean up project media from storage:', err);
  }
}

export interface GalleryPhotoOption {
  id: string;
  url: string;
  galleryName: string;
  galleryCategory: string;
}

/**
 * Reads images from the photographer's existing portfolio galleries so they can
 * be reused directly in Projects without re-uploading.
 */
export async function loadExistingGalleryPhotos(userId: string): Promise<GalleryPhotoOption[]> {
  const { data: galleries, error: galError } = await supabase
    .from('galleries')
    .select('id, client_name, title, category')
    .eq('photographer_id', userId)
    .order('created_at', { ascending: false });

  if (galError || !galleries) return [];

  const validGalleries = galleries.filter(
    (g) =>
      g.category &&
      !['SETTINGS', 'ABOUT', 'FAQ', 'PROJECTS'].includes(g.category.toUpperCase()) &&
      !['__FAQ__', '__ABOUT__', 'SITE_SETTINGS', '__PROJECTS__'].includes(g.client_name)
  );

  if (validGalleries.length === 0) return [];

  const galleryIds = validGalleries.map((g) => g.id);
  const galleryMap = new Map(
    validGalleries.map((g) => [
      g.id,
      {
        name: getCleanGalleryTitle(g as any) || g.client_name,
        category: g.category || 'Portfolio',
      },
    ])
  );

  const { data: files, error: fileError } = await supabase
    .from('files')
    .select('id, gallery_id, file_url, file_type, file_path')
    .in('gallery_id', galleryIds)
    .eq('file_type', 'image')
    .neq('file_path', 'GALLERY_PASSWORD')
    .order('created_at', { ascending: false })
    .limit(200);

  if (fileError || !files) return [];

  return files
    .filter((f) => Boolean(f.file_url))
    .map((f) => {
      const meta = galleryMap.get(f.gallery_id);
      return {
        id: f.id,
        url: rewriteUrlToR2(f.file_url),
        galleryName: meta?.name || 'Gallery',
        galleryCategory: meta?.category || 'Portfolio',
      };
    });
}
