import { sanitizeBlogHtmlForEdge } from "./blogHtmlSanitizer.ts";
import {
  buildBlogStructuredData,
  calculateArticleReadingTime,
  formatArticleDateUtc,
  parseArticleCategories,
  resolveBlogSeo,
  safeJsonLdStringify,
} from "./seo.ts";

export interface SerializedBlogPayload {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  date: string;
  author: string;
  cover_image: string;
  category: string;
  tags: string[];
  seo_title?: string;
  seo_description?: string;
  status?: "draft" | "scheduled" | "published";
}

export const escapeHtmlText = (val: string): string =>
  String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

export const escapeHtmlAttr = (val: string): string =>
  String(val || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const ICON_SEARCH =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-search h-[17px] w-[17px]" aria-hidden="true"><path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle></svg>';

const ICON_MOON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-moon w-4 h-4 transition-transform duration-300 hover:-rotate-12" aria-hidden="true"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"></path></svg>';

const ICON_ARROW_UP_RIGHT_SM =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right h-3.5 w-3.5" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg>';

const ICON_ARROW_UP_RIGHT_JOURNAL =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right h-4 w-4 transition-transform duration-200 group-hover/journal:translate-x-0.5 group-hover/journal:-translate-y-0.5" aria-hidden="true"><path d="M7 7h10v10"></path><path d="M7 17 17 7"></path></svg>';

const ICON_CHEVRON_RIGHT_SM =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevron-right h-3 w-3" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg>';

const ICON_CHEVRON_RIGHT_CAT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevron-right h-3.5 w-3.5 transition-transform duration-200 group-hover/category:translate-x-1" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg>';

const ICON_LIST_SM =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-list h-4 w-4" aria-hidden="true"><path d="M3 5h.01"></path><path d="M3 12h.01"></path><path d="M3 19h.01"></path><path d="M8 5h13"></path><path d="M8 12h13"></path><path d="M8 19h13"></path></svg>';

const ICON_LIST_LG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-list h-5 w-5 text-[#0f172b]" aria-hidden="true"><path d="M3 5h.01"></path><path d="M3 12h.01"></path><path d="M3 19h.01"></path><path d="M8 5h13"></path><path d="M8 12h13"></path><path d="M8 19h13"></path></svg>';

const ICON_BOOKMARK =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-bookmark h-4 w-4" aria-hidden="true"><path d="M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z"></path></svg>';

const ICON_SHARE2_SM =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-share2 lucide-share-2 h-4 w-4" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"></line><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"></line></svg>';

const ICON_SHARE2_LG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-share2 lucide-share-2 w-5 h-5" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"></line><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"></line></svg>';

const ICON_COPY =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-copy w-3.5 h-3.5 text-[#0f172b]/60 dark:text-[#faf8f5]/60" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>';

const ICON_ARROW_RIGHT_AUTHOR =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-right h-3.5 w-3.5 transition-transform duration-200 group-hover/author:translate-x-1" aria-hidden="true"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg>';

const PINTEREST_SVG =
  '<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738.098.119.112.224.083.345-.09.375-.291 1.199-.334 1.357-.057.24-.19.291-.44.175-1.644-.766-2.671-3.169-2.671-5.102 0-4.156 3.019-7.973 8.709-7.973 4.572 0 8.125 3.259 8.125 7.614 0 4.544-2.864 8.2-6.84 8.2-1.336 0-2.591-.695-3.021-1.514l-.823 3.138c-.298 1.146-1.104 2.583-1.644 3.456C9.882 23.834 10.926 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z"></path></svg>';

const WHATSAPP_SHARE_SVG =
  '<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M12.004 2C6.479 2 2 6.48 2 12.006c0 1.91.536 3.738 1.554 5.32L2.09 22.09l4.908-1.42a9.96 9.96 0 0 0 5.006 1.34h.004c5.524 0 10.003-4.48 10.003-10.005 0-2.67-1.04-5.18-2.93-7.07A9.94 9.94 0 0 0 12.004 2zm5.834 14.195c-.244.686-1.417 1.31-1.954 1.393-.505.077-1.157.11-1.874-.12-.435-.14-1-.326-1.72-.638-3.04-1.315-5.02-4.385-5.17-4.587-.15-.202-1.233-1.64-1.233-3.13 0-1.49.78-2.222 1.057-2.525.277-.302.604-.378.805-.378.2 0 .403.002.58.01.187.01.436-.07.68.518.252.605.856 2.094.932 2.245.076.15.126.328.025.53-.1.201-.151.327-.302.503-.15.177-.318.394-.453.529-.151.15-.31.313-.134.614.177.302.784 1.293 1.68 2.092 1.152 1.026 2.122 1.344 2.424 1.494.302.152.479.127.655-.075.177-.202.756-.88 1.008-1.182.251-.303.503-.252.855-.126.353.126 2.238 1.057 2.62 1.25.38.192.633.287.726.448.093.161.093.931-.151 1.617z"></path></svg>';

const WHATSAPP_FLOAT_SVG =
  '<svg viewBox="0 0 24 24" class="h-6 w-6 sm:h-7 sm:w-7 fill-current drop-shadow-xs" xmlns="http://www.w3.org/2000/svg"><path d="M12.004 2C6.479 2 2 6.48 2 12.006c0 1.91.536 3.738 1.554 5.32L2.09 22.09l4.908-1.42a9.96 9.96 0 0 0 5.006 1.34h.004c5.524 0 10.003-4.48 10.003-10.005 0-2.67-1.04-5.18-2.93-7.07A9.94 9.94 0 0 0 12.004 2zm5.834 14.195c-.244.686-1.417 1.31-1.954 1.393-.505.077-1.157.11-1.874-.12-.435-.14-1-.326-1.72-.638-3.04-1.315-5.02-4.385-5.17-4.587-.15-.202-1.233-1.64-1.233-3.13 0-1.49.78-2.222 1.057-2.525.277-.302.604-.378.805-.378.2 0 .403.002.58.01.187.01.436-.07.68.518.252.605.856 2.094.932 2.245.076.15.126.328.025.53-.1.201-.151.327-.302.503-.15.177-.318.394-.453.529-.151.15-.31.313-.134.614.177.302.784 1.293 1.68 2.092 1.152 1.026 2.122 1.344 2.424 1.494.302.152.479.127.655-.075.177-.202.756-.88 1.008-1.182.251-.303.503-.252.855-.126.353.126 2.238 1.057 2.62 1.25.38.192.633.287.726.448.093.161.093.931-.151 1.617z"></path></svg>';

export const toSerializedBlogPayload = (raw: any): SerializedBlogPayload => {
  const tags = Array.isArray(raw?.tags)
    ? raw.tags.map((t: any) => String(t).trim()).filter(Boolean)
    : [];

  return {
    id: String(raw?.id || ""),
    slug: String(raw?.slug || "").trim(),
    title: String(raw?.title || ""),
    excerpt: String(raw?.excerpt || ""),
    content: String(raw?.content || ""),
    date: String(raw?.date || ""),
    author: String(raw?.author || "Mwabonje"),
    cover_image: String(raw?.cover_image || ""),
    category: String(raw?.category || ""),
    tags,
    seo_title: raw?.seo_title ? String(raw.seo_title) : undefined,
    seo_description: raw?.seo_description ? String(raw.seo_description) : undefined,
    status: raw?.status || "published",
  };
};

export const renderBlogPostAppHtml = (post: SerializedBlogPayload): string => {
  const categories = parseArticleCategories(post.category);
  const readingTime = calculateArticleReadingTime(post.content);
  const formattedDate = formatArticleDateUtc(post.date);
  const authorName = post.author || "Mwabonje";
  const authorInitial = authorName.slice(0, 1).toUpperCase();
  const sanitizedContent = sanitizeBlogHtmlForEdge(post.content);
  const structuredDataJson = safeJsonLdStringify(buildBlogStructuredData(post));

  const toasterHtml =
    '<section aria-label="Notifications alt+T" tabindex="-1" aria-live="polite" aria-relevant="additions text" aria-atomic="false"></section>';

  const coverImageHtml = post.cover_image
    ? `<div class="aspect-video w-full rounded-2xl overflow-hidden shadow-md bg-[#E6DFC6]/40 dark:bg-white/5"><img src="${escapeHtmlAttr(
        post.cover_image
      )}" alt="${escapeHtmlAttr(
        post.title
      )}" class="w-full h-full object-cover" loading="eager" fetchpriority="high" decoding="async" width="1800" height="1012"/></div>`
    : "";

  const categoryBadgeHtml =
    categories.length > 0
      ? `<div class="inline-flex rounded-md bg-[#1F1714] dark:bg-[#faf8f5] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#faf8f5] dark:text-[#0f172b]">${escapeHtmlText(
          categories[0]
        )}</div>`
      : "";

  const excerptHtml = post.excerpt
    ? `<p class="text-base text-[#6D635D] dark:text-[#faf8f5]/75 italic leading-relaxed">${escapeHtmlText(
        post.excerpt
      )}</p>`
    : "";

  const tagsHtml =
    post.tags && post.tags.length > 0
      ? `<div class="mt-10 flex flex-wrap items-center gap-2 border-t border-[#0f172b]/15 pt-6 dark:border-[#faf8f5]/15"><span class="mr-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#0f172b]/65">Filed under</span>${post.tags
          .map(
            (tag) =>
              `<span class="rounded-full border border-[#0f172b]/20 px-3 py-1 text-[11px] text-[#0f172b] dark:border-[#faf8f5]/20 dark:text-[#faf8f5]/80">${escapeHtmlText(
                tag
              )}</span>`
          )
          .join("")}</div>`
      : "";

  const socialShareCardHtml = `<div class="my-12 rounded-2xl border border-[#0f172b]/15 bg-[#0f172b]/[0.04] p-6 text-center shadow-sm not-prose sm:p-8 dark:border-[#faf8f5]/15 dark:bg-[#faf8f5]/[0.05]"><div class="w-10 h-10 rounded-full bg-[#0f172b] text-[#faf8f5] dark:bg-[#faf8f5] dark:text-[#0f172b] flex items-center justify-center mx-auto">${ICON_SHARE2_LG}</div><div class="max-w-md mx-auto space-y-1"><h3 class="text-lg font-bold text-[#050505] dark:text-[#faf8f5] font-serif">Found inspiration in this story?</h3><p class="text-xs text-[#0f172b]/75 dark:text-[#faf8f5]/70 leading-relaxed">Save these visual details to your wedding Pinterest board, or share directly with your partner &amp; wedding planner.</p></div><div class="flex flex-wrap items-center justify-center gap-2.5 pt-2"><button type="button" class="px-4 py-2 rounded-full bg-[#0f172b] hover:bg-[#050505] text-[#faf8f5] text-xs font-bold flex items-center gap-2 shadow-xs transition-transform active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] focus-visible:ring-offset-2">${PINTEREST_SVG}<span>Save to Pinterest</span></button><button type="button" class="px-4 py-2 rounded-full bg-[#0f172b] hover:bg-[#050505] text-[#faf8f5] text-xs font-bold flex items-center gap-2 shadow-xs transition-transform active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] focus-visible:ring-offset-2">${WHATSAPP_SHARE_SVG}<span>Share via WhatsApp</span></button><button type="button" class="px-3.5 py-2 rounded-full bg-[#faf8f5] dark:bg-[#0f172b] hover:bg-[#0f172b]/[0.06] dark:hover:bg-[#faf8f5]/[0.08] text-[#0f172b] dark:text-[#faf8f5] border border-[#0f172b]/20 dark:border-[#faf8f5]/20 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] focus-visible:ring-offset-2">${ICON_COPY}<span>Copy Link</span></button></div></div>`;

  const ctaCoverHtml = post.cover_image
    ? `<img src="${escapeHtmlAttr(post.cover_image)}" alt="" class="absolute inset-0 h-full w-full object-cover opacity-25"/>`
    : "";

  const categoriesCardHtml =
    categories.length > 0
      ? `<section class="rounded-2xl border border-[#0f172b]/15 bg-[#faf8f5] p-5 dark:border-[#faf8f5]/15 dark:bg-[#faf8f5]/[0.04]"><h2 class="mb-3 font-editorial text-xl font-semibold text-[#050505] dark:text-[#faf8f5]">Categories</h2><div class="space-y-1">${categories
          .map(
            (cat) =>
              `<a class="group/category -mx-2 flex items-center justify-between rounded-md border-b border-[#0f172b]/15 px-2 py-2 text-xs text-[#0f172b] transition-colors duration-200 last:border-0 hover:bg-[#003223]/[0.045] hover:text-[#003223] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] dark:border-[#faf8f5]/15 dark:text-[#faf8f5]/80 dark:hover:bg-[#faf8f5]/[0.07] dark:hover:text-[#8cc74f]" href="/blog?category=${encodeURIComponent(
                cat
              )}"><span>${escapeHtmlText(cat)}</span>${ICON_CHEVRON_RIGHT_CAT}</a>`
          )
          .join("")}</div></section>`
      : "";

  const articleHtml = `<article class="min-h-screen bg-[#F7F4EE] dark:bg-[#0f172b] text-[#1F1714] dark:text-[#faf8f5] transition-colors duration-300 lg:flex lg:h-screen lg:flex-col lg:overflow-hidden"><script type="application/ld+json" data-rh="true">${structuredDataJson}</script><header class="sticky top-0 z-50 shrink-0 border-b border-[#E6DFC6] bg-[#F7F4EE]/95 backdrop-blur-md dark:border-[#faf8f5]/15 dark:bg-[#0f172b]/95"><div class="mx-auto flex h-[58px] max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12"><a class="group flex shrink-0 flex-col leading-none text-[#050505] dark:text-[#faf8f5]" href="/"><span class="font-editorial text-[25px] font-bold uppercase tracking-[-0.04em]">MWABONJE</span></a><nav aria-label="Main navigation" class="hidden items-center gap-5 lg:flex xl:gap-7"><a class="py-2 text-[11px] sm:text-xs font-semibold tracking-widest uppercase text-[#0f172b] hover:text-[#050505] dark:text-[#faf8f5]/85 dark:hover:text-white" href="/">Home</a><a class="py-2 text-[11px] sm:text-xs font-semibold tracking-widest uppercase text-[#0f172b] hover:text-[#050505] dark:text-[#faf8f5]/85 dark:hover:text-white" href="/#work">Portfolio</a><a class="py-2 text-[11px] sm:text-xs font-semibold tracking-widest uppercase text-[#0f172b] hover:text-[#050505] dark:text-[#faf8f5]/85 dark:hover:text-white" href="/?category=FILMS#work">Films</a><a class="py-2 text-[11px] sm:text-xs font-bold tracking-widest uppercase border-b-2 border-[#0f172b] pb-0.5 text-[#0f172b] dark:border-[#faf8f5] dark:text-[#faf8f5]" href="/blog">Journal</a><a class="py-2 text-[11px] sm:text-xs font-semibold tracking-widest uppercase text-[#0f172b] hover:text-[#050505] dark:text-[#faf8f5]/85 dark:hover:text-white" href="/about">About</a><a class="py-2 text-[11px] sm:text-xs font-semibold tracking-widest uppercase text-[#0f172b] hover:text-[#050505] dark:text-[#faf8f5]/85 dark:hover:text-white" href="/faq">FAQ</a></nav><div class="flex shrink-0 items-center gap-2 sm:gap-3"><a aria-label="Search journal" class="hidden text-[#0f172b] hover:text-[#0f172b] dark:text-[#faf8f5]/85 sm:inline-flex" href="/blog">${ICON_SEARCH}</a><button aria-label="Switch to dark mode" title="Switch to dark mode" class="inline-flex items-center gap-2 p-2 rounded-full transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 focus-visible:ring-slate-900 text-[#0f172b] dark:text-[#faf8f5]"><span class="relative w-5 h-5 flex items-center justify-center">${ICON_MOON}</span></button><a href="https://mwabonjebooking.netlify.app/" target="_blank" rel="noopener noreferrer" class="inline-flex h-9 items-center gap-2 rounded-full bg-[#0f172b] px-5 text-[10px] font-semibold uppercase tracking-wider text-[#faf8f5] transition hover:bg-[#050505] sm:px-6">ENQUIRE ${ICON_ARROW_UP_RIGHT_SM}</a></div></div><nav aria-label="Mobile navigation" class="flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5 border-t border-[#0f172b]/15 px-2 py-0.5 lg:hidden dark:border-[#faf8f5]/15"><a class="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]/80" href="/">Home</a><a class="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]/80" href="/#work">Portfolio</a><a class="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]/80" href="/?category=FILMS#work">Films</a><a class="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] font-semibold uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]" href="/blog">Journal</a><a class="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]/80" href="/about">About</a><a class="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]/80" href="/faq">FAQ</a></nav></header><div class="mx-auto grid w-full max-w-[1280px] grid-cols-1 items-start gap-10 px-5 pb-20 pt-6 sm:px-8 sm:pt-8 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_285px] lg:items-stretch lg:gap-12 lg:overflow-hidden lg:px-10 lg:pb-0 lg:pt-10 xl:grid-cols-[minmax(0,1fr)_300px]"><section class="order-0 rounded-xl border border-[#0f172b]/15 bg-[#faf8f5] p-4 dark:border-[#faf8f5]/15 dark:bg-[#faf8f5]/[0.04] lg:hidden"><details><summary class="flex cursor-pointer list-none items-center justify-between gap-3 font-editorial text-lg font-semibold text-[#050505] dark:text-[#faf8f5]"><span class="flex items-center gap-2">${ICON_LIST_SM} On this page</span><span class="text-[10px] font-sans font-medium uppercase tracking-wider text-[#0f172b]/65 dark:text-[#faf8f5]/65">Contents</span></summary></details></section><main class="order-1 min-w-0 space-y-6 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:space-y-4"><div class="flex shrink-0 flex-wrap items-center justify-between gap-3"><nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-2 text-xs font-medium text-[#7A6E68] dark:text-[#faf8f5]/65"><a class="hover:text-[#1F1714] dark:hover:text-white transition-colors" href="/">Home</a>${ICON_CHEVRON_RIGHT_SM}<a class="hover:text-[#1F1714] dark:hover:text-white transition-colors" href="/blog">Journal</a>${ICON_CHEVRON_RIGHT_SM}<span class="text-[#1F1714] dark:text-[#faf8f5]">${escapeHtmlText(
    categories[0] || "Stories"
  )}</span></nav>${categoryBadgeHtml}</div><div class="min-w-0 space-y-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pb-20 lg:pr-3 lg:[scrollbar-width:thin] lg:[scrollbar-color:rgba(31,23,20,0.18)_transparent] dark:lg:[scrollbar-color:rgba(250,248,245,0.2)_transparent]">${coverImageHtml}<div class="space-y-3"><div class="flex flex-wrap items-center justify-between gap-3"><div class="flex flex-wrap items-center gap-3 text-xs text-[#7A6E68] dark:text-[#faf8f5]/65"><span>${escapeHtmlText(
    formattedDate
  )}</span><span>•</span><span>${escapeHtmlText(
    authorName
  )}</span><span>•</span><span>${readingTime} min read</span></div><div class="flex items-center gap-2 text-[#7A6E68] dark:text-[#faf8f5]/75"><button type="button" class="inline-flex min-h-8 items-center gap-1.5 rounded-full px-2 text-xs font-semibold transition-colors hover:bg-[#1F1714]/[0.06] hover:text-[#1F1714] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1714] dark:hover:bg-[#faf8f5]/[0.08] dark:hover:text-[#faf8f5] dark:focus-visible:ring-[#faf8f5]" aria-label="Print article">${ICON_BOOKMARK.replace(
    "h-4 w-4",
    "h-3.5 w-3.5"
  )}<span class="hidden sm:inline">Save / Print</span></button><span class="h-4 w-px bg-[#E6DFC6] dark:bg-[#faf8f5]/20"></span><span class="inline-flex min-h-8 items-center gap-1.5 rounded-full px-2 text-xs font-semibold">${ICON_SHARE2_SM.replace(
    "h-4 w-4",
    "h-3.5 w-3.5"
  )}Share</span></div></div><h1 class="text-3xl sm:text-4xl font-serif font-bold text-[#1F1714] dark:text-[#faf8f5] leading-tight">${escapeHtmlText(
    post.title
  )}</h1>${excerptHtml}</div><div id="article-rich-content" class="min-w-0 pt-4 border-t border-[#E6DFC6] dark:border-[#faf8f5]/15"><div class="relative w-full"><div class="blog-article-prose prose prose-stone dark:prose-invert prose-lg max-w-none prose-headings:font-serif prose-headings:font-bold prose-headings:text-[#1F1714] dark:prose-headings:text-[#faf8f5] prose-p:text-[#231A16] dark:prose-p:text-[#faf8f5]/85 prose-a:text-[#0f172b] dark:prose-a:text-[#faf8f5] hover:prose-a:text-[#050505] prose-img:rounded-2xl prose-img:w-full prose-img:object-cover prose-hr:border-[#E6DFC6] dark:prose-hr:border-[#faf8f5]/15 prose-li:text-[#231A16] dark:prose-li:text-[#faf8f5]/85 prose-strong:text-[#1F1714] dark:prose-strong:text-[#faf8f5] transition-colors">${sanitizedContent}</div></div></div>${tagsHtml}<div class="mt-8">${socialShareCardHtml}</div></div></main><aside class="order-2 min-w-0 space-y-5 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pb-20 lg:pr-1 lg:pt-0 lg:[scrollbar-width:thin] lg:[scrollbar-color:rgba(31,23,20,0.12)_transparent] dark:lg:[scrollbar-color:rgba(250,248,245,0.14)_transparent]"><section class="hidden rounded-xl border border-[#0f172b]/15 bg-[#faf8f5] p-4 shadow-[0_2px_10px_rgba(15,23,43,0.045)] dark:border-[#faf8f5]/15 dark:bg-[#faf8f5]/[0.04] lg:block lg:self-start"><div class="mb-4 flex items-center gap-3">${ICON_LIST_LG}<h2 class="font-editorial text-xl font-semibold text-[#050505] dark:text-[#faf8f5]">Table of Contents</h2></div><p class="text-xs leading-5 text-[#0f172b]/70 dark:text-[#faf8f5]/65">Section links will appear here when this story includes headings.</p></section><section class="rounded-2xl border border-[#0f172b]/15 bg-[#faf8f5] p-5 shadow-[0_2px_10px_rgba(15,23,43,0.045)] dark:border-[#faf8f5]/15 dark:bg-[#faf8f5]/[0.04]"><h2 class="mb-4 font-editorial text-xl font-semibold text-[#050505] dark:text-[#faf8f5]">About the Author</h2><div class="mb-4 flex items-center gap-3"><div class="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0f172b]/10 font-editorial text-xl text-[#0f172b] dark:bg-[#faf8f5]/10 dark:text-[#faf8f5]">${escapeHtmlText(
    authorInitial
  )}</div><div><p class="text-sm font-bold text-[#050505] dark:text-[#faf8f5]">${escapeHtmlText(
    authorName
  )}</p><p class="mt-1 text-xs text-[#0f172b]/70 dark:text-[#faf8f5]/65">Photographer &amp; Visual Storyteller</p></div></div><p class="text-xs leading-5 text-[#0f172b] dark:text-[#faf8f5]/80">A photographer and visual storyteller based on Kenya&#x27;s coast, creating people-centred imagery for weddings, travel, hospitality and lifestyle brands.</p><a class="group/author mt-4 inline-flex items-center gap-2 text-xs font-bold text-[#0f172b] transition-colors duration-200 hover:text-[#003223] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] focus-visible:ring-offset-4 dark:text-[#faf8f5] dark:hover:text-[#8cc74f]" href="/about">More about Mwabonje ${ICON_ARROW_RIGHT_AUTHOR}</a></section><section class="relative overflow-hidden rounded-2xl bg-[#0f172b] p-5 text-white">${ctaCoverHtml}<div class="absolute inset-0 bg-gradient-to-br from-[#050505]/85 to-[#0f172b]/80"></div><div class="relative"><span class="mb-3 block h-1 w-9 bg-[#faf8f5]"></span><h2 class="font-editorial text-2xl font-semibold leading-tight">Get Photography Stories &amp; Tips</h2><p class="mt-2 text-xs leading-5 text-[#faf8f5]/85">Explore new articles, coastal location guides and photography inspiration.</p><a class="group/journal mt-4 inline-flex items-center gap-2 rounded-lg bg-[#faf8f5] px-4 py-2.5 text-xs font-bold text-[#050505] transition-all duration-200 hover:bg-[#8cc74f] hover:text-[#003223] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f172b]" href="/blog">Explore the Journal ${ICON_ARROW_UP_RIGHT_JOURNAL}</a></div></section>${categoriesCardHtml}</aside></div></article>`;

  const whatsappFloatHtml = `<div class="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-3 z-50 flex-col items-end pointer-events-auto sm:bottom-7 sm:right-7 hidden sm:flex"><div class="flex items-center gap-3"><div class="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-full bg-white dark:bg-[#111722] border border-slate-200 dark:border-slate-700/80 shadow-lg text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer hover:bg-slate-50 dark:hover:bg-[#161f2e] transition-all hover:scale-[1.02] group"><span class="w-2 h-2 rounded-full bg-[#25D366] animate-pulse"></span><span>Chat with Mwabonje</span><span class="text-slate-400 group-hover:text-emerald-600 transition-colors">👋</span></div><button type="button" class="h-12 w-12 sm:h-14 sm:w-14 rounded-full flex items-center justify-center shadow-xl transition-all duration-300 cursor-pointer relative group bg-[#25D366] hover:bg-[#20bd5a] text-white hover:scale-110 active:scale-95 shadow-[#25D366]/30" aria-label="Open WhatsApp quick-chat" title="Chat with Mwabonje on WhatsApp"><span class="absolute -top-1 -right-1 flex h-3.5 w-3.5"><span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75"></span><span class="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-400 border-2 border-white dark:border-[#0b0f17]"></span></span>${WHATSAPP_FLOAT_SVG}</button></div></div>`;

  return `${toasterHtml}${articleHtml}${whatsappFloatHtml}`;
};

export const injectBlogSsrIntoHtml = (
  baseHtml: string,
  rawPost: any
): { html: string; seo: ReturnType<typeof resolveBlogSeo> } => {
  const post = toSerializedBlogPayload(rawPost);
  const seo = resolveBlogSeo(post);
  const rootInnerHtml = renderBlogPostAppHtml(post);
  const initialDataScript = `<script id="__INITIAL_BLOG_DATA__" type="application/json">${safeJsonLdStringify(
    post
  )}</script>`;

  const cleanSlugAttr = escapeHtmlAttr(post.slug);
  let out = baseHtml.replace(
    /<div\s+id=["']root["'][^>]*>\s*<\/div>/i,
    () => `<div id="root" data-ssr-blog="${cleanSlugAttr}">${rootInnerHtml}</div>\n    ${initialDataScript}`
  );

  // Fallback if root container did not match exact empty tag pattern
  if (!out.includes('id="__INITIAL_BLOG_DATA__"')) {
    out = out.replace(/<\/body>/i, () => `    ${initialDataScript}\n  </body>`);
  }

  return { html: out, seo };
};
