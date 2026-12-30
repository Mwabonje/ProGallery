import React, { useEffect, useState, useRef } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { handleFooterHomeClick, scrollToTopInstant, scrollToTopSmooth } from '../utils/scroll';
import { supabase } from '../services/supabase';
import {
  Gallery,
  DEFAULT_SERVICES_SECTION,
  ServicesSectionConfig,
  resolveServicesSectionConfig,
  normalizePortfolioCategory,
  resolveCanonicalPortfolioCategory,
  matchesPortfolioCategory,
} from '../types';
import { getOptimizedImageUrl, getResponsiveImageSrcSet, rewriteUrlToR2, getCleanGalleryTitle, getCleanGalleryLocation, getParentGalleryId } from '../utils/formatters';
import { generateSlug } from '../utils/slug';
import { ChevronDown, Menu, X, ArrowUpRight, ArrowRight, Play, MapPin } from 'lucide-react';
import { REAL_HERO_IMAGE_URL } from '../utils/portfolioImages';
import { SEO } from '../components/SEO';
import { STATIC_PAGE_SEO } from '../utils/seo';
import { ThemeToggle } from '../components/ThemeToggle';
import { formatWhatsappUrl, resolveAboutImages } from '../components/AboutSettingsModal';
import { PublicHeader } from '../components/PublicHeader';
import { ProgressiveImage } from '../components/ProgressiveImage';
import { LocationShowcaseHub } from '../components/LocationShowcaseHub';
import { DestinationAvailabilityChecker } from '../components/DestinationAvailabilityChecker';
import { DESTINATIONS } from '../data/destinations';
import { GoogleReviewsSlider } from '../components/GoogleReviewsSlider';
import { DEFAULT_GOOGLE_BUSINESS_CONFIG, GoogleBusinessProfileConfig } from '../data/googleReviews';
import { fetchPublishedProjects } from '../services/projectsService';
import type { ProjectRecord } from '../types/projects';

interface PortfolioGallery extends Gallery {
  baseCategory?: string;
  coverUrl?: string | null;
  coverType?: string | null;
  subGalleryCount?: number;
}

const PORTFOLIO_CARD_WIDTHS = [360, 560, 800, 1080];

const CardMedia = ({ gallery, index = 99 }: { gallery: PortfolioGallery; index?: number }) => {
  const isVideo = gallery.coverType?.startsWith('video') || (gallery.category && gallery.category.toLowerCase().includes('film'));

  const rawUrl = gallery.coverUrl ? rewriteUrlToR2(gallery.coverUrl) : '';
  const [hasError, setHasError] = useState(!rawUrl);

  useEffect(() => {
    setHasError(!gallery.coverUrl);
  }, [gallery.coverUrl]);

  if (isVideo && gallery.coverUrl) {
    return (
      <div className="relative w-full h-full overflow-hidden bg-slate-900">
        <video 
          src={gallery.coverUrl} 
          autoPlay 
          muted 
          loop 
          playsInline 
          preload="metadata"
          className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
        />
        <div className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white">
          <Play className="w-3.5 h-3.5 fill-white translate-x-0.5" />
        </div>
      </div>
    );
  }

  const cleanTitle = getCleanGalleryTitle(gallery);
  const altText = cleanTitle
    ? `${cleanTitle} — ${gallery.baseCategory || 'Photography'} by Mwabonje Photography in Kenya`
    : 'Coastal photography showcase by Mwabonje Photography';

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-900 flex items-center justify-center">
      {rawUrl && !hasError ? (
        <ProgressiveImage
          src={rawUrl}
          alt={altText}
          widths={PORTFOLIO_CARD_WIDTHS}
          aspectRatio={5 / 4}
          sizes="(max-width: 767px) 92vw, (max-width: 1023px) 46vw, 31vw"
          quality={82}
          priority={index < 3 ? 'above-fold' : 'lazy'}
          containerClassName="relative w-full h-full overflow-hidden bg-slate-900"
          placeholderClassName="opacity-80"
          className="w-full h-full object-cover object-[50%_28%] md:object-center transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transform-none"
          onFinalError={() => setHasError(true)}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 p-6 text-center text-white">
          <span className="text-[10px] uppercase tracking-widest font-semibold text-slate-400 mb-2">
            {gallery.baseCategory || 'PORTFOLIO'}
          </span>
          <span className="font-serif text-xl md:text-2xl font-light text-slate-200">
            {cleanTitle}
          </span>
        </div>
      )}
    </div>
  );
};

const getMobileBannerCopy = (category?: string): { left: string; right: string } => {
  const raw = (category || '').toUpperCase();
  const key = normalizePortfolioCategory(category || '');
  if (key === 'PORTRAITS' && !raw.includes('PLACE')) {
    return {
      left: 'Seen honestly,\nfree and whole.',
      right: 'Natural light.\nTrue presence.',
    };
  }
  if (key === 'COUPLES' || raw.includes('COUPLE')) {
    return {
      left: 'For those who\nlove deeply.',
      right: 'Raw warmth.\nReal moments.',
    };
  }
  if (key === 'WEDDING' || raw.includes('WEDDING')) {
    return {
      left: 'Sacred vows\nby the ocean.',
      right: 'Timeless joy.\nReal emotion.',
    };
  }
  if (key === 'AIRBNB' || raw.includes('HOSPITALITY') || raw.includes('AIRBNB') || raw.includes('HOTEL')) {
    return {
      left: 'Spaces shaped\nby coast light.',
      right: 'Calm interiors.\nMade to linger.',
    };
  }
  if (key === 'PLACES' || raw.includes('PLACE')) {
    return {
      left: 'Stories along\nthe shoreline.',
      right: 'Salt, stone &\nliving culture.',
    };
  }
  if (key === 'FILMS' || raw.includes('FILM')) {
    return {
      left: 'Motion woven\nwith sound.',
      right: 'Short films.\nLasting mood.',
    };
  }
  return {
    left: 'Captured on\nKenya’s coast.',
    right: 'Honest frames.\nMade to endure.',
  };
};

const renderHeroTitle = (title: string) => {
  if (!title) return null;
  const lines = title.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*[^*]+\*)/g);
    return (
      <React.Fragment key={lineIdx}>
        {lineIdx > 0 && <br />}
        {parts.map((part, partIdx) => {
          if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
            return (
              <em key={partIdx} className="italic font-serif font-light">
                {part.slice(1, -1)}
              </em>
            );
          }
          return part;
        })}
      </React.Fragment>
    );
  });
};

