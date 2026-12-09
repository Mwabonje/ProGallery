export interface Profile {
  id: string;
  email: string;
  role: 'photographer' | 'client';
}

export interface Gallery {
  id: string;
  photographer_id: string;
  client_name: string;
  title: string;
  category?: string; // New: Portfolio category (e.g. Wedding, Portraits)
  agreed_balance: number;
  amount_paid: number;
  link_enabled: boolean;
  selection_enabled: boolean; // New: Toggle selection mode
  selection_status: 'pending' | 'submitted' | 'completed';
  selection_limit?: number;
  downloads_before_clearing?: number;
  seo_title?: string;
  seo_description?: string;
  password?: string;
  created_at: string;
}

export interface GalleryFile {
  id: string;
  gallery_id: string;
  file_url: string;
  file_path: string; // Storage path for deletion
  file_type: 'image' | 'video';
  file_size?: number; // File size in bytes
  created_at: string;
  expires_at: string;
  download_count: number;
  is_edited: boolean;
  caption?: string; // New: Description/caption for each specific file (e.g., Print details)
  title?: string; // Print Title
  description?: string; // Print Description
  print_size?: string; // Print Size
  material?: string; // Print Material
  price?: string; // Print Price
  thumbnail_url?: string;
  thumbnail_path?: string;
  views?: number;
  clicks?: number;
}

export interface Selection {
  gallery_id: string;
  file_id: string;
  client_note?: string;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  gallery_id: string;
  action: string;
  timestamp: string;
}
export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  date: string;
  author: string;
  cover_image: string;
  category: string;
  categories?: string[];
  tags: string[];
  seo_title?: string;
  seo_description?: string;
  password?: string;
  status?: 'draft' | 'scheduled' | 'published';
  views?: number;
  clicks?: number;
}

export interface FAQItem {
  id: string;
  category: 'general' | 'weddings' | 'hospitality' | 'delivery' | string;
  categoryLabel: string;
  question: string;
  answer: string;
}

export interface ServiceOfferingItem {
  id: string;
  number: string;
  title: string;
  description: string;
  linkText: string;
  linkUrl: string;
}

export interface ServicesSectionConfig {
  showSection: boolean;
  eyebrow: string;
  title: string;
  subtitle: string;
  services: ServiceOfferingItem[];
  showCta: boolean;
  ctaTitle: string;
  ctaSubtitle: string;
  ctaButtonText: string;
  ctaButtonLink: string;
}

export const DEFAULT_SERVICES_SECTION: ServicesSectionConfig = {
  showSection: true,
  eyebrow: "Photography Services · Malindi, Kilifi County & Kenyan Coast",
  title: "Photography Services & Visual Storytelling Across the Coast",
  subtitle: "Led by independent photographer and visual storyteller Michael Mwabonje in Malindi, Mwabonje Photography offers portrait and lifestyle sessions, couple photography, destination weddings, hospitality and architectural photography, and cinematic films across Malindi, Watamu, Kilifi, Lamu, and Kenya.",
  services: [
    {
      id: "srv-1",
      number: "01",
      title: "Portrait & Lifestyle Photography",
      description: "Portrait photography in Malindi, creating natural lifestyle portraits and personal stories across Kenya's coast.",
      linkText: "Explore Portrait Work",
      linkUrl: "/?category=PORTRAITS#work"
    },
    {
      id: "srv-2",
      number: "02",
      title: "Couple Portraits & Love Stories",
      description: "Couples photoshoots in Malindi, Watamu, Lamu and other beautiful coastal destinations in Kenya.",
      linkText: "Explore Couple Portraits",
      linkUrl: "/?category=COUPLES#work"
    },
    {
      id: "srv-3",
      number: "03",
      title: "Weddings & Elopements",
      description: "Wedding and elopement photography in Malindi, Watamu, Lamu and destinations across Kenya.",
      linkText: "Explore Wedding Stories",
      linkUrl: "/?category=WEDDING#work"
    },
    {
      id: "srv-4",
      number: "04",
      title: "Hospitality & Architectural Photography",
      description: "Professional photography for boutique hotels, luxury villas, resorts and hospitality brands along the Kenyan coast.",
      linkText: "Explore Hospitality Work",
      linkUrl: "/?category=AIRBNB#work"
    },
    {
      id: "srv-5",
      number: "05",
      title: "Cinematic Films & Visual Storytelling",
      description: "Cinematic films for weddings, hospitality brands, couples and destination experiences across Kenya.",
      linkText: "Explore Film Work",
      linkUrl: "/?category=FILMS#work"
    }
  ],
  showCta: true,
  ctaTitle: "Planning a shoot or celebrating on the coast?",
  ctaSubtitle: "Read our client FAQ, learn about our creative vision, or explore coastal guides in our Journal.",
  ctaButtonText: "Enquire About a Session",
  ctaButtonLink: ""
};

