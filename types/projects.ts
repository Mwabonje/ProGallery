import type { EditorialGridLayout } from '../utils/editorialGrid';

export type ProjectStatus = 'draft' | 'published' | 'archived';

export type ProjectTextAlign = 'left' | 'center' | 'right';
export type ProjectContentWidth = 'narrow' | 'wide';
export type ProjectParagraphSpacing = 'compact' | 'relaxed' | 'airy';
export type ProjectBlockWidth = 'narrow' | 'wide' | 'full';

export type ProjectLayoutBlockType =
  | EditorialGridLayout
  | 'asymmetric'
  | 'image-text'
  | 'text'
  | 'description'
  | 'gallery'
  | 'credits';

export interface ProjectDescriptionSection {
  enabled: boolean;
  heading: string;
  content: string;
  alignment: ProjectTextAlign;
  width: ProjectContentWidth;
  paragraphSpacing: ProjectParagraphSpacing;
}

export interface ProjectPhoto {
  id: string;
  url: string;
  filePath?: string; // R2 object key when uploaded via Projects module
  alt: string;
  caption?: string;
  isCover?: boolean;
  order: number;
  width?: number;
  height?: number;
  source?: 'upload' | 'gallery' | 'url';
}

export interface ProjectCredit {
  id: string;
  role: string;
  name: string;
  url?: string;
}

export interface ProjectEditorialBlock {
  id: string;
  type: ProjectLayoutBlockType;
  photoIds: string[];
  caption?: string;
  sectionTitle?: string;
  heading?: string;
  body?: string;
  enabled?: boolean;
  alignment?: ProjectTextAlign;
  width?: ProjectBlockWidth;
  mediaSide?: 'left' | 'right';
  preserveAspect?: boolean;
  paragraphSpacing?: ProjectParagraphSpacing;
  order: number;
}

export interface ProjectSeoMeta {
  metaTitle: string;
  metaDescription: string;
  focusKeyword?: string;
  canonicalUrl?: string;
  ogImage?: string;
  noIndex?: boolean;
}

export interface ProjectRecord {
  id: string;
  title: string;
  slug: string;
  category: string;
  client?: string;
  location?: string;
  year: string;
  excerpt: string;
  description: string; // Kept synchronized with plain-text fallback for SEO/search/back-compat
  descriptionSection?: ProjectDescriptionSection;
  coverImage?: string;
  status: ProjectStatus;
  photos: ProjectPhoto[];
  credits: ProjectCredit[];
  editorialBlocks: ProjectEditorialBlock[];
  seo: ProjectSeoMeta;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string | null;
}

export const DEFAULT_DESCRIPTION_SECTION: ProjectDescriptionSection = {
  enabled: true,
  heading: '',
  content: '',
  alignment: 'left',
  width: 'narrow',
  paragraphSpacing: 'relaxed',
};

export const resolveDescriptionSection = (
  project: Pick<ProjectRecord, 'description' | 'descriptionSection'>
): ProjectDescriptionSection => {
  if (project.descriptionSection) {
    return {
      enabled: project.descriptionSection.enabled !== false,
      heading: project.descriptionSection.heading || '',
      content: project.descriptionSection.content || '',
      alignment: project.descriptionSection.alignment || 'left',
      width: project.descriptionSection.width || 'narrow',
      paragraphSpacing: project.descriptionSection.paragraphSpacing || 'relaxed',
    };
  }
  return {
    ...DEFAULT_DESCRIPTION_SECTION,
    content: project.description || '',
  };
};

export const PROJECT_CATEGORIES = [
  'Weddings',
  'Couples',
  'Portraits',
  'Hospitality',
  'Places & Portraits',
  'Editorial',
  'Commercial',
  'Films',
] as const;

export const DEFAULT_CREDIT_ROLES = [
  'Photographer',
  'Lead Photographer',
  'Second Shooter',
  'Art Direction',
  'Styling',
  'Hair & Makeup',
  'Florals',
  'Venue',
  'Client / Brand',
  'Planner',
  'Filmmaker',
  'Assistant',
] as const;

export const PROJECT_BLOCK_META: Record<
  ProjectLayoutBlockType,
  {
    label: string;
    shortLabel: string;
    description: string;
    maxPhotos: number;
    category: 'photo' | 'story' | 'section';
  }
> = {
  'full-width': {
    label: 'Full-Width Photograph',
    shortLabel: 'Full-Width',
    description: 'Expansive single frame — ideal for hero pauses and landscapes.',
    maxPhotos: 1,
    category: 'photo',
  },
  '2-col': {
    label: 'Two-Column Portrait Gallery',
    shortLabel: '2-Column',
    description: 'Balanced diptych of two companion photographs side by side.',
    maxPhotos: 2,
    category: 'photo',
  },
  '3-col': {
    label: 'Three-Column Triptych',
    shortLabel: '3-Column',
    description: 'Three frames in a calm horizontal exhibition sequence.',
    maxPhotos: 3,
    category: 'photo',
  },
  mosaic: {
    label: 'Asymmetric Mosaic',
    shortLabel: 'Mosaic',
    description: 'One commanding photograph paired with two stacked details.',
    maxPhotos: 3,
    category: 'photo',
  },
  asymmetric: {
    label: 'Asymmetric Gallery Pair',
    shortLabel: 'Asymmetric',
    description: 'Large anchor photograph paired with an offset smaller study.',
    maxPhotos: 2,
    category: 'photo',
  },
  'image-text': {
    label: 'Alternating Image & Text',
    shortLabel: 'Image + Text',
    description: 'Magazine split pairing a photograph with formatted commentary.',
    maxPhotos: 1,
    category: 'story',
  },
  text: {
    label: 'Editorial Text / Chapter',
    shortLabel: 'Text / BTS',
    description: 'Rich text pause for concepts, notes, or behind-the-scenes stories.',
    maxPhotos: 0,
    category: 'story',
  },
  description: {
    label: 'Project Description',
    shortLabel: 'Description',
    description: 'Places your optional Project Description exactly here in the page.',
    maxPhotos: 0,
    category: 'section',
  },
  gallery: {
    label: 'Remaining Gallery',
    shortLabel: 'Gallery',
    description: 'Places any photos not assigned to a layout section.',
    maxPhotos: 0,
    category: 'section',
  },
  credits: {
    label: 'Project Credits',
    shortLabel: 'Credits',
    description: 'Places collaborators, venues, and creative credits here.',
    maxPhotos: 0,
    category: 'section',
  },
};

export const createEmptyProject = (overrides?: Partial<ProjectRecord>): ProjectRecord => {
  const now = new Date().toISOString();
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    title: '',
    slug: '',
    category: 'Weddings',
    client: '',
    location: '',
    year: String(new Date().getFullYear()),
    excerpt: '',
    description: '',
    descriptionSection: { ...DEFAULT_DESCRIPTION_SECTION },
    coverImage: '',
    status: 'draft',
    photos: [],
    credits: [
      {
        id: `cred_${Date.now()}`,
        role: 'Photographer',
        name: 'Michael Mwabonje',
      },
    ],
    editorialBlocks: [],
    seo: {
      metaTitle: '',
      metaDescription: '',
      focusKeyword: '',
      canonicalUrl: '',
      ogImage: '',
      noIndex: false,
    },
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
    ...overrides,
  };
};
