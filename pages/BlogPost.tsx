import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { calculateReadingTime, parseCategories } from '../utils/blogData';
import { BlogPost as BlogPostType } from '../types';
import { supabase } from '../services/supabase';
import { ArrowRight, ArrowUpRight, Clock3, List, Loader2, Share2, Bookmark, ChevronRight, Search } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';
import { SEO } from '../components/SEO';
import { BlogSocialShare } from '../components/BlogSocialShare';
import { BlogContentWithPinterest } from '../components/BlogContentWithPinterest';
import {
  buildBlogStructuredData,
  CANONICAL_ORIGIN,
  DEFAULT_OG_IMAGE,
  formatArticleDateUtc,
  isBlogPostPubliclyIndexable,
  resolveBlogSeo,
} from '../utils/seo';

interface TocItem {
  id: string;
  text: string;
  level: number;
}

const formatArticleDate = (date: string) => formatArticleDateUtc(date);

const readInitialBlogPost = (expectedSlug?: string): BlogPostType | null => {
  if (typeof document === 'undefined' || !expectedSlug) return null;
  const el = document.getElementById('__INITIAL_BLOG_DATA__');
  if (!el || !el.textContent) return null;
  try {
    const parsed = JSON.parse(el.textContent);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.slug !== 'string' ||
      parsed.slug !== expectedSlug ||
      typeof parsed.title !== 'string' ||
      typeof parsed.content !== 'string' ||
      !isBlogPostPubliclyIndexable(parsed)
    ) {
      return null;
    }
    return {
      ...parsed,
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    } as BlogPostType;
  } catch {
    return null;
  }
};

