import React, { useLayoutEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import {
  DEFAULT_OG_IMAGE,
  normalizeCanonicalUrl,
  resolveAbsoluteUrl,
  safeJsonLdStringify,
} from '../utils/seo';

const SINGLETON_META_NAMES = new Set([
  'description',
  'keywords',
  'robots',
  'googlebot',
  'twitter:card',
  'twitter:url',
  'twitter:title',
  'twitter:description',
  'twitter:image',
  'twitter:image:alt',
]);

const SINGLETON_META_PROPERTIES = new Set([
  'og:site_name',
  'og:type',
  'og:url',
  'og:title',
  'og:description',
  'og:image',
  'og:image:secure_url',
  'og:image:type',
  'og:image:width',
  'og:image:height',
  'og:image:alt',
  'article:published_time',
  'article:author',
]);

/**
 * Ensures React 19 hoisted <Helmet> tags cleanly replace any pre-existing
 * static/Edge SEO tags in document.head rather than duplicating them.
 */
export const syncManagedHeadTags = () => {
  if (typeof document === 'undefined' || !document.head) return;
  const head = document.head;

  // 1. Remove pre-rendered static / Edge-injected SEO tags once React has rendered
  head.querySelectorAll('[data-seo-static="true"]').forEach((node) => {
    node.parentNode?.removeChild(node);
  });

  // 2. Deduplicate <title> (keep only the latest React-managed title)
  const titles = Array.from(head.querySelectorAll('title'));
  if (titles.length > 1) {
    const keeper =
      titles.filter((el) => el.hasAttribute('data-rh')).pop() || titles[titles.length - 1];
    titles.forEach((el) => {
      if (el !== keeper) el.parentNode?.removeChild(el);
    });
  }

  // 3. Deduplicate <link rel="canonical">
  const canonicals = Array.from(head.querySelectorAll('link[rel="canonical"]'));
  if (canonicals.length > 1) {
    const keeper =
      canonicals.filter((el) => el.hasAttribute('data-rh')).pop() ||
      canonicals[canonicals.length - 1];
    canonicals.forEach((el) => {
      if (el !== keeper) el.parentNode?.removeChild(el);
    });
  }

  // 4. Deduplicate singleton <meta name="..."> tags
  SINGLETON_META_NAMES.forEach((name) => {
    const matches = Array.from(head.querySelectorAll(`meta[name="${name}"]`));
    if (matches.length > 1) {
      const keeper =
        matches.filter((el) => el.hasAttribute('data-rh')).pop() ||
        matches[matches.length - 1];
      matches.forEach((el) => {
        if (el !== keeper) el.parentNode?.removeChild(el);
      });
    }
  });

  // 5. Deduplicate singleton <meta property="..."> tags
  SINGLETON_META_PROPERTIES.forEach((prop) => {
    const matches = Array.from(head.querySelectorAll(`meta[property="${prop}"]`));
    if (matches.length > 1) {
      const keeper =
        matches.filter((el) => el.hasAttribute('data-rh')).pop() ||
        matches[matches.length - 1];
      matches.forEach((el) => {
        if (el !== keeper) el.parentNode?.removeChild(el);
      });
    }
  });
};

export const ManagedHelmet: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  useLayoutEffect(() => {
    syncManagedHeadTags();
  });

  return <Helmet>{children}</Helmet>;
};

interface SEOProps {
  title: string;
  description: string;
  image?: string;
  imageAlt?: string;
  imageWidth?: string | number;
  imageHeight?: string | number;
  imageType?: string;
  url: string;
  type?: 'website' | 'article' | 'profile';
  keywords?: string;
  author?: string;
  publishDate?: string;
  structuredData?: any;
  noindex?: boolean;
}

