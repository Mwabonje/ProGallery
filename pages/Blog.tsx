import React, { useState, useEffect, useLayoutEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { scrollToTopInstant } from '../utils/scroll';
import { calculateReadingTime, parseCategories } from '../utils/blogData';
import { BlogPost } from '../types';
import { supabase } from '../services/supabase';
import { ArrowLeft, ArrowRight, BookOpen, ChevronDown, Loader2, SlidersHorizontal } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { SEO } from '../components/SEO';
import { CANONICAL_ORIGIN, STATIC_PAGE_SEO, resolveAbsoluteUrl } from '../utils/seo';



// Keep the Journal list warm while visitors move between article categories.
let blogPostsCache: { posts: BlogPost[]; fetchedAt: number } | null = null;
let blogPostsRequest: Promise<BlogPost[]> | null = null;

const loadPublishedBlogPosts = async (): Promise<BlogPost[]> => {
  const cacheIsFresh = blogPostsCache && Date.now() - blogPostsCache.fetchedAt < 60_000;
  if (cacheIsFresh) return blogPostsCache!.posts;
  if (blogPostsRequest) return blogPostsRequest;

  blogPostsRequest = (async () => {
    const { data, error } = await supabase.from('blogs').select('*').order('date', { ascending: false });
    if (error) throw error;
    const now = new Date();
    const publishedPosts = (data || []).filter((post: BlogPost) => {
      const status = post.status || 'published';
      if (status === 'draft') return false;
      if (status === 'scheduled') return new Date(post.date) <= now;
      return true;
    });
    blogPostsCache = { posts: publishedPosts, fetchedAt: Date.now() };
    return publishedPosts;
  })();

  try {
    return await blogPostsRequest;
  } finally {
    blogPostsRequest = null;
  }
};

export const Blog: React.FC = () => {
  useLayoutEffect(() => {
    scrollToTopInstant();
  }, []);

  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchParams, setSearchParams] = useSearchParams();
  const pageTitle = STATIC_PAGE_SEO.blog.title;
  const pageDescription = STATIC_PAGE_SEO.blog.description;
  const pageUrl = STATIC_PAGE_SEO.blog.url;
  const pageSize = 6;

  const { availableCategories, categoryCounts } = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach(post => {
      const uniqueCats = new Set(parseCategories(post.category));
      uniqueCats.forEach(category => counts.set(category, (counts.get(category) || 0) + 1));
    });
    return {
      availableCategories: ['All', ...Array.from(counts.keys())],
      categoryCounts: counts,
    };
  }, [posts]);

  const requestedCategory = searchParams.get('category') || 'All';
  const selectedCategory = requestedCategory;

  const filteredPosts = useMemo(() => {
    if (selectedCategory === 'All') return posts;
    return posts.filter(post => parseCategories(post.category).includes(selectedCategory));
  }, [posts, selectedCategory]);

  const featuredPost = filteredPosts[0];
  const latestPosts = filteredPosts.slice(1, 4);
  const popularPosts = useMemo(() => {
    return [...filteredPosts.slice(4)].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 3);
  }, [filteredPosts]);
  const popularPostIds = useMemo(() => new Set(popularPosts.map(post => post.id)), [popularPosts]);
  const archivePosts = filteredPosts.slice(4).filter(post => !popularPostIds.has(post.id));
  const totalPages = Math.max(1, Math.ceil(archivePosts.length / pageSize));
  const paginatedPosts = archivePosts.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const categoryPageSize = 9;
  const categoryTotalPages = Math.max(1, Math.ceil(filteredPosts.length / categoryPageSize));
  const categoryPagePosts = filteredPosts.slice((currentPage - 1) * categoryPageSize, currentPage * categoryPageSize);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory]);

  useEffect(() => { fetchPosts(); }, []);


  const handlePostClick = (slug: string) => {
    supabase.rpc('update_blog_c', { blog_slug: slug }).then(({ error }) => {
      if (error) console.error(error);
    });
  };

  const fetchPosts = async () => {
    try {
      const publishedPosts = await loadPublishedBlogPosts();
      setPosts(publishedPosts);
    } catch (err) {
      console.error('Error fetching blogs from DB:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (date: string) => new Date(date).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric'
  });

  const storyLink = (post: BlogPost, className: string, children: React.ReactNode) => (
    <Link to={`/blog/${post.slug}`} onClick={() => handlePostClick(post.slug)} className={className}>
      {children}
    </Link>
  );

  const titleUnderlineBase =
    "box-decoration-clone bg-gradient-to-r from-current to-current bg-[length:0%_1px] bg-[position:0_calc(100%-1px)] bg-no-repeat pb-[2px] transition-[color,background-size] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none hover:text-[#003223] hover:bg-[length:100%_1px] focus-visible:text-[#003223] focus-visible:bg-[length:100%_1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] focus-visible:ring-offset-2 focus-visible:ring-offset-[#faf8f5] dark:hover:text-[#8cc74f] dark:focus-visible:text-[#8cc74f] dark:focus-visible:ring-offset-[#0f172b]";
  const cardTitleLinkClass = `${titleUnderlineBase} group-hover:text-[#003223] group-hover:bg-[length:100%_1px] dark:group-hover:text-[#8cc74f]`;
  const popularTitleLinkClass = `${titleUnderlineBase} group-hover/popular:text-[#003223] group-hover/popular:bg-[length:100%_1px] dark:group-hover/popular:text-[#8cc74f]`;
  const featuredTitleLinkClass =
    "box-decoration-clone bg-gradient-to-r from-current to-current bg-[length:0%_1.5px] bg-[position:0_calc(100%-2px)] bg-no-repeat pb-[3px] transition-[color,background-size] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none hover:text-[#003223] hover:bg-[length:100%_1.5px] group-hover/featured:text-[#003223] group-hover/featured:bg-[length:100%_1.5px] focus-visible:text-[#003223] focus-visible:bg-[length:100%_1.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] focus-visible:ring-offset-2 focus-visible:ring-offset-[#faf8f5] dark:hover:text-[#8cc74f] dark:group-hover/featured:text-[#8cc74f] dark:focus-visible:text-[#8cc74f] dark:focus-visible:ring-offset-[#0f172b]";

  const blogSchema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${CANONICAL_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "Journal", item: `${CANONICAL_ORIGIN}/blog` }
        ]
      },
      {
        "@type": "Blog",
        name: "Mwabonje Photography Journal",
        description: pageDescription,
        url: pageUrl,
        publisher: {
          "@type": "Organization",
          name: "Mwabonje Photography",
          logo: { "@type": "ImageObject", url: STATIC_PAGE_SEO.blog.image }
        },
        blogPost: posts.map(post => ({
          "@type": "BlogPosting",
          headline: post.seo_title || post.title,
          description: post.seo_description || post.excerpt,
          image: resolveAbsoluteUrl(post.cover_image, STATIC_PAGE_SEO.blog.image),
          datePublished: post.date,
          author: { "@type": "Person", name: post.author || "Mwabonje" },
          url: `${CANONICAL_ORIGIN}/blog/${encodeURIComponent(post.slug)}`
        }))
      }
    ]
  };

  return (
    <div className="min-h-screen bg-[#faf8f5] dark:bg-[#0f172b] text-[#050505] dark:text-slate-100 font-sans transition-colors duration-300">
      <SEO
        title={pageTitle}
        description={pageDescription}
        url={pageUrl}
        type={STATIC_PAGE_SEO.blog.type}
        image={posts.length > 0 && posts[0].cover_image ? posts[0].cover_image : STATIC_PAGE_SEO.blog.image}
        imageAlt={STATIC_PAGE_SEO.blog.imageAlt}
        imageWidth={1200}
        imageHeight={630}
        keywords="Mwabonje blog, photography in Malindi, wedding photography Watamu, Lamu visual storytelling, Kenyan coast photography"
        structuredData={blogSchema}
      />

      <PublicHeader />

      {/* Journal masthead */}
      <section className="relative isolate min-h-[270px] sm:min-h-[320px] lg:min-h-[350px] overflow-hidden bg-[#0f172b]">
        {featuredPost?.cover_image && (
          <img src={featuredPost.cover_image} alt="" aria-hidden="true" className="absolute inset-0 -z-20 w-full h-full object-cover" />
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#050505]/95 via-[#0f172b]/70 to-[#0f172b]/10" />
        <div className="max-w-7xl mx-auto px-6 sm:px-10 lg:px-16 min-h-[270px] sm:min-h-[320px] lg:min-h-[350px] flex items-center">
          <div className="max-w-xl py-12 text-[#faf8f5]">
            <p className="text-[10px] sm:text-xs tracking-[0.28em] uppercase font-semibold text-[#faf8f5] mb-3">The Journal</p>
            <h1 className="font-editorial text-5xl sm:text-6xl lg:text-7xl leading-[0.92] tracking-tight">Stories from<br />the Coast</h1>
            <p className="mt-5 max-w-md text-sm sm:text-base leading-relaxed text-[#faf8f5]">
              Photography stories, destination guides, creative insights and real moments from Malindi, Kilifi, Lamu and beyond.
            </p>
          </div>
        </div>
      </section>

      {availableCategories.length > 2 && (
        <div className="mx-auto w-full max-w-7xl px-5 pt-6 sm:px-8 sm:pt-7 lg:px-10">
          {/* Mobile: compact Filter by category dropdown */}
          <div className="flex items-center gap-2.5 sm:hidden">
            <div className="relative flex-1 min-w-0">
              <SlidersHorizontal
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#0f172b]/65 dark:text-[#faf8f5]/65"
              />
              <label htmlFor="mobile-category-filter" className="sr-only">
                Filter by category
              </label>
              <select
                id="mobile-category-filter"
                value={selectedCategory}
                onChange={(e) => {
                  const next = e.target.value;
                  setSearchParams(next === 'All' ? {} : { category: next });
                }}
                className="w-full appearance-none rounded-lg border border-[#0f172b]/15 bg-[#faf8f5] py-2.5 pl-9 pr-9 text-xs font-semibold uppercase tracking-[0.1em] text-[#0f172b] transition-colors focus:border-[#0f172b] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] dark:border-[#faf8f5]/20 dark:bg-[#faf8f5]/[0.06] dark:text-[#faf8f5]"
              >
                {availableCategories.map(category => {
                  const count = category === 'All' ? posts.length : (categoryCounts.get(category) || 0);
                  return (
                    <option key={category} value={category} className="bg-[#faf8f5] text-[#0f172b] dark:bg-[#0f172b] dark:text-[#faf8f5]">
                      {category === 'All' ? `Filter: All (${count})` : `${category} (${count})`}
                    </option>
                  );
                })}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0f172b]/65 dark:text-[#faf8f5]/65"
              />
            </div>
            {selectedCategory !== 'All' && (
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className="shrink-0 rounded-lg border border-[#0f172b]/15 px-3 py-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0f172b] transition-colors hover:bg-[#0f172b]/[0.06] dark:border-[#faf8f5]/20 dark:text-[#faf8f5] dark:hover:bg-[#faf8f5]/[0.08]"
              >
                Reset
              </button>
            )}
          </div>

          {/* Tablet & Desktop: full category filter bar */}
          <nav aria-label="Filter journal by category" className="hidden flex-wrap items-center gap-2 sm:flex">
            {availableCategories.map(category => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSearchParams(category === 'All' ? {} : { category })}
                  aria-pressed={active}
                  className={
                    active
                      ? 'rounded-full bg-[#0f172b] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#faf8f5] dark:bg-[#faf8f5] dark:text-[#0f172b]'
                      : 'rounded-full bg-[#0f172b]/[0.06] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0f172b] transition-colors duration-200 hover:bg-[#003223]/[0.10] hover:text-[#003223] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8cc74f] dark:bg-[#faf8f5]/[0.08] dark:text-[#faf8f5]/85 dark:hover:bg-[#faf8f5]/[0.14] dark:hover:text-[#8cc74f]'
                  }
                >
                  {category}
                </button>
              );
            })}
          </nav>
        </div>
      )}

      <main className="max-w-7xl mx-auto w-full px-5 sm:px-8 lg:px-10 py-8 sm:py-10 lg:py-12">
        {loading ? (
          <div className="h-72 flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-[#0f172b]" /></div>
        ) : filteredPosts.length === 0 ? (
          <div className="py-24 text-center text-[#0f172b] dark:text-slate-400">
            <BookOpen className="mx-auto mb-4" size={30} />
            <p>No journal stories found in &quot;{selectedCategory}&quot;.</p>
            {selectedCategory !== 'All' && <button type="button" onClick={() => setSearchParams({})} className="mt-4 text-xs font-semibold uppercase tracking-wider text-[#003223] underline underline-offset-4 dark:text-[#8cc74f]">View all stories</button>}
          </div>
        ) : selectedCategory !== 'All' ? (
            <section aria-labelledby="category-stories-heading" className="pt-2">
              <div className="mb-7 flex flex-wrap items-end justify-between gap-3 border-b border-[#0f172b]/15 pb-4 dark:border-[#faf8f5]/15">
                <div>
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#0f172b] dark:text-[#faf8f5]">The Journal · Category</p>
                  <h2 id="category-stories-heading" className="font-editorial text-3xl sm:text-4xl text-[#050505] dark:text-[#faf8f5]">{selectedCategory} Stories</h2>
                </div>
                <span className="text-xs text-[#0f172b] dark:text-slate-400">{filteredPosts.length} {filteredPosts.length === 1 ? 'story' : 'stories'}</span>
              </div>
              <div className="grid grid-cols-1 gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
                {categoryPagePosts.map(post => (
                  <article key={post.id} className="group min-w-0">
                    {storyLink(post, "mb-3 block aspect-[1.55/1] overflow-hidden rounded-md bg-[#faf8f5]", <>
                      {post.cover_image && <img src={post.cover_image} alt={post.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />}
                    </>)}
                    <div className="px-1">
                      <p className="mb-2 text-[10px] text-[#0f172b] dark:text-slate-400">{formatDate(post.date)} <span className="mx-1">·</span> {calculateReadingTime(post.content)} min read</p>
                      <h3 className="font-editorial text-2xl leading-tight text-[#050505] dark:text-[#faf8f5]">{storyLink(post, cardTitleLinkClass, post.title)}</h3>
                      {post.excerpt && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#0f172b] dark:text-slate-300">{post.excerpt}</p>}
                    </div>
                  </article>
                ))}
              </div>
              {categoryTotalPages > 1 && (
                <nav aria-label="Category story pagination" className="flex justify-center items-center gap-2 sm:gap-4 pt-10">
                  <button type="button" onClick={() => { setCurrentPage(page => Math.max(1, page - 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }} disabled={currentPage === 1} className="p-2 text-[#0f172b] dark:text-[#faf8f5] disabled:opacity-30" aria-label="Previous page"><ArrowLeft size={18} /></button>
                  {Array.from({ length: categoryTotalPages }, (_, index) => index + 1).map(page => (
                    <button key={page} type="button" onClick={() => { setCurrentPage(page); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-current={currentPage === page ? 'page' : undefined} className={`h-9 w-9 rounded-md text-sm transition-colors ${currentPage === page ? 'bg-[#0f172b] text-[#faf8f5] dark:bg-[#faf8f5] dark:text-[#050505]' : 'text-[#0f172b] hover:bg-[#faf8f5] dark:text-slate-300 dark:hover:bg-slate-800'}`}>{page}</button>
                  ))}
                  <button type="button" onClick={() => { setCurrentPage(page => Math.min(categoryTotalPages, page + 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }} disabled={currentPage === categoryTotalPages} className="p-2 text-[#0f172b] dark:text-[#faf8f5] disabled:opacity-30" aria-label="Next page"><ArrowRight size={18} /></button>
                </nav>
              )}
            </section>
          ) : (
          <>
            {/* Featured story */}
            {featuredPost && (
              <section className="group/featured grid grid-cols-1 lg:grid-cols-[1.55fr_0.9fr] gap-7 lg:gap-10 items-center mb-10 sm:mb-14">
                {storyLink(featuredPost, "block relative overflow-hidden rounded-md aspect-[16/9] lg:aspect-[1.55/1] bg-[#faf8f5]", <>
                  {featuredPost.cover_image && <img src={featuredPost.cover_image} alt={featuredPost.title} loading="eager" fetchPriority="high" className="w-full h-full object-cover transition-transform duration-700 group-hover/featured:scale-[1.025]" />}
                </>)}
                <div className="lg:py-4">
                  <span className="inline-flex px-3 py-1 rounded-full bg-[#0f172b] text-[#faf8f5] text-[9px] font-bold tracking-[0.16em] uppercase mb-4">Featured Story</span>
                  <h2 className="font-editorial text-3xl sm:text-4xl lg:text-[42px] leading-[1.08] text-[#050505] dark:text-[#faf8f5]">
                    {storyLink(featuredPost, featuredTitleLinkClass, featuredPost.title)}
                  </h2>
                  <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-[#0f172b] dark:text-slate-300 line-clamp-3">{featuredPost.excerpt}</p>
                  <div className="mt-5 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#faf8f5] dark:bg-slate-700 flex items-center justify-center font-editorial text-lg text-[#0f172b] dark:text-[#faf8f5]">M</div>
                    <div className="text-xs">
                      <p className="font-semibold text-[#050505] dark:text-[#faf8f5]">By {featuredPost.author || 'Mwabonje'}</p>
                      <p className="mt-1 text-[#0f172b] dark:text-slate-400">{formatDate(featuredPost.date)} <span className="mx-1.5">·</span> {calculateReadingTime(featuredPost.content)} min read</p>
                    </div>
                  </div>
                  {storyLink(featuredPost, "mt-5 inline-flex items-center gap-3 rounded-md bg-[#0f172b] hover:bg-[#050505] text-[#faf8f5] px-5 py-3 text-xs font-semibold transition-colors dark:bg-[#faf8f5] dark:text-[#050505] dark:hover:bg-white", <>Read Story <ArrowRight size={15} /></>)}
                </div>
              </section>
            )}

            {/* Latest stories */}
            {latestPosts.length > 0 && (
              <section className="mb-10 sm:mb-14">
                <div className="flex items-end justify-between gap-4 mb-5">
                  <h2 className="font-editorial text-3xl sm:text-4xl text-[#050505] dark:text-[#faf8f5]">Latest Stories</h2>
                  <span className="hidden sm:block text-xs text-[#0f172b] dark:text-slate-400">{filteredPosts.length} journal entries</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-5 lg:gap-6">
                  {latestPosts.map(post => (
                    <article key={post.id} className="group min-w-0 rounded-lg transition-colors duration-200">
                      {storyLink(post, "block relative aspect-[1.55/1] overflow-hidden rounded-md bg-[#faf8f5]", <>
                        {post.cover_image && <img src={post.cover_image} alt={post.title} loading="lazy" className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />}
                      </>)}
                      <div className="pt-3 px-1">
                        {parseCategories(post.category).slice(0, 1).map(cat => <span key={cat} className="inline-block bg-[#0f172b] text-[#faf8f5] rounded px-2 py-1 text-[9px] font-bold tracking-wider uppercase mb-2">{cat}</span>)}
                        <h3 className="font-editorial text-[23px] leading-[1.12] text-[#050505] dark:text-[#faf8f5]">{storyLink(post, cardTitleLinkClass, post.title)}</h3>
                        <p className="mt-2 text-xs leading-relaxed text-[#0f172b] dark:text-slate-300 line-clamp-2">{post.excerpt}</p>
                        <p className="mt-3 text-[11px] text-[#0f172b] dark:text-slate-400">{formatDate(post.date)} <span className="mx-1.5">·</span> {calculateReadingTime(post.content)} min read</p>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Popular stories feature band */}
            {popularPosts.length > 0 && (
              <section className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.95fr] rounded-xl overflow-hidden bg-[#faf8f5] dark:bg-[#0f172b] mb-8 sm:mb-12">
                <div className="relative h-[230px] sm:h-[280px] lg:h-[300px] overflow-hidden bg-[#faf8f5]">
                  {popularPosts[0].cover_image && (
                    <img
                      src={popularPosts[0].cover_image}
                      alt={popularPosts[0].title}
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover object-[center_72%]"
                    />
                  )}
                </div>
                <div className="min-h-[300px] flex flex-col justify-start p-6 sm:p-8 lg:px-10 lg:py-7">
                  <p className="text-[10px] tracking-[0.22em] uppercase font-bold text-[#0f172b] dark:text-[#faf8f5] mb-5">Popular Stories</p>
                  <div className="space-y-4 sm:space-y-4">
                    {popularPosts.map(post => (
                      <article key={post.id} className="group/popular flex items-center gap-4 min-w-0 rounded-lg p-2 -mx-2 transition-colors duration-200 hover:bg-[#003223]/[0.045] dark:hover:bg-[#faf8f5]/[0.07]">
                        {post.cover_image && storyLink(post, "w-20 h-16 sm:w-[88px] sm:h-[68px] shrink-0 overflow-hidden rounded-md", <img src={post.cover_image} alt="" loading="lazy" className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover/popular:scale-105" />)}
                        <div className="min-w-0">
                          <h3 className="font-editorial text-lg sm:text-xl leading-[1.15] text-[#050505] dark:text-[#faf8f5]">{storyLink(post, popularTitleLinkClass, post.title)}</h3>
                          <p className="mt-1.5 text-[11px] text-[#0f172b] transition-colors duration-200 group-hover/popular:text-[#003223] dark:text-slate-400 dark:group-hover/popular:text-[#8cc74f]">{formatDate(post.date)} <span className="mx-1">·</span> {calculateReadingTime(post.content)} min read</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* Remaining journal archive */}
            {paginatedPosts.length > 0 && (
              <section id="more-stories" className="pt-3 scroll-mt-6">
                <div className="flex items-end justify-between mb-5">
                  <div>
                    <p className="text-[10px] tracking-[0.2em] uppercase text-[#0f172b] dark:text-[#faf8f5] font-bold mb-1">Explore the Journal</p>
                    <h2 className="font-editorial text-3xl sm:text-4xl text-[#050505] dark:text-[#faf8f5]">More Stories</h2>
                  </div>
                  <span className="text-xs text-[#0f172b] dark:text-slate-400">{paginatedPosts.length} stories</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-9">
                  {paginatedPosts.map(post => (
                    <article key={post.id} className="group">
                      {storyLink(post, "block aspect-[1.55/1] overflow-hidden rounded-md bg-[#faf8f5] mb-3", <>
                        {post.cover_image && <img src={post.cover_image} alt={post.title} loading="lazy" className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />}
                      </>)}
                      <p className="text-[10px] text-[#0f172b] dark:text-slate-400 mb-2">{formatDate(post.date)} <span className="mx-1">·</span> {calculateReadingTime(post.content)} min read</p>
                      <h3 className="font-editorial text-2xl leading-tight text-[#050505] dark:text-[#faf8f5]">{storyLink(post, cardTitleLinkClass, post.title)}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#0f172b] dark:text-slate-300 line-clamp-2">{post.excerpt}</p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {totalPages > 1 && (
              <nav aria-label="Journal pagination" className="flex justify-center items-center gap-2 sm:gap-4 pt-10">
                <button type="button" onClick={() => { setCurrentPage(p => Math.max(1, p - 1)); requestAnimationFrame(() => document.getElementById('more-stories')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }} disabled={currentPage === 1} className="p-2 text-[#0f172b] dark:text-[#faf8f5] disabled:opacity-30" aria-label="Previous page"><ArrowLeft size={18} /></button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                  <button key={page} type="button" onClick={() => { setCurrentPage(page); requestAnimationFrame(() => document.getElementById('more-stories')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }} aria-current={currentPage === page ? 'page' : undefined} className={`w-9 h-9 rounded-md text-sm transition-colors ${currentPage === page ? 'bg-[#0f172b] text-[#faf8f5] dark:bg-[#faf8f5] dark:text-[#050505]' : 'text-[#0f172b] hover:bg-[#faf8f5] dark:text-slate-300 dark:hover:bg-slate-800'}`}>{page}</button>
                ))}
                <button type="button" onClick={() => { setCurrentPage(p => Math.min(totalPages, p + 1)); requestAnimationFrame(() => document.getElementById('more-stories')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); }} disabled={currentPage === totalPages} className="p-2 text-[#0f172b] dark:text-[#faf8f5] disabled:opacity-30" aria-label="Next page"><ArrowRight size={18} /></button>
              </nav>
            )}
            </>
          )}
      </main>

      {/* Newsletter contact band — directs readers to the existing contact channel */}
      <section className="mx-4 sm:mx-8 lg:mx-auto max-w-7xl mb-8 sm:mb-12 rounded-xl overflow-hidden bg-[#0f172b] text-[#faf8f5]">
        <div className="px-6 sm:px-10 lg:px-16 py-8 sm:py-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div>
            <p className="font-editorial text-3xl sm:text-4xl">Stay Inspired</p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[#faf8f5]">Discover new photography stories, destination guides and creative notes from the Kenyan coast.</p>
          </div>
          <a href="mailto:info@mwabonje.co.ke?subject=Journal%20updates" className="inline-flex items-center justify-center gap-3 rounded-md bg-[#faf8f5] hover:bg-white text-[#0f172b] px-6 py-3 text-sm font-semibold transition-colors">Get in Touch <ArrowRight size={16} /></a>
        </div>
      </section>
    </div>
  );
};
