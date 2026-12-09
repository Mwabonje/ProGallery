import React, { useEffect, useState, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Upload, Trash2, Save, ExternalLink, RefreshCw, Eye, Lock, Unlock, Download, DollarSign, Calculator, Check, Copy, Clock, Loader2, ArrowLeft, Heart, Filter, FileDown, Edit2, Star, List, LayoutGrid, MessageSquare, Folder, X, QrCode, Flame, MessageCircle, Send } from 'lucide-react';

import { toast } from 'sonner';

import { supabase } from '../services/supabase';
import { Gallery, GalleryFile } from '../types';
import { formatCurrency, formatDate, getOptimizedImageUrl, rewriteUrlToR2, getCleanGalleryTitle, getCleanGalleryDescription, getCleanGalleryLocation, getParentGalleryId, parseGalleryMetadata, buildUpdatedGalleryTitleJson } from '../utils/formatters';
import { generateSlug } from '../utils/slug';
import { getApiUrl } from '../utils/api';
import { useUpload } from '../contexts/UploadContext';
import { useNavigate } from 'react-router-dom';
import JSZip from 'jszip';
import { ManagedHelmet } from '../components/SEO';
import { WhatsAppDeliveryShareModal } from '../components/WhatsAppDeliveryShareModal';

export const GalleryManager: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [files, setFiles] = useState<GalleryFile[]>([]);
  const [clientSelections, setClientSelections] = useState<string[]>([]);
  const [selectionNotes, setSelectionNotes] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  
  // Use Global Upload Context
  const { uploading, progress, activeGalleryId, uploadFiles, uploadTasks } = useUpload();
  const isUploadingThisGallery = uploading && activeGalleryId === id;
  
  // Track previous uploading state to trigger refresh on completion
  const prevUploadingRef = useRef(uploading);

  // Edit states
  const [agreedAmount, setAgreedAmount] = useState<number | ''>('');
  const [paid, setPaid] = useState<number | ''>('');
  const [downloadsBeforeClearing, setDownloadsBeforeClearing] = useState<number | ''>('');
  const [paymentUpdated, setPaymentUpdated] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [schemaMissing, setSchemaMissing] = useState(false);
  
  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [editClientName, setEditClientName] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [galleryPassword, setGalleryPassword] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editLayout, setEditLayout] = useState<'grid' | 'swipe'>('grid');
  const [editParentGalleryId, setEditParentGalleryId] = useState<string>('');
  const [allPhotographerGalleries, setAllPhotographerGalleries] = useState<Gallery[]>([]);
  const [subGalleries, setSubGalleries] = useState<Gallery[]>([]);
  const [isSubGalleryModalOpen, setIsSubGalleryModalOpen] = useState(false);
  const [isWhatsAppShareModalOpen, setIsWhatsAppShareModalOpen] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [newSubDescription, setNewSubDescription] = useState('');
  const [newSubLocation, setNewSubLocation] = useState('');
  const [isCreatingSub, setIsCreatingSub] = useState(false);
  const [selectedExistingSubId, setSelectedExistingSubId] = useState('');
  
  // UI States
  const [checkedFiles, setCheckedFiles] = useState<string[]>([]);
  const [isZipping, setIsZipping] = useState(false);
  const [layoutView, setLayoutView] = useState<'list' | 'grid'>('list');
  const [isHeatmapActive, setIsHeatmapActive] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Rename Modal State
  const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
  const [isExtendModalOpen, setIsExtendModalOpen] = useState(false);
  const [renameBaseName, setRenameBaseName] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameTargetFile, setRenameTargetFile] = useState<GalleryFile | null>(null);

  const [viewFilter, setViewFilter] = useState<'all' | 'selected' | 'notes' | 'main' | 'extras'>('all');
  const [showEditedIndicator, setShowEditedIndicator] = useState(false);
  const editedIndicatorTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Expiration settings (in hours)
  const [expiryHours, setExpiryHours] = useState<number>(24);
  const [isDragging, setIsDragging] = useState(false);

  // Load preference specific to this gallery ID
  useEffect(() => {
    if (!id) return;
    try {
        const key = `gallery_expiry_${id}`;
        const saved = localStorage.getItem(key);
        if (saved) {
            setExpiryHours(parseFloat(saved));
        } else {
            setExpiryHours(24);
        }
    } catch {
        setExpiryHours(24);
    }
  }, [id]);

  // Save preference specific to this gallery ID when it changes
  useEffect(() => {
    if (!id) return;
    const key = `gallery_expiry_${id}`;
    localStorage.setItem(key, expiryHours.toString());
  }, [expiryHours, id]);

  useEffect(() => {
    if (id) fetchGalleryData();
  }, [id]);

  // Effect to refresh data when global upload finishes
  useEffect(() => {
    const wasUploading = prevUploadingRef.current;
    if (wasUploading && !uploading) {
        fetchGalleryData();
    }
    prevUploadingRef.current = uploading;
  }, [uploading]);

  const fetchGalleryData = async () => {
    if (!id) return;
    
    // Check if new columns exist
    const { error: schemaErr } = await supabase.from('files').select('price, views, clicks').limit(1);
    if (schemaErr && schemaErr.message.includes('column')) {
        setSchemaMissing(true);
    } else {
        // Check if the ad-blocker safe RPC exists
        const { error: rpcErr } = await supabase.rpc('update_file_v', { fid: '00000000-0000-0000-0000-000000000000' });
        const { error: gallerySchemaErr } = await supabase.from('galleries').select('downloads_before_clearing').limit(1);
        if (rpcErr && rpcErr.code === 'PGRST202') {
            setSchemaMissing(true);
        } else if (gallerySchemaErr && gallerySchemaErr.message.includes('column')) {
            setSchemaMissing(true);
        } else {
            setSchemaMissing(false);
        }
    }
    
    // Get Gallery
    const { data: galData, error: galError } = await supabase
      .from('galleries')
      .select('*')
      .eq('id', id)
      .single();
    
    if (galError) {
      console.error(galError);
      return;
    }
    
    setGallery(galData);
    setAgreedAmount(galData.agreed_balance === 0 ? '' : galData.agreed_balance);
    setPaid(galData.amount_paid === 0 ? '' : galData.amount_paid);
    setDownloadsBeforeClearing(galData.downloads_before_clearing === 0 || !galData.downloads_before_clearing ? '' : galData.downloads_before_clearing);

    const parsedMeta = parseGalleryMetadata(galData);
    let clientNameVal = parsedMeta.projectTitle || galData.client_name || '';
    let titleVal = parsedMeta.projectDescription || '';
    setEditClientName(clientNameVal);
    setEditTitle(titleVal);
    setEditLocation(parsedMeta.location || '');
    setEditCategory(galData.category?.replace(/\s*\[(swipe|grid)\]/gi, '').trim() || '');
    setEditLayout(galData.category?.match(/\[swipe\]/i) ? 'swipe' : 'grid');
    setEditParentGalleryId(parsedMeta.parentGalleryId || '');

    // Fetch all galleries by this photographer for parent/sub relationships
    if (galData.photographer_id) {
      supabase
        .from('galleries')
        .select('*')
        .eq('photographer_id', galData.photographer_id)
        .order('created_at', { ascending: false })
        .then(({ data: allGals }) => {
          if (allGals) {
            setAllPhotographerGalleries(allGals);
            const subs = allGals.filter(g => getParentGalleryId(g) === id);
            setSubGalleries(subs);
          }
        })
        .then(undefined, err => console.warn('Error loading photographer galleries:', err));
    }

    // Get Files
    let allFiles: GalleryFile[] = [];
    let hasMore = true;
    let offset = 0;
    const limit = 1000;
    
    while (hasMore) {
      const { data: fileData, error: fileError } = await supabase
        .from('files')
        .select('*')
        .eq('gallery_id', id)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);
        
      if (fileData) {
          allFiles = [...allFiles, ...fileData];
          if (fileData.length < limit) {
              hasMore = false;
          } else {
              offset += limit;
          }
      } else {
          hasMore = false;
      }
    }

    // Extract password file and filter it out so it doesn't appear in photos list
    const pwFile = allFiles.find(f => f.file_path === 'GALLERY_PASSWORD');
    let loadedPass = pwFile?.caption || '';
    if (!loadedPass) {
        try {
            const sRes = await fetch(`/api/gallery/${id}/password`);
            if (sRes.ok) {
                const sData = await sRes.json();
                if (sData.password) loadedPass = sData.password;
            }
        } catch (e) {
            // ignore
        }
    }
    setGalleryPassword(loadedPass);
    if (passwordInputRef.current) {
        passwordInputRef.current.value = loadedPass;
    }
    const actualFiles = allFiles.filter(f => f.file_path !== 'GALLERY_PASSWORD');
    setFiles(actualFiles);

    // Get Selections - Always fetch these so the photographer can see them even if they disabled the mode
    const { data: selectionData } = await supabase
        .from('selections')
        .select('file_id, client_note')
        .eq('gallery_id', id)
        .order('created_at', { ascending: true }); // Important for counting extras
    
    if (selectionData) {
        setClientSelections(selectionData.map(s => s.file_id));
        const notes: Record<string, string> = {};
        selectionData.forEach(s => {
            if (s.client_note) notes[s.file_id] = s.client_note;
        });
        setSelectionNotes(notes);
    }
  };

  const isPortfolio = Boolean(gallery?.category && gallery.category.trim() !== '');
  const isPrintsGallery = Boolean(gallery?.category && gallery.category.toLowerCase().includes('print'));
  const isGalleryExpired = Boolean(
    !isPortfolio &&
    files.length > 0 &&
    files.some(f => f.expires_at) &&
    files.every(f => !f.expires_at || new Date(f.expires_at) < new Date())
  );
  
  const [localLimit, setLocalLimit] = useState<number | ''>('');
  useEffect(() => {
    if (gallery?.selection_limit !== undefined) {
      setLocalLimit(gallery.selection_limit || '');
    }
  }, [gallery?.selection_limit]);

  const filterDuplicateFiles = (fileList: FileList) => {
    const sanitizeName = (name: string) => name.replace(/[^a-zA-Z0-9.\_-]/g, "_");
    const newFiles: File[] = [];
    const duplicateFiles: string[] = [];

    Array.from(fileList).forEach(f => {
        const sanitized = sanitizeName(f.name);
        // Compare with existing file names
        const isDuplicate = files.some(existingFile => {
            const existingName = existingFile.title || existingFile.file_path.split('/').pop();
            return existingName === sanitized;
        });
        
        if (isDuplicate) {
            duplicateFiles.push(f.name);
        } else {
            newFiles.push(f);
        }
    });

    if (duplicateFiles.length > 0) {
        if (newFiles.length === 0) {
            toast.error("All selected files have already been uploaded.");
        } else {
            toast.error(`${duplicateFiles.length} file(s) are already uploaded and will be skipped.`);
        }
    }
    
    return newFiles;
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0 || !gallery) return;

    const filesToUpload = filterDuplicateFiles(fileList);
    if (filesToUpload.length === 0) {
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
    }
    
    // Use Context
    await uploadFiles(gallery.id, filesToUpload, isPortfolio ? 876000 : expiryHours);
    
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!event.currentTarget.contains(event.relatedTarget as Node)) {
        setIsDragging(false);
    }
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    
    const fileList = event.dataTransfer.files;
    if (!fileList || fileList.length === 0 || !gallery) return;

    const filesToUpload = filterDuplicateFiles(fileList);
    if (filesToUpload.length === 0) {
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
    }
    
    // Use Context
    await uploadFiles(gallery.id, filesToUpload, isPortfolio ? 876000 : expiryHours);
    
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleExtendExpiration = async () => {
    if (!gallery || files.length === 0) return;
    
    // Calculate readable expiration time for confirmation
    const newExpiry = new Date();
    newExpiry.setTime(newExpiry.getTime() + expiryHours * 60 * 60 * 1000);
    const formattedTime = newExpiry.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

    const confirmMessage = `Are you sure you want to update the expiration for all ${files.length} files?\n\nThey will be set to expire in ${expiryHours} hours from now (approx ${formattedTime}).\n\nThis will reactivate any currently expired files.`;
    
    if (!window.confirm(confirmMessage)) return;

    try {
      const { error } = await supabase
        .from('files')
        .update({ expires_at: newExpiry.toISOString() })
        .eq('gallery_id', gallery.id);
        
      if (error) throw error;
      
      // Log activity
      await supabase.from('activity_logs').insert({
        gallery_id: gallery.id,
        action: `Extended expiration for ${files.length} files by ${expiryHours} hours`
      });

      await fetchGalleryData();
      alert("Files updated successfully! The link is active again.");
    } catch (error) {
      console.error('Error updating expiration:', error);
      alert('Failed to update expiration.');
    }
  };

  const updatePayment = async () => {
    if (!gallery) return;
    
    try {
      const { error } = await supabase
        .from('galleries')
        .update({ 
            agreed_balance: Number(agreedAmount) || 0, 
            amount_paid: Number(paid) || 0,
            downloads_before_clearing: Number(downloadsBeforeClearing) || 0
        })
        .eq('id', gallery.id);
      
      if (error) throw error;

      // Log activity
      await supabase.from('activity_logs').insert({
        gallery_id: gallery.id,
        action: `Payment updated: Agreed ${Number(agreedAmount) || 0}, Paid ${Number(paid) || 0}`
      });

      setPaymentUpdated(true);
      setTimeout(() => setPaymentUpdated(false), 3000);
      
      fetchGalleryData();
    } catch (error) {
      console.error('Error updating payment:', error);
      alert('Failed to update payment.');
    }
  };

  const updateMeta = async () => {
    if (!gallery) return;
    try {
      let finalCategory = editCategory.replace(/\s*\[(swipe|grid)\]/gi, '').trim();
      if (finalCategory) {
          finalCategory = `${finalCategory} [${editLayout}]`;
      }
      
      const isPortfolioGal = Boolean(
        finalCategory && 
        finalCategory.trim() !== "" && 
        finalCategory.toLowerCase().trim() !== "delivery"
      ) || Boolean(editParentGalleryId);

      let payloadTitle = editTitle;
      if (isPortfolioGal) {
        payloadTitle = buildUpdatedGalleryTitleJson(gallery, {
          projectTitle: editClientName,
          projectDescription: editTitle,
          location: editLocation.trim(),
          parentGalleryId: editParentGalleryId || null,
        });
      }

      const { error } = await supabase
        .from('galleries')
        .update({ client_name: editClientName, title: payloadTitle, category: finalCategory })
        .eq('id', gallery.id);
      
      if (error) throw error;

      await supabase.from('activity_logs').insert({
        gallery_id: gallery.id,
        action: `Updated gallery details`
      });

      setIsEditingMeta(false);
      fetchGalleryData();
    } catch (error) {
      console.error('Error updating metadata:', error);
      alert('Failed to update details.');
    }
  };

  const handleCreateSubGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim() || !gallery) return;
    setIsCreatingSub(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const payload = JSON.stringify({
        projectTitle: newSubName.trim(),
        projectDescription: newSubDescription.trim(),
        ...(newSubLocation.trim() ? { location: newSubLocation.trim() } : {}),
        parentGalleryId: gallery.id,
      });

      const { data: newGal, error } = await supabase
        .from('galleries')
        .insert([{
          photographer_id: user.id,
          client_name: newSubName.trim(),
          title: payload,
          category: gallery.category || 'Editorial',
          agreed_balance: 0,
          amount_paid: 0,
          link_enabled: true
        }])
        .select()
        .single();

      if (error) throw error;
      toast.success(`Sub-gallery "${newSubName}" created under ${getCleanGalleryTitle(gallery)}!`);
      setNewSubName('');
      setNewSubDescription('');
      setNewSubLocation('');
      setIsSubGalleryModalOpen(false);
      fetchGalleryData();
    } catch (err: any) {
      console.error('Error creating sub-gallery:', err);
      toast.error('Failed to create sub-gallery: ' + (err.message || 'Error'));
    } finally {
      setIsCreatingSub(false);
    }
  };

  const handleLinkExistingSubGallery = async (subGalId: string) => {
    if (!subGalId || !gallery) return;
    try {
      const target = allPhotographerGalleries.find(g => g.id === subGalId);
      if (!target) return;

      const meta = parseGalleryMetadata(target);
      const newPayload = JSON.stringify({
        ...meta,
        projectTitle: meta.projectTitle || target.client_name,
        parentGalleryId: gallery.id,
      });

      const { error } = await supabase
        .from('galleries')
        .update({ title: newPayload })
        .eq('id', subGalId);

      if (error) throw error;
      toast.success(`Linked "${target.client_name}" as sub-gallery!`);
      setSelectedExistingSubId('');
      fetchGalleryData();
    } catch (err: any) {
      console.error('Error linking sub-gallery:', err);
      toast.error('Failed to link sub-gallery');
    }
  };

  const handleUnlinkSubGallery = async (subGalId: string, subName: string) => {
    if (!window.confirm(`Unlink "${subName}" from this collection? It will become a top-level gallery.`)) return;
    try {
      const target = allPhotographerGalleries.find(g => g.id === subGalId);
      if (!target) return;

      const meta = parseGalleryMetadata(target);
      const newPayload = JSON.stringify({
        ...meta,
        projectTitle: meta.projectTitle || target.client_name,
        parentGalleryId: null,
      });

      const { error } = await supabase
        .from('galleries')
        .update({ title: newPayload })
        .eq('id', subGalId);

      if (error) throw error;
      toast.success(`Unlinked "${subName}"`);
      fetchGalleryData();
    } catch (err: any) {
      console.error('Error unlinking sub-gallery:', err);
      toast.error('Failed to unlink sub-gallery');
    }
  };

  const updateFileDetails = async (fileId: string, updates: Partial<GalleryFile>) => {
    try {
      const { error } = await supabase
        .from('files')
        .update(updates)
        .eq('id', fileId);
        
      if (error) throw error;
      
      setFiles(files.map(f => f.id === fileId ? { ...f, ...updates } : f));
    } catch (error: any) {
      console.error('Error updating file details:', error);
      alert('Failed to update details. You might need to update your database schema in Supabase SQL Editor. Error: ' + (error?.message || ''));
    }
  };

  const toggleStatus = async () => {
    if (!gallery) return;

    try {
      const newStatus = !gallery.link_enabled;
      
      const updatePayload: any = { link_enabled: newStatus };
      
      if (newStatus && gallery.selection_status === 'submitted') {
          if (window.confirm("The client has already submitted their selection. Do you also want to reopen the selection allowing them to edit/add their selections?")) {
              updatePayload.selection_status = 'pending';
          }
      }
      
      const { error } = await supabase
        .from('galleries')
        .update(updatePayload)
        .eq('id', gallery.id);
      
      if (error) throw error;
      
      setGallery({ ...gallery, ...updatePayload });
    } catch (error: any) {
      console.error('Error toggling status:', error);
      alert('Failed to update gallery status: ' + (error?.message || JSON.stringify(error)));
    }
  };

  const updateSelectionStatus = async (status: boolean | 'pending') => {
      if (!gallery) return;
      try {
          const payload: any = {};
          if (typeof status === 'boolean') {
              payload.link_enabled = status;
          } else {
              payload.selection_status = status;
              payload.link_enabled = true; // ensure it's enabled if we reopen
          }
          const { error } = await supabase.from('galleries').update(payload).eq('id', gallery.id);
          if (error) throw error;
          fetchGalleryData();
      } catch (e: any) {
          console.error(e);
          toast.error("Failed to update status");
      }
  };

  const toggleSelectionMode = async () => {
      if (!gallery) return;
      
      try {
          const newStatus = !gallery.selection_enabled;
          const { error } = await supabase
            .from('galleries')
            .update({ selection_enabled: newStatus })
            .eq('id', gallery.id);
            
          if (error) throw error;
            
          setGallery({ ...gallery, selection_enabled: newStatus });
          // Note: We don't need to fetch selections here anymore because we fetch them unconditionally on load
      } catch (error: any) {
          console.error('Error toggling selection mode:', error);
          alert('Failed to update selection mode: ' + (error?.message || JSON.stringify(error)));
      }
  };

  const updateSeoInfo = async (field: 'seo_title' | 'seo_description', value: string) => {
      if (!gallery) return;
      try {
          const { error } = await supabase
            .from('galleries')
            .update({ [field]: value })
            .eq('id', gallery.id);
          if (error) throw error;
          setGallery({ ...gallery, [field]: value });
      } catch (error: any) {
          console.error(`Error updating ${field}:`, error);
      }
  };

  const updatePassword = async (newPassword: string) => {
      if (!gallery) return;
      const cleanPass = (newPassword || '').trim();
      try {
          // 1. Sync with backend API
          try {
              await fetch(`/api/gallery/${gallery.id}/password`, {
                  method: cleanPass ? 'POST' : 'DELETE',
                  headers: { 'Content-Type': 'application/json' },
                  body: cleanPass ? JSON.stringify({ password: cleanPass }) : undefined
              });
          } catch (e) {
              console.warn("Backend password endpoint error (non-fatal):", e);
          }

          // 2. Sync with Supabase files table
          if (!cleanPass) {
              await supabase
                  .from('files')
                  .delete()
                  .eq('gallery_id', gallery.id)
                  .eq('file_path', 'GALLERY_PASSWORD');
              setGalleryPassword('');
              if (passwordInputRef.current) passwordInputRef.current.value = '';
              toast.success("Password protection removed (gallery is public)");
              return;
          }

          const { data: existing } = await supabase
              .from('files')
              .select('id')
              .eq('gallery_id', gallery.id)
              .eq('file_path', 'GALLERY_PASSWORD')
              .maybeSingle();

          if (existing && existing.id) {
              const { error } = await supabase
                  .from('files')
                  .update({ caption: cleanPass })
                  .eq('id', existing.id);
              if (error) console.warn("Supabase password update warning:", error);
          } else {
              const { error } = await supabase
                  .from('files')
                  .insert([{
                      gallery_id: gallery.id,
                      file_url: 'PASSWORD_SETTING',
                      file_path: 'GALLERY_PASSWORD',
                      file_type: 'image',
                      caption: cleanPass,
                      expires_at: new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000).toISOString()
                  }]);
              if (error) console.warn("Supabase password insert warning:", error);
          }

          setGalleryPassword(cleanPass);
          if (passwordInputRef.current) passwordInputRef.current.value = cleanPass;
          toast.success("Password protection active & saved");
      } catch (error: any) {
          console.error("Error updating password:", error);
          toast.error("Failed to update password");
      }
  };

  const updateSelectionLimit = async (limit: number) => {
      if (!gallery) return;
      try {
          const { error } = await supabase
            .from('galleries')
            .update({ selection_limit: limit })
            .eq('id', gallery.id);
          if (error) throw error;
          setGallery({ ...gallery, selection_limit: limit });
      } catch (error: any) {
          console.error('Error updating selection limit:', error);
          alert('Failed to update: ' + (error?.message || 'Database column selection_limit might be missing.'));
      }
  };

    const handleBulkToggleEdited = async (markAsEdited: boolean) => {
    if (checkedFiles.length === 0) return;
    try {
      const { error } = await supabase
        .from('files')
        .update({ is_edited: markAsEdited })
        .in('id', checkedFiles);
        
      if (error) throw error;
      
      setFiles(files.map(f => checkedFiles.includes(f.id) ? { ...f, is_edited: markAsEdited } : f));
      
      setShowEditedIndicator(true);
      if (editedIndicatorTimeoutRef.current) {
          clearTimeout(editedIndicatorTimeoutRef.current);
      }
      editedIndicatorTimeoutRef.current = setTimeout(() => {
          setShowEditedIndicator(false);
      }, 3000);
      
      setCheckedFiles([]);
    } catch (error: any) {
      console.error('Error in bulk edit toggle:', error);
      alert('Failed to update edited status: ' + (error?.message || JSON.stringify(error)));
    }
  };

  const handleToggleEdited = async (fileId: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('files')
        .update({ is_edited: !currentStatus })
        .eq('id', fileId);
        
      if (error) throw error;
      
      // Update local state
      setFiles(files.map(f => f.id === fileId ? { ...f, is_edited: !currentStatus } : f));
      
      setShowEditedIndicator(true);
      if (editedIndicatorTimeoutRef.current) {
          clearTimeout(editedIndicatorTimeoutRef.current);
      }
      editedIndicatorTimeoutRef.current = setTimeout(() => {
          setShowEditedIndicator(false);
      }, 3000);
    } catch (error: any) {
      console.error('Error toggling edited status:', error);
      alert('Failed to update edited status: ' + (error?.message || JSON.stringify(error)));
    }
  };

  const handleSetCover = async (fileId: string) => {
    if (!gallery) return;
    try {
      const now = new Date().toISOString();
      const { error } = await supabase
        .from('files')
        .update({ created_at: now })
        .eq('id', fileId);
        
      if (error) throw error;
      
      const updatedFiles = files.map(f => f.id === fileId ? { ...f, created_at: now } : f);
      // Sort in descending order to match database sort
      updatedFiles.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      
      setFiles(updatedFiles);
    } catch (error: any) {
      console.error('Error setting cover:', error);
      alert(`Database Error: ${error.message || 'Error setting cover'}`);
    }
  };


  const handleExportCSV = () => {
    if (!files || files.length === 0) return;
    if (clientSelections.length === 0) {
        alert('No photos selected yet.');
        return;
    }
    
    const selectedFiles = files.filter(f => clientSelections.includes(f.id));
    
    // Create CSV content definition
    const rows = [
      ["File Name", "Uploaded At", "Status", "Client Note", "Edited"],
      ...selectedFiles.map(f => [
        f.title || f.file_path.split('/').pop() || 'unknown',
        new Date(f.created_at).toLocaleString(),
        "Selected",
        selectionNotes[f.id] || '',
        f.is_edited ? "Yes" : "No"
      ])
    ];

    const csvContent = rows.map(row => 
      row.map(item => `"${String(item).replace(/"/g, '""')}"`).join(',')
    ).join('\n');
    
    // Create downloaded blob
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${gallery?.client_name || 'gallery'}_selections.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyLink = async () => {
    if (!gallery) return;
    const slug = generateSlug(gallery.client_name);
    // Consolidate on canonical domain if accessed via legacy netlify subdomain
    const origin = window.location.hostname.includes('netlify.app')
      ? 'https://mwabonje.co.ke'
      : window.location.origin;
    const url = `${origin}/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  };

  
  const handleRenameSelected = () => {
    if (checkedFiles.length === 0) return;
    setRenameTargetFile(null);
    if (checkedFiles.length === 1) {
      const file = files.find(f => f.id === checkedFiles[0]);
      const currentName = file?.title || file?.file_path.split('/').pop() || file?.file_url.split('/').pop() || '';
      const nameWithoutExt = currentName.includes('.') ? currentName.substring(0, currentName.lastIndexOf('.')) : currentName;
      setRenameBaseName(nameWithoutExt);
    } else {
      setRenameBaseName(getCleanGalleryTitle(gallery));
    }
    setIsRenameModalOpen(true);
  };

  const handleOpenSingleRename = (file: GalleryFile) => {
    setRenameTargetFile(file);
    const currentName = file.title || file.file_path.split('/').pop() || file.file_url.split('/').pop() || '';
    const nameWithoutExt = currentName.includes('.') ? currentName.substring(0, currentName.lastIndexOf('.')) : currentName;
    setRenameBaseName(nameWithoutExt);
    setIsRenameModalOpen(true);
  };

  const confirmRenameSelected = async () => {
    const filesToRename = renameTargetFile 
      ? [renameTargetFile] 
      : files.filter(f => checkedFiles.includes(f.id));

    if (filesToRename.length === 0 || !renameBaseName.trim()) return;
    setIsRenaming(true);

    try {
        const updates = filesToRename.map((f, i) => {
            const oldName = f.title || f.file_path.split('/').pop() || f.file_url.split('/').pop() || '';
            const ext = oldName.includes('.') ? oldName.substring(oldName.lastIndexOf('.')) : '';
            
            let strippedPattern = renameBaseName.trim();
            if (strippedPattern.includes('.')) {
                strippedPattern = strippedPattern.substring(0, strippedPattern.lastIndexOf('.'));
            }
            
            const seq = String(i + 1).padStart(3, '0');
            const newName = filesToRename.length === 1
                ? `${strippedPattern}${ext}`
                : `${strippedPattern}_${seq}${ext}`;
            
            return { id: f.id, title: newName };
        });
        
        for (const update of updates) {
            const { error } = await supabase.from('files').update({ title: update.title }).eq('id', update.id);
            if (error) {
                console.error("Supabase update error:", error);
                throw error;
            }
        }
        
        setFiles(prev => prev.map(f => {
            const upd = updates.find(u => u.id === f.id);
            return upd ? { ...f, title: upd.title } : f;
        }));
        
        setCheckedFiles([]);
        setRenameTargetFile(null);
        setIsRenameModalOpen(false);
        setRenameBaseName('');
        toast.success(`Successfully renamed ${updates.length} ${updates.length === 1 ? 'file' : 'files'}`);
    } catch (e: any) {
        console.error("Rename failed", e);
        toast.error("Failed to rename files: " + (e?.message || 'Unknown error'));
    } finally {
        setIsRenaming(false);
    }
  };

  const handleCheckAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setCheckedFiles(visibleFiles.map(f => f.id));
    } else {
      setCheckedFiles([]);
    }
  };

  const handleCheckFile = (fileId: string) => {
    setCheckedFiles(prev => 
      prev.includes(fileId) ? prev.filter(id => id !== fileId) : [...prev, fileId]
    );
  };

  const handleDeleteSelected = async () => {
    if (checkedFiles.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${checkedFiles.length} selected files?`)) return;

    try {
      const filesToDelete = files.filter(f => checkedFiles.includes(f.id));
      
      // Delete from storage
      const filePaths = filesToDelete.map(f => f.file_path);
      
      await fetch(getApiUrl('/api/delete-file'), {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ filePaths })
      });
      
      // Delete from DB
      await supabase.from('files').delete().in('id', checkedFiles);
      
      setFiles(files.filter(f => !checkedFiles.includes(f.id)));
      setCheckedFiles([]);
    } catch (error) {
      console.error(error);
      alert("Error deleting some files");
    }
  };

  const handleDownloadZip = async () => {
    if (checkedFiles.length === 0) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      const filesToDownload = files.filter(f => checkedFiles.includes(f.id));
      
      for (let i = 0; i < filesToDownload.length; i++) {
        const file = filesToDownload[i];
        try {
          const response = await fetch(rewriteUrlToR2(file.file_url));
          const blob = await response.blob();
          const filename = file.title || file.file_path.split('/').pop() || `file_${i}`;
          zip.file(filename, blob);
        } catch (e) {
          console.error("Failed to fetch file for zip", e);
        }
      }
      
      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${gallery?.client_name || 'gallery'}_selected.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Zip generation failed", error);
      alert("Failed to create ZIP file");
    } finally {
      setIsZipping(false);
    }
  };

  const deleteFile = async (fileId: string, filePath: string) => {
    if (!confirm('Delete this file permanently?')) return;

    try {
      // Delete from storage
      await fetch(getApiUrl('/api/delete-file'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath })
      });
      // Delete from DB
      await supabase.from('files').delete().eq('id', fileId);
      
      setFiles(files.filter(f => f.id !== fileId));
    } catch (error) {
      console.error(error);
    }
  };

  if (!gallery) return (
      <div className="p-8 flex justify-center items-center h-[50vh]">
          <ManagedHelmet>
            <title data-rh="true">Gallery Manager | Mwabonje</title>
            <meta name="robots" content="noindex, nofollow, noarchive, nosnippet" data-rh="true" />
            <meta name="googlebot" content="noindex, nofollow, noarchive, nosnippet" data-rh="true" />
          </ManagedHelmet>
          <div className="w-8 h-8 relative flex items-center justify-center">
              <div className="absolute inset-0 border border-slate-100 rounded-full"></div>
              <div className="absolute inset-0 border border-slate-900 border-r-transparent rounded-full animate-spin"></div>
          </div>
      </div>
  );

  const remainingBalance = Math.max(0, Number(agreedAmount || 0) - Number(paid || 0));
  const isVolunteer = Number(agreedAmount || 0) === 0;

  const limit = gallery?.selection_limit || 0;
  const mainSelections = limit > 0 ? clientSelections.slice(0, limit) : clientSelections;
  const extraSelections = limit > 0 ? clientSelections.slice(limit) : [];

  let visibleFiles = files;
  if (viewFilter === 'selected') visibleFiles = files.filter(f => clientSelections.includes(f.id));
  if (viewFilter === 'notes') visibleFiles = files.filter(f => Boolean(selectionNotes[f.id]?.trim()));
  if (viewFilter === 'main') visibleFiles = files.filter(f => mainSelections.includes(f.id));
  if (viewFilter === 'extras') visibleFiles = files.filter(f => extraSelections.includes(f.id));

  const maxViews = Math.max(...visibleFiles.map(f => f.views || 0), 1);
  const maxClicks = Math.max(...visibleFiles.map(f => f.clicks || 0), 1);
  const editedCount = files.filter(f => f.is_edited).length;

  return (
    <div className="min-h-full bg-gray-50 dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 font-sans pb-20 transition-colors duration-300">
      <ManagedHelmet>
        <title data-rh="true">Gallery Manager | Mwabonje</title>
        <meta name="robots" content="noindex, nofollow, noarchive, nosnippet" data-rh="true" />
        <meta name="googlebot" content="noindex, nofollow, noarchive, nosnippet" data-rh="true" />
      </ManagedHelmet>
      {schemaMissing && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border-l-4 border-rose-500 p-4 rounded text-rose-700 dark:text-rose-300 mb-6 mx-4 md:mx-8 mt-4">
          <h3 className="font-bold text-lg">Database Schema Update Required</h3>
          <p className="mt-1">
             The prints features cannot be saved correctly because some database columns are missing.
             To fix this, please run the following SQL command in your <strong>Supabase SQL Editor</strong>:
          </p>
          <pre className="bg-rose-100 dark:bg-rose-900/40 p-3 rounded mt-2 text-[10px] sm:text-xs font-mono text-rose-900 dark:text-rose-200 border border-rose-200 dark:border-rose-800 overflow-x-auto whitespace-pre-wrap">
            ALTER TABLE public.files ADD COLUMN IF NOT EXISTS title text;{'\n'}
            ALTER TABLE public.files ADD COLUMN IF NOT EXISTS description text;{'\n'}
            ALTER TABLE public.files ADD COLUMN IF NOT EXISTS print_size text;{'\n'}
            ALTER TABLE public.files ADD COLUMN IF NOT EXISTS material text;{'\n'}
            ALTER TABLE public.files ADD COLUMN IF NOT EXISTS price text;{'\n'}
            ALTER TABLE public.files ADD COLUMN IF NOT EXISTS views integer DEFAULT 0;{'\n'}
            ALTER TABLE public.files ADD COLUMN IF NOT EXISTS clicks integer DEFAULT 0;{'\n'}
            ALTER TABLE public.galleries ADD COLUMN IF NOT EXISTS downloads_before_clearing integer DEFAULT 0;{'\n'}
{'\n'}
            -- Create RPC function to increment views with ad-blocker safe names{'\n'}
            CREATE OR REPLACE FUNCTION update_file_v(fid uuid) RETURNS void AS $\n
            BEGIN{'\n'}
              UPDATE files SET views = COALESCE(views, 0) + 1 WHERE id = fid;{'\n'}
            END;{'\n'}
            $$ LANGUAGE plpgsql SECURITY DEFINER;{'\n'}
{'\n'}
            -- Create RPC function to increment clicks with ad-blocker safe names{'\n'}
            CREATE OR REPLACE FUNCTION update_file_c(fid uuid) RETURNS void AS $\n
            BEGIN{'\n'}
              UPDATE files SET clicks = COALESCE(clicks, 0) + 1 WHERE id = fid;{'\n'}
            END;{'\n'}
            $$ LANGUAGE plpgsql SECURITY DEFINER;{'\n'}
          </pre>
          <p className="mt-2 text-sm italic">After running this command, refresh this page so that the data saves successfully.</p>
        </div>
      )}

      {/* Topbar */}
      <div className="bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 py-6 md:py-8 mb-8 transition-colors">
        <div className="flex justify-between items-end flex-wrap gap-4 max-w-[1600px] mx-auto px-6 md:px-10">
        <div>
            {isEditingMeta ? (
                <div className="space-y-3 w-full max-w-xl mb-4">
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                        Gallery Name / Project Title
                      </label>
                      <input
                          type="text"
                          value={editClientName}
                          onChange={(e) => setEditClientName(e.target.value)}
                          placeholder="Gallery Name / Client Name"
                          className="w-full text-2xl font-serif font-medium tracking-tight text-slate-900 dark:text-white border-b border-slate-300 dark:border-slate-700 focus:border-slate-900 dark:focus:border-white focus:outline-none bg-transparent pb-1"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                        Project Description (Optional)
                      </label>
                      <textarea
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="Project description displayed beneath the cover image on portfolio galleries (press Enter twice for paragraph breaks)..."
                          rows={4}
                          className="w-full text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-[3px] p-2 text-[13px] focus:border-slate-300 dark:focus:border-slate-500 focus:outline-none resize-y min-h-[90px] bg-white dark:bg-slate-900"
                      />
                    </div>
                    <input
                        type="text"
                        list="gallery-category-options"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        placeholder="Category (e.g. Portraits, Couples, Wedding, Hospitality, Films...)"
                        className="w-full text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-[3px] p-2 text-[13px] focus:border-slate-300 dark:focus:border-slate-500 focus:outline-none bg-white dark:bg-slate-900"
                    />
                    <datalist id="gallery-category-options">
                        {["Portraits", "Couples", "Wedding", "Hospitality", "Airbnb", "Films", "Places & Portraits", "Commercial", "Events", "Maternity", "Boudoir", "Fine Art"].map(cat => (
                            <option key={cat} value={cat} />
                        ))}
                    </datalist>
                    {editCategory.trim() !== '' && (
                        <select
                            value={editLayout}
                            onChange={(e) => setEditLayout(e.target.value as 'grid' | 'swipe')}
                            className="w-full text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-[3px] p-2 text-[13px] focus:border-slate-300 dark:focus:border-slate-500 focus:outline-none bg-white dark:bg-slate-900"
                        >
                            <option value="grid">Grid Layout (Vertical Scroll)</option>
                            <option value="swipe">Swipe Layout (Horizontal Scroll)</option>
                        </select>
                    )}
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                        Location (Optional)
                      </label>
                      <input
                        type="text"
                        list="gallery-location-options"
                        value={editLocation}
                        onChange={(e) => setEditLocation(e.target.value)}
                        placeholder="e.g. Diani, Kenya, Watamu, Lamu (defaults to Kenyan Coast)"
                        className="w-full text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-[3px] p-2 text-[13px] focus:border-slate-300 dark:focus:border-slate-500 focus:outline-none bg-white dark:bg-slate-900"
                      />
                      <datalist id="gallery-location-options">
                        {["Diani, Kenya", "Watamu, Kenya", "Lamu, Kenya", "Malindi, Kenya", "Kilifi, Kenya", "Mombasa, Kenya", "Nairobi, Kenya", "Kenyan Coast"].map(loc => (
                          <option key={loc} value={loc} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                        Parent Collection (Optional — For Sub-Galleries)
                      </label>
                      <select
                        value={editParentGalleryId}
                        onChange={(e) => setEditParentGalleryId(e.target.value)}
                        className="w-full text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-[3px] p-2 text-[13px] focus:border-slate-300 dark:focus:border-slate-500 focus:outline-none bg-white dark:bg-slate-900"
                      >
                        <option value="">None (Top-Level Collection)</option>
                        {allPhotographerGalleries
                          .filter(g => g.id !== gallery?.id && !getParentGalleryId(g) && g.category && g.category.trim() !== '' && g.category !== 'ABOUT')
                          .map(g => (
                            <option key={g.id} value={g.id}>
                              Inside: {getCleanGalleryTitle(g)}
                            </option>
                          ))}
                      </select>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Assigning a parent nests this gallery inside that collection (e.g. Client A inside Editorial).
                      </p>
                    </div>
                    <div className="flex gap-2 pt-1">
                        <button
                            onClick={updateMeta}
                            className="font-sans text-[12.5px] font-medium px-4 py-2 rounded-[3px] bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors"
                        >
                            Save Details
                        </button>
                        <button
                            onClick={() => {
                                setIsEditingMeta(false);
                                setEditClientName(getCleanGalleryTitle(gallery));
                                setEditTitle(getCleanGalleryDescription(gallery));
                                setEditLocation(getCleanGalleryLocation(gallery));
                                setEditCategory(gallery?.category?.replace(/\s*\[(swipe|grid)\]/gi, '').trim() || '');
                                setEditLayout(gallery?.category?.match(/\[swipe\]/i) ? 'swipe' : 'grid');
                                setEditParentGalleryId(parseGalleryMetadata(gallery).parentGalleryId || '');
                            }}
                            className="font-sans text-[12.5px] font-medium px-4 py-2 rounded-[3px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            ) : (
                <div className="group flex items-start gap-3">
                    <div>
                        <h1 className="font-serif text-3xl font-medium tracking-tight text-slate-900 dark:text-white mb-1 flex items-center gap-3 flex-wrap">
                            {getCleanGalleryTitle(gallery)}
                            {gallery.category && (
                                <span className="text-[10px] font-sans font-bold tracking-widest uppercase bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-sm">
                                    {gallery.category?.replace(/\s*\[(swipe|grid)\]/gi, '')}
                                </span>
                            )}
                            {editLocation && (
                                <span className="text-[10px] font-sans font-semibold tracking-widest uppercase bg-stone-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-sm">
                                    {editLocation}
                                </span>
                            )}
                        </h1>
                        {editTitle ? (
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-xl line-clamp-2">
                            {editTitle}
                          </p>
                        ) : null}
                        <div className="font-mono text-[11.5px] text-slate-500 dark:text-slate-400 mt-1">ID · {gallery.id.slice(0, 8)}</div>
                    </div>
                    <button
                        onClick={() => setIsEditingMeta(true)}
                        className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded-[3px] transition-all mt-1"
                        title="Edit Details"
                    >
                        <Edit2 className="w-4 h-4" />
                    </button>
                </div>
            )}
        </div>
        
        <div className="flex gap-2 flex-wrap">
          <button 
            onClick={() => setIsEditingMeta(true)} 
            className="font-sans text-[12.5px] font-medium px-3.5 py-2 rounded-[3px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1.5"
          >
            <Edit2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" /> Edit Details
          </button>
          <button onClick={handleCopyLink} className="font-sans text-[12.5px] font-medium px-3.5 py-2 rounded-[3px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1.5">
            {linkCopied ? <><Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"/> <span className="text-emerald-600 dark:text-emerald-400">Copied</span></> : <><Copy className="w-3.5 h-3.5"/> Copy link</>}
          </button>
          {!isPortfolio && (
            <button 
              onClick={() => setIsWhatsAppShareModalOpen(true)} 
              className="font-sans text-[12.5px] font-medium px-3.5 py-2 rounded-[3px] border border-emerald-500/60 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer"
              title="Send gallery delivery link, password & PIN via WhatsApp"
            >
              <Send className="w-3.5 h-3.5" /> Send via WhatsApp
            </button>
          )}
          <a href={`/${gallery.id}/display`} target="_blank" rel="noreferrer" className="font-sans text-[12.5px] font-medium px-3.5 py-2 rounded-[3px] border border-indigo-100 dark:border-indigo-950 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors inline-flex items-center gap-1.5">
            <LayoutGrid className="w-3.5 h-3.5" /> Live display
          </a>
          <a href={`/${gallery.id}`} target="_blank" rel="noreferrer" className="font-sans text-[12.5px] font-medium px-3.5 py-2 rounded-[3px] border border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors inline-flex items-center gap-1.5">
            <ExternalLink className="w-3.5 h-3.5" /> Client preview
          </a>
          <button onClick={() => {
              if (gallery.selection_status === 'submitted') {
                  if (window.confirm("The client has already submitted their selection. Do you want to reopen it?")) {
                      updateSelectionStatus('pending');
                  }
              } else {
                  updateSelectionStatus(!gallery.link_enabled);
              }
          }} className={`font-sans text-[12.5px] font-medium px-3.5 py-2 rounded-[3px] border transition-colors inline-flex items-center gap-1.5 ${!gallery.link_enabled || gallery.selection_status === 'submitted' ? 'bg-rose-600 border-rose-600 text-white hover:bg-rose-700' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
             {!gallery.link_enabled ? <Lock className="w-3.5 h-3.5" /> : gallery.selection_status === 'submitted' ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
             {!gallery.link_enabled ? 'Disabled' : gallery.selection_status === 'submitted' ? 'Locked (Submitted)' : 'Active'}
          </button>
        </div>

        </div>
      </div>
      {/* Main Content Wrapper */}
      <div className="px-6 md:px-10 max-w-[1600px] mx-auto">
      {/* Banner */}
      {!isPortfolio && gallery.selection_status === 'submitted' && (
          <div className="flex justify-between items-center bg-rose-50 border border-rose-200 border-l-[3px] border-l-rose-600 rounded-[3px] px-4 py-3.5 mb-6 flex-wrap gap-4">
            <div>
              <div className="text-[13.5px] font-semibold text-rose-900 mb-0.5">Client selection submitted</div>
              <div className="text-[12.5px] text-rose-700">The client has finished selecting <b className="text-rose-900 font-bold">{clientSelections.length} photos</b>.</div>
            </div>
            <div className="text-[12px] flex gap-4 whitespace-nowrap">
              <button onClick={() => setViewFilter('selected')} className="text-rose-900 underline underline-offset-2 hover:text-rose-700">View selection</button>
              <button onClick={() => updateSelectionStatus('pending')} className="text-rose-900 underline underline-offset-2 hover:text-rose-700">Reopen selection</button>
            </div>
          </div>
      )}

      {/* Expired Banner */}
      {!isPortfolio && isGalleryExpired && (
        <div className="flex justify-between items-center bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 border-l-[3px] border-l-rose-600 rounded-[3px] px-4 py-3.5 mb-6 flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <Clock className="w-5 h-5 text-rose-600 shrink-0" />
            <div>
              <div className="text-[13.5px] font-semibold text-rose-900 dark:text-rose-200 mb-0.5">This delivery archive has expired</div>
              <div className="text-[12.5px] text-rose-700 dark:text-rose-300">
                Clients can no longer view or download files. Extend expiration to reactivate client access.
              </div>
            </div>
          </div>
          <button 
            onClick={() => setIsExtendModalOpen(true)} 
            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            Extend Expiration
          </button>
        </div>
      )}

      {/* Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr_280px] xl:grid-cols-[300px_1fr_300px] 2xl:grid-cols-[340px_1fr_340px] gap-6 xl:gap-7 items-start">
        
        {/* Left Column */}
        <div className="flex flex-col lg:sticky lg:top-6 lg:max-h-[calc(100vh-48px)] lg:overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          
          {/* 1-Click "Share Gallery via WhatsApp" Delivery Card (Delivery galleries only, not portfolio) */}
          {!isPortfolio && (
            <div className="bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-transparent border border-emerald-500/30 rounded-[4px] p-4 sm:p-5 mb-5 relative overflow-hidden transition-all shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span className="text-[11px] font-mono uppercase tracking-wider font-bold text-emerald-700 dark:text-emerald-400">
                    Client Delivery
                  </span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                  1-Click WhatsApp
                </span>
              </div>

              <h3 className="font-serif font-medium text-[16px] sm:text-[17px] text-slate-900 dark:text-white mb-1.5">
                Send to Client on WhatsApp
              </h3>

              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 mb-3.5 leading-relaxed">
                Generate an editorial delivery note with your direct portal link, PIN ({gallery.id ? gallery.id.split('-')[0].slice(0, 4).toUpperCase() : '—'}), and password ready to send to bride or villa manager.
              </p>

              <button
                onClick={() => setIsWhatsAppShareModalOpen(true)}
                className="w-full justify-center font-sans text-[12.5px] font-semibold px-4 py-2.5 rounded-[3px] bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs hover:shadow-md transition-all inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Share Gallery via WhatsApp</span>
              </button>
            </div>
          )}

          {!isPortfolio && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-[4px] p-5 mb-5 transition-colors">
              <h2 className="font-serif font-medium text-[17px] mb-4 flex items-center gap-2 text-slate-900 dark:text-white">
                <span className="text-[14px] opacity-60">●</span> Payment & access
              </h2>
              <div className="mb-4">
                <label className="block text-[11.5px] text-slate-500 dark:text-slate-400 mb-1.5 font-medium">Total agreed amount <span className="font-normal text-slate-400 dark:text-slate-500">— set 0 for volunteer</span></label>
                <input 
                    type="number" 
                    value={agreedAmount}
                    onChange={(e) => setAgreedAmount(e.target.value ? Number(e.target.value) : '')}
                    placeholder="KES 0"
                    className="w-full font-sans text-[13px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded-[3px] bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-300 dark:focus:border-slate-600 focus:bg-white dark:focus:bg-slate-800"
                />
              </div>
              <div className="mb-4">
                <label className="block text-[11.5px] text-slate-500 dark:text-slate-400 mb-1.5 font-medium">Amount paid</label>
                <input 
                    type="number" 
                    value={paid}
                    onChange={(e) => setPaid(e.target.value ? Number(e.target.value) : '')}
                    placeholder="KES 0"
                    className="w-full font-sans text-[13px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded-[3px] bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-300 dark:focus:border-slate-600 focus:bg-white dark:focus:bg-slate-800"
                />
              </div>
              <div className="mb-[14px]">
                <label className="block text-[11.5px] text-slate-500 dark:text-slate-400 mb-1.5 font-medium">Remaining balance</label>
                <input 
                    type="text" 
                    value={Math.max(0, (Number(agreedAmount) || 0) - (Number(paid) || 0))}
                    disabled
                    placeholder="KES 0"
                    className="w-full font-sans text-[13px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded-[3px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                />
              </div>
              {(Number(agreedAmount) || 0) === 0 && (
                <div className="inline-flex items-center gap-1.5 text-[12px] text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 rounded-full mb-[14px] font-medium border border-indigo-100 dark:border-indigo-900/40">
                  ♡ Volunteer / collaboration
                </div>
              )}
              <button 
                onClick={updatePayment}
                className="w-full justify-center font-sans text-[12.5px] font-medium px-4 py-2 rounded-[3px] bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors inline-flex items-center gap-1.5 mt-4"
              >
                {paymentUpdated ? <Check className="w-4 h-4" /> : 'Update payment'}
              </button>
            </div>
          )}

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-[4px] p-5 mb-5 transition-colors">
            <h2 className="font-serif font-medium text-[17px] mb-4 flex items-center gap-2 text-slate-900 dark:text-white">
              <span className="text-[14px] opacity-60">●</span> Gallery stats
            </h2>
            <div className="flex justify-between items-baseline py-2.5 border-b border-slate-100 dark:border-slate-800 text-[13px] text-slate-700 dark:text-slate-300">
                <span>Total files</span><span className="font-serif text-[17px] text-slate-900 dark:text-white">{files.length}</span>
            </div>
            {!isPortfolio && (
                <div className="flex justify-between items-baseline py-2.5 border-b border-slate-100 dark:border-slate-800 text-[13px] text-slate-700 dark:text-slate-300">
                    <span>Selected by client</span><span className="font-serif text-[17px] text-rose-600 dark:text-rose-400">{clientSelections.length}</span>
                </div>
            )}
            <div className="flex justify-between items-baseline py-2.5 text-[13px] text-slate-700 dark:text-slate-300">
                <span>Total downloads</span><span className="font-serif text-[17px] text-slate-900 dark:text-white">{files.reduce((acc, f) => acc + (f.download_count || 0), 0)}</span>
            </div>
            
            <button 
               onClick={() => {
                  const csvRows = [
                      ["Filename", "Client Selected", "Main Selection", "Extra Selection", "Client Note", "Edited", "Downloads"],
                      ...files.map(f => [
                          (f.title || f.file_url.split('/').pop() || 'file'),
                          clientSelections.includes(f.id) ? 'Yes' : 'No',
                          mainSelections.includes(f.id) ? 'Yes' : 'No',
                          limit > 0 && clientSelections.indexOf(f.id) >= limit ? 'Yes' : 'No',
                          selectionNotes[f.id] || '',
                          f.is_edited ? 'Yes' : 'No',
                          f.download_count || 0
                      ])
                  ];
                  const csvContent = csvRows.map(row => 
                      row.map(item => `"${String(item).replace(/"/g, '""')}"`).join(',')
                  ).join("\n");
                  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                  const link = document.createElement("a");
                  const url = URL.createObjectURL(blob);
                  link.setAttribute("href", url);
                  link.setAttribute("download", `${gallery.client_name.replace(/\s+/g, '_')}_selections.csv`);
                  link.style.visibility = 'hidden';
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
               }}
               className="w-full justify-center mt-4 font-sans text-[12.5px] font-medium px-4 py-2 rounded-[3px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1.5"
            >
               Export selections (CSV)
            </button>
          </div>

          {/* Sub-Galleries Management Card */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-[4px] p-5 mb-5 transition-colors">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-serif font-medium text-[17px] flex items-center gap-2 text-slate-900 dark:text-white">
                <span className="text-[14px] opacity-60">●</span> Sub-Galleries
              </h2>
              <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded font-mono font-medium">
                {subGalleries.length}
              </span>
            </div>
            
            <p className="text-[12px] text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
              Nest child stories (e.g. Client A, Client B) inside this collection. Visitors can toggle stories directly.
            </p>

            {/* List of current sub-galleries */}
            {subGalleries.length > 0 ? (
              <div className="space-y-2 mb-4 max-h-[240px] overflow-y-auto pr-1">
                {subGalleries.map((sub) => {
                  const subTitle = getCleanGalleryTitle(sub);
                  return (
                    <div 
                      key={sub.id} 
                      className="p-2.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-[13px] text-slate-900 dark:text-white truncate">
                          {subTitle}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          ID: {sub.id.slice(0, 8)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => navigate(`/gallery/${sub.id}`)}
                          className="p-1 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-200 dark:hover:bg-slate-800 rounded transition-colors"
                          title="Manage Sub-Gallery"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={`/g/${sub.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 rounded transition-colors"
                          title="Preview Sub-Gallery"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          onClick={() => handleUnlinkSubGallery(sub.id, subTitle)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded transition-colors"
                          title="Unlink from this collection"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded bg-slate-50/50 dark:bg-slate-900/50 text-[12px] text-slate-400 mb-4">
                No sub-galleries yet. Add client stories like Client A, B, etc.
              </div>
            )}

            {/* Actions: Add new sub-gallery or attach existing */}
            <div className="space-y-2">
              <button
                onClick={() => setIsSubGalleryModalOpen(true)}
                className="w-full justify-center font-sans text-[12px] font-medium px-3 py-2 rounded-[3px] bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors inline-flex items-center gap-1.5"
              >
                + Create Sub-Gallery
              </button>

              {allPhotographerGalleries.filter(g => g.id !== gallery.id && !getParentGalleryId(g) && g.category && g.category.trim() !== '' && g.category !== 'ABOUT').length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Or Link Existing Collection
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={selectedExistingSubId}
                      onChange={(e) => setSelectedExistingSubId(e.target.value)}
                      className="flex-1 font-sans text-[12px] px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded-[3px] bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none"
                    >
                      <option value="">Select gallery...</option>
                      {allPhotographerGalleries
                        .filter(g => g.id !== gallery.id && !getParentGalleryId(g) && g.category && g.category.trim() !== '' && g.category !== 'ABOUT')
                        .map(g => (
                          <option key={g.id} value={g.id}>
                            {getCleanGalleryTitle(g)}
                          </option>
                        ))}
                    </select>
                    <button
                      onClick={() => handleLinkExistingSubGallery(selectedExistingSubId)}
                      disabled={!selectedExistingSubId}
                      className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 text-[12px] font-medium rounded-[3px] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      Link
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Center Column */}
        <div 
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-[4px] overflow-hidden flex flex-col relative min-h-[600px] lg:h-[calc(100vh-48px)] lg:sticky lg:top-6 transition-colors"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          style={isDragging ? { backgroundColor: 'rgba(16, 185, 129, 0.05)', borderColor: 'rgb(16, 185, 129)' } : {}}
        >
          <div className="px-5 pt-5 pb-4 flex justify-between items-center border-b border-slate-200 dark:border-slate-800 flex-wrap gap-4">
            <h2 className="font-serif font-medium text-[18px] m-0 text-slate-900 dark:text-white">Gallery content</h2>
            <div className="flex items-center gap-2">
                <input
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleFileUpload}
                    ref={fileInputRef}
                    accept="image/*,video/*"
                />
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="bg-emerald-600 text-white border-none text-[12.5px] font-medium px-4 py-2 rounded-[3px] inline-flex items-center gap-1.5 hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" /> Upload files
                </button>
            </div>
          </div>

          <div className="flex justify-between items-center px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex-wrap gap-2.5">
            <div className="flex gap-1.5 flex-wrap">
              <div onClick={() => setViewFilter('all')} className={`text-[12px] px-3 py-1.5 rounded-full border cursor-pointer font-medium transition-all ${viewFilter === 'all' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>All ({files.length})</div>
              <div onClick={() => setViewFilter('selected')} className={`text-[12px] px-3 py-1.5 rounded-full border cursor-pointer font-medium transition-all ${viewFilter === 'selected' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>Selected ({clientSelections.length})</div>
              {Object.keys(selectionNotes).filter(id => Boolean(selectionNotes[id]?.trim())).length > 0 && (
                <div onClick={() => setViewFilter('notes')} className={`text-[12px] px-3 py-1.5 rounded-full border cursor-pointer font-medium transition-all inline-flex items-center gap-1.5 ${viewFilter === 'notes' ? 'bg-amber-600 border-amber-600 text-white' : 'border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40'}`}>
                  <MessageSquare className="w-3 h-3" />
                  <span>Notes ({Object.keys(selectionNotes).filter(id => Boolean(selectionNotes[id]?.trim())).length})</span>
                </div>
              )}
              {limit > 0 && (
                  <>
                  <div onClick={() => setViewFilter('main')} className={`text-[12px] px-3 py-1.5 rounded-full border cursor-pointer font-medium transition-all ${viewFilter === 'main' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>Main ({mainSelections.length})</div>
                  <div onClick={() => setViewFilter('extras')} className={`text-[12px] px-3 py-1.5 rounded-full border cursor-pointer font-medium transition-all ${viewFilter === 'extras' ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>Extras ({extraSelections.length})</div>
                  </>
              )}
            </div>
            <div className="flex items-center gap-3.5 text-[12px] text-slate-500 dark:text-slate-400">
               <button onClick={() => setIsExtendModalOpen(true)} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-500 dark:text-slate-400 transition-colors" title="Reactivate / Extend Expiry">
                  <RefreshCw className="w-3.5 h-3.5" />
               </button>
            </div>
          </div>
          
          {uploading && (
             <div className="p-5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                <div className="flex justify-between items-center mb-2">
                    <span className="text-[13px] font-medium text-slate-700 dark:text-slate-300 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin text-emerald-600"/> Uploading...</span>
                    <span className="text-[13px] font-medium text-emerald-600 dark:text-emerald-400">{progress}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all duration-300 ease-out" style={{ width: `${progress}%` }}></div>
                </div>
             </div>
          )}

          {files.length === 0 ? (
            <div 
                className={`flex-1 flex flex-col items-center justify-center p-12 text-center transition-colors ${isDragging ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : 'bg-transparent'}`}
            >
                <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
                    <Upload className="w-8 h-8 text-slate-400" />
                </div>
                <h3 className="text-lg font-medium text-slate-900 dark:text-white mb-2">No files uploaded yet</h3>
                <p className="text-slate-500 dark:text-slate-400 text-sm max-w-sm">
                    Drag and drop your photos and videos here, or click the upload button to get started.
                </p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              <div className="grid grid-cols-[26px_minmax(56px,1fr)_100px_90px_84px] md:grid-cols-[26px_56px_1fr_100px_90px_84px] gap-3.5 px-5 py-2.5 text-[10.5px] tracking-[0.06em] uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800 font-semibold sticky top-0 bg-white dark:bg-[#111827] z-10 hidden md:grid">
                <input 
                    type="checkbox" 
                    checked={visibleFiles.length > 0 && checkedFiles.length === visibleFiles.length}
                    onChange={handleCheckAll}
                    className="w-[15px] h-[15px] accent-emerald-600 cursor-pointer"
                />
                <span></span>
                <span>File</span>
                <span>Status</span>
                <span>Uploaded</span>
                <span></span>
              </div>

              {visibleFiles.map((file) => {
                 const isSelected = clientSelections.includes(file.id);
                 return (
                    <div key={file.id} className={`grid grid-cols-[26px_minmax(0,1fr)_50px] md:grid-cols-[26px_56px_minmax(0,1fr)_100px_90px_84px] gap-3.5 px-5 py-3 items-center border-b border-slate-100 dark:border-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${checkedFiles.includes(file.id) ? 'bg-indigo-50/30 dark:bg-indigo-950/30' : isSelected ? 'bg-emerald-50/20 dark:bg-emerald-950/20' : ''}`}>
                        <input 
                            type="checkbox" 
                            checked={checkedFiles.includes(file.id)}
                            onChange={() => handleCheckFile(file.id)}
                            className="w-[15px] h-[15px] accent-emerald-600 cursor-pointer shrink-0"
                        />
                        <div className="hidden md:block w-11 h-11 rounded-[6px] bg-slate-200 dark:bg-slate-800 shrink-0 overflow-hidden relative shadow-[inset_0_0_1px_rgba(0,0,0,0.2)]">
                            {file.file_type === 'image' ? (
                                <img 
                                    src={file.thumbnail_url ? getOptimizedImageUrl(file.thumbnail_url, 100, 100) : getOptimizedImageUrl(file.file_url, 100, 100)}
                                    alt="Thumbnail" 
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                        const target = e.target as HTMLImageElement;
                                        if (!target.dataset.retried) {
                                            target.dataset.retried = 'true';
                                            target.src = file.thumbnail_url ? rewriteUrlToR2(file.thumbnail_url) : rewriteUrlToR2(file.file_url);
                                        }
                                    }}
                                />
                            ) : (
                                <video 
                                    src={`${rewriteUrlToR2(file.file_url)}#t=0.001`} 
                                    className="w-full h-full object-cover"
                                    preload="metadata"
                                    muted playsInline loop
                                />
                            )}
                        </div>
                        
                        <div className="min-w-0">
                            <div 
                                className="font-mono text-[12.5px] font-medium text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5 group cursor-pointer" 
                                title={file.title || (file.file_url.split('/').pop() || 'file')}
                                onClick={() => handleOpenSingleRename(file)}
                            >
                                <span className="truncate">{file.title || (file.file_url.split('/').pop() || 'file')}</span>
                                <Edit2 className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                            </div>
                            <div className="md:hidden text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{new Date(file.created_at).toLocaleDateString()} &middot; {new Date(file.created_at).toLocaleTimeString([], {timeStyle: 'short'})}</div>
                            <div className="flex gap-1.5 mt-1.5 flex-wrap items-center">
                                {isSelected && <span className="text-[9.5px] font-semibold tracking-[0.04em] px-2 py-0.5 rounded-full uppercase bg-emerald-600 text-white">Selected</span>}
                                {file.is_edited && <span className="text-[9.5px] font-semibold tracking-[0.04em] px-2 py-0.5 rounded-full uppercase bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800">Edited</span>}
                                {selectionNotes[file.id] && (
                                  <span className="text-[10px] font-medium tracking-[0.02em] px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60 inline-flex items-center gap-1 max-w-[260px] truncate" title={`Client note: "${selectionNotes[file.id]}"`}>
                                    <MessageSquare className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                                    <span className="truncate">"{selectionNotes[file.id]}"</span>
                                  </span>
                                )}
                            </div>
                        </div>

                        <div className="hidden md:flex flex-col justify-center">
                            <div className="flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    checked={file.is_edited || false}
                                    onChange={() => handleToggleEdited(file.id, file.is_edited || false)}
                                    className="w-[15px] h-[15px] accent-indigo-600 cursor-pointer shrink-0"
                                    title="Toggle Edited Status"
                                />
                                {file.is_edited && <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer select-none" onClick={() => handleToggleEdited(file.id, true)}>Edited</span>}
                            </div>
                            {file.expires_at && new Date(file.expires_at) < new Date() && (
                                <div className="text-[10.5px] text-rose-600 dark:text-rose-400 font-semibold mt-0.5">Expired</div>
                            )}
                        </div>

                        <div className="hidden md:block text-[11px] text-slate-500 dark:text-slate-400">
                            {new Date(file.created_at).toLocaleTimeString([], {timeStyle: 'short'})}
                        </div>

                        <div className="flex gap-2.5 justify-end text-[13px] text-slate-500 dark:text-slate-400 ml-auto md:ml-0">
                            {isPortfolio && (
                                <button
                                    onClick={() => handleSetCover(file.id)}
                                    className={`hover:text-slate-900 dark:hover:text-white transition-colors ${file.id === files[0]?.id ? 'text-slate-900 dark:text-white' : ''}`}
                                    title={file.id === files[0]?.id ? "Current Cover" : "Set as Cover"}
                                >
                                    <Star className={`w-4 h-4 ${file.id === files[0]?.id ? 'fill-current' : ''}`} />
                                </button>
                            )}
                            <button
                                onClick={() => handleOpenSingleRename(file)}
                                className="hover:text-slate-900 dark:hover:text-white transition-colors hidden sm:block"
                                title="Rename"
                            >
                                <Edit2 className="w-4 h-4" />
                            </button>
                            <a href={rewriteUrlToR2(file.file_url)} target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-white transition-colors" title="View Original">
                                <Eye className="w-4 h-4" />
                            </a>
                            <a href={rewriteUrlToR2(file.file_url)} download target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-white transition-colors hidden md:block" title="Download">
                                <Download className="w-4 h-4" />
                            </a>
                            <button onClick={() => deleteFile(file.id, file.file_path)} className="hover:text-rose-600 dark:hover:text-rose-400 transition-colors" title="Delete">
                                <Trash2 className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                 );
              })}
            </div>
          )}
        </div>

        {/* Right Column */}
        <div className="flex flex-col lg:sticky lg:top-6 lg:max-h-[calc(100vh-48px)] lg:overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-[4px] p-5 mb-5 transition-colors">
            <h2 className="font-serif font-medium text-[17px] mb-4 flex items-center gap-2 text-slate-900 dark:text-white">
              <span className="text-[14px] opacity-60">●</span> Gallery settings
            </h2>
            {!isPortfolio && (
                <>
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <label className="block text-[11.5px] text-slate-500 dark:text-slate-400 mb-1 font-medium">Client selection</label>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 max-w-[190px] leading-[1.4]">When enabled, clients can favourite photos but cannot download them.</div>
                  </div>
                  <button 
                    onClick={toggleSelectionMode}
                    className={`relative w-9 h-5 shrink-0 rounded-full transition-colors ${gallery.selection_enabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'}`}
                  >
                    <div className={`absolute top-[2px] w-4 h-4 rounded-full bg-white transition-all ${gallery.selection_enabled ? 'translate-x-4' : 'translate-x-0'}`} style={{ left: '2px' }}></div>
                  </button>
                </div>
                <div className="mb-4">
                  <label className="block text-[11.5px] text-slate-500 dark:text-slate-400 mb-1.5 font-medium">Client unlock PIN</label>
                  <input 
                      type="text" 
                      value={gallery.id.split('-')[0].slice(0, 4).toUpperCase()}
                      readOnly
                      className="w-full font-sans text-[13px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded-[3px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 cursor-not-allowed"
                  />
                  <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5 leading-[1.4]">Share this PIN with clients if they need to unlock submitted selections.</div>
                </div>
                <div className="mb-4">
                  <label className="block text-[11.5px] text-slate-500 dark:text-slate-400 mb-1.5 font-medium">Agreed number of photos</label>
                  <input 
                      type="number" 
                      value={localLimit}
                      onChange={(e) => setLocalLimit(e.target.value ? Number(e.target.value) : '')}
                      onBlur={() => updateSelectionLimit(Number(localLimit) || 0)}
                      placeholder="Unlimited"
                      className="w-full font-sans text-[13px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded-[3px] bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-300 dark:focus:border-slate-600 focus:bg-white dark:focus:bg-slate-800"
                  />
                  <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5 leading-[1.4]">Set to 0 or leave blank for unlimited. If greater than 0, clients are asked to confirm before selecting extras.</div>
                </div>
                </>
            )}
            <div className="mb-4">
              <label className="block text-[11.5px] text-slate-500 dark:text-slate-400 mb-1.5 font-medium flex justify-between items-center">
                 <span>Password protection</span>
                 <button 
                     type="button" 
                     onClick={() => {
                        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
                        let pass = '';
                        for (let i = 0; i < 8; i++) pass += chars.charAt(Math.floor(Math.random() * chars.length));
                        if (passwordInputRef.current) {
                            passwordInputRef.current.value = pass;
                        }
                        updatePassword(pass);
                     }}
                     className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-semibold cursor-pointer"
                 >
                     Generate
                 </button>
              </label>
              <div className="flex gap-2">
                  <input 
                      ref={passwordInputRef}
                      type="text" 
                      placeholder="Leave blank for public"
                      defaultValue={galleryPassword}
                      key={`pw_${galleryPassword}`}
                      onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                              e.preventDefault();
                              updatePassword((e.target as HTMLInputElement).value);
                          }
                      }}
                      onBlur={(e) => {
                          if (e.target.value !== galleryPassword) {
                              updatePassword(e.target.value);
                          }
                      }}
                      className="w-full font-sans text-[13px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded-[3px] bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-300 dark:focus:border-slate-600 focus:bg-white dark:focus:bg-slate-800"
                  />
                  {galleryPassword ? (
                      <button
                          type="button"
                          onClick={() => updatePassword('')}
                          className="px-2.5 py-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:text-rose-800 border border-slate-200 dark:border-slate-700 hover:border-rose-300 rounded-[3px] bg-white dark:bg-slate-800 whitespace-nowrap transition-colors cursor-pointer"
                          title="Remove password"
                      >
                          Clear
                      </button>
                  ) : (
                      <button
                          type="button"
                          onClick={() => {
                              if (passwordInputRef.current) {
                                  updatePassword(passwordInputRef.current.value);
                              }
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-[3px] bg-white dark:bg-slate-800 whitespace-nowrap transition-colors cursor-pointer"
                      >
                          Save
                      </button>
                  )}
              </div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5 leading-[1.4]">
                 {galleryPassword ? (
                     <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                        <Lock className="w-3 h-3 inline" /> Protected with password (required to view)
                     </span>
                 ) : (
                     'If set, visitors must enter this password to view the gallery.'
                 )}
              </div>
            </div>
            <div className="mb-4">
              <label className="block text-[11.5px] text-slate-500 dark:text-slate-400 mb-1.5 font-medium">Link Expiration (Hours)</label>
              <div className="flex gap-2">
                  <input 
                      type="number" 
                      value={expiryHours}
                      onChange={(e) => setExpiryHours(Number(e.target.value))}
                      className="w-full font-sans text-[13px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded-[3px] bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-300 dark:focus:border-slate-600 focus:bg-white dark:focus:bg-slate-800"
                  />
                  <button 
                    onClick={handleExtendExpiration}
                    className="shrink-0 font-sans text-[12.5px] font-medium px-3 py-2 rounded-[3px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                  >
                    Apply
                  </button>
              </div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5 leading-[1.4]">Updates all files to expire N hours from now.</div>
            </div>
            {isPrintsGallery && (
                <div className="mb-0">
                  <label className="block text-[11.5px] text-slate-500 dark:text-slate-400 mb-1.5 font-medium">Downloads before clearing <span className="font-normal text-slate-400 dark:text-slate-500">— e.g. for prints</span></label>
                  <div className="flex gap-2">
                      <input 
                          type="number" 
                          value={downloadsBeforeClearing}
                          onChange={(e) => setDownloadsBeforeClearing(e.target.value ? Number(e.target.value) : '')}
                          placeholder="0 = Unlimited"
                          className="w-full font-sans text-[13px] px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded-[3px] bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-300 dark:focus:border-slate-600 focus:bg-white dark:focus:bg-slate-800"
                      />
                      <button 
                        onClick={updatePayment}
                        className="shrink-0 font-sans text-[12.5px] font-medium px-3 py-2 rounded-[3px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                      >
                        Save
                      </button>
                  </div>
                </div>
            )}
          </div>
        </div>

      </div>

      {checkedFiles.length > 0 && (
          <div className="fixed bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-slate-900 text-white px-6 py-4 rounded-full shadow-[0_20px_40px_rgb(0,0,0,0.2)] z-50 animate-in slide-in-from-bottom-8">
              <span className="font-semibold text-sm whitespace-nowrap">{checkedFiles.length} selected</span>
              <div className="w-px h-4 bg-slate-700 mx-1"></div>
              <button
                  onClick={handleDownloadZip}
                  disabled={isZipping}
                  className="flex items-center gap-2 text-sm font-medium hover:text-indigo-300 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                  {isZipping ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                  <span>{isZipping ? 'Zipping...' : 'Download'}</span>
              </button>
              <button
                  onClick={handleRenameSelected}
                  disabled={isZipping}
                  className="flex items-center gap-2 text-sm font-medium hover:text-white disabled:opacity-50 transition-colors whitespace-nowrap hidden sm:flex"
              >
                  <Edit2 className="w-4 h-4" />
                  <span>Rename</span>
              </button>
              <div className="w-px h-4 bg-slate-700 mx-1 hidden sm:block"></div>
              <button
                  onClick={() => handleBulkToggleEdited(true)}
                  disabled={isZipping}
                  className="flex items-center gap-2 text-sm font-medium hover:text-indigo-300 disabled:opacity-50 transition-colors whitespace-nowrap hidden sm:flex"
              >
                  <Check className="w-4 h-4" />
                  <span>Set Edited</span>
              </button>
              <button
                  onClick={() => handleBulkToggleEdited(false)}
                  disabled={isZipping}
                  className="flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-slate-300 disabled:opacity-50 transition-colors whitespace-nowrap hidden sm:flex"
              >
                  <span>Unset</span>
              </button>
              <button
                  onClick={handleDeleteSelected}
                  disabled={isZipping}
                  className="flex items-center gap-2 text-sm font-medium text-rose-400 hover:text-rose-300 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
              </button>
              <div className="w-px h-4 bg-slate-700 mx-1"></div>
              <button 
                  onClick={() => setCheckedFiles([])}
                  className="p-1 hover:bg-slate-800 rounded-full transition-colors ml-1"
              >
                  <X className="w-4 h-4" />
              </button>
          </div>
      )}

      {showEditedIndicator && editedCount > 0 && (
        <div className="fixed bottom-8 right-8 flex items-center gap-3 bg-emerald-600 text-white px-5 py-3.5 rounded-full shadow-[0_20px_40px_rgb(0,0,0,0.2)] z-40 animate-in slide-in-from-bottom-8">
            <Check className="w-4 h-4 text-emerald-100" />
            <span className="font-semibold text-sm tracking-wide">{editedCount} {editedCount === 1 ? 'photo' : 'photos'} edited</span>
        </div>
      )}

      {/* Extend Modal */}
      {isExtendModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex justify-center items-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-2xl w-full max-w-md shadow-xl overflow-hidden pointer-events-auto transition-colors">
            <div className="p-6 md:p-8">
              <h2 className="text-xl font-serif font-bold text-slate-900 dark:text-white mb-2">Reactivate Links</h2>
              <p className="text-slate-500 dark:text-slate-400 text-[13px] mb-6">
                Set a new expiration time to reactivate all {files.length} files in this gallery.
              </p>
              
              <div className="mb-6">
                 <label className="block text-[11.5px] text-slate-500 dark:text-slate-400 mb-1.5 font-medium uppercase tracking-wider">Expiration Time</label>
                 <select 
                      value={expiryHours}
                      onChange={(e) => setExpiryHours(Number(e.target.value))}
                      className="w-full font-sans text-[14px] px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 appearance-none"
                  >
                      <option value={0.5}>30 minutes</option>
                      <option value={1}>1 hour</option>
                      <option value={2}>2 hours</option>
                      <option value={24}>24 hours</option>
                      <option value={72}>3 days</option>
                      <option value={168}>1 week</option>
                  </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button 
                  onClick={() => setIsExtendModalOpen(false)}
                  className="flex-1 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium text-[13px] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleExtendExpiration}
                  className="flex-1 py-2.5 rounded-lg bg-slate-900 dark:bg-white font-medium text-[13px] text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors shadow-sm"
                >
                  Reactivate Files
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {isRenameModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex justify-center items-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-2xl w-full max-w-md shadow-xl overflow-hidden pointer-events-auto transition-colors">
            <div className="p-6 md:p-8">
              <h2 className="text-xl font-serif font-bold text-slate-900 dark:text-white mb-2">
                {renameTargetFile || checkedFiles.length === 1 ? 'Rename File' : 'Rename Selected Files'}
              </h2>
              <p className="text-slate-500 dark:text-slate-400 text-[13px] mb-6">
                {renameTargetFile || checkedFiles.length === 1
                  ? 'Enter a new name for this file.'
                  : `Enter a base name (e.g., 'Wedding'). ${checkedFiles.length} files will be sequentially named 'Wedding_001', 'Wedding_002', etc.`
                }
              </p>
              
              <form onSubmit={(e) => { e.preventDefault(); confirmRenameSelected(); }} className="space-y-4">
                <div>
                  <label className="block text-[11.5px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {renameTargetFile || checkedFiles.length === 1 ? 'File Name' : 'Base Name'}
                  </label>
                  <input
                    type="text"
                    value={renameBaseName}
                    onChange={(e) => setRenameBaseName(e.target.value)}
                    className="w-full px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-[3px] bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-slate-300 dark:focus:border-slate-600 transition-all font-sans text-[13px]"
                    placeholder={renameTargetFile || checkedFiles.length === 1 ? "Enter file name" : "Enter base name"}
                    autoFocus
                  />
                  {renameBaseName.trim() && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                      Preview:{' '}
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {(() => {
                          const target = renameTargetFile || (checkedFiles.length === 1 ? files.find(f => f.id === checkedFiles[0]) : null);
                          const oldName = target ? (target.title || target.file_path.split('/').pop() || target.file_url.split('/').pop() || '') : (files[0]?.title || files[0]?.file_path.split('/').pop() || '.jpg');
                          const ext = oldName.includes('.') ? oldName.substring(oldName.lastIndexOf('.')) : '.jpg';
                          let stripped = renameBaseName.trim();
                          if (stripped.includes('.')) stripped = stripped.substring(0, stripped.lastIndexOf('.'));
                          return (renameTargetFile || checkedFiles.length === 1)
                            ? `${stripped}${ext}`
                            : `${stripped}_001${ext}, ${stripped}_002${ext}...`;
                        })()}
                      </span>
                    </p>
                  )}
                </div>
                <div className="flex justify-end gap-2 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRenameModalOpen(false);
                      setRenameTargetFile(null);
                    }}
                    disabled={isRenaming}
                    className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 border border-transparent rounded-[3px] transition-colors font-medium text-[12.5px] disabled:opacity-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isRenaming || !renameBaseName.trim()}
                    className="bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed px-6 py-2 rounded-[3px] font-medium text-[12.5px] transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    {isRenaming && <Loader2 className="w-4 h-4 animate-spin" />}
                    {isRenaming ? 'Renaming...' : 'Rename'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Create Sub-Gallery Modal */}
      {isSubGalleryModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex justify-center items-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-2xl w-full max-w-md shadow-xl overflow-hidden pointer-events-auto transition-colors">
            <div className="p-6 md:p-8">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-xl font-serif font-bold text-slate-900 dark:text-white">
                    New Sub-Gallery
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Inside: <span className="font-semibold text-slate-700 dark:text-slate-300">{getCleanGalleryTitle(gallery)}</span>
                  </p>
                </div>
                <button
                  onClick={() => setIsSubGalleryModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateSubGallery} className="space-y-4">
                <div>
                  <label className="block text-[11.5px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Sub-Gallery Name / Client (e.g. Client A, Editorial Story 1)
                  </label>
                  <input
                    type="text"
                    value={newSubName}
                    onChange={(e) => setNewSubName(e.target.value)}
                    placeholder="e.g. Client A, Brand Campaign"
                    required
                    autoFocus
                    className="w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-slate-400 dark:focus:border-slate-500"
                    disabled={isCreatingSub}
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Location (Optional)
                  </label>
                  <input
                    type="text"
                    list="gallery-location-options"
                    value={newSubLocation}
                    onChange={(e) => setNewSubLocation(e.target.value)}
                    placeholder="e.g. Diani, Kenya, Watamu, Lamu"
                    className="w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-slate-400 dark:focus:border-slate-500"
                    disabled={isCreatingSub}
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Description (Optional)
                  </label>
                  <textarea
                    value={newSubDescription}
                    onChange={(e) => setNewSubDescription(e.target.value)}
                    placeholder="Story details, campaign notes, or client credits..."
                    rows={3}
                    className="w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 resize-y"
                    disabled={isCreatingSub}
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setIsSubGalleryModalOpen(false)}
                    disabled={isCreatingSub}
                    className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors font-medium text-[13px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingSub || !newSubName.trim()}
                    className="bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed px-5 py-2 rounded-lg font-medium text-[13px] transition-colors flex items-center gap-2"
                  >
                    {isCreatingSub && <Loader2 className="w-4 h-4 animate-spin" />}
                    {isCreatingSub ? 'Creating...' : 'Create Sub-Gallery'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 1-Click WhatsApp Delivery Share Modal */}
      {gallery && (
        <WhatsAppDeliveryShareModal
          isOpen={isWhatsAppShareModalOpen}
          onClose={() => setIsWhatsAppShareModalOpen(false)}
          gallery={gallery}
          password={galleryPassword}
          itemCount={files.length}
        />
      )}
      </div>
    </div>
  );
};