export const SEO: React.FC<SEOProps> = ({
  title,
  description,
  image,
  imageAlt,
  imageWidth,
  imageHeight,
  imageType,
  url,
  type = 'website',
  keywords,
  author = 'Mwabonje',
  publishDate,
  structuredData: customStructuredData,
  noindex = false,
}) => {
  const canonicalUrl = normalizeCanonicalUrl(url);
  const resolvedImage = resolveAbsoluteUrl(image, DEFAULT_OG_IMAGE);
  const resolvedImageAlt = imageAlt || title;

  const defaultStructuredData =
    type === 'article'
      ? {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: title,
          image: resolvedImage ? [resolvedImage] : [],
          datePublished: publishDate,
          author: {
            '@type': 'Person',
            name: author,
            url: 'https://mwabonje.co.ke',
          },
          publisher: {
            '@type': 'Organization',
            name: 'Mwabonje Photography',
            logo: {
              '@type': 'ImageObject',
              url: DEFAULT_OG_IMAGE,
            },
          },
          description,
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': canonicalUrl,
          },
        }
      : {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: title,
          description,
          url: canonicalUrl,
          image: resolvedImage,
        };

  const finalStructuredData = customStructuredData || defaultStructuredData;

  return (
    <ManagedHelmet>
      <title data-rh="true">{title}</title>
      <meta name="description" content={description} data-rh="true" />
      {keywords && <meta name="keywords" content={keywords} data-rh="true" />}

      {noindex && (
        <meta name="robots" content="noindex, nofollow, noarchive, nosnippet" data-rh="true" />
      )}
      {noindex && (
        <meta name="googlebot" content="noindex, nofollow, noarchive, nosnippet" data-rh="true" />
      )}

      {!noindex && <link rel="canonical" href={canonicalUrl} data-rh="true" />}
      {!noindex && <meta property="og:site_name" content="Mwabonje Photography" data-rh="true" />}
      {!noindex && <meta property="og:type" content={type} data-rh="true" />}
      {!noindex && <meta property="og:url" content={canonicalUrl} data-rh="true" />}
      {!noindex && <meta property="og:title" content={title} data-rh="true" />}
      {!noindex && <meta property="og:description" content={description} data-rh="true" />}
      {!noindex && resolvedImage && (
        <meta property="og:image" content={resolvedImage} data-rh="true" />
      )}
      {!noindex && resolvedImage && resolvedImage.startsWith('https://') && (
        <meta property="og:image:secure_url" content={resolvedImage} data-rh="true" />
      )}
      {!noindex && resolvedImage && imageType && (
        <meta property="og:image:type" content={imageType} data-rh="true" />
      )}
      {!noindex && imageWidth && (
        <meta property="og:image:width" content={String(imageWidth)} data-rh="true" />
      )}
      {!noindex && imageHeight && (
        <meta property="og:image:height" content={String(imageHeight)} data-rh="true" />
      )}
      {!noindex && resolvedImage && (
        <meta property="og:image:alt" content={resolvedImageAlt} data-rh="true" />
      )}
      {!noindex && type === 'article' && publishDate && (
        <meta property="article:published_time" content={publishDate} data-rh="true" />
      )}
      {!noindex && type === 'article' && author && (
        <meta property="article:author" content={author} data-rh="true" />
      )}
      {!noindex && <meta name="twitter:card" content="summary_large_image" data-rh="true" />}
      {!noindex && <meta name="twitter:url" content={canonicalUrl} data-rh="true" />}
      {!noindex && <meta name="twitter:title" content={title} data-rh="true" />}
      {!noindex && <meta name="twitter:description" content={description} data-rh="true" />}
      {!noindex && resolvedImage && (
        <meta name="twitter:image" content={resolvedImage} data-rh="true" />
      )}
      {!noindex && resolvedImage && (
        <meta name="twitter:image:alt" content={resolvedImageAlt} data-rh="true" />
      )}
      {!noindex && (
        <script type="application/ld+json" data-rh="true">
          {safeJsonLdStringify(finalStructuredData)}
        </script>
      )}
    </ManagedHelmet>
  );
};
