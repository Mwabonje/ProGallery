import {
  CANONICAL_ORIGIN,
  DEFAULT_OG_IMAGE,
  formatBrandTitle,
  resolveAbsoluteUrl,
} from "./seo.ts";

export interface GalleryRecordLike {
  id: string;
  client_name?: string | null;
  title?: string | null;
  category?: string | null;
  link_enabled?: boolean | null;
  photographer_id?: string | null;
  created_at?: string | null;
}

export interface GalleryFileLike {
  id?: string | null;
  file_url?: string | null;
  file_type?: string | null;
  file_path?: string | null;
}

export interface GalleryMetaParsed {
  projectTitle: string;
  projectDescription: string;
  location: string;
  parentGalleryId: string | null;
  seoTitle: string;
  seoDescription: string;
  lockedExtraFileIds: string[];
}

export interface GallerySocialPreviewResult {
  matched: boolean;
  title: string;
  description: string;
  canonicalUrl?: string;
  image?: string;
  imageAlt?: string;
  imageWidth?: string;
  imageHeight?: string;
  noindex: boolean;
  allowSocialPreview: boolean;
}

const UUID_EXACT_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VIDEO_URL_REGEX = /\.(mp4|mov|webm|ogg|m4v)(\?|$)/i;

const RESERVED_SYSTEM_CATEGORIES = new Set(["SETTINGS", "ABOUT", "FAQ", "PROJECTS", "PROJECTS_PUBLIC"]);
const RESERVED_SYSTEM_NAMES = new Set(["__FAQ__", "__ABOUT__", "SITE_SETTINGS", "__PROJECTS__", "__PROJECTS_PUBLIC__"]);

export const slugifyGalleryName = (text: string): string =>
  String(text || "")
    .toLowerCase()
    .trim()
    .replace(/&/g, "-and-")
    .replace(/[\s\W-]+/g, "-")
    .replace(/-+$/, "");

export const isGalleryVideoFile = (
  url?: string | null,
  fileType?: string | null
): boolean => {
  if (fileType && String(fileType).toLowerCase().startsWith("video")) return true;
  if (!url) return false;
  return VIDEO_URL_REGEX.test(url);
};

export const isPortfolioGalleryRecord = (gal?: GalleryRecordLike | null): boolean => {
  if (!gal) return false;
  const cat = String(gal.category || "").trim();
  const catUpper = cat.toUpperCase();
  const name = String(gal.client_name || "").trim();
  if (!cat) return false;
  if (catUpper === "DELIVERY") return false;
  if (RESERVED_SYSTEM_CATEGORIES.has(catUpper)) return false;
  if (RESERVED_SYSTEM_NAMES.has(name)) return false;
  return true;
};

export const parseGalleryMetaSafe = (gal?: GalleryRecordLike | null): GalleryMetaParsed => {
  const fallbackName = String(gal?.client_name || "").trim();
  const empty: GalleryMetaParsed = {
    projectTitle: fallbackName,
    projectDescription: "",
    location: "",
    parentGalleryId: null,
    seoTitle: "",
    seoDescription: "",
    lockedExtraFileIds: [],
  };
  if (!gal?.title) return empty;
  const raw = String(gal.title).trim();
  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const rawTitle =
          typeof parsed.projectTitle === "string" && parsed.projectTitle.trim()
            ? parsed.projectTitle.trim()
            : typeof parsed.title === "string" && parsed.title.trim()
            ? parsed.title.trim()
            : fallbackName;
        const rawDesc =
          typeof parsed.projectDescription === "string" && parsed.projectDescription.trim()
            ? parsed.projectDescription.trim()
            : typeof parsed.description === "string" && parsed.description.trim()
            ? parsed.description.trim()
            : "";
        return {
          projectTitle: rawTitle,
          projectDescription: rawDesc,
          location: typeof parsed.location === "string" ? parsed.location.trim() : "",
          parentGalleryId:
            typeof parsed.parentGalleryId === "string" && parsed.parentGalleryId.trim()
              ? parsed.parentGalleryId.trim()
              : null,
          seoTitle: typeof parsed.seoTitle === "string" ? parsed.seoTitle.trim() : "",
          seoDescription:
            typeof parsed.seoDescription === "string" ? parsed.seoDescription.trim() : "",
          lockedExtraFileIds: Array.isArray(parsed.lockedExtraFileIds)
            ? parsed.lockedExtraFileIds.filter(
                (id: unknown): id is string => typeof id === "string" && id.length > 0
              )
            : [],
        };
      }
    } catch {
      return empty;
    }
  }

  // Plain-text title: ignore auto-generated "Client's Gallery" placeholder
  const escapedName = fallbackName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const autoGen = fallbackName
    ? new RegExp(`^${escapedName}('s|’s)?\\s*gallery$`, "i")
    : null;
  if (autoGen && autoGen.test(raw)) {
    return empty;
  }

  return {
    ...empty,
    projectTitle: fallbackName || raw,
    projectDescription: raw === fallbackName ? "" : raw,
  };
};

