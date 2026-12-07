export const CANONICAL_ORIGIN = 'https://mwabonje.co.ke';
export const DEFAULT_OG_IMAGE = 'https://mwabonje.co.ke/og-image.jpg';
export const DEFAULT_OG_IMAGE_ALT =
  'Mwabonje Photography — Coastal lifestyle and editorial photography in Malindi, Kenya';

export interface StaticPageSeoConfig {
  title: string;
  description: string;
  url: string;
  type: 'website' | 'profile';
  image: string;
  imageAlt: string;
}

export const STATIC_PAGE_SEO: Record<'home' | 'about' | 'faq' | 'blog', StaticPageSeoConfig> = {
  home: {
    title: 'Mwabonje Photography — Lifestyle, Wedding & Hospitality Photographer in Malindi',
    description:
      'Mwabonje Photography is an editorial and lifestyle photography studio based in Malindi, Kenya, capturing coastal weddings, hospitality spaces, and portraits across Watamu, Malindi, and Lamu.',
    url: `${CANONICAL_ORIGIN}/`,
    type: 'website',
    image: DEFAULT_OG_IMAGE,
    imageAlt: DEFAULT_OG_IMAGE_ALT,
  },
  about: {
    title: 'About Mwabonje — Portrait & Lifestyle Photographer in Malindi, Kenya',
    description:
      'Meet Mwabonje, an East African visual storyteller and lifestyle photographer based in Malindi, Kilifi County — capturing documentary portraits, coastal weddings, and architectural narratives across Watamu, Malindi, and Lamu.',
    url: `${CANONICAL_ORIGIN}/about`,
    type: 'profile',
    image: DEFAULT_OG_IMAGE,
    imageAlt: 'Portrait of Michael Mwabonje Ringa, photographer in Malindi, Kenya',
  },
  faq: {
    title: 'Everything You Need to Know | Mwabonje Photography — Malindi & Kenyan Coast',
    description:
      'From destination wedding timelines and lodge commissions to client delivery galleries and travel across East Africa, here are answers to our most common questions.',
    url: `${CANONICAL_ORIGIN}/faq`,
    type: 'website',
    image: DEFAULT_OG_IMAGE,
    imageAlt: DEFAULT_OG_IMAGE_ALT,
  },
  blog: {
    title: 'Journal & Stories | Mwabonje Photography — Malindi & Kenyan Coast',
    description:
      'Explore photography guides, coastal location stories, wedding tips, and documentary visual storytelling from Malindi, Watamu, and Lamu by Mwabonje Photography.',
    url: `${CANONICAL_ORIGIN}/blog`,
    type: 'website',
    image: DEFAULT_OG_IMAGE,
    imageAlt: 'Mwabonje Photography Journal — Stories from the Kenyan Coast',
  },
};

export const normalizeCanonicalUrl = (url?: string | null): string => {
  if (!url) return `${CANONICAL_ORIGIN}/`;
  try {
    if (url.startsWith('/')) {
      const cleanPath = url === '/' ? '/' : url.replace(/\/+$/, '');
      return `${CANONICAL_ORIGIN}${cleanPath}`;
    }
    const parsed = new URL(url);
    const pathname = parsed.pathname === '/' ? '/' : parsed.pathname.replace(/\/+$/, '');
    return `${CANONICAL_ORIGIN}${pathname}${parsed.search}`;
  } catch {
    return `${CANONICAL_ORIGIN}/`;
  }
};

