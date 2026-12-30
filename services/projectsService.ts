import { supabase } from './supabase';
import { getApiUrl } from '../utils/api';
import { compressImageUnderTargetSize } from '../utils/imageCompressor';
import { getCleanGalleryTitle, rewriteUrlToR2 } from '../utils/formatters';
import type { ProjectRecord } from '../types/projects';

const PROJECTS_RECORD_CATEGORY = 'PROJECTS';
const PROJECTS_RECORD_NAME = '__PROJECTS__';
const PROJECTS_PUBLIC_CATEGORY = 'PROJECTS_PUBLIC';
const PROJECTS_PUBLIC_NAME = '__PROJECTS_PUBLIC__';

interface ProjectsStoreRow {
  id: string;
  projects: ProjectRecord[];
}

const sortByUpdatedDesc = (items: ProjectRecord[]) =>
  [...items].sort(
    (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
  );

const parsePayloadUpdatedAt = (rawTitle?: string | null): number => {
  if (!rawTitle) return 0;
  try {
    const parsed = JSON.parse(rawTitle);
    const ts = parsed?.updatedAt ? new Date(parsed.updatedAt).getTime() : 0;
    return Number.isFinite(ts) ? ts : 0;
  } catch {
    return 0;
  }
};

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

const inferImageMimeType = (file: File): string => {
  if (file.type && file.type.startsWith('image/')) return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'avif') return 'image/avif';
  if (ext === 'heic') return 'image/heic';
  if (ext === 'heif') return 'image/heif';
  return 'image/jpeg';
};

// Serialize public snapshot writes per tab to prevent concurrent duplicate row inserts
let publicSnapshotChain: Promise<void> = Promise.resolve();
const inflightBackgroundSync = new Map<string, Promise<void>>();

/**
 * Publishes ONLY `status === 'published'` projects into a single `link_enabled = true`
 * row so unpublished drafts and archived projects remain strictly private via RLS.
 * Also cleans up any duplicate `__PROJECTS_PUBLIC__` rows if they exist.
 */
export async function syncPublicProjectsSnapshot(
  userId: string,
  allProjects: ProjectRecord[]
): Promise<void> {
  const run = async () => {
    const publishedOnly = sortByUpdatedDesc(
      allProjects.filter((p) => p.status === 'published')
    );
    const publicPayload = JSON.stringify({
      version: 1,
      updatedAt: new Date().toISOString(),
      projects: publishedOnly,
    });

    const { data: existingRows, error: lookupError } = await supabase
      .from('galleries')
      .select('id, title, created_at')
      .eq('photographer_id', userId)
      .eq('category', PROJECTS_PUBLIC_CATEGORY)
      .eq('client_name', PROJECTS_PUBLIC_NAME)
      .order('created_at', { ascending: false });

    if (lookupError) throw lookupError;

    const existing = [...(existingRows || [])].sort((a, b) => {
      const diff = parsePayloadUpdatedAt(b.title) - parsePayloadUpdatedAt(a.title);
      if (diff !== 0) return diff;
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });

    if (existing.length > 0) {
      const primaryId = existing[0].id;
      const { error } = await supabase
        .from('galleries')
        .update({
          title: publicPayload,
          link_enabled: true,
        })
        .eq('id', primaryId)
        .eq('photographer_id', userId);
      if (error) throw error;

      // Remove any duplicate snapshot rows left by earlier concurrent syncs
      const duplicateIds = existing.slice(1).map((r) => r.id);
      if (duplicateIds.length > 0) {
        const { error: cleanupError } = await supabase
          .from('galleries')
          .delete()
          .in('id', duplicateIds)
          .eq('photographer_id', userId);
        if (cleanupError) {
          console.warn('Could not clean up duplicate public project snapshots:', cleanupError);
        }
      }
      return;
    }

    // Only create the public snapshot row once at least one project is published
    if (publishedOnly.length === 0) return;

    const { error } = await supabase.from('galleries').insert({
      photographer_id: userId,
      client_name: PROJECTS_PUBLIC_NAME,
      category: PROJECTS_PUBLIC_CATEGORY,
      title: publicPayload,
      link_enabled: true,
      selection_enabled: false,
      selection_status: 'completed',
    });
    if (error) throw error;
  };

  const next = publicSnapshotChain.then(run, run);
  publicSnapshotChain = next.catch(() => {});
  return next;
}

/**
 * Syncs any already-published projects from the private admin row into the public
 * snapshot row if it is missing or out of date (runs silently for the signed-in owner).
 */