const truncateDescription = (text: string, maxLen = 160): string => {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLen) return collapsed;
  const sliced = collapsed.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
};

/**
 * Generates a social-crawler-friendly 1200x630 JPEG URL (~120–180 KB) for any gallery photo.
 * WhatsApp, Facebook, X, LinkedIn, Slack, and iMessage reliably render JPEGs at this size.
 */
export const buildGalleryOgImageUrl = (
  rawUrl?: string | null,
  fallback: string = DEFAULT_OG_IMAGE
): string => {
  const trimmed = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!trimmed) return fallback;

  const absolute = resolveAbsoluteUrl(trimmed, fallback);
  if (!absolute || absolute === fallback) return fallback;
  if (isGalleryVideoFile(absolute)) return fallback;

  if (absolute.includes("wsrv.nl")) {
    return absolute;
  }

  if (absolute.includes("images.unsplash.com")) {
    const base = absolute.split("?")[0];
    return `${base}?auto=format&fit=crop&w=1200&h=630&q=82`;
  }

  const cleanSource = absolute.split("?")[0];
  if (!/^https?:\/\//i.test(cleanSource)) return fallback;

  return `https://wsrv.nl/?url=${encodeURIComponent(
    cleanSource
  )}&w=1200&h=630&fit=cover&a=attention&output=jpg&q=82&maxage=31d`;
};

export const pickBestGalleryCoverFile = <T extends GalleryFileLike>(
  files?: T[] | null,
  lockedExtraIds?: Set<string> | string[]
): T | null => {
  if (!Array.isArray(files) || files.length === 0) return null;
  const lockedSet =
    lockedExtraIds instanceof Set
      ? lockedExtraIds
      : new Set(Array.isArray(lockedExtraIds) ? lockedExtraIds : []);

  const validImages = files.filter(
    (f) =>
      f &&
      f.file_path !== "GALLERY_PASSWORD" &&
      typeof f.file_url === "string" &&
      f.file_url.trim().length > 0 &&
      !isGalleryVideoFile(f.file_url, f.file_type)
  );

  if (validImages.length === 0) return null;

  if (lockedSet.size > 0) {
    const unlockedImage = validImages.find((f) => !f.id || !lockedSet.has(String(f.id)));
    if (unlockedImage) return unlockedImage;
  }

  return validImages[0];
};

const PRIVATE_FALLBACK: GallerySocialPreviewResult = {
  matched: true,
  title: "Private Client Gallery | Mwabonje",
  description: "Private client delivery gallery.",
  noindex: true,
  allowSocialPreview: false,
};

