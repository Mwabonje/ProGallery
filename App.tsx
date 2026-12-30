import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from './services/supabase';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { GalleryManager } from './pages/GalleryManager';
import { ClientGallery } from './pages/ClientGallery';
import { Session } from '@supabase/supabase-js';
import { UploadProvider } from './contexts/UploadContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { Toaster } from 'sonner';

import { Portfolio } from './pages/Portfolio';
import { LiveDisplay } from './pages/LiveDisplay';
import { Blog } from './pages/Blog';
import { BlogPost } from './pages/BlogPost';
import { About } from './pages/About';
import { FAQ } from './pages/FAQ';
import { Projects } from './pages/Projects';
import { ProjectDetail } from './pages/ProjectDetail';
import { WhatsAppFloatingChat } from './components/WhatsAppFloatingChat';
import { syncPublishedProjectsIfNeeded } from './services/projectsService';

const App: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const lastSyncedUserIdRef = React.useRef<string | null>(null);
  const runOnceProjectSync = (uid?: string) => {
    if (!uid || lastSyncedUserIdRef.current === uid) return;
    lastSyncedUserIdRef.current = uid;
    syncPublishedProjectsIfNeeded(uid);
  };

  useEffect(() => {
    // Check for hash parameters for auth (e.g. access_token, error, type=signup)
    const hash = window.location.hash;
    const isAuthRedirect = hash && (hash.includes('access_token') || hash.includes('error') || hash.includes('type='));

    // If we are NOT processing an auth redirect, we can check the local storage session immediately.
    // If we ARE processing a redirect, we wait for onAuthStateChange to fire to avoid race conditions.
    if (!isAuthRedirect) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        setSession(session);
        setLoading(false);
        if (session?.user?.id) {
          runOnceProjectSync(session.user.id);
          supabase
            .from('galleries')
            .update({ link_enabled: true })
            .eq('photographer_id', session.user.id)
            .in('category', ['SETTINGS', 'ABOUT'])
            .eq('link_enabled', false)
            .then(() => {});

          supabase
            .from('galleries')
            .select('id, title')
            .eq('photographer_id', session.user.id)
            .eq('category', 'SETTINGS')
            .then(({ data: gals }) => {
              if (gals && gals.length > 0) {
                for (const g of gals) {
                  if (g.title) {
                    try {
                      const p = JSON.parse(g.title);
                      if (p.heroTitle && (p.heroTitle.includes('Salt, light') || p.heroTitle.includes('*slow*') || p.heroTitle === 'Hospitality, Portraits & Documentary Photography')) {
                        p.heroTitle = "Visual Storyteller\n& *Lifestyle* Photographer";
                        p.heroSubtitle = "Photography and film on the Kenyan coast — capturing authentic lifestyle moments, hospitality, weddings, and the quiet architecture of the places in between.";
                        supabase.from('galleries').update({ title: JSON.stringify(p), link_enabled: true }).eq('id', g.id).then(() => {});
                      }
                    } catch(e) {}
                  }
                }
              }
            }).then(undefined, () => {});
        }
      }).catch((err) => {
        console.warn("Supabase session check failed:", err);
        setLoading(false);
      });
    }

    // Listen for auth changes (this handles the hash parsing for magic links/confirmations)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setLoading(false);
      if (session?.user?.id) {
        runOnceProjectSync(session.user.id);
        supabase
          .from('galleries')
          .update({ link_enabled: true })
          .eq('photographer_id', session.user.id)
          .in('category', ['SETTINGS', 'ABOUT'])
          .eq('link_enabled', false)
          .then(() => {});

        supabase
          .from('galleries')
          .select('id, title')
          .eq('photographer_id', session.user.id)
          .eq('category', 'SETTINGS')
          .then(({ data: gals }) => {
            if (gals && gals.length > 0) {
              for (const g of gals) {
                if (g.title) {
                  try {
                    const p = JSON.parse(g.title);
                    if (p.heroTitle && (p.heroTitle.includes('Salt, light') || p.heroTitle.includes('*slow*') || p.heroTitle === 'Hospitality, Portraits & Documentary Photography')) {
                      p.heroTitle = "Visual Storyteller\n& *Lifestyle* Photographer";
                      p.heroSubtitle = "Photography and film on the Kenyan coast — capturing authentic lifestyle moments, hospitality, weddings, and the quiet architecture of the places in between.";
                      supabase.from('galleries').update({ title: JSON.stringify(p), link_enabled: true }).eq('id', g.id).then(() => {});
                    }
                  } catch(e) {}
                }
              }
            }
          }).then(undefined, () => {});
      }
    });

    // Safety timeout: never block the UI for more than 500ms on auth checks
    const safetyTimer = setTimeout(() => {
      setLoading(false);
    }, 500);

    return () => {
      clearTimeout(safetyTimer);
      subscription.unsubscribe();
    };
  }, []);

  return (
    <ThemeProvider>
      <UploadProvider>
        <Toaster position="top-center" richColors />
        <Router>
          <Routes>
            {/* Public Routes - Render immediately */}
            <Route path="/" element={<Portfolio />} />
            <Route path="/login" element={loading ? <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-slate-900 text-slate-400">Loading...</div> : (!session ? <Login /> : <Navigate to="/dashboard" replace />)} />
            <Route path="/admin" element={loading ? <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-slate-900 text-slate-400">Loading...</div> : (!session ? <Navigate to="/login" replace /> : <Navigate to="/dashboard" replace />)} />
            <Route path="/g/:galleryId" element={<ClientGallery />} />
            <Route path="/g/:galleryId/display" element={<LiveDisplay />} />
            <Route path="/p/:photographerId" element={<Portfolio />} />
            <Route path="/prints" element={<Navigate to="/" replace />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/blog/:slug" element={<BlogPost />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:slug" element={<ProjectDetail />} />
            <Route path="/about" element={<About />} />
            <Route path="/faq" element={<FAQ />} />

            {/* Protected Photographer Routes */}
            <Route path="/dashboard" element={
              loading ? (
                <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-slate-900 text-slate-400">Loading...</div>
              ) : session ? (
                <Dashboard />
              ) : <Navigate to="/login" replace />
            } />

            <Route path="/admin/projects" element={
              loading ? (
                <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-slate-900 text-slate-400">Loading...</div>
              ) : session ? (
                <Dashboard />
              ) : <Navigate to="/login" replace />
            } />
            
            <Route path="/gallery/:id" element={
              loading ? (
                <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-slate-900 text-slate-400">Loading...</div>
              ) : session ? (
                <Layout>
                  <GalleryManager />
                </Layout>
              ) : <Navigate to="/login" replace />
            } />

            {/* Vanity URL for Galleries and Sub-Galleries (e.g. /editorial/client-a) */}
            <Route path="/:galleryId/:subGallerySlug" element={<ClientGallery />} />
            <Route path="/:galleryId" element={<ClientGallery />} />

            {/* Default fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <WhatsAppFloatingChat />
        </Router>
      </UploadProvider>
    </ThemeProvider>
  );
};

export default App;