export async function syncPublishedProjectsIfNeeded(userId: string): Promise<void> {
  if (!userId) return;
  const existing = inflightBackgroundSync.get(userId);
  if (existing) return existing;

  const task = (async () => {
    try {
      const store = await fetchProjectsStore(userId);
      if (store.projects.length === 0) return;
      await syncPublicProjectsSnapshot(userId, store.projects);
    } catch (err) {
      console.warn('Background project publish sync skipped:', err);
    } finally {
      inflightBackgroundSync.delete(userId);
    }
  })();

  inflightBackgroundSync.set(userId, task);
  return task;
}

const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isRetryableSupabaseError = (err: unknown): boolean => {
  if (!err) return false;
  const msg = String((err as any)?.message || err).toLowerCase();
  const code = String((err as any)?.code || '').toUpperCase();
  if (code === 'PGRST116') return false;
  return (
    msg.includes('fetch') ||
    msg.includes('network') ||
    msg.includes('load failed') ||
    msg.includes('timeout') ||
    msg.includes('abort') ||
    msg.includes('connection') ||
    msg.includes('temporarily') ||
    code.startsWith('5') ||
    !code
  );
};

/**
 * Public read helper: loads strictly published projects visible on `/projects`
 * and `/projects/:slug`. Retries transient mobile/network failures automatically
 * before either returning `[]` or throwing (when `throwOnError` is true).
 */
export async function fetchPublishedProjects(
  photographerId?: string,
  options?: { throwOnError?: boolean }
): Promise<ProjectRecord[]> {
  const retryDelays = [500, 1200];
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      let query = supabase
        .from('galleries')
        .select('id, title, photographer_id, created_at')
        .eq('category', PROJECTS_PUBLIC_CATEGORY)
        .eq('client_name', PROJECTS_PUBLIC_NAME)
        .eq('link_enabled', true)
        .order('created_at', { ascending: false })
        .limit(5);

      if (photographerId) {
        query = query.eq('photographer_id', photographerId);
      }

      const { data, error } = await query;
      if (error) {
        lastError = error;
        if (attempt < retryDelays.length && isRetryableSupabaseError(error)) {
          await waitMs(retryDelays[attempt]);
          continue;
        }
        if (options?.throwOnError) throw error;
        return [];
      }

      if (!data || data.length === 0) return [];

      // Prefer the snapshot with the newest JSON updatedAt so stale duplicates never win
      const orderedRows = [...data].sort((a, b) => {
        const diff = parsePayloadUpdatedAt(b.title) - parsePayloadUpdatedAt(a.title);
        if (diff !== 0) return diff;
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      });

      const merged: ProjectRecord[] = [];
      const seenIds = new Set<string>();
      for (const row of orderedRows) {
        for (const proj of parseProjectsPayload(row.title)) {
          if (proj.status === 'published' && !seenIds.has(proj.id)) {
            seenIds.add(proj.id);
            merged.push(proj);
          }
        }
      }
      return sortByUpdatedDesc(merged);
    } catch (err) {
      lastError = err;
      if (attempt < retryDelays.length && isRetryableSupabaseError(err)) {
        await waitMs(retryDelays[attempt]);
        continue;
      }
      if (options?.throwOnError) throw err;
      return [];
    }
  }

  if (options?.throwOnError && lastError) throw lastError;
  return [];
}

/**
 * Loads a single published project by its URL slug.
 */
export async function fetchPublishedProjectBySlug(
  slug: string,
  options?: { throwOnError?: boolean }
): Promise<{
  project: ProjectRecord | null;
  allPublished: ProjectRecord[];
}> {
  const allPublished = await fetchPublishedProjects(undefined, options);
  const normalized = (slug || '').trim().toLowerCase();
  const project = allPublished.find((p) => p.slug.toLowerCase() === normalized) || null;
  return { project, allPublished };
}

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
    const projects = sortByUpdatedDesc(parseProjectsPayload(data[0].title));
    return {
      id: data[0].id,
      projects,
    };
  }

  return { id: '', projects: [] };
}

