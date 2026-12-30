import type { EditorialGridLayout } from '../utils/editorialGrid';

export type ProjectStatus = 'draft' | 'published' | 'archived';

export type ProjectLayoutBlockType = EditorialGridLayout | 'text';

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
  heading?: string;
  body?: string;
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
  description: string;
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