export const BlogPost: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const initialHydratedPost = useMemo(() => readInitialBlogPost(slug), [slug]);
  const hydratedSlugRef = useRef<string | null>(initialHydratedPost ? slug || null : null);
  const [post, setPost] = useState<BlogPostType | null>(initialHydratedPost);
  const [relatedPosts, setRelatedPosts] = useState<BlogPostType[]>([]);
  const [loading, setLoading] = useState<boolean>(!initialHydratedPost);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [tocItems, setTocItems] = useState<TocItem[]>([]);
  const [activeHeading, setActiveHeading] = useState('');
  const articleScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(scrollable > 0 ? (window.scrollY / scrollable) * 100 : 0);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (slug && hydratedSlugRef.current === slug && post && post.slug === slug) {
      hydratedSlugRef.current = null;
      supabase.rpc('update_blog_v', { blog_slug: slug }).then(({ error: viewError }) => {
        if (viewError) console.error(viewError);
      });
      fetchRelatedPosts(post);
      return;
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    articleScrollRef.current?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    setLoading(true);
    setPost(null);
    setRelatedPosts([]);
    if (slug) fetchPost();
    else setLoading(false);
  }, [slug]);

  useEffect(() => {
    if (!post) {
      setTocItems([]);
      setActiveHeading('');
      return;
    }

    let cancelled = false;
    let observer: MutationObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;
    let refreshFrame = 0;

    const buildTableOfContents = () => {
      if (cancelled) return;
      const container = document.getElementById('article-rich-content');
      if (!container) return;

      const headings = Array.from(container.querySelectorAll<HTMLElement>('h2'));

      const usedIds = new Set<string>();
      const items: TocItem[] = headings.reduce<TocItem[]>((result, heading, index) => {
        const text = (heading.textContent || '').replace(/\s+/g, ' ').trim();
        if (!text) return result;

        const baseId = text.toLowerCase().normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || `section-${index + 1}`;

        let id = heading.id || `article-${baseId}`;
        let suffix = 2;
        while (usedIds.has(id)) id = `article-${baseId}-${suffix++}`;
        usedIds.add(id);
        heading.id = id;
        const isDesktop = window.matchMedia('(min-width: 1024px)').matches;
        heading.style.scrollMarginTop = isDesktop ? '24px' : '100px';
        result.push({ id, text, level: 2 });
        return result;
      }, []);

      setTocItems(items);

      const isDesktop = window.matchMedia('(min-width: 1024px)').matches;
      const scrollRoot = isDesktop ? articleScrollRef.current : null;

      intersectionObserver?.disconnect();
      intersectionObserver = new IntersectionObserver((entries) => {
        const visible = entries
          .filter(entry => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveHeading(visible[0].target.id);
      }, { root: scrollRoot, rootMargin: '-10% 0px -75% 0px', threshold: 0 });

      headings.forEach(heading => intersectionObserver?.observe(heading));
    };

    const scheduleRefresh = () => {
      cancelAnimationFrame(refreshFrame);
      refreshFrame = requestAnimationFrame(buildTableOfContents);
    };

    // Observe the document from the outset so asynchronously rendered article HTML
    // is detected even when the content wrapper exists before its headings are inserted.
    observer = new MutationObserver(scheduleRefresh);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    scheduleRefresh();

    return () => {
      cancelled = true;
      cancelAnimationFrame(refreshFrame);
      observer?.disconnect();
      intersectionObserver?.disconnect();
    };
  }, [post?.id, post?.content]);

  const fetchRelatedPosts = async (targetPost: BlogPostType) => {
    try {
      const now = new Date();
      const isPublished = (item: BlogPostType) => isBlogPostPubliclyIndexable(item, now);

      let relatedData: BlogPostType[] = [];
      if (targetPost.tags?.length) {
        const { data: tagData, error: tagError } = await supabase
          .from('blogs').select('*').overlaps('tags', targetPost.tags).neq('id', targetPost.id);
        if (!tagError && tagData) relatedData = tagData;
      }

      if (!relatedData.length && targetPost.category) {
        const cats = parseCategories(targetPost.category);
        const { data: categoryData, error: categoryError } = await supabase
          .from('blogs').select('*').neq('id', targetPost.id).limit(30);
        if (!categoryError && categoryData) {
          relatedData = categoryData.filter(item =>
            cats.some(category => parseCategories(item.category).includes(category))
          );
        }
      }
      setRelatedPosts(relatedData.filter(isPublished).slice(0, 3));
    } catch (err) {
      console.error('Error fetching related posts:', err);
    }
  };

  const fetchPost = async () => {
    try {
      const { data, error } = await supabase.from('blogs').select('*').eq('slug', slug).single();
      if (error) throw error;

      const now = new Date();
      if (!data || !isBlogPostPubliclyIndexable(data, now)) {
        setPost(null);
        return;
      }

      setPost(data);
      supabase.rpc('update_blog_v', { blog_slug: slug }).then(({ error: viewError }) => {
        if (viewError) console.error(viewError);
      });

      await fetchRelatedPosts(data);
    } catch (err) {
      console.error('Error fetching blog post:', err);
      setPost(null);
    } finally {
      setLoading(false);
    }
  };

  const categories = useMemo(() => post ? parseCategories(post.category) : [], [post]);
  const blogSeo = post ? resolveBlogSeo(post) : null;
  const pageUrl = blogSeo ? blogSeo.canonicalUrl : `${CANONICAL_ORIGIN}/blog`;
  const pageTitle = blogSeo ? blogSeo.title : 'Post Not Found | Mwabonje';
  const seoDescription = blogSeo ? blogSeo.description : '';

  const articleSchema = post ? buildBlogStructuredData(post) : undefined;

  if (loading) {
    return <div className="min-h-screen bg-[#faf8f5] dark:bg-[#0f172b] flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-[#0f172b]" /></div>;
  }

  if (!post) {
    return (
      <div className="min-h-screen bg-[#faf8f5] dark:bg-[#0f172b] flex flex-col items-center justify-center p-8">
        <SEO title={pageTitle} description="Post not found" noindex={true} url={`${CANONICAL_ORIGIN}/blog`} />
        <h1 className="font-editorial text-4xl mb-5 text-[#050505] dark:text-[#faf8f5]">Story not found</h1>
        <button onClick={() => navigate('/blog')} className="text-sm text-[#0f172b] border-b border-[#0f172b] pb-1">Return to Journal</button>
      </div>
    );
  }

  return (
    <article className="min-h-screen bg-[#F7F4EE] dark:bg-[#0f172b] text-[#1F1714] dark:text-[#faf8f5] transition-colors duration-300 lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <SEO
        title={pageTitle}
        description={seoDescription}
        image={blogSeo?.image || DEFAULT_OG_IMAGE}
        imageAlt={blogSeo?.imageAlt || pageTitle}
        imageWidth={1200}
        imageHeight={630}
        url={pageUrl}
        type="article"
        keywords={post.tags?.join(', ')}
        author={post.author}
        publishDate={post.date}
        structuredData={articleSchema}
      />

      <header className="sticky top-0 z-50 shrink-0 border-b border-[#E6DFC6] bg-[#F7F4EE]/95 backdrop-blur-md dark:border-[#faf8f5]/15 dark:bg-[#0f172b]/95">
        <div className="mx-auto flex h-[58px] max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <Link to="/" className="group flex shrink-0 flex-col leading-none text-[#050505] dark:text-[#faf8f5]">
            <span className="font-editorial text-[25px] font-bold uppercase tracking-[-0.04em]">MWABONJE</span>
          </Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-5 lg:flex xl:gap-7">
            <Link to="/" className="py-2 text-[11px] sm:text-xs font-semibold tracking-widest uppercase text-[#0f172b] hover:text-[#050505] dark:text-[#faf8f5]/85 dark:hover:text-white">Home</Link>
            <Link to="/#work" className="py-2 text-[11px] sm:text-xs font-semibold tracking-widest uppercase text-[#0f172b] hover:text-[#050505] dark:text-[#faf8f5]/85 dark:hover:text-white">Portfolio</Link>
            <Link to="/?category=FILMS#work" className="py-2 text-[11px] sm:text-xs font-semibold tracking-widest uppercase text-[#0f172b] hover:text-[#050505] dark:text-[#faf8f5]/85 dark:hover:text-white">Films</Link>
            <Link to="/blog" className="py-2 text-[11px] sm:text-xs font-bold tracking-widest uppercase border-b-2 border-[#0f172b] pb-0.5 text-[#0f172b] dark:border-[#faf8f5] dark:text-[#faf8f5]">Journal</Link>
            <Link to="/about" className="py-2 text-[11px] sm:text-xs font-semibold tracking-widest uppercase text-[#0f172b] hover:text-[#050505] dark:text-[#faf8f5]/85 dark:hover:text-white">About</Link>
            <Link to="/faq" className="py-2 text-[11px] sm:text-xs font-semibold tracking-widest uppercase text-[#0f172b] hover:text-[#050505] dark:text-[#faf8f5]/85 dark:hover:text-white">FAQ</Link>
          </nav>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link to="/blog" aria-label="Search journal" className="hidden text-[#0f172b] hover:text-[#0f172b] dark:text-[#faf8f5]/85 sm:inline-flex"><Search className="h-[17px] w-[17px]" /></Link>
            <ThemeToggle className="text-[#0f172b] dark:text-[#faf8f5]" />
            <a href="https://mwabonjebooking.netlify.app/" target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-2 rounded-full bg-[#0f172b] px-5 text-[10px] font-semibold uppercase tracking-wider text-[#faf8f5] transition hover:bg-[#050505] sm:px-6">ENQUIRE <ArrowUpRight className="h-3.5 w-3.5" /></a>
          </div>
        </div>
        <nav aria-label="Mobile navigation" className="flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5 border-t border-[#0f172b]/15 px-2 py-0.5 lg:hidden dark:border-[#faf8f5]/15">
          <Link to="/" className="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]/80">Home</Link>
          <Link to="/#work" className="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]/80">Portfolio</Link>
          <Link to="/?category=FILMS#work" className="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]/80">Films</Link>
          <Link to="/blog" className="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] font-semibold uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]">Journal</Link>
          <Link to="/about" className="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]/80">About</Link>
          <Link to="/faq" className="inline-flex min-h-[38px] touch-manipulation items-center px-2 text-[10px] uppercase text-[#0f172b] transition-opacity active:opacity-60 dark:text-[#faf8f5]/80">FAQ</Link>
        </nav>
      </header>

      <div className="mx-auto grid w-full max-w-[1280px] grid-cols-1 items-start gap-10 px-5 pb-20 pt-6 sm:px-8 sm:pt-8 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_285px] lg:items-stretch lg:gap-12 lg:overflow-hidden lg:px-10 lg:pb-0 lg:pt-10 xl:grid-cols-[minmax(0,1fr)_300px]">
        
        <section className="order-0 rounded-xl border border-[#0f172b]/15 bg-[#faf8f5] p-4 dark:border-[#faf8f5]/15 dark:bg-[#faf8f5]/[0.04] lg:hidden">
          <details>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-editorial text-lg font-semibold text-[#050505] dark:text-[#faf8f5]">
              <span className="flex items-center gap-2"><List className="h-4 w-4" /> On this page</span>
              <span className="text-[10px] font-sans font-medium uppercase tracking-wider text-[#0f172b]/65 dark:text-[#faf8f5]/65">Contents</span>
            </summary>
            {tocItems.length > 0 && (
              <nav aria-label="Mobile table of contents" className="mt-3 grid gap-1 border-t border-[#0f172b]/15 pt-3 dark:border-[#faf8f5]/15">
                {tocItems.map((item, index) => (
                  <a key={item.id} href={`#${item.id}`} onClick={(event) => { event.preventDefault(); document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs leading-[1.6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f172b] dark:focus-visible:ring-[#faf8f5] ${activeHeading === item.id ? 'bg-[#0f172b]/[0.08] font-semibold text-[#050505] dark:bg-[#faf8f5]/[0.08] dark:text-[#faf8f5]' : 'text-[#0f172b] dark:text-[#faf8f5]/80'}`}>
                    <span className="w-5 shrink-0 text-right tabular-nums">{index + 1}.</span><span className="min-w-0 flex-1">{item.text.replace(/^\s*\d+[.)]\s*/, '')}</span>
                  </a>
                ))}
              </nav>
            )}
          </details>
        </section>

        <main className="order-1 min-w-0 space-y-6 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:space-y-4">
          {/* Breadcrumb & category badge kept subtly above the cover photo */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#7A6E68] dark:text-[#faf8f5]/65">
              <Link to="/" className="hover:text-[#1F1714] dark:hover:text-white transition-colors">Home</Link><ChevronRight className="h-3 w-3" />
              <Link to="/blog" className="hover:text-[#1F1714] dark:hover:text-white transition-colors">Journal</Link><ChevronRight className="h-3 w-3" />
              <span className="text-[#1F1714] dark:text-[#faf8f5]">{categories[0] || 'Stories'}</span>
            </nav>
            {categories.length > 0 && (
              <div className="inline-flex rounded-md bg-[#1F1714] dark:bg-[#faf8f5] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#faf8f5] dark:text-[#0f172b]">
                {categories[0]}
              </div>
            )}
          </div>

          <div
            ref={articleScrollRef}
            className="min-w-0 space-y-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pb-20 lg:pr-3 lg:[scrollbar-width:thin] lg:[scrollbar-color:rgba(31,23,20,0.18)_transparent] dark:lg:[scrollbar-color:rgba(250,248,245,0.2)_transparent]"
          >
          {/* Rounded cover image — matching Article Preview (no dark overlay or text on top) */}
          {post.cover_image && (
            <div className="aspect-video w-full rounded-2xl overflow-hidden shadow-md bg-[#E6DFC6]/40 dark:bg-white/5">
              <img
                src={post.cover_image}
                alt={post.title}
                className="w-full h-full object-cover"
                loading="eager"
                fetchPriority="high"
                decoding="async"
                width={1800}
                height={1012}
              />
            </div>
          )}

          {/* Meta row + Title + Italic Excerpt — matching Article Preview */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#7A6E68] dark:text-[#faf8f5]/65">
                <span>{formatArticleDate(post.date)}</span>
                <span>•</span>
                <span>{post.author || 'Mwabonje'}</span>
                <span>•</span>
                <span>{`${calculateReadingTime(post.content)} min read`}</span>
              </div>
              <div className="flex items-center gap-2 text-[#7A6E68] dark:text-[#faf8f5]/75">
                <button type="button" onClick={() => window.print()} className="inline-flex min-h-8 items-center gap-1.5 rounded-full px-2 text-xs font-semibold transition-colors hover:bg-[#1F1714]/[0.06] hover:text-[#1F1714] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1714] dark:hover:bg-[#faf8f5]/[0.08] dark:hover:text-[#faf8f5] dark:focus-visible:ring-[#faf8f5]" aria-label="Print article">
                  <Bookmark className="h-3.5 w-3.5" /><span className="hidden sm:inline">Save / Print</span>
                </button>
                <span className="h-4 w-px bg-[#E6DFC6] dark:bg-[#faf8f5]/20" />
                <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full px-2 text-xs font-semibold"><Share2 className="h-3.5 w-3.5" />Share</span>
              </div>
            </div>
            <h1 className="text-3xl sm:text-4xl font-serif font-bold text-[#1F1714] dark:text-[#faf8f5] leading-tight">
              {post.title}
            </h1>
            {post.excerpt && (
              <p className="text-base text-[#6D635D] dark:text-[#faf8f5]/75 italic leading-relaxed">
                {post.excerpt}
              </p>
            )}
          </div>

          <div id="article-rich-content" className="min-w-0 pt-4 border-t border-[#E6DFC6] dark:border-[#faf8f5]/15">
            <BlogContentWithPinterest content={post.content} postTitle={post.title} pageUrl={pageUrl} />
          </div>

          {post.tags?.length > 0 && (
            <div className="mt-10 flex flex-wrap items-center gap-2 border-t border-[#0f172b]/15 pt-6 dark:border-[#faf8f5]/15">
              <span className="mr-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#0f172b]/65">Filed under</span>
              {post.tags.map(tag => <span key={tag} className="rounded-full border border-[#0f172b]/20 px-3 py-1 text-[11px] text-[#0f172b] dark:border-[#faf8f5]/20 dark:text-[#faf8f5]/80">{tag}</span>)}
            </div>
          )}

          <div className="mt-8">
            <BlogSocialShare title={post.title} url={pageUrl} coverImage={post.cover_image} variant="card" />
          </div>

          {relatedPosts.length > 0 && (
            <section className="mt-14 border-t border-[#0f172b]/15 pt-9 dark:border-[#faf8f5]/15">
              <div className="mb-6 flex items-end justify-between gap-4">
                <div><p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#0f172b]">Continue exploring</p><h2 className="font-editorial text-3xl font-semibold text-[#050505] dark:text-[#faf8f5]">Related Stories</h2></div>
                <Link to="/blog" className="group/all inline-flex items-center text-xs font-semibold text-[#0f172b] transition-colors duration-200 hover:text-[#003223] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] focus-visible:ring-offset-4 dark:text-[#faf8f5] dark:hover:text-[#8cc74f]">All stories <ArrowRight className="ml-1 inline h-3.5 w-3.5 transition-transform duration-200 group-hover/all:translate-x-1" /></Link>
              </div>
              <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {relatedPosts.map(item => (
                  <article key={item.id} className="group min-w-0 overflow-hidden rounded-xl border border-[#0f172b]/10 bg-[#faf8f5] p-2.5 transition-shadow duration-300 hover:shadow-[0_10px_30px_rgba(15,23,43,0.08)] dark:border-[#faf8f5]/10 dark:bg-[#faf8f5]/[0.03]">
                    <Link to={`/blog/${item.slug}`} className="mb-3 block aspect-[5/3] overflow-hidden rounded-lg bg-[#0f172b]/[0.06]">
                      {item.cover_image && <img src={item.cover_image} alt={item.title} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />}
                    </Link>
                    <p className="mb-1 text-[10px] uppercase tracking-[0.12em] text-[#0f172b]/70">{calculateReadingTime(item.content)} min read</p>
                    <Link to={`/blog/${item.slug}`}><h3 className="font-editorial text-xl font-semibold leading-[1.25] text-[#050505] transition-colors group-hover:text-[#0f172b] dark:text-[#faf8f5]">{item.title}</h3></Link>
                  </article>
                ))}
              </div>
            </section>
          )}
          </div>
        </main>

        <aside className="order-2 min-w-0 space-y-5 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pb-20 lg:pr-1 lg:pt-0 lg:[scrollbar-width:thin] lg:[scrollbar-color:rgba(31,23,20,0.12)_transparent] dark:lg:[scrollbar-color:rgba(250,248,245,0.14)_transparent]">
          <section className="hidden rounded-xl border border-[#0f172b]/15 bg-[#faf8f5] p-4 shadow-[0_2px_10px_rgba(15,23,43,0.045)] dark:border-[#faf8f5]/15 dark:bg-[#faf8f5]/[0.04] lg:block lg:self-start">
            <div className="mb-4 flex items-center gap-3"><List className="h-5 w-5 text-[#0f172b]" /><h2 className="font-editorial text-xl font-semibold text-[#050505] dark:text-[#faf8f5]">Table of Contents</h2></div>
            {tocItems.length ? (
              <nav aria-label="Table of contents" className="max-h-[min(38vh,300px)] space-y-1 overflow-y-auto overscroll-contain pr-1">
                {tocItems.map((item, index) => (
                  <a key={item.id} href={`#${item.id}`} onClick={(event) => { event.preventDefault(); document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className={`flex items-start gap-2 break-words rounded-lg px-3 py-2.5 text-xs leading-[1.65] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f172b] dark:focus-visible:ring-[#faf8f5] ${activeHeading === item.id ? 'border-l-[3px] border-[#0f172b] bg-[#0f172b]/[0.08] font-semibold text-[#050505] dark:bg-[#faf8f5]/[0.08] dark:text-[#faf8f5]' : 'text-[#0f172b] hover:bg-[#0f172b]/[0.06] dark:text-[#faf8f5]/80 dark:hover:bg-[#faf8f5]/[0.08]'}`}>
                    <span className="w-5 shrink-0 text-right tabular-nums">{index + 1}.</span><span className="min-w-0 flex-1">{item.text.replace(/^\s*\d+[.)]\s*/, '')}</span>
                  </a>
                ))}
              </nav>
            ) : <p className="text-xs leading-5 text-[#0f172b]/70 dark:text-[#faf8f5]/65">Section links will appear here when this story includes headings.</p>}
          </section>

          <section className="rounded-2xl border border-[#0f172b]/15 bg-[#faf8f5] p-5 shadow-[0_2px_10px_rgba(15,23,43,0.045)] dark:border-[#faf8f5]/15 dark:bg-[#faf8f5]/[0.04]">
            <h2 className="mb-4 font-editorial text-xl font-semibold text-[#050505] dark:text-[#faf8f5]">About the Author</h2>
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0f172b]/10 font-editorial text-xl text-[#0f172b] dark:bg-[#faf8f5]/10 dark:text-[#faf8f5]">{(post.author || 'M').slice(0, 1).toUpperCase()}</div>
              <div><p className="text-sm font-bold text-[#050505] dark:text-[#faf8f5]">{post.author || 'Mwabonje'}</p><p className="mt-1 text-xs text-[#0f172b]/70 dark:text-[#faf8f5]/65">Photographer &amp; Visual Storyteller</p></div>
            </div>
            <p className="text-xs leading-5 text-[#0f172b] dark:text-[#faf8f5]/80">A photographer and visual storyteller based on Kenya's coast, creating people-centred imagery for weddings, travel, hospitality and lifestyle brands.</p>
            <Link to="/about" className="group/author mt-4 inline-flex items-center gap-2 text-xs font-bold text-[#0f172b] transition-colors duration-200 hover:text-[#003223] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] focus-visible:ring-offset-4 dark:text-[#faf8f5] dark:hover:text-[#8cc74f]">More about Mwabonje <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/author:translate-x-1" /></Link>
          </section>

          {relatedPosts.length > 0 && (
            <section>
              <h2 className="mb-4 font-editorial text-2xl font-semibold text-[#050505] dark:text-[#faf8f5]">Related Articles</h2>
              <div className="space-y-3">
                {relatedPosts.map(item => (
                  <Link key={item.id} to={`/blog/${item.slug}`} className="group flex gap-3 rounded-lg p-1.5 -mx-1.5 transition-colors duration-200 hover:bg-[#003223]/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] dark:hover:bg-[#faf8f5]/[0.07]">
                    <div className="h-[76px] w-[100px] shrink-0 overflow-hidden rounded-lg bg-[#0f172b]/[0.06]"><div className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-105">{item.cover_image && <img src={item.cover_image} alt="" loading="lazy" className="h-full w-full object-cover" />}</div></div>
                    <div className="min-w-0"><h3 className="font-editorial text-base font-semibold leading-tight text-[#050505] transition-colors duration-200 group-hover:text-[#003223] dark:text-[#faf8f5] dark:group-hover:text-[#8cc74f]"><span className="box-decoration-clone bg-gradient-to-r from-current to-current bg-[length:0%_1px] bg-[position:0_calc(100%-1px)] bg-no-repeat pb-[1px] transition-[background-size] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none group-hover:bg-[length:100%_1px]">{item.title}</span></h3><p className="mt-2 flex items-center gap-1.5 text-[10px] text-[#0f172b]/70 transition-colors duration-200 group-hover:text-[#003223] dark:text-[#faf8f5]/65 dark:group-hover:text-[#8cc74f]"><Clock3 className="h-3 w-3" />{calculateReadingTime(item.content)} min read</p></div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="relative overflow-hidden rounded-2xl bg-[#0f172b] p-5 text-white">
            {post.cover_image && <img src={post.cover_image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25" />}
            <div className="absolute inset-0 bg-gradient-to-br from-[#050505]/85 to-[#0f172b]/80" />
            <div className="relative"><span className="mb-3 block h-1 w-9 bg-[#faf8f5]" /><h2 className="font-editorial text-2xl font-semibold leading-tight">Get Photography Stories &amp; Tips</h2><p className="mt-2 text-xs leading-5 text-[#faf8f5]/85">Explore new articles, coastal location guides and photography inspiration.</p><Link to="/blog" className="group/journal mt-4 inline-flex items-center gap-2 rounded-lg bg-[#faf8f5] px-4 py-2.5 text-xs font-bold text-[#050505] transition-all duration-200 hover:bg-[#8cc74f] hover:text-[#003223] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f172b]">Explore the Journal <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover/journal:translate-x-0.5 group-hover/journal:-translate-y-0.5" /></Link></div>
          </section>

          {categories.length > 0 && (
            <section className="rounded-2xl border border-[#0f172b]/15 bg-[#faf8f5] p-5 dark:border-[#faf8f5]/15 dark:bg-[#faf8f5]/[0.04]">
              <h2 className="mb-3 font-editorial text-xl font-semibold text-[#050505] dark:text-[#faf8f5]">Categories</h2>
              <div className="space-y-1">{categories.map(category => <Link key={category} to={`/blog?category=${encodeURIComponent(category)}`} className="group/category -mx-2 flex items-center justify-between rounded-md border-b border-[#0f172b]/15 px-2 py-2 text-xs text-[#0f172b] transition-colors duration-200 last:border-0 hover:bg-[#003223]/[0.045] hover:text-[#003223] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] dark:border-[#faf8f5]/15 dark:text-[#faf8f5]/80 dark:hover:bg-[#faf8f5]/[0.07] dark:hover:text-[#8cc74f]"><span>{category}</span><ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/category:translate-x-1" /></Link>)}</div>
            </section>
          )}
        </aside>
      </div>
    </article>
  );
};

export default BlogPost;