/**
 * Persists the updated projects array back to the existing Supabase project
 * under the authenticated photographer's ownership (enforced by existing RLS),
 * and immediately updates the public snapshot containing strictly published projects.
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

  let savedId = recordId;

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
    savedId = data.id;
  } else {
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
    savedId = data.id;
  }

  await syncPublicProjectsSnapshot(userId, ordered);
  return { id: savedId, projects: ordered };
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
  let compression: {
    file: File;
    originalSize: number;
    compressedSize: number;
    wasCompressed: boolean;
  };

  try {
    compression = await compressImageUnderTargetSize(file, 300 * 1024);
  } catch (err: any) {
    // Allow direct upload for small browser-undecodable files (e.g. HEIC/AVIF); ask user to convert larger ones
    if (file.size <= 5 * 1024 * 1024) {
      compression = {
        file,
        originalSize: file.size,
        compressedSize: file.size,
        wasCompressed: false,
      };
    } else {
      throw new Error(
        `Could not process "${file.name}". Please convert it to JPEG, PNG, or WebP and try again.`
      );
    }
  }

  const fileToUpload = compression.file;
  const contentType = inferImageMimeType(fileToUpload);

  const safeProjectFolder = projectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sanitizedName = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${fileToUpload.name.replace(/[^a-zA-Z0-9.\_-]/g, '_')}`;

  const presignRes = await fetch(getApiUrl('/api/upload-url'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: sanitizedName,
      fileType: contentType,
      folderPath: `projects/${safeProjectFolder}`,
    }),
  });

  if (!presignRes.ok) {
    const errText = await presignRes.text();
    throw new Error(`Failed to initialize upload (HTTP ${presignRes.status}): ${errText.slice(0, 140)}`);
  }

  const { presignedUrl, publicUrl, filePath } = await presignRes.json();
  if (!presignedUrl || !publicUrl) {
    throw new Error('Upload service returned an incomplete response.');
  }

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
        const detail = (xhr.responseText || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        reject(new Error(`Storage upload failed (HTTP ${xhr.status})${detail ? `: ${detail}` : ''}`));
      }
    });

    xhr.addEventListener('error', () => reject(new Error('Network error during file upload')));
    xhr.addEventListener('abort', () => reject(new Error('Upload was cancelled')));

    xhr.open('PUT', presignedUrl);
    xhr.setRequestHeader('Content-Type', contentType);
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
 * Extracts a `projects/...` Cloudflare R2 object key from a public URL as a
 * fallback when `filePath` was not recorded. Never returns keys outside `projects/`.
 */
export function extractProjectR2KeyFromUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    const decoded = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
    if (decoded.startsWith('projects/') && !decoded.includes('..')) {
      return decoded;
    }
    return null;
  } catch {
    const clean = url.replace(/^\/+/, '').split('?')[0];
    if (clean.startsWith('projects/') && !clean.includes('..')) {
      return clean;
    }
    return null;
  }
}

export interface StorageDeleteResult {
  ok: boolean;
  deletedCount: number;
}

/**
 * Deletes uploaded project image objects from Cloudflare R2 via `/api/delete-file`.
 * Accepts both explicit `filePath` keys and photo URLs (fallback extraction).
 * Only deletes keys scoped under `projects/` so existing portfolio gallery files are never touched.
 */
export async function deleteProjectStorageFiles(
  filePaths: Array<string | undefined | null>,
  urls: Array<string | undefined | null> = []
): Promise<StorageDeleteResult> {
  const uniquePaths = new Set<string>();

  for (const p of filePaths) {
    if (typeof p === 'string') {
      const clean = p.replace(/^\/+/, '');
      if (clean.startsWith('projects/') && !clean.includes('..')) {
        uniquePaths.add(clean);
      }
    }
  }
  for (const u of urls) {
    const extracted = extractProjectR2KeyFromUrl(u);
    if (extracted) {
      uniquePaths.add(extracted);
    }
  }

  const safePaths = Array.from(uniquePaths);
  if (safePaths.length === 0) {
    return { ok: true, deletedCount: 0 };
  }

  try {
    const res = await fetch(getApiUrl('/api/delete-file'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePaths: safePaths }),
    });
    if (!res.ok) {
      console.warn('Cloudflare R2 delete returned HTTP', res.status);
      return { ok: false, deletedCount: 0 };
    }
    const data = await res.json().catch(() => ({}));
    return {
      ok: true,
      deletedCount: typeof data.deletedCount === 'number' ? data.deletedCount : safePaths.length,
    };
  } catch (err) {
    console.warn('Could not clean up project media from Cloudflare R2:', err);
    return { ok: false, deletedCount: 0 };
  }
}

/**
 * Deletes the entire Cloudflare R2 folder for a project (`projects/<id>/`),
 * purging every uploaded image including any orphaned or previously replaced files.
 */
export async function deleteProjectFolder(projectId: string): Promise<StorageDeleteResult> {
  const safeProjectFolder = (projectId || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!safeProjectFolder) return { ok: true, deletedCount: 0 };

  try {
    const res = await fetch(getApiUrl('/api/delete-folder'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderPath: `projects/${safeProjectFolder}/` }),
    });
    if (!res.ok) {
      console.warn('Cloudflare R2 folder delete returned HTTP', res.status);
      return { ok: false, deletedCount: 0 };
    }
    const data = await res.json().catch(() => ({}));
    return {
      ok: true,
      deletedCount: typeof data.deletedCount === 'number' ? data.deletedCount : 0,
    };
  } catch (err) {
    console.warn('Could not delete project folder from Cloudflare R2:', err);
    return { ok: false, deletedCount: 0 };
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