export const resolveAbsoluteUrl = (
  value?: string | null,
  fallback: string = DEFAULT_OG_IMAGE
): string => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return fallback;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${CANONICAL_ORIGIN}${trimmed}`;
  }
  return `${CANONICAL_ORIGIN}/${trimmed}`;
};

/**
 * Formats a page or article title while preventing duplicate "Mwabonje" brand suffixes
 * (e.g. when the stored title or seo_title already contains "| Mwabonje Photography").
 */
export const formatBrandTitle = (
  rawTitle?: string | null,
  fallbackTitle: string = 'Mwabonje Photography',
  suffix: string = 'Mwabonje Photography'
): string => {
  const cleaned = typeof rawTitle === 'string' ? rawTitle.trim() : '';
  if (!cleaned) return fallbackTitle;
  if (/\bmwabonje\b/i.test(cleaned)) {
    return cleaned;
  }
  return `${cleaned} | ${suffix}`;
};

export interface BlogSeoSource {
  slug?: string | null;
  title?: string | null;
  excerpt?: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  cover_image?: string | null;
  status?: string | null;
  date?: string | null;
  author?: string | null;
}

export const isBlogPostPubliclyIndexable = (
  post?: Pick<BlogSeoSource, 'status' | 'date'> | null,
  now: Date = new Date()
): boolean => {
  if (!post) return false;
  const status = String(post.status || 'published').toLowerCase().trim();
  if (status === 'draft') return false;
  if (status === 'scheduled') {
    if (!post.date) return false;
    const d = new Date(post.date);
    return !isNaN(d.getTime()) && d <= now;
  }
  return status === 'published';
};

export const resolveBlogSeo = (post: BlogSeoSource) => {
  const cleanSlug = (post.slug || '').trim().replace(/^\/+|\/+$/g, '');
  const canonicalUrl = cleanSlug
    ? `${CANONICAL_ORIGIN}/blog/${encodeURIComponent(cleanSlug)}`
    : `${CANONICAL_ORIGIN}/blog`;

  const rawTitle =
    (post.seo_title && post.seo_title.trim()) || (post.title && post.title.trim()) || '';
  const title = formatBrandTitle(rawTitle, 'Journal | Mwabonje Photography');

  const description =
    (post.seo_description && post.seo_description.trim()) ||
    (post.excerpt && post.excerpt.trim()) ||
    '';

  const image = resolveAbsoluteUrl(post.cover_image, DEFAULT_OG_IMAGE);
  const imageAlt = (post.title && post.title.trim()) || title;

  return {
    title,
    description,
    image,
    imageAlt,
    canonicalUrl,
    rawHeadline: rawTitle || 'Journal Story',
  };
};

/**
 * Safely serializes structured data or embedded state for <script> tags,
 * escaping characters that could terminate or break out of HTML script blocks.
 */
export const safeJsonLdStringify = (data: unknown): string => {
  const raw = JSON.stringify(data);
  if (typeof raw !== 'string') return 'null';
  return raw
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
};

export const formatArticleDateUtc = (date?: string | null): string => {
  if (!date) return '';
  const parsed = new Date(date);
  if (isNaN(parsed.getTime())) return String(date);
  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

export const parseArticleCategories = (category?: string | string[] | null): string[] => {
  if (!category) return [];
  if (Array.isArray(category)) {
    return Array.from(new Set(category.map((c) => String(c).trim()).filter(Boolean)));
  }
  return Array.from(
    new Set(
      String(category)
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
    )
  );
};

export const calculateArticleReadingTime = (content?: string | null): number => {
  const raw = typeof content === 'string' ? content : '';
  const text = raw.replace(/<[^>]*>?/gm, ' ');
  const trimmed = text.trim();
  if (!trimmed) return 1;
  const wordCount = trimmed.split(/\s+/).length;
  return Math.max(1, Math.ceil(wordCount / 200));
};

export const buildBlogStructuredData = (post: BlogSeoSource) => {
  const seo = resolveBlogSeo(post);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${CANONICAL_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Journal', item: `${CANONICAL_ORIGIN}/blog` },
          { '@type': 'ListItem', position: 3, name: post.title || seo.rawHeadline, item: seo.canonicalUrl },
        ],
      },
      {
        '@type': 'BlogPosting',
        headline: seo.rawHeadline,
        description: seo.description,
        image: [seo.image],
        datePublished: post.date || undefined,
        author: {
          '@type': 'Person',
          name: post.author || 'Mwabonje',
          url: CANONICAL_ORIGIN,
        },
        publisher: {
          '@type': 'Organization',
          name: 'Mwabonje Photography',
          logo: {
            '@type': 'ImageObject',
            url: DEFAULT_OG_IMAGE,
          },
        },
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': seo.canonicalUrl,
        },
      },
    ],
  };
};