export async function fetchGallerySocialPreview(params: {
  supabaseUrl: string;
  supabaseKey: string;
  path: string;
  subQuery?: string | null;
  timeoutMs?: number;
}): Promise<GallerySocialPreviewResult | null> {
  const { supabaseUrl, supabaseKey, path, subQuery, timeoutMs = 4500 } = params;
  if (!supabaseUrl || !supabaseKey) return null;

  const cleanPath = path === "/" ? "/" : path.replace(/\/+$/, "");
  const segments = cleanPath
    .split("/")
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });

  if (segments.length === 0 || segments.length > 2) return null;

  // Never query gallery preview for /g/:id/display live slideshows
  if (segments[0] === "g" && segments[1] && cleanPath.endsWith("/display")) {
    return null;
  }

  const isExplicitPrivatePrefix = segments[0] === "g";
  const primaryIdentifier = isExplicitPrivatePrefix ? segments[1] : segments[0];
  const secondarySlug = !isExplicitPrivatePrefix && segments.length === 2
    ? segments[1]
    : subQuery
    ? String(subQuery).trim()
    : null;

  if (!primaryIdentifier) return null;

  const isUUID = UUID_EXACT_REGEX.test(primaryIdentifier);
  const isExplicitPrivate = isExplicitPrivatePrefix || isUUID;

  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let targetGallery: GalleryRecordLike | null = null;
    let allGalleries: GalleryRecordLike[] = [];

    if (isUUID) {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/galleries?id=eq.${encodeURIComponent(
          primaryIdentifier
        )}&select=id,client_name,title,category,link_enabled,photographer_id,created_at&limit=1`,
        { headers, signal: controller.signal }
      );
      if (!res.ok) return null;
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) return null;
      targetGallery = rows[0];
    } else {
      const res = await fetch(
        `${supabaseUrl}/rest/v1/galleries?select=id,client_name,title,category,link_enabled,photographer_id,created_at&order=created_at.desc`,
        { headers, signal: controller.signal }
      );
      if (!res.ok) return null;
      const rows = await res.json();
      if (!Array.isArray(rows)) return null;
      allGalleries = rows.filter((g) => {
        const cat = String(g?.category || "").toUpperCase();
        const name = String(g?.client_name || "");
        return !RESERVED_SYSTEM_CATEGORIES.has(cat) && !RESERVED_SYSTEM_NAMES.has(name);
      });

      const normalizedPrimary = slugifyGalleryName(primaryIdentifier);
      targetGallery =
        allGalleries.find(
          (g) =>
            g.id === primaryIdentifier ||
            slugifyGalleryName(String(g.client_name || "")) === normalizedPrimary
        ) || null;
    }

    if (!targetGallery) return null;

    // Resolve child sub-gallery when /:parentSlug/:subSlug or ?sub= is requested
    if (secondarySlug) {
      if (allGalleries.length === 0 && targetGallery.photographer_id) {
        const childRes = await fetch(
          `${supabaseUrl}/rest/v1/galleries?photographer_id=eq.${encodeURIComponent(
            targetGallery.photographer_id
          )}&select=id,client_name,title,category,link_enabled,photographer_id,created_at&order=created_at.desc`,
          { headers, signal: controller.signal }
        );
        if (childRes.ok) {
          const childRows = await childRes.json();
          if (Array.isArray(childRows)) allGalleries = childRows;
        }
      }

      const normalizedSub = slugifyGalleryName(secondarySlug);
      const matchedChild = allGalleries.find(
        (g) =>
          parseGalleryMetaSafe(g).parentGalleryId === targetGallery!.id &&
          (g.id === secondarySlug || slugifyGalleryName(String(g.client_name || "")) === normalizedSub)
      );

      if (matchedChild) {
        targetGallery = matchedChild;
      } else if (!subQuery && segments.length === 2) {
        // Explicit /:parent/:unknownSub route does not match any child gallery
        return null;
      }
    }

    // Disabled gallery: never expose client name or photos
    if (targetGallery.link_enabled === false) {
      return PRIVATE_FALLBACK;
    }

    const isPortfolio = isPortfolioGalleryRecord(targetGallery) && !isExplicitPrivate;
    const meta = parseGalleryMetaSafe(targetGallery);

    // For private/client delivery galleries, never leak title or image if password-protected
    if (!isPortfolio) {
      const pwRes = await fetch(
        `${supabaseUrl}/rest/v1/files?gallery_id=eq.${encodeURIComponent(
          targetGallery.id
        )}&file_path=eq.GALLERY_PASSWORD&select=id&limit=1`,
        { headers, signal: controller.signal }
      );
      if (pwRes.ok) {
        const pwRows = await pwRes.json();
        if (Array.isArray(pwRows) && pwRows.length > 0) {
          return PRIVATE_FALLBACK;
        }
      } else {
        // Fail safely if we cannot verify password protection status
        return PRIVATE_FALLBACK;
      }
    }

    // Fetch direct gallery files and select the best cover image (skipping videos & password rows)
    const filesRes = await fetch(
      `${supabaseUrl}/rest/v1/files?gallery_id=eq.${encodeURIComponent(
        targetGallery.id
      )}&file_path=neq.GALLERY_PASSWORD&select=id,file_url,file_type,file_path&order=created_at.desc&limit=20`,
      { headers, signal: controller.signal }
    );

    let coverFile: GalleryFileLike | null = null;
    if (filesRes.ok) {
      const fileRows = await filesRes.json();
      coverFile = pickBestGalleryCoverFile(fileRows, meta.lockedExtraFileIds);
    }

    // Parent portfolio collection fallback (e.g. /editorial): inspect child sub-galleries
    if (!coverFile && targetGallery.photographer_id) {
      if (allGalleries.length === 0) {
        const siblingRes = await fetch(
          `${supabaseUrl}/rest/v1/galleries?photographer_id=eq.${encodeURIComponent(
            targetGallery.photographer_id
          )}&select=id,client_name,title,category,link_enabled,photographer_id,created_at&order=created_at.desc`,
          { headers, signal: controller.signal }
        );
        if (siblingRes.ok) {
          const siblingRows = await siblingRes.json();
          if (Array.isArray(siblingRows)) allGalleries = siblingRows;
        }
      }

      const childIds = allGalleries
        .filter((g) => g.link_enabled !== false && parseGalleryMetaSafe(g).parentGalleryId === targetGallery!.id)
        .map((g) => g.id)
        .filter(Boolean);

      if (childIds.length > 0) {
        const inClause = childIds.map((id) => encodeURIComponent(id)).join(",");
        const childFilesRes = await fetch(
          `${supabaseUrl}/rest/v1/files?gallery_id=in.(${inClause})&file_path=neq.GALLERY_PASSWORD&select=id,file_url,file_type,file_path&order=created_at.desc&limit=20`,
          { headers, signal: controller.signal }
        );
        if (childFilesRes.ok) {
          const childFileRows = await childFilesRes.json();
          coverFile = pickBestGalleryCoverFile(childFileRows);
        }
      }
    }

    const displayTitle = meta.projectTitle || String(targetGallery.client_name || "Portfolio").trim();
    const ogImage = buildGalleryOgImageUrl(coverFile?.file_url, DEFAULT_OG_IMAGE);
    const canonicalUrl = `${CANONICAL_ORIGIN}${cleanPath}`;

    if (isPortfolio) {
      const title = meta.seoTitle
        ? formatBrandTitle(meta.seoTitle, "Portfolio | Mwabonje Photography")
        : formatBrandTitle(displayTitle, "Portfolio | Mwabonje Photography");
      const description = meta.seoDescription
        ? truncateDescription(meta.seoDescription)
        : meta.projectDescription
        ? truncateDescription(meta.projectDescription)
        : `Explore the ${displayTitle} photography collection by Mwabonje Photography — capturing authentic coastal moments in Kenya.`;

      return {
        matched: true,
        title,
        description,
        canonicalUrl,
        image: ogImage,
        imageAlt: displayTitle,
        imageWidth: "1200",
        imageHeight: "630",
        noindex: false,
        allowSocialPreview: true,
      };
    }

    // Unprotected client delivery gallery: keep noindex for search engines, expose OG tags for link previews
    return {
      matched: true,
      title: `${displayTitle} | Client Gallery — Mwabonje Photography`,
      description: meta.projectDescription
        ? truncateDescription(meta.projectDescription)
        : `View the ${displayTitle} client gallery from Mwabonje Photography.`,
      canonicalUrl,
      image: ogImage,
      imageAlt: displayTitle,
      imageWidth: "1200",
      imageHeight: "630",
      noindex: true,
      allowSocialPreview: true,
    };
  } catch (err) {
    console.warn("Gallery social preview lookup failed:", err);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}