// Only complete, positively identified untouched legacy service sets (matching all fields)
// may be auto-upgraded. Partial title/link matches are intentionally excluded so customised
// descriptions, numbering, IDs, or extra properties are never silently overwritten.
const LEGACY_DEFAULT_SERVICE_SETS: ReadonlyArray<ReadonlyArray<ServiceOfferingItem>> = [
  [
    {
      id: "srv-1",
      number: "01",
      title: "Portrait & Lifestyle Photography",
      description: "Personal branding, individual portraits, editorial portraits and documentary lifestyle sessions shaped by coastal light — serving clients seeking a portrait photographer in Malindi, Watamu and Lamu.",
      linkText: "Explore Portrait Work",
      linkUrl: "/?category=PORTRAITS#work"
    },
    {
      id: "srv-2",
      number: "02",
      title: "Couple Portraits & Love Stories",
      description: "Engagement sessions, anniversary portraits, romantic photoshoots and intimate couple experiences. Book a dedicated couple photographer in Malindi, a sunrise couple photoshoot in Watamu, or couple photography in Lamu.",
      linkText: "Explore Couple Portraits",
      linkUrl: "/?category=COUPLES#work"
    },
    {
      id: "srv-3",
      number: "03",
      title: "Weddings & Elopements",
      description: "Destination weddings, intimate beach ceremonies and unscripted coastal celebrations documented with natural light and quiet emotion by an experienced wedding photographer in Kenya.",
      linkText: "Explore Wedding Stories",
      linkUrl: "/?category=WEDDING#work"
    },
    {
      id: "srv-4",
      number: "04",
      title: "Hospitality & Architectural Photography",
      description: "Editorial imagery for boutique hotels, luxury villas, resorts and curated interiors — tailored for brands seeking a hospitality photographer in Kenya and architectural photography in Kenya.",
      linkText: "Explore Hospitality Work",
      linkUrl: "/?category=AIRBNB#work"
    },
    {
      id: "srv-5",
      number: "05",
      title: "Cinematic Films & Visual Storytelling",
      description: "Short films, brand films, hospitality motion stories and documentary-style visual content capturing movement, atmosphere and the rhythm of Kenya's coast.",
      linkText: "Explore Film Work",
      linkUrl: "/?category=FILMS#work"
    }
  ]
];

const SERVICE_ITEM_KNOWN_KEYS = new Set([
  'id',
  'number',
  'title',
  'description',
  'linkText',
  'linkUrl',
]);

const isExactLegacyServiceItem = (
  item: unknown,
  expected: ServiceOfferingItem
): boolean => {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return false;
  }
  const record = item as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.some((key) => !SERVICE_ITEM_KNOWN_KEYS.has(key))) {
    return false;
  }
  return (
    record.id === expected.id &&
    record.number === expected.number &&
    record.title === expected.title &&
    record.description === expected.description &&
    record.linkText === expected.linkText &&
    record.linkUrl === expected.linkUrl
  );
};

export const isLegacyDefaultServices = (services?: ServiceOfferingItem[] | null): boolean => {
  if (!Array.isArray(services) || services.length === 0) {
    return false;
  }
  return LEGACY_DEFAULT_SERVICE_SETS.some(
    (legacySet) =>
      services.length === legacySet.length &&
      services.every((item, idx) => isExactLegacyServiceItem(item, legacySet[idx]))
  );
};

export const resolveServicesSectionConfig = (
  raw?: Partial<ServicesSectionConfig> | null
): ServicesSectionConfig => {
  const hasSavedServices = Array.isArray(raw?.services) && raw.services.length > 0;
  const hasCustomServices = hasSavedServices && !isLegacyDefaultServices(raw?.services);

  const normalizedEyebrow =
    typeof raw?.eyebrow !== 'string' ||
    raw.eyebrow === "Studio Offerings · Malindi, Kilifi County & Kenyan Coast"
      ? DEFAULT_SERVICES_SECTION.eyebrow
      : raw.eyebrow;

  const normalizedSubtitle =
    typeof raw?.subtitle !== 'string' ||
    raw.subtitle ===
      "Based in Malindi, Mwabonje Photography documents intimate weddings, architectural hospitality retreats, and authentic lifestyle portraits across Malindi, Watamu, Kilifi, and Lamu Island."
      ? DEFAULT_SERVICES_SECTION.subtitle
      : raw.subtitle;

  return {
    ...DEFAULT_SERVICES_SECTION,
    ...(raw || {}),
    eyebrow: normalizedEyebrow,
    subtitle: normalizedSubtitle,
    services: hasCustomServices ? raw!.services! : DEFAULT_SERVICES_SECTION.services
  };
};

export const normalizePortfolioCategory = (value?: string | null): string =>
  (value || '')
    .replace(/\s*\[(swipe|grid)\]/gi, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();

const PORTFOLIO_CATEGORY_ALIAS_GROUPS: ReadonlyArray<ReadonlyArray<string>> = [
  ['PORTRAITS', 'PORTRAIT'],
  ['COUPLES', 'COUPLE'],
  ['WEDDING', 'WEDDINGS'],
  ['AIRBNB', 'HOSPITALITY'],
  ['FILMS', 'FILM'],
];

export const resolveCanonicalPortfolioCategory = (value?: string | null): string => {
  const normalized = normalizePortfolioCategory(value);
  if (!normalized) return 'ALL';
  const matchedGroup = PORTFOLIO_CATEGORY_ALIAS_GROUPS.find((group) =>
    group.includes(normalized)
  );
  return matchedGroup ? matchedGroup[0] : normalized;
};

export const matchesPortfolioCategory = (
  galleryCategory?: string | null,
  selectedCategory?: string | null
): boolean => {
  const normalizedSelected = normalizePortfolioCategory(selectedCategory);
  if (!normalizedSelected || normalizedSelected === 'ALL') {
    return true;
  }

  const normalizedCat = normalizePortfolioCategory(galleryCategory);
  if (!normalizedCat) {
    return false;
  }

  const matchedGroup = PORTFOLIO_CATEGORY_ALIAS_GROUPS.find((group) =>
    group.includes(normalizedSelected)
  );
  const aliases = matchedGroup ? matchedGroup : [normalizedSelected];

  if (aliases.includes(normalizedCat)) {
    return true;
  }

  const catTokens = normalizedCat
    .split(/[\s,&/|]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  return aliases.some((alias) => catTokens.includes(alias));
};
