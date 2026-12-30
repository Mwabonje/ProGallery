-- Optional dedicated schema migration for Projects Management System.
-- NOTE: The integrated `/admin/projects` module currently works out of the box
-- using the existing `public.galleries` system-record pattern (`category = 'PROJECTS'`,
-- `client_name = '__PROJECTS__'`, `link_enabled = false`), matching `__ABOUT__`, `__FAQ__`,
-- and `SITE_SETTINGS` with zero schema changes required.
--
-- Apply this SQL in your existing Supabase project ONLY if you later wish to migrate
-- Projects into dedicated relational tables.

CREATE TABLE IF NOT EXISTS public.projects (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  photographer_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  title text NOT NULL,
  slug text NOT NULL,
  category text,
  client text,
  location text,
  year text,
  excerpt text,
  description text,
  cover_image text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  credits jsonb NOT NULL DEFAULT '[]'::jsonb,
  editorial_blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  seo jsonb NOT NULL DEFAULT '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (photographer_id, slug)
);

CREATE TABLE IF NOT EXISTS public.project_photos (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  file_url text NOT NULL,
  file_path text,
  alt text DEFAULT '',
  caption text,
  is_cover boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_photos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Photographers manage own projects" ON public.projects;
CREATE POLICY "Photographers manage own projects"
ON public.projects
FOR ALL
USING (auth.uid() = photographer_id)
WITH CHECK (auth.uid() = photographer_id);

DROP POLICY IF EXISTS "Public view published projects" ON public.projects;
CREATE POLICY "Public view published projects"
ON public.projects
FOR SELECT
USING (status = 'published');

DROP POLICY IF EXISTS "Photographers manage own project photos" ON public.project_photos;
CREATE POLICY "Photographers manage own project photos"
ON public.project_photos
FOR ALL
USING (
  project_id IN (
    SELECT id FROM public.projects WHERE photographer_id = auth.uid()
  )
)
WITH CHECK (
  project_id IN (
    SELECT id FROM public.projects WHERE photographer_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Public view published project photos" ON public.project_photos;
CREATE POLICY "Public view published project photos"
ON public.project_photos
FOR SELECT
USING (
  project_id IN (
    SELECT id FROM public.projects WHERE status = 'published'
  )
);