export function Portfolio({ photographerId }: { photographerId?: string }) {
  const [galleries, setGalleries] = useState<PortfolioGallery[]>(() => {
    try {
      const cached = sessionStorage.getItem('mwabonje_portfolio_cache');
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [aboutGallery, setAboutGallery] = useState<PortfolioGallery | null>(null);
  const [publishedProjects, setPublishedProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(() => {
    try {
      return !sessionStorage.getItem('mwabonje_portfolio_cache');
    } catch {
      return true;
    }
  });
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const hasRestoredScroll = useRef(false);
  const [heroImageUrl, setHeroImageUrl] = useState<string | null>(() => {
    try {
      const cached = localStorage.getItem('mwabonje_hero_image');
      if (cached) return cached;
    } catch (e) {}
    return "https://pub-722a104adad649c9bb882d954680ee50.r2.dev/uploads/1791789724420_cn0c24fmqhk/Screenshot_2026-10-04_162650.png";
  });

  const [settings, setSettings] = useState({
    brandName: "MWABONJE",
    heroLocation: "Malindi · Watamu · Lamu",
    heroTitle: "Visual Storyteller\n& *Lifestyle* Photographer",
    heroSubtitle: "Photography and film on the Kenyan coast — capturing authentic lifestyle moments, hospitality, weddings, and the quiet architecture of the places in between.",
    contactLink: "https://mwabonjebooking.netlify.app/",
    whatsappLink: "https://wa.me/254705268604",
    footerEmail: "info@mwabonje.co.ke",
    instagramLink: "https://www.instagram.com/mwabonje_/",
    tiktokLink: "https://www.tiktok.com/@mwabonje_",
    servicesSection: DEFAULT_SERVICES_SECTION as ServicesSectionConfig | undefined,
    googleReviews: DEFAULT_GOOGLE_BUSINESS_CONFIG as GoogleBusinessProfileConfig | undefined
  });

  const selectedCategory = resolveCanonicalPortfolioCategory(searchParams.get('category'));
  const selectedLocation = (searchParams.get('location') || 'all').toLowerCase();
  const [checkerDestinationId, setCheckerDestinationId] = useState<string>(
    selectedLocation !== 'all' ? selectedLocation : 'watamu'
  );

  const handleGalleryClick = (slug: string, id: string) => {
    try {
      sessionStorage.setItem('portfolio_last_clicked_slug', slug);
      sessionStorage.setItem('portfolio_last_clicked_id', id);
      sessionStorage.setItem('portfolio_scroll_y', window.scrollY.toString());
      sessionStorage.setItem('portfolio_category_filter', selectedCategory);
    } catch {}
  };

  useEffect(() => {
    let active = true;
    fetchPublishedProjects(photographerId)
      .then((items) => {
        if (active) setPublishedProjects(items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [photographerId]);

  useEffect(() => {
    const fetchPortfolio = async () => {
      try {
        let query = supabase.from('galleries').select('*').order('created_at', { ascending: false });
        if (photographerId) {
          query = query.eq('photographer_id', photographerId);
        }
        const { data: galleriesData, error } = await query;
        if (error) throw error;

        const rawGalleries = galleriesData || [];

        // 1. Settings Gallery: Lookup directly from raw galleries so it is NEVER stripped out
        const settingsGal = (photographerId 
          ? rawGalleries.find(g => g.category === 'SETTINGS' && g.photographer_id === photographerId) 
          : null) || rawGalleries.find(g => g.category === 'SETTINGS');

        if (settingsGal) {
          if (settingsGal.title) {
            try {
              const parsed = JSON.parse(settingsGal.title);
              // Migrate or upgrade old "Salt, light" title to the requested "Visual Storyteller & Lifestyle Photographer"
              if (!parsed.heroTitle || parsed.heroTitle.includes('Salt, light') || parsed.heroTitle.includes('*slow*') || parsed.heroTitle === 'Hospitality, Portraits & Documentary Photography') {
                parsed.heroTitle = "Visual Storyteller\n& *Lifestyle* Photographer";
                if (!parsed.heroSubtitle || (parsed.heroSubtitle.includes('quiet architecture') && !parsed.heroSubtitle.includes('lifestyle'))) {
                  parsed.heroSubtitle = "Photography and film on the Kenyan coast — capturing authentic lifestyle moments, hospitality, weddings, and the quiet architecture of the places in between.";
                }
                supabase.auth.getSession().then(({ data: { session } }) => {
                  if (session?.user?.id) {
                    supabase
                      .from('galleries')
                      .update({ title: JSON.stringify(parsed), link_enabled: true })
                      .eq('id', settingsGal.id)
                      .then(() => {});
                  }
                }).catch(() => {});
              }
              setSettings(prev => ({ ...prev, ...parsed }));
              if (parsed.heroImageUrl) {
                setHeroImageUrl(parsed.heroImageUrl);
                try {
                  localStorage.setItem('mwabonje_hero_image', parsed.heroImageUrl);
                } catch (e) {}
              }
            } catch (e) {
              // ignore
            }
          }
          
          const { data: settingsFiles } = await supabase
            .from('files')
            .select('file_url, file_path')
            .eq('gallery_id', settingsGal.id)
            .neq('file_path', 'GALLERY_PASSWORD')
            .order('created_at', { ascending: false })
            .limit(1);
              
          if (settingsFiles && settingsFiles.length > 0 && settingsFiles[0].file_url) {
            const latestFileUrl = settingsFiles[0].file_url;
            setHeroImageUrl(prev => {
              const active = prev || latestFileUrl;
              try {
                localStorage.setItem('mwabonje_hero_image', active);
              } catch (e) {}
              return active;
            });
          }
        }

        // 2. About Gallery: Lookup directly from raw galleries
        const aboutGal = (photographerId 
          ? rawGalleries.find(g => (g.client_name === '__ABOUT__' || g.category === 'ABOUT') && g.photographer_id === photographerId) 
          : null) || rawGalleries.find(g => g.client_name === '__ABOUT__' || g.category === 'ABOUT');

        if (aboutGal) {
          const { data: aboutFiles, error: aboutFilesError } = await supabase
            .from('files')
            .select('id, file_url, file_path, created_at')
            .eq('gallery_id', aboutGal.id)
            .neq('file_path', 'GALLERY_PASSWORD')
            .order('created_at', { ascending: false });

          let parsedAboutTitle: any = null;
          if (aboutGal.title) {
            try {
              parsedAboutTitle = JSON.parse(aboutGal.title);
            } catch {}
          }

          const resolvedAboutSlots = resolveAboutImages(
            parsedAboutTitle?.aboutImages,
            aboutFiles,
            !aboutFilesError
          );
          const leadAboutUrl =
            resolvedAboutSlots[0]?.url ||
            resolvedAboutSlots.find((s) => Boolean(s?.url))?.url ||
            aboutFiles?.[0]?.file_url;

          if (leadAboutUrl) {
            setAboutGallery({ ...aboutGal, coverUrl: leadAboutUrl, baseCategory: 'ABOUT' });
          }
        }

        // Auto-heal: If an authenticated session is active, ensure settings galleries are link_enabled: true
        supabase.auth.getSession().then(({ data: { session } }) => {
          if (session?.user?.id) {
            supabase
              .from('galleries')
              .update({ link_enabled: true })
              .eq('photographer_id', session.user.id)
              .in('category', ['SETTINGS', 'ABOUT'])
              .eq('link_enabled', false)
              .then(() => {});
          }
        }).catch(() => {});

        // 3. Filter portfolio items for display
        let allGalleries = [...rawGalleries];
        if (!photographerId && allGalleries.length > 0) {
          const mostRecentPortfolio = allGalleries.find(g => 
            g.category && 
            g.category.trim() !== '' && 
            g.category !== 'SETTINGS' && 
            g.category !== 'ABOUT' &&
            g.category !== 'FAQ' &&
            g.category !== 'PROJECTS' &&
            g.category !== 'PROJECTS_PUBLIC' &&
            g.client_name !== '__FAQ__' &&
            g.client_name !== '__ABOUT__' &&
            g.client_name !== '__PROJECTS__' &&
            g.client_name !== '__PROJECTS_PUBLIC__' &&
            g.client_name !== 'SITE_SETTINGS'
          );
          if (mostRecentPortfolio) {
            allGalleries = allGalleries.filter(g => g.photographer_id === mostRecentPortfolio.photographer_id);
          }
        }

        // Track sub-galleries count per parent collection
        const subGalleryCountMap = new Map<string, number>();
        allGalleries.forEach(g => {
          const parentId = getParentGalleryId(g);
          if (parentId) {
            subGalleryCountMap.set(parentId, (subGalleryCountMap.get(parentId) || 0) + 1);
          }
        });

        // 3. Portfolio items - strictly exclude child sub-galleries, delivery galleries and system configuration records
        const rawPortfolioItems = allGalleries.filter(
          g => g.category && 
               g.category.trim() !== '' && 
               g.category.toLowerCase() !== 'delivery' &&
               g.category !== 'SETTINGS' && 
               g.category !== 'ABOUT' &&
               g.category !== 'FAQ' &&
               g.category !== 'PROJECTS' &&
               g.category !== 'PROJECTS_PUBLIC' &&
               g.client_name !== '__FAQ__' &&
               g.client_name !== '__ABOUT__' &&
               g.client_name !== '__PROJECTS__' &&
               g.client_name !== '__PROJECTS_PUBLIC__' &&
               g.client_name !== 'SITE_SETTINGS' &&
               !getParentGalleryId(g) // exclude child sub-galleries so they live inside their parent collection
        );

        const sortedItems = [...rawPortfolioItems].sort((a, b) => {
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });

        // Fetch cover image for each portfolio gallery
        const enrichedGalleries = await Promise.all(
          sortedItems.map(async (gallery) => {
            const { data: files } = await supabase
              .from('files')
              .select('file_url, file_type')
              .eq('gallery_id', gallery.id)
              .neq('file_path', 'GALLERY_PASSWORD')
              .order('created_at', { ascending: false })
              .limit(1);

            let rawCover = files && files.length > 0 ? files[0].file_url : null;
            let coverType = files && files.length > 0 ? files[0].file_type : null;

            // If no direct cover file, check if child sub-gallery has a cover
            if (!rawCover) {
              const childGal = allGalleries.find(g => getParentGalleryId(g) === gallery.id);
              if (childGal) {
                const { data: childFiles } = await supabase
                  .from('files')
                  .select('file_url, file_type')
                  .eq('gallery_id', childGal.id)
                  .neq('file_path', 'GALLERY_PASSWORD')
                  .order('created_at', { ascending: false })
                  .limit(1);
                if (childFiles && childFiles.length > 0) {
                  rawCover = childFiles[0].file_url;
                  coverType = childFiles[0].file_type;
                }
              }
            }

            return {
              ...gallery,
              client_name: gallery.client_name,
              baseCategory: normalizePortfolioCategory(gallery.category),
              coverUrl: rawCover,
              coverType,
              subGalleryCount: subGalleryCountMap.get(gallery.id) || 0,
            };
          })
        );

        setGalleries(enrichedGalleries);
        try {
          sessionStorage.setItem('mwabonje_portfolio_cache', JSON.stringify(enrichedGalleries));
        } catch {}
      } catch (error) {
        console.error("Error loading portfolio:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchPortfolio();
  }, [photographerId]);

  useEffect(() => {
    // Disable automatic browser scroll restoration so it doesn't fight targeted element restoration
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useEffect(() => {
    if (location.hash === '#work') {
      hasRestoredScroll.current = true;
      return;
    }

    const targetSlug = sessionStorage.getItem('portfolio_last_clicked_slug');
    const targetId = sessionStorage.getItem('portfolio_last_clicked_id');
    const savedScrollY = sessionStorage.getItem('portfolio_scroll_y');

    if (!targetSlug && !targetId && !savedScrollY) {
      if (!location.hash && !hasRestoredScroll.current) {
        scrollToTopInstant();
        hasRestoredScroll.current = true;
      }
      return;
    }
    if (galleries.length === 0 || hasRestoredScroll.current) return;

    const performRestoration = () => {
      if (location.hash === '#work') {
        hasRestoredScroll.current = true;
        return;
      }

      let targetEl: HTMLElement | null = null;
      if (targetSlug) {
        targetEl = document.getElementById(`gallery-item-${targetSlug}`);
      }
      if (!targetEl && targetId) {
        targetEl = (document.querySelector(`[data-gallery-id="${targetId}"]`) as HTMLElement) ||
                   document.getElementById(`gallery-item-id-${targetId}`);
      }

      if (targetEl) {
        hasRestoredScroll.current = true;
        const headerOffset = 84;
        const elementPosition = targetEl.getBoundingClientRect().top + window.scrollY;
        const offsetPosition = Math.max(0, elementPosition - headerOffset);
        window.scrollTo({ top: offsetPosition, behavior: 'instant' });
      } else if (savedScrollY) {
        const y = parseInt(savedScrollY, 10);
        if (!isNaN(y) && y > 0) {
          hasRestoredScroll.current = true;
          window.scrollTo({ top: y, behavior: 'instant' });
        }
      }
    };

    // Immediate restoration on mount
    performRestoration();

    // Secondary passes to handle DOM rendering and image bounding boxes
    const rafId = requestAnimationFrame(() => {
      performRestoration();
    });
    const timerId = setTimeout(() => {
      performRestoration();
    }, 100);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
    };
  }, [galleries, loading, selectedCategory, location.hash]);

  useEffect(() => {
    if (!location.hash) return;
    const targetId = location.hash.slice(1);
    if (!targetId) return;
    const rafId = requestAnimationFrame(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
    });
    return () => cancelAnimationFrame(rafId);
  }, [location.hash, location.search]);

  const handleCategorySelect = (cat: string) => {
    hasRestoredScroll.current = true;
    const nextParams = new URLSearchParams(searchParams);
    if (normalizePortfolioCategory(cat) === 'ALL') {
      nextParams.delete('category');
    } else {
      nextParams.set('category', cat);
    }
    setSearchParams(nextParams);
  };

  const handleLocationSelect = (loc: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (loc === 'all') {
      nextParams.delete('location');
    } else {
      nextParams.set('location', loc);
      setCheckerDestinationId(loc);
    }
    setSearchParams(nextParams);
  };

  const getGalleryLocation = (g: Gallery): string | null => {
    const legacyDescription = (g as Gallery & { description?: string }).description;
    const text = `${g.client_name || ''} ${g.title || ''} ${g.category || ''} ${legacyDescription || g.seo_description || ''}`.toLowerCase();
    if (text.includes('watamu') || text.includes('tamu') || text.includes('dacoum') || text.includes('mida') || text.includes('hemingways') || text.includes('medina') || text.includes('chiedza')) return 'watamu';
    if (text.includes('lamu') || text.includes('shela') || text.includes('kilele') || text.includes('peponi') || text.includes('manda')) return 'lamu';
    if (text.includes('malindi') || text.includes('che shale') || text.includes('driftwood') || text.includes('warehouse') || text.includes('raffaella')) return 'malindi';
    if (text.includes('diani') || text.includes('galu') || text.includes('tiwi') || text.includes('ambrah') || text.includes('yashvi')) return 'diani';
    if (text.includes('safari') || text.includes('mara') || text.includes('tsavo') || text.includes('amboseli') || text.includes('bush') || text.includes('wildlife')) return 'safari';
    return null;
  };

  const getGalleryLocationLabel = (g: Gallery): string | null => {
    const manualLocation = getCleanGalleryLocation(g);
    if (manualLocation) return manualLocation;
    const loc = getGalleryLocation(g);
    if (loc === 'watamu') return 'Watamu';
    if (loc === 'lamu') return 'Lamu';
    if (loc === 'malindi') return 'Malindi';
    if (loc === 'diani') return 'Diani';
    if (loc === 'safari') return 'Safari';
    return null;
  };

  const categories = [
    { label: 'ALL', value: 'ALL' },
    { label: 'HOSPITALITY', value: 'AIRBNB' },
    { label: 'PLACES & PORTRAITS', value: 'PLACES' },
    { label: 'PORTRAITS', value: 'PORTRAITS' },
    { label: 'WEDDINGS', value: 'WEDDING' },
    { label: 'COUPLES', value: 'COUPLES' },
    { label: 'FILMS', value: 'FILMS' },
  ];

  const categoryFiltered = selectedCategory === 'ALL'
    ? galleries
    : galleries.filter(g => matchesPortfolioCategory(g.baseCategory || g.category, selectedCategory));

  const filteredGalleries = selectedLocation === 'all'
    ? categoryFiltered
    : (() => {
        const matching = categoryFiltered.filter(g => getGalleryLocation(g) === selectedLocation);
        return matching.length > 0 ? matching : categoryFiltered;
      })();

  const usedMobileCoverUrls = new Set<string>();
  const mobileCategoryBanners = categories
    .filter(cat => cat.value !== 'ALL')
    .map(cat => {
      const items = galleries.filter(g => matchesPortfolioCategory(g.baseCategory || g.category, cat.value));
      if (items.length === 0) return null;

      const isImageCover = (g: PortfolioGallery) =>
        Boolean(g.coverUrl) && !g.coverType?.startsWith('video');
      const coverGallery =
        items.find(g => isImageCover(g) && g.coverUrl && !usedMobileCoverUrls.has(g.coverUrl)) ||
        items.find(g => g.coverUrl && !usedMobileCoverUrls.has(g.coverUrl)) ||
        items.find(g => isImageCover(g)) ||
        items.find(g => Boolean(g.coverUrl)) ||
        items[0];

      if (coverGallery?.coverUrl) {
        usedMobileCoverUrls.add(coverGallery.coverUrl);
      }

      return {
        ...cat,
        count: items.length,
        coverGallery,
        mobileCopy: getMobileBannerCopy(cat.value),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const isMobileCategoryView = selectedCategory.toUpperCase() === 'ALL' && mobileCategoryBanners.length > 0;

  // Hero Background image: prioritize configured hero image or top portfolio gallery image
  const firstPortfolioCover = galleries.find(g => g.coverUrl)?.coverUrl || null;
  const heroBg = heroImageUrl || firstPortfolioCover || REAL_HERO_IMAGE_URL;

  const pageTitle = STATIC_PAGE_SEO.home.title;
  const pageDesc = STATIC_PAGE_SEO.home.description;

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 font-sans transition-colors duration-300 selection:bg-slate-900 selection:text-white">
      <SEO
        title={pageTitle}
        description={pageDesc}
        url={STATIC_PAGE_SEO.home.url}
        type={STATIC_PAGE_SEO.home.type}
        image={heroBg || STATIC_PAGE_SEO.home.image}
        imageAlt={STATIC_PAGE_SEO.home.imageAlt}
        imageWidth={1200}
        imageHeight={630}
      />

      {/* Modern Editorial Header */}
      <PublicHeader 
        brandName={settings.brandName} 
        contactLink={settings.contactLink} 
        onSelectCategory={handleCategorySelect} 
      />

      {/* Hero Section */}
      <section className="relative min-h-[84svh] sm:min-h-[86vh] md:min-h-[90vh] flex items-center justify-center bg-slate-950 text-white overflow-hidden">
        {/* Hero Background Image */}
        <img 
          src={getOptimizedImageUrl(heroBg, 1920, 1080, 85)}
          srcSet={getResponsiveImageSrcSet(heroBg, [640, 1024, 1536, 2048], undefined, 85) || undefined}
          sizes="100vw"
          alt="Mwabonje Photography — Editorial, wedding, and hospitality photography on the Kenyan coast"
          loading="eager"
          fetchPriority="high"
          decoding="sync"
          width={1920}
          height={1080}
          className="absolute inset-0 w-full h-full object-cover object-[50%_36%] sm:object-center animate-hero-zoom"
          onError={(e) => {
            const target = e.currentTarget;
            target.srcset = '';
            if (heroBg && target.src !== heroBg) {
              target.src = heroBg;
            } else if (target.src !== REAL_HERO_IMAGE_URL) {
              target.src = REAL_HERO_IMAGE_URL;
            }
          }}
        />
        {/* Balanced Light-Preserving Vignette Overlay for Text Legibility */}
        <div
          className="absolute inset-0 bg-gradient-to-b from-slate-950/25 via-slate-950/36 to-slate-950/70 sm:from-slate-950/35 sm:via-slate-950/28 sm:to-slate-950/65 pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(2,6,23,0.40)_0%,rgba(2,6,23,0.20)_58%,rgba(2,6,23,0.32)_100%)] sm:bg-[radial-gradient(ellipse_at_center,rgba(2,6,23,0.44)_0%,rgba(2,6,23,0.18)_55%,rgba(2,6,23,0.30)_100%)] pointer-events-none"
          aria-hidden="true"
        />
        
        <div className="relative z-10 w-full max-w-5xl mx-auto px-5 sm:px-10 py-14 min-[390px]:py-16 sm:py-20 md:py-24 text-center flex flex-col items-center">
          <p className="text-[10px] min-[390px]:text-[11px] sm:text-xs font-sans font-medium tracking-[0.22em] sm:tracking-[0.28em] uppercase text-white/90 mb-4 min-[390px]:mb-5 drop-shadow-[0_1px_8px_rgba(2,6,23,0.45)]">
            {settings.heroLocation}
          </p>

          <h1 className="font-serif text-[2.3rem] min-[390px]:text-[2.6rem] sm:text-5xl md:text-6xl lg:text-[4.5rem] font-normal tracking-[-0.015em] text-white mb-5 min-[390px]:mb-6 leading-[1.16] sm:leading-[1.08] max-w-[20.5rem] min-[390px]:max-w-[23rem] sm:max-w-[54rem] [text-wrap:balance] drop-shadow-[0_2px_18px_rgba(2,6,23,0.4)]">
            {renderHeroTitle(settings.heroTitle)}
          </h1>

          <p className="font-sans text-[15px] sm:text-base md:text-[1.0625rem] text-white/90 max-w-[21rem] min-[390px]:max-w-[23.5rem] sm:max-w-2xl font-light leading-[1.68] sm:leading-[1.65] mb-8 min-[390px]:mb-9 sm:mb-10 drop-shadow-[0_1px_12px_rgba(2,6,23,0.4)]">
            {settings.heroSubtitle}
          </p>

          <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-5">
            <button 
              type="button"
              onClick={() => document.getElementById('availability')?.scrollIntoView({ behavior: 'smooth' })}
              className="w-full max-w-[18.5rem] sm:w-auto sm:max-w-none inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3.5 rounded-full bg-[#FAF8F5] hover:bg-white text-slate-950 text-xs font-semibold tracking-[0.13em] sm:tracking-[0.14em] uppercase transition-all duration-200 shadow-[0_8px_24px_rgba(2,6,23,0.28)] active:scale-[0.98] cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span>Check Dates &amp; Availability</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
            <button 
              type="button"
              onClick={() => document.getElementById('work')?.scrollIntoView({ behavior: 'smooth' })}
              className="w-full max-w-[18.5rem] sm:w-auto sm:max-w-none inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full border border-white/35 bg-slate-950/20 hover:bg-white/15 hover:border-white/60 backdrop-blur-sm text-xs uppercase tracking-[0.15em] sm:tracking-[0.16em] font-semibold text-white/95 hover:text-white transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span>Explore Works</span>
              <ChevronDown className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-y-0.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Portfolio Showcase Section */}
      <section id="work" className="pt-14 pb-0 md:py-24 px-6 md:px-12 max-w-7xl mx-auto">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-0 pb-6 md:mb-8 md:pb-6 border-b-0 md:border-b border-slate-200/60 dark:border-slate-800 gap-4 lg:gap-8">
          <div className="lg:max-w-md shrink-0">
            <h2 className="font-serif text-3xl md:text-5xl font-normal text-slate-900 dark:text-white tracking-tight mb-3">
              Selected Works
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-sm md:text-base max-w-md">
              Curated portraits, couple love stories, destination weddings, hospitality architecture, and short films captured along East Africa&apos;s coastline.
            </p>
          </div>

          {/* Mobile active-filter indicator & reset (categories live in the hamburger menu on mobile) */}
          {selectedCategory.toUpperCase() !== 'ALL' && (
            <div className="flex md:hidden items-center justify-between gap-3 pt-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300">
                Showing:{' '}
                <strong className="text-slate-950 dark:text-white">
                  {categories.find(c => c.value.toUpperCase() === selectedCategory.toUpperCase())?.label || selectedCategory}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => handleCategorySelect('ALL')}
                className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-900 dark:text-white underline underline-offset-4 cursor-pointer shrink-0 active:opacity-60"
              >
                Show all
              </button>
            </div>
          )}

          {/* Filter Categories (tablet & desktop) */}
          <div className="hidden md:flex flex-wrap items-center gap-x-4 sm:gap-x-5 gap-y-2 lg:justify-end" role="group" aria-label="Filter galleries by category">
            {categories.map((cat) => {
              const isActive = selectedCategory.toUpperCase() === cat.value.toUpperCase();
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => handleCategorySelect(cat.value)}
                  aria-pressed={isActive}
                  className={`relative whitespace-nowrap shrink-0 pt-2 pb-1.5 text-[11px] tracking-[0.14em] uppercase transition-colors duration-200 cursor-pointer rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/70 dark:focus-visible:ring-amber-300/80 focus-visible:ring-offset-4 focus-visible:ring-offset-[#FAF8F5] dark:focus-visible:ring-offset-[#0b0f17] after:content-[''] after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[1.5px] after:bg-slate-900 dark:after:bg-white after:transition-transform after:duration-200 after:ease-[cubic-bezier(0.16,1,0.3,1)] after:origin-left motion-reduce:after:transition-none ${
                    isActive
                      ? 'text-slate-950 dark:text-white font-bold after:scale-x-100'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white font-semibold after:scale-x-0 hover:after:scale-x-100'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Coastal Location Showcase Hub */}
        <LocationShowcaseHub 
          selectedLocation={selectedLocation} 
          onSelectLocation={handleLocationSelect}
          onCheckAvailability={(destId) => {
            setCheckerDestinationId(destId);
            document.getElementById('availability')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />

        {/* Portfolio Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 py-12">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="aspect-[4/5] bg-slate-100 rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : filteredGalleries.length === 0 ? (
          <div className="text-center py-24 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200/60 dark:border-slate-800">
            <p className="text-slate-500 dark:text-slate-400 text-base font-serif italic mb-4">No galleries found in this collection.</p>
            <button 
              onClick={() => handleCategorySelect('ALL')}
              className="text-xs uppercase tracking-widest font-bold text-slate-900 dark:text-white hover:underline"
            >
              View All Works
            </button>
          </div>
        ) : (
          <>
            {/* Mobile: full-bleed full-color category banners when browsing All (matching reference layout) */}
            {isMobileCategoryView && (
              <div className="md:hidden -mx-6 flex flex-col gap-0">
                {mobileCategoryBanners.map((cat, index) => (
                  <a
                    key={cat.value}
                    href={`/?category=${encodeURIComponent(cat.value)}#work`}
                    onClick={(e) => {
                      e.preventDefault();
                      handleCategorySelect(cat.value);
                      document.getElementById('work')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="group relative block aspect-[4/5] w-full overflow-hidden rounded-none bg-slate-900"
                  >
                    <CardMedia gallery={cat.coverGallery} index={index} />

                    {/* Soft lower-half gradient vignette preserving bright faces & vibrant full-color photography */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/18 to-black/5 pointer-events-none"
                    />

                    {/* Lower-anchored 3-column editorial lockup with flanking micro-copy & outlined Discover button */}
                    <div className="absolute inset-0 z-10 flex items-end justify-center px-3 pb-10 min-[390px]:px-4 min-[390px]:pb-12">
                      <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 min-[390px]:gap-2.5">
                        <p className="whitespace-pre-line text-right font-sans text-[7px] min-[390px]:text-[7.5px] font-medium uppercase leading-[1.35] tracking-[0.05em] text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
                          {cat.mobileCopy.left}
                        </p>

                        <div className="flex max-w-[168px] min-[390px]:max-w-[196px] flex-col items-center gap-2 text-center">
                          <h3 className="font-sans text-[19px] min-[390px]:text-[22px] font-extrabold uppercase leading-[0.98] tracking-[0.02em] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] [text-wrap:balance]">
                            {cat.label}
                          </h3>
                          <span className="inline-flex min-h-[28px] items-center justify-center border border-white/90 bg-black/20 px-4 py-1 font-sans text-[8px] font-medium uppercase tracking-[0.2em] text-white backdrop-blur-[2px] transition-colors duration-200 group-hover:bg-white group-hover:text-slate-950 group-active:bg-white group-active:text-slate-950 whitespace-nowrap">
                            Discover
                          </span>
                        </div>

                        <p className="whitespace-pre-line text-left font-sans text-[7px] min-[390px]:text-[7.5px] font-medium uppercase leading-[1.35] tracking-[0.05em] text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
                          {cat.mobileCopy.right}
                        </p>
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            )}

            {/* Desktop always shows the 3-column gallery grid; mobile shows individual galleries inside a selected category */}
            <div className={`${isMobileCategoryView ? 'hidden md:grid' : '-mx-6 flex flex-col gap-0 md:mx-0 md:grid'} md:grid-cols-2 lg:grid-cols-3 md:gap-8`}>
              {filteredGalleries.map((gallery, index) => {
                const displayCategory = gallery.baseCategory || 'PHOTOGRAPHY';
                const slug = generateSlug(gallery.client_name);
                const cleanTitle = getCleanGalleryTitle(gallery);
                const mobileCopy = getMobileBannerCopy(gallery.baseCategory || gallery.category);

                return (
                  <Link
                    key={gallery.id}
                    id={`gallery-item-${slug}`}
                    data-gallery-id={gallery.id}
                    to={`/${slug}`}
                    onClick={() => handleGalleryClick(slug, gallery.id)}
                    className="group relative block aspect-[4/5] w-full overflow-hidden rounded-none bg-slate-900 scroll-mt-24 md:rounded-xl md:border md:border-slate-200/40 md:bg-slate-100 md:shadow-sm md:transition-all md:duration-500 md:hover:shadow-xl dark:md:border-slate-800 dark:md:bg-slate-900"
                  >
                    {/* Card Media Image or Video (full color) */}
                    <CardMedia gallery={gallery} index={index} />

                    {/* Mobile: soft lower-half gradient vignette preserving bright faces & vibrant full-color photography */}
                    <div
                      aria-hidden="true"
                      className="md:hidden absolute inset-0 bg-gradient-to-t from-black/70 via-black/18 to-black/5 pointer-events-none"
                    />

                    {/* Mobile: lower-anchored 3-column editorial lockup with flanking micro-copy & outlined Discover button */}
                    <div className="md:hidden absolute inset-0 z-10 flex items-end justify-center px-3 pb-10 min-[390px]:px-4 min-[390px]:pb-12">
                      <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 min-[390px]:gap-2.5">
                        <p className="whitespace-pre-line text-right font-sans text-[7px] min-[390px]:text-[7.5px] font-medium uppercase leading-[1.35] tracking-[0.05em] text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
                          {mobileCopy.left}
                        </p>

                        <div className="flex max-w-[168px] min-[390px]:max-w-[196px] flex-col items-center gap-2 text-center">
                          <h3 className="font-sans text-[18px] min-[390px]:text-[21px] font-extrabold uppercase leading-[0.98] tracking-[0.02em] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] [text-wrap:balance]">
                            {cleanTitle}
                          </h3>
                          <span className="inline-flex min-h-[28px] items-center justify-center border border-white/90 bg-black/20 px-4 py-1 font-sans text-[8px] font-medium uppercase tracking-[0.2em] text-white backdrop-blur-[2px] transition-colors duration-200 group-hover:bg-white group-hover:text-slate-950 group-active:bg-white group-active:text-slate-950 whitespace-nowrap">
                            Discover
                          </span>
                        </div>

                        <p className="whitespace-pre-line text-left font-sans text-[7px] min-[390px]:text-[7.5px] font-medium uppercase leading-[1.35] tracking-[0.05em] text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
                          {mobileCopy.right}
                        </p>
                      </div>
                    </div>

                    {/* Desktop: gentle gradient shadow on lower half */}
                    <div className="hidden md:block absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent pointer-events-none" />

                    {/* Desktop: top badges */}
                    <div className="hidden md:flex absolute top-4 left-4 right-4 z-10 items-center justify-between pointer-events-none">
                      <span className="inline-block px-3 py-1 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-md text-[10px] font-bold tracking-widest uppercase text-slate-900 dark:text-white shadow-sm border border-black/5 dark:border-white/10">
                        {displayCategory}
                      </span>
                      {getGalleryLocationLabel(gallery) && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-md text-[10px] font-medium tracking-wider uppercase text-emerald-300 shadow-sm border border-emerald-500/30">
                          <MapPin className="w-2.5 h-2.5 text-emerald-400" />
                          <span>{getGalleryLocationLabel(gallery)}</span>
                        </span>
                      )}
                    </div>

                    {/* Desktop: bottom information */}
                    <div className="hidden md:flex absolute bottom-0 inset-x-0 p-6 z-10 items-end justify-between">
                      <div>
                        <h3 className="font-serif text-2xl md:text-3xl font-medium text-white tracking-wide group-hover:translate-x-1 transition-transform duration-300">
                          {cleanTitle}
                        </h3>
                        <p className="text-slate-300 text-xs tracking-wider uppercase mt-1 font-sans">
                          View Gallery
                        </p>
                      </div>

                      <div className="w-10 h-10 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white group-hover:bg-white group-hover:text-slate-900 transition-all duration-300">
                        <ArrowUpRight className="w-5 h-5" />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Featured Published Projects Section */}
      {publishedProjects.length > 0 && (
        <section className="py-16 md:py-24 px-6 md:px-12 border-t border-slate-200/60 dark:border-slate-800/80 transition-colors">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 md:mb-12">
              <div>
                <p className="text-[11px] uppercase tracking-[0.22em] font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Editorial Stories
                </p>
                <h2 className="font-serif text-3xl md:text-5xl font-light tracking-tight text-slate-900 dark:text-slate-100">
                  Featured Projects
                </h2>
              </div>
              <Link
                to="/projects"
                className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] font-semibold text-slate-800 dark:text-slate-200 hover:text-slate-500 dark:hover:text-white transition-colors self-start sm:self-auto"
              >
                View All Projects
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
              {publishedProjects.slice(0, 3).map((project) => {
                const coverImg =
                  project.coverImage ||
                  project.photos.find((p) => p.isCover)?.url ||
                  project.photos[0]?.url ||
                  '';
                const coverSrc = coverImg ? rewriteUrlToR2(coverImg) : '';
                return (
                  <Link
                    key={project.id}
                    to={`/projects/${project.slug}`}
                    className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-white rounded-sm"
                  >
                    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-sm bg-slate-900">
                      {coverSrc ? (
                        <ProgressiveImage
                          src={coverSrc}
                          alt={project.title}
                          widths={PORTFOLIO_CARD_WIDTHS}
                          aspectRatio={4 / 5}
                          sizes="(max-width: 767px) 92vw, (max-width: 1023px) 46vw, 31vw"
                          quality={82}
                          priority="lazy"
                          containerClassName="relative w-full h-full overflow-hidden bg-slate-900"
                          className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 p-6 text-center">
                          <span className="font-serif text-xl text-slate-200">{project.title}</span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent opacity-80 group-hover:opacity-90 transition-opacity duration-500" />
                      <div className="absolute bottom-0 inset-x-0 p-6 flex items-end justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] uppercase tracking-[0.2em] font-semibold text-white/80 mb-1.5">
                            {project.category}
                            {project.location ? ` · ${project.location}` : ''}
                          </p>
                          <h3 className="font-serif text-2xl font-light text-white tracking-wide truncate group-hover:translate-x-0.5 transition-transform duration-300">
                            {project.title}
                          </h3>
                        </div>
                        <div className="w-9 h-9 shrink-0 rounded-full bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center text-white group-hover:bg-white group-hover:text-slate-900 transition-all duration-300">
                          <ArrowUpRight className="w-4 h-4" />
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Services & Coastal Storytelling Overview Section */}
      {(() => {
        const servicesConfig: ServicesSectionConfig = resolveServicesSectionConfig(settings.servicesSection);

        if (servicesConfig.showSection === false) {
          return null;
        }

        const ctaHref = (servicesConfig.ctaButtonLink || settings.contactLink || '').trim();
        const isCtaInternal = ctaHref.startsWith('/') && !ctaHref.startsWith('//');
        const isCtaExternalHttp = /^https?:\/\//i.test(ctaHref);
        const ctaButtonLabel = servicesConfig.ctaButtonText || "Enquire About a Session";
        const ctaButtonClassName =
          "w-full sm:w-auto max-w-full shrink-0 inline-flex items-center justify-center px-6 sm:px-8 py-3.5 bg-white text-slate-950 rounded-full text-xs font-semibold tracking-widest uppercase text-center hover:bg-slate-100 transition-all shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900";

        return (
          <section className="py-20 md:py-28 px-6 md:px-12 bg-white/70 dark:bg-slate-900/60 border-t border-slate-200/60 dark:border-slate-800 transition-colors">
            <div className="max-w-7xl mx-auto">
              <div className="max-w-3xl mb-16">
                {servicesConfig.eyebrow && (
                  <span className="text-[11px] sm:text-xs uppercase tracking-[0.25em] font-semibold text-slate-500 dark:text-slate-400 block mb-3">
                    {servicesConfig.eyebrow}
                  </span>
                )}
                <h2 className="font-serif text-3xl sm:text-4xl md:text-5xl font-normal text-slate-900 dark:text-white tracking-tight mb-4 leading-tight">
                  {servicesConfig.title}
                </h2>
                {servicesConfig.subtitle && (
                  <p className="text-slate-600 dark:text-slate-300 text-base md:text-lg font-light leading-relaxed">
                    {servicesConfig.subtitle}
                  </p>
                )}
              </div>

              <div
                className={
                  servicesConfig.services.length === 5
                    ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-8 md:gap-10'
                    : servicesConfig.services.length % 3 === 0
                      ? 'grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10'
                      : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 md:gap-10'
                }
              >
                {servicesConfig.services.map((service, index) => {
                  const isInternal = service.linkUrl?.startsWith('/') && !service.linkUrl?.startsWith('//');
                  const hashIdx = isInternal ? service.linkUrl.indexOf('#') : -1;
                  const targetHashId = hashIdx !== -1 ? service.linkUrl.slice(hashIdx + 1) : '';
                  const cardLinkClassName =
                    "text-xs uppercase tracking-wider font-semibold text-slate-900 dark:text-white hover:text-amber-600 dark:hover:text-amber-400 transition-colors inline-flex items-center gap-1.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/75 dark:focus-visible:ring-amber-300/80 focus-visible:ring-offset-4 focus-visible:ring-offset-[#FAF8F5] dark:focus-visible:ring-offset-[#151c28]";
                  const fiveCardSpanClass =
                    servicesConfig.services.length === 5
                      ? index < 3
                        ? 'lg:col-span-2'
                        : 'lg:col-span-3'
                      : '';

                  return (
                    <div 
                      key={service.id || index}
                      className={`p-8 rounded-2xl bg-[#FAF8F5] dark:bg-[#151c28] border border-slate-200/70 dark:border-slate-800/80 flex flex-col justify-between transition-all hover:shadow-md ${fiveCardSpanClass}`}
                    >
                      <div>
                        <span className="text-xs font-mono font-medium text-slate-400 dark:text-slate-500 block mb-3">
                          {service.number || String(index + 1).padStart(2, '0')}
                        </span>
                        <h3 className="font-serif text-2xl font-normal text-slate-900 dark:text-white mb-3">
                          {service.title}
                        </h3>
                        <p className="text-slate-600 dark:text-slate-300 text-sm font-light leading-relaxed mb-6">
                          {service.description}
                        </p>
                      </div>
                      {service.linkText && service.linkUrl && (
                        <div className="pt-4 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between">
                          {isInternal ? (
                            <Link 
                              to={service.linkUrl}
                              aria-label={`${service.linkText} — ${service.title}`}
                              onClick={() => {
                                if (targetHashId) {
                                  hasRestoredScroll.current = true;
                                  requestAnimationFrame(() => {
                                    document.getElementById(targetHashId)?.scrollIntoView({ behavior: 'smooth' });
                                  });
                                }
                              }}
                              className={cardLinkClassName}
                            >
                              <span>{service.linkText}</span>
                              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            </Link>
                          ) : (
                            <a 
                              href={service.linkUrl} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              aria-label={`${service.linkText} — ${service.title}`}
                              className={cardLinkClassName}
                            >
                              <span>{service.linkText}</span>
                              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Connected Internal Exploration & Call to Action */}
              {servicesConfig.showCta !== false && (
                <div className="mt-16 p-6 sm:p-8 md:p-10 rounded-2xl bg-slate-900 text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl">
                  <div className="text-center md:text-left min-w-0">
                    <h3 className="font-serif text-2xl md:text-3xl font-normal mb-2 text-white">
                      {servicesConfig.ctaTitle}
                    </h3>
                    <p className="text-slate-300 text-sm font-light max-w-xl">
                      {servicesConfig.ctaSubtitle === "Read our client FAQ, learn about our creative vision, or explore coastal guides in our Journal." ? (
                        <>
                          Read our client{' '}
                          <Link
                            to="/faq"
                            className="underline underline-offset-4 hover:text-white rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
                          >
                            FAQ
                          </Link>
                          , learn about{' '}
                          <Link
                            to="/about"
                            className="underline underline-offset-4 hover:text-white rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
                          >
                            our creative vision
                          </Link>
                          , or explore coastal guides in our{' '}
                          <Link
                            to="/blog"
                            className="underline underline-offset-4 hover:text-white rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
                          >
                            Journal
                          </Link>
                          .
                        </>
                      ) : (
                        servicesConfig.ctaSubtitle
                      )}
                    </p>
                  </div>
                  {isCtaInternal ? (
                    <Link to={ctaHref} className={ctaButtonClassName}>
                      {ctaButtonLabel}
                    </Link>
                  ) : (
                    <a
                      href={ctaHref}
                      target={isCtaExternalHttp ? '_blank' : undefined}
                      rel={isCtaExternalHttp ? 'noopener noreferrer' : undefined}
                      className={ctaButtonClassName}
                    >
                      {ctaButtonLabel}
                    </a>
                  )}
                </div>
              )}
            </div>
          </section>
        );
      })()}

      {/* Interactive Date & Destination Availability Checker Section */}
      <section id="availability" className="py-20 px-4 sm:px-6 md:px-12 max-w-6xl mx-auto scroll-mt-20">
        <DestinationAvailabilityChecker 
          initialDestinationId={checkerDestinationId}
          whatsappLink={settings.whatsappLink}
          brandName={settings.brandName}
        />
      </section>

      {/* Editorial Footer */}
      <footer className="bg-slate-950 text-white py-20 px-6 md:px-12 border-t border-white/10">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-10 pb-12 border-b border-white/10">
          <div>
            <button
              type="button"
              onClick={scrollToTopSmooth}
              className="font-serif text-3xl font-bold tracking-widest text-white hover:text-slate-200 transition-colors cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-sm"
            >
              {settings.brandName}
            </button>
            <p className="text-slate-400 text-xs tracking-wider uppercase mt-2">
              East African Photography &amp; Visual Storytelling
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs uppercase tracking-widest font-semibold text-slate-300">
            <Link
              to="/"
              onClick={() => handleFooterHomeClick(true)}
              className="text-white font-bold border-b border-white py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-sm"
            >
              Portfolio
            </Link>
            <Link
              to="/blog"
              className="hover:text-white transition-colors py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-sm"
            >
              Journal
            </Link>
            <Link
              to="/about"
              className="hover:text-white transition-colors py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-sm"
            >
              About
            </Link>
            <Link
              to="/faq"
              className="hover:text-white transition-colors py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-sm"
            >
              FAQ
            </Link>
            {settings.instagramLink && (
              <a
                href={settings.instagramLink}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-colors py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-sm"
              >
                Instagram
              </a>
            )}
            {settings.tiktokLink && (
              <a
                href={settings.tiktokLink}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-colors py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-sm"
              >
                TikTok
              </a>
            )}
            <a 
              href={formatWhatsappUrl(settings.whatsappLink, 'https://wa.me/254705268604')} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="hover:text-white transition-colors py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-sm"
            >
              WhatsApp
            </a>
            {settings.footerEmail && (
              <a
                href={`mailto:${settings.footerEmail}`}
                className="hover:text-white transition-colors py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-sm"
              >
                Email
              </a>
            )}
          </div>
        </div>

        <div className="max-w-7xl mx-auto pt-8 flex flex-col sm:flex-row justify-between items-center text-xs text-slate-500 gap-4">
          <p>© {new Date().getFullYear()} {settings.brandName} Photography. All Rights Reserved.</p>
          <p>Mombasa, Lamu &amp; Malindi, Kenya</p>
        </div>
      </footer>
    </div>
  );
}
