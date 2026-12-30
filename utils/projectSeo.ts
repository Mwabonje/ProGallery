import {
  CANONICAL_ORIGIN,
  DEFAULT_OG_IMAGE,
  formatBrandTitle,
  resolveAbsoluteUrl,
} from "./seo.ts";

export interface ProjectSocialPreviewResult {
  title: string;
  description: string;
  canonicalUrl: string;
  image: string;
  imageAlt: string;
  imageWidth?: string;
  imageHeight?: string;
  imageType?: string;
  type: "article" | "website";
  noindex: boolean;
}

interface StoredProjectLike {
  id?: string;
  slug?: string;
  title?: string;
  excerpt?: string;
  description?: string;
  coverImage?: string;
  status?: string;
  updatedAt?: string;
  createdAt?: string;
  photos?: Array<{
    url?: string;
    isCover?: boolean;
    order?: number;
  }>;
  descriptionSection?: {
    content?: string;
  };
  seo?: {
    metaTitle?: string;
    metaDescription?: string;
    canonicalUrl?: string;
    ogImage?: string;
    noIndex?: boolean;
  };
}

const stripHtml = (raw?: string | null): string => {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|h[1-6]|li|blockquote)>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
};

const parseUpdatedAt = (rawTitle?: string | null): number => {
  if (!rawTitle) return 0;
  try {
    const parsed = JSON.parse(rawTitle);
    const ts = parsed?.updatedAt ? new Date(parsed.updatedAt).getTime() : 0;
    return Number.isFinite(ts) ? ts : 0;
  } catch {
    return 0;
  }
};

const parseProjectsArray = (rawTitle?: string | null): StoredProjectLike[] => {
  if (!rawTitle) return [];
  try {
    const parsed = JSON.parse(rawTitle);
    if (Array.isArray(parsed)) return parsed as StoredProjectLike[];
    if (parsed && Array.isArray(parsed.projects)) return parsed.projects as StoredProjectLike[];
    return [];
  } catch {
    return [];
  }
};

/**
 * Produces a crawler-friendly 1200x630 JPEG (<300 KB) OpenGraph URL for a project cover,
 * matching the pattern used by gallerySeo.ts so WhatsApp, Facebook, X, LinkedIn, and Slack
 * always accept and display the actual project cover photograph instead of falling back.
 */
export const buildProjectOgImageUrl = (
  rawUrl?: string | null,
  fallback: string = DEFAULT_OG_IMAGE
): string => {
  const trimmed = typeof rawUrl === "string" ? rawUrl.trim() : "";
  if (!trimmed) return fallback;

  const absolute = resolveAbsoluteUrl(trimmed, fallback);
  if (!absolute || absolute === fallback) return fallback;
  if (absolute.includes("wsrv.nl")) return absolute;

  if (absolute.includes("images.unsplash.com")) {
    const base = absolute.split("?")[0];
    return `${base}?w=1200&h=630&fit=crop&crop=faces,entropy&fm=jpg&q=82`;
  }

  const cleanSource = absolute.split("?")[0];
  if (!/^https?:\/\//i.test(cleanSource)) return fallback;

  return `https://wsrv.nl/?url=${encodeURIComponent(
    cleanSource
  )}&w=1200&h=630&fit=cover&a=attention&output=jpg&q=82&maxage=31d`;
};

const resolveProjectCoverUrl = (project: StoredProjectLike): string => {
  const photos = Array.isArray(project.photos)
    ? [...project.photos].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    : [];
  const raw =
    project.seo?.ogImage?.trim() ||
    project.coverImage?.trim() ||
    photos.find((p) => p.isCover && p.url)?.url?.trim() ||
    photos.find((p) => p.url)?.url?.trim() ||
    "";
  if (!raw) return DEFAULT_OG_IMAGE;
  return buildProjectOgImageUrl(raw, DEFAULT_OG_IMAGE);
};

/**
 * Fetches a published project (or the projects index preview) from Supabase
 * `__PROJECTS_PUBLIC__` so social crawlers (WhatsApp, Facebook, X, LinkedIn)
 * receive the project's exact cover image, title, and description in HTML meta tags.
 */
export async function fetchProjectSocialPreview(opts: {
  supabaseUrl: string;
  supabaseKey: string;
  slug?: string | null;
}): Promise<ProjectSocialPreviewResult | null> {
  const { supabaseUrl, supabaseKey } = opts;
  const normalizedSlug = (opts.slug || "").trim().toLowerCase();

  if (!supabaseUrl || !supabaseKey) return null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/galleries?category=eq.PROJECTS_PUBLIC&client_name=eq.__PROJECTS_PUBLIC__&link_enabled=eq.true&select=id,title,created_at&order=created_at.desc&limit=5`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
        signal: controller.signal,
      }
    );

    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const orderedRows = [...rows].sort((a, b) => {
      const diff = parseUpdatedAt(b.title) - parseUpdatedAt(a.title);
      if (diff !== 0) return diff;
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });

    const published: StoredProjectLike[] = [];
    const seen = new Set<string>();
    for (const row of orderedRows) {
      for (const proj of parseProjectsArray(row.title)) {
        if (proj?.status === "published") {
          const key = proj.id || proj.slug || "";
          if (key && !seen.has(key)) {
            seen.add(key);
            published.push(proj);
          }
        }
      }
    }

    // Projects index page (/projects)
    if (!normalizedSlug) {
      const leadImage = published.length > 0 ? resolveProjectCoverUrl(published[0]) : DEFAULT_OG_IMAGE;
      return {
        title: "Projects | Mwabonje Photography",
        description:
          "Editorial commissions, wedding stories, hospitality photography, and visual narratives across the Kenyan coast.",
        canonicalUrl: `${CANONICAL_ORIGIN}/projects`,
        image: leadImage,
        imageAlt: "Mwabonje Photography — Editorial Projects",
        imageWidth: "1200",
        imageHeight: "630",
        imageType: "image/jpeg",
        type: "website",
        noindex: false,
      };
    }

    // Project detail page (/projects/:slug)
    const match = published.find(
      (p) => (p.slug || "").trim().toLowerCase() === normalizedSlug
    );
    if (!match) return null;

    const cleanSlug = (match.slug || normalizedSlug).trim().replace(/^\/+|\/+$/g, "");
    const title = formatBrandTitle(
      match.seo?.metaTitle || match.title || "Project",
      "Project | Mwabonje Photography"
    );
    const rawDesc =
      match.seo?.metaDescription?.trim() ||
      match.excerpt?.trim() ||
      stripHtml(match.descriptionSection?.content).slice(0, 155) ||
      stripHtml(match.description).slice(0, 155) ||
      `Explore ${match.title || "this editorial project"} by Mwabonje Photography.`;
    const canonicalUrl =
      match.seo?.canonicalUrl?.trim() ||
      `${CANONICAL_ORIGIN}/projects/${encodeURIComponent(cleanSlug)}`;
    const image = resolveProjectCoverUrl(match);

    return {
      title,
      description: rawDesc,
      canonicalUrl,
      image,
      imageAlt: match.title?.trim() || title,
      imageWidth: "1200",
      imageHeight: "630",
      imageType: "image/jpeg",
      type: "article",
      noindex: Boolean(match.seo?.noIndex),
    };
  } catch (err) {
    console.warn("Project social preview fetch failed:", err);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}
