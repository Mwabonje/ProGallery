import { Context } from "@netlify/edge-functions";
import {
  CANONICAL_ORIGIN,
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_ALT,
  STATIC_PAGE_SEO,
  isBlogPostPubliclyIndexable,
  resolveBlogSeo,
} from "../../utils/seo.ts";
import { injectBlogSsrIntoHtml } from "../../utils/blogSsr.ts";
import { fetchGallerySocialPreview } from "../../utils/gallerySeo.ts";
import { fetchProjectSocialPreview } from "../../utils/projectSeo.ts";

const escapeHtml = (val: string): string =>
  val.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const escapeAttr = (val: string): string =>
  val
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/**
 * Strips all existing SEO head tags that are dynamically managed per route
 * so exactly one canonical, title, description, OG, Twitter, or robots set exists.
 */
const stripManagedSeoTags = (
  targetHtml: string,
  stripStaticJsonLd: boolean = false
): string => {
  let out = targetHtml;
  out = out.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "");
  out = out.replace(/<link\b[^>]*\brel=["']canonical["'][^>]*>/gi, "");
  out = out.replace(
    /<meta\b[^>]*\bname=["'](?:description|robots|googlebot|twitter:card|twitter:url|twitter:title|twitter:description|twitter:image|twitter:image:alt)["'][^>]*>/gi,
    ""
  );
  out = out.replace(
    /<meta\b[^>]*\bproperty=["'](?:og:site_name|og:title|og:description|og:type|og:url|og:image|og:image:secure_url|og:image:type|og:image:width|og:image:height|og:image:alt|article:published_time|article:author)["'][^>]*>/gi,
    ""
  );
  if (stripStaticJsonLd) {
    out = out.replace(
      /<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*\bdata-seo-static=["']true["'][^>]*>[\s\S]*?<\/script>/gi,
      ""
    );
  }
  return out;
};

interface HeadMetaOptions {
  title: string;
  description: string;
  url?: string;
  canonicalUrl?: string;
  image?: string;
  imageAlt?: string;
  imageWidth?: string;
  imageHeight?: string;
  imageType?: string;
  type?: string;
  noindex?: boolean;
  allowSocialPreview?: boolean;
  replaceStaticJsonLd?: boolean;
}

const injectManagedSeoTags = (targetHtml: string, opts: HeadMetaOptions): string => {
  const cleaned = stripManagedSeoTags(targetHtml, Boolean(opts.replaceStaticJsonLd));
  const lines: string[] = [
    `  <title data-rh="true" data-seo-static="true">${escapeHtml(opts.title)}</title>`,
    `  <meta name="description" content="${escapeAttr(opts.description)}" data-rh="true" data-seo-static="true" />`,
  ];

  if (opts.noindex) {
    lines.push(
      `  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet" data-rh="true" data-seo-static="true" />`,
      `  <meta name="googlebot" content="noindex, nofollow, noarchive, nosnippet" data-rh="true" data-seo-static="true" />`
    );
  }

  if (!opts.noindex || opts.allowSocialPreview) {
    const canonical = opts.canonicalUrl || opts.url || `${CANONICAL_ORIGIN}/`;
    const image = opts.image || DEFAULT_OG_IMAGE;
    const imageAlt = opts.imageAlt || opts.title || DEFAULT_OG_IMAGE_ALT;
    const type = opts.type || "website";

    if (!opts.noindex) {
      lines.push(
        `  <link rel="canonical" href="${escapeAttr(canonical)}" data-rh="true" data-seo-static="true" />`
      );
    }

    lines.push(
      `  <meta property="og:site_name" content="Mwabonje Photography" data-rh="true" data-seo-static="true" />`,
      `  <meta property="og:type" content="${escapeAttr(type)}" data-rh="true" data-seo-static="true" />`,
      `  <meta property="og:url" content="${escapeAttr(canonical)}" data-rh="true" data-seo-static="true" />`,
      `  <meta property="og:title" content="${escapeAttr(opts.title)}" data-rh="true" data-seo-static="true" />`,
      `  <meta property="og:description" content="${escapeAttr(opts.description)}" data-rh="true" data-seo-static="true" />`,
      `  <meta property="og:image" content="${escapeAttr(image)}" data-rh="true" data-seo-static="true" />`
    );

    if (image.startsWith("https://")) {
      lines.push(
        `  <meta property="og:image:secure_url" content="${escapeAttr(image)}" data-rh="true" data-seo-static="true" />`
      );
    }
    if (opts.imageType) {
      lines.push(
        `  <meta property="og:image:type" content="${escapeAttr(opts.imageType)}" data-rh="true" data-seo-static="true" />`
      );
    }
    if (opts.imageWidth) {
      lines.push(
        `  <meta property="og:image:width" content="${escapeAttr(opts.imageWidth)}" data-rh="true" data-seo-static="true" />`
      );
    }
    if (opts.imageHeight) {
      lines.push(
        `  <meta property="og:image:height" content="${escapeAttr(opts.imageHeight)}" data-rh="true" data-seo-static="true" />`
      );
    }

    lines.push(
      `  <meta property="og:image:alt" content="${escapeAttr(imageAlt)}" data-rh="true" data-seo-static="true" />`,
      `  <meta name="twitter:card" content="summary_large_image" data-rh="true" data-seo-static="true" />`,
      `  <meta name="twitter:url" content="${escapeAttr(canonical)}" data-rh="true" data-seo-static="true" />`,
      `  <meta name="twitter:title" content="${escapeAttr(opts.title)}" data-rh="true" data-seo-static="true" />`,
      `  <meta name="twitter:description" content="${escapeAttr(opts.description)}" data-rh="true" data-seo-static="true" />`,
      `  <meta name="twitter:image" content="${escapeAttr(image)}" data-rh="true" data-seo-static="true" />`,
      `  <meta name="twitter:image:alt" content="${escapeAttr(imageAlt)}" data-rh="true" data-seo-static="true" />`
    );

    if (opts.replaceStaticJsonLd && !opts.noindex) {
      const jsonLd = JSON.stringify({
        "@context": "https://schema.org",
        "@type": type === "article" ? "Article" : "CollectionPage",
        name: opts.title,
        headline: opts.title,
        description: opts.description,
        url: canonical,
        image: [image],
      }).replace(/</g, "\\u003c");
      lines.push(
        `  <script type="application/ld+json" data-seo-static="true">${jsonLd}</script>`
      );
    }
  }

  const block = `${lines.join("\n")}\n</head>`;
  // Function replacer avoids special "$" pattern substitution (e.g. "$500" in blog titles/excerpts)
  return cleaned.replace(/<\/head>/i, () => block);
};

export default async (request: Request, context: Context) => {
  const url = new URL(request.url);
  const path = url.pathname;

  // Canonical Domain Consolidation: 301 redirect legacy netlify hostname to mwabonje.co.ke
  if (url.hostname === "mwabonje.netlify.app") {
    return Response.redirect(`${CANONICAL_ORIGIN}${path}${url.search}`, 301);
  }

  // Fast bypass for API endpoints, Netlify internal functions, and static files
  if (
    path === "/api" ||
    path.startsWith("/api/") ||
    path.startsWith("/.netlify/") ||
    path.startsWith("/assets/") ||
    path === "/robots.txt" ||
    path === "/sitemap.xml" ||
    path.endsWith(".xml") ||
    path.endsWith(".txt") ||
    path.endsWith(".json") ||
    path.endsWith(".webmanifest")
  ) {
    return context.next();
  }

  // Fetch the original HTML response
  const response = await context.next();
  const contentType = response.headers.get("content-type");
  if (!contentType || !contentType.includes("text/html")) {
    return response;
  }

  let html = await response.text();

  const isUUID = /^\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(path);
  const isProtectedAdminRoute =
    path.startsWith("/dashboard") || path.startsWith("/admin") || path.startsWith("/login");
  const isPrivateGalleryRoute =
    path.startsWith("/g/") || path.startsWith("/gallery/") || isUUID;

  const cleanPath = path === "/" ? "/" : path.replace(/\/+$/, "");
  const isBlogPostRoute = cleanPath.startsWith("/blog/") && cleanPath !== "/blog";
  const isBlogIndex = cleanPath === "/blog";
  const isProjectDetailRoute = cleanPath.startsWith("/projects/") && cleanPath !== "/projects";
  const isProjectsIndex = cleanPath === "/projects";
  const isAboutRoute = cleanPath === "/about";
  const isFaqRoute = cleanPath === "/faq";
  const isHomeRoute = cleanPath === "/" || cleanPath === "";

  // @ts-ignore
  const supabaseUrl = Netlify.env.get("VITE_SUPABASE_URL") || "https://bdaqtpyzqutelkdgcoex.supabase.co";
  // @ts-ignore
  const supabaseKey = Netlify.env.get("VITE_SUPABASE_ANON_KEY") || "sb_publishable_aQY9i_vVRwG-CEWB2Nz4lQ_GwtLYqib";

  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };

  const responseHeaders = new Headers(response.headers);

  try {
    if (isPrivateGalleryRoute || isProtectedAdminRoute) {
      responseHeaders.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
      responseHeaders.set("Cache-Control", "private, no-cache, no-store, must-revalidate");

      const isAdminGalleryManager = path.startsWith("/gallery/");
      const isDisplay = path.includes("/display");

      if (!isProtectedAdminRoute && !isAdminGalleryManager && !isDisplay) {
        const preview = await fetchGallerySocialPreview({
          supabaseUrl,
          supabaseKey,
          path: cleanPath,
          subQuery: url.searchParams.get("sub"),
        });
        if (preview) {
          html = injectManagedSeoTags(html, {
            title: preview.title,
            description: preview.description,
            canonicalUrl: preview.canonicalUrl,
            image: preview.image,
            imageAlt: preview.imageAlt,
            imageWidth: preview.imageWidth,
            imageHeight: preview.imageHeight,
            noindex: true,
            allowSocialPreview: preview.allowSocialPreview,
          });
        } else {
          html = injectManagedSeoTags(html, {
            title: "Private Client Gallery | Mwabonje",
            description: "Private client delivery gallery.",
            noindex: true,
          });
        }
      } else {
        const genericTitle = isProtectedAdminRoute || isAdminGalleryManager
          ? path.startsWith("/login")
            ? "Photographer Portal | Mwabonje"
            : "Dashboard | Mwabonje"
          : isDisplay
          ? "Live Display | Mwabonje"
          : "Private Client Gallery | Mwabonje";
        const genericDescription = isProtectedAdminRoute || isAdminGalleryManager
          ? "Mwabonje Photographer Portal"
          : isDisplay
          ? "Live gallery display."
          : "Private client delivery gallery.";

        html = injectManagedSeoTags(html, {
          title: genericTitle,
          description: genericDescription,
          noindex: true,
        });
      }
    } else if (isBlogPostRoute) {
      const slug = decodeURIComponent(cleanPath.split("/").pop() || "");
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      let handled = false;

      try {
        const res = await fetch(
          `${supabaseUrl}/rest/v1/blogs?slug=eq.${encodeURIComponent(
            slug
          )}&select=id,slug,title,excerpt,content,date,author,cover_image,category,tags,seo_title,seo_description,status&limit=1`,
          { headers, signal: controller.signal }
        );

        if (res.ok) {
          const posts = await res.json();
          if (Array.isArray(posts) && posts.length > 0) {
            const post = posts[0];
            if (isBlogPostPubliclyIndexable(post)) {
              const { html: ssrHtml, seo } = injectBlogSsrIntoHtml(html, post);
              html = injectManagedSeoTags(ssrHtml, {
                title: seo.title,
                description: seo.description,
                canonicalUrl: seo.canonicalUrl,
                image: seo.image,
                imageAlt: seo.imageAlt,
                imageWidth: "1200",
                imageHeight: "630",
                type: "article",
              });
              responseHeaders.delete("X-Robots-Tag");
              responseHeaders.set(
                "Cache-Control",
                "public, max-age=60, s-maxage=300, stale-while-revalidate=60"
              );
              handled = true;
            }
          }
        }
      } catch (blogFetchErr) {
        console.warn("Edge blog SSR fetch failed/timed out:", blogFetchErr);
      } finally {
        clearTimeout(timeoutId);
      }

      if (!handled) {
        // Missing slug, draft/future-scheduled post, or failed/timed-out fetch:
        // fail safely with noindex and never cache stale or unpublished content.
        responseHeaders.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
        responseHeaders.set("Cache-Control", "private, no-cache, no-store, must-revalidate");
        html = injectManagedSeoTags(html, {
          title: "Post Not Found | Mwabonje",
          description: "Post not found",
          noindex: true,
        });
      }
    } else if (isProjectDetailRoute || isProjectsIndex) {
      const slug = isProjectDetailRoute
        ? decodeURIComponent(cleanPath.split("/").pop() || "")
        : null;
      const preview = await fetchProjectSocialPreview({
        supabaseUrl,
        supabaseKey,
        slug,
      });

      if (preview) {
        if (preview.noindex) {
          responseHeaders.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
          responseHeaders.set("Cache-Control", "private, no-cache, no-store, must-revalidate");
        } else {
          responseHeaders.delete("X-Robots-Tag");
          responseHeaders.set(
            "Cache-Control",
            "public, max-age=60, s-maxage=300, stale-while-revalidate=60"
          );
        }
        html = injectManagedSeoTags(html, {
          title: preview.title,
          description: preview.description,
          canonicalUrl: preview.canonicalUrl,
          image: preview.image,
          imageAlt: preview.imageAlt,
          imageWidth: preview.imageWidth,
          imageHeight: preview.imageHeight,
          imageType: preview.imageType,
          type: preview.type,
          noindex: preview.noindex,
          replaceStaticJsonLd: true,
        });
      } else if (isProjectDetailRoute) {
        responseHeaders.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
        responseHeaders.set("Cache-Control", "private, no-cache, no-store, must-revalidate");
        html = injectManagedSeoTags(html, {
          title: "Project Not Found | Mwabonje Photography",
          description: "This project is unavailable or has not been published.",
          noindex: true,
          replaceStaticJsonLd: true,
        });
      }
    } else if (isAboutRoute) {
      html = injectManagedSeoTags(html, {
        ...STATIC_PAGE_SEO.about,
        canonicalUrl: STATIC_PAGE_SEO.about.url,
        imageWidth: "1200",
        imageHeight: "630",
      });
    } else if (isFaqRoute) {
      html = injectManagedSeoTags(html, {
        ...STATIC_PAGE_SEO.faq,
        canonicalUrl: STATIC_PAGE_SEO.faq.url,
      });
    } else if (isBlogIndex) {
      html = injectManagedSeoTags(html, {
        ...STATIC_PAGE_SEO.blog,
        canonicalUrl: STATIC_PAGE_SEO.blog.url,
        imageWidth: "1200",
        imageHeight: "630",
      });
    } else if (isHomeRoute) {
      html = injectManagedSeoTags(html, {
        ...STATIC_PAGE_SEO.home,
        canonicalUrl: STATIC_PAGE_SEO.home.url,
        imageWidth: "1200",
        imageHeight: "630",
      });
    } else {
      // Public portfolio collections (/:galleryId, /:galleryId/:subGallerySlug) or slug-based client galleries
      const preview = await fetchGallerySocialPreview({
        supabaseUrl,
        supabaseKey,
        path: cleanPath,
        subQuery: url.searchParams.get("sub"),
      });

      if (preview) {
        if (preview.noindex) {
          responseHeaders.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
          responseHeaders.set("Cache-Control", "private, no-cache, no-store, must-revalidate");
        } else {
          responseHeaders.delete("X-Robots-Tag");
          responseHeaders.set(
            "Cache-Control",
            "public, max-age=60, s-maxage=300, stale-while-revalidate=60"
          );
        }

        html = injectManagedSeoTags(html, {
          title: preview.title,
          description: preview.description,
          canonicalUrl: preview.canonicalUrl,
          image: preview.image,
          imageAlt: preview.imageAlt,
          imageWidth: preview.imageWidth,
          imageHeight: preview.imageHeight,
          noindex: preview.noindex,
          allowSocialPreview: preview.allowSocialPreview,
        });
      } else {
        html = injectManagedSeoTags(html, {
          ...STATIC_PAGE_SEO.home,
          canonicalUrl: `${CANONICAL_ORIGIN}${cleanPath}`,
        });
      }
    }
  } catch (e) {
    console.error("OG injection error:", e);
  }

  return new Response(html, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
  });
};