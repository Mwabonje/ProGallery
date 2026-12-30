import express from "express";
import fs from "fs";
import cors from "cors";
import path from "path";
import { Readable } from "stream";
import { S3Client, PutObjectCommand, DeleteObjectsCommand, GetObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createServer as createViteServer } from "vite";
import rateLimit from "express-rate-limit";
import {
  CANONICAL_ORIGIN,
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_ALT,
  STATIC_PAGE_SEO,
  isBlogPostPubliclyIndexable,
  resolveBlogSeo,
} from "./utils/seo";
import { injectBlogSsrIntoHtml } from "./utils/blogSsr";
import { fetchGallerySocialPreview } from "./utils/gallerySeo";
import { fetchProjectSocialPreview } from "./utils/projectSeo";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // Check required environment variables
  const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
  const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
  const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
  const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME;
  const VITE_R2_PUBLIC_URL = process.env.VITE_R2_PUBLIC_URL;

  const isR2Configured = Boolean(
    R2_ACCOUNT_ID &&
    R2_ACCESS_KEY_ID &&
    R2_SECRET_ACCESS_KEY &&
    R2_BUCKET_NAME &&
    VITE_R2_PUBLIC_URL
  );

  const supabaseUrl = process.env.VITE_SUPABASE_URL || "https://bdaqtpyzqutelkdgcoex.supabase.co";
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_aQY9i_vVRwG-CEWB2Nz4lQ_GwtLYqib";

  let s3: S3Client | null = null;
  if (isR2Configured) {
    const accountId = R2_ACCOUNT_ID!.replace(/^https?:\/\//, '').replace(/\.r2\.cloudflarestorage\.com.*$/, '').replace(/\/$/, '');
    s3 = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      forcePathStyle: true,
      credentials: {
        accessKeyId: R2_ACCESS_KEY_ID!,
        secretAccessKey: R2_SECRET_ACCESS_KEY!,
      },
    });
  }

  // --- API ROUTES ---
  app.use("/api", (req, res, next) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
    res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");
    next();
  });

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", r2Configured: isR2Configured });
  });

  // Generate a Pre-signed URL for uploading
  app.post("/api/upload-url", async (req, res) => {
    if (!s3 || !isR2Configured) {
      return res.status(500).json({ error: "R2 is not configured on the server" });
    }

    try {
      const { fileName, fileType, folderPath } = req.body;
      
      if (!fileName || !fileType) {
         return res.status(400).json({ error: "fileName and fileType are required" });
      }

      // Generate a clean, unique file path mimicking what the app does
      const uniqueId = Math.random().toString(36).substring(2);
      const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.\_-]/g, "_");
      
      let filePath;
      if (folderPath) {
          filePath = `${folderPath}/${sanitizedFileName}`;
      } else {
          filePath = `uploads/${Date.now()}_${uniqueId}/${sanitizedFileName}`;
      }

      const command = new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: filePath,
        ContentType: fileType,
      });

      // URL expires in 15 minutes
      const presignedUrl = await getSignedUrl(s3, command, { expiresIn: 3600 });
      
      // Clean up the public URL to ensure no double slashes
      const cleanPublicUrlBase = VITE_R2_PUBLIC_URL!.replace(/\/$/, "");
      const publicUrl = `${cleanPublicUrlBase}/${filePath}`;

      res.json({
        presignedUrl,
        publicUrl,
        filePath
      });
    } catch (e: any) {
      console.error("Presign error:", e);
      res.status(500).json({ error: "Failed to generate upload URL." });
    }
  });

  // Delete an object or objects
  app.post("/api/delete-file", async (req, res) => {
    if (!s3 || !isR2Configured) {
      return res.status(500).json({ error: "R2 is not configured" });
    }

    try {
      const { filePath, filePaths } = req.body;
      const rawPaths = filePaths || (filePath ? [filePath] : []);

      if (rawPaths.length === 0) {
        return res.status(400).json({ error: "No files to delete" });
      }

      // Automatically include corresponding watermark copies in R2
      const allPaths = new Set<string>();
      for (const p of rawPaths) {
        if (!p || typeof p !== "string") continue;
        const cleanKey = p.replace(/^\/+/, "");
        if (!cleanKey || cleanKey.includes("..")) continue;
        allPaths.add(cleanKey);
        const dir = cleanKey.substring(0, cleanKey.lastIndexOf("/"));
        const name = cleanKey.split("/").pop();
        if (dir && name) {
          allPaths.add(`${dir}/watermark_${name}`);
          allPaths.add(`${dir}/watermark_${name}.jpg`);
          const baseName = name.replace(/\.[^/.]+$/, "");
          allPaths.add(`${dir}/watermark_${baseName}.jpg`);
        }
      }

      const pathsToDelete = Array.from(allPaths);

      for (let i = 0; i < pathsToDelete.length; i += 1000) {
        const chunk = pathsToDelete.slice(i, i + 1000);
        const command = new DeleteObjectsCommand({
          Bucket: R2_BUCKET_NAME!,
          Delete: {
            Objects: chunk.filter(Boolean).map((Key: string) => ({ Key })),
            Quiet: true,
          },
        });
        await s3.send(command);
      }
      
      res.json({ success: true, deletedCount: pathsToDelete.length });
    } catch (e) {
      console.error("Delete error:", e);
      res.status(500).json({ error: "Failed to delete file(s) from R2." });
    }
  });

  // Return Cloudflare R2 storage usage statistics
  app.get("/api/storage-stats", async (req, res) => {
    if (!s3 || !isR2Configured) {
      return res.status(500).json({ error: "R2 is not configured" });
    }

    try {
      let totalBytes = 0;
      let totalCount = 0;
      let continuationToken = undefined;

      do {
        const listCmd = new ListObjectsV2Command({
          Bucket: R2_BUCKET_NAME!,
          ContinuationToken: continuationToken,
        });
        const listRes = (await s3.send(listCmd)) as any;
        if (listRes.Contents) {
          totalCount += listRes.Contents.length;
          for (const item of listRes.Contents) {
            totalBytes += item.Size || 0;
          }
        }
        continuationToken = listRes.NextContinuationToken;
      } while (continuationToken);

      const totalGB = totalBytes / (1024 * 1024 * 1024);
      const limitGB = 10;
      const usagePercentage = Math.min(100, Math.round((totalGB / limitGB) * 100));

      res.json({
        totalBytes,
        totalGB: Number(totalGB.toFixed(2)),
        limitGB,
        usagePercentage,
        totalFiles: totalCount,
      });
    } catch (e: any) {
      console.error("Storage stats error:", e);
      res.status(500).json({ error: "Failed to fetch storage stats" });
    }
  });

  // Automatically purge expired delivery files from R2 and Supabase
  app.post("/api/purge-expired", async (req, res) => {
    if (!s3 || !isR2Configured) {
      return res.status(500).json({ error: "R2 is not configured" });
    }

    try {
      const now = new Date().toISOString();
      const filesRes = await fetch(
        `${supabaseUrl}/rest/v1/files?expires_at=lt.${now}&select=id,file_path,gallery_id`,
        {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
        }
      );
      const expiredFiles = (await filesRes.json()) as any;

      if (!Array.isArray(expiredFiles) || expiredFiles.length === 0) {
        return res.json({
          success: true,
          purgedCount: 0,
          message: "No expired files found to purge.",
        });
      }

      const pathsToDelete = new Set<string>();
      const fileIdsToDelete: string[] = [];

      for (const f of expiredFiles) {
        fileIdsToDelete.push(f.id);
        if (f.file_path) {
          pathsToDelete.add(f.file_path);
          const dir = f.file_path.substring(0, f.file_path.lastIndexOf("/"));
          const name = f.file_path.split("/").pop();
          if (dir && name) {
            pathsToDelete.add(`${dir}/watermark_${name}`);
            pathsToDelete.add(`${dir}/watermark_${name}.jpg`);
            const baseName = name.replace(/\.[^/.]+$/, "");
            pathsToDelete.add(`${dir}/watermark_${baseName}.jpg`);
          }
        }
      }

      const pathsArray = Array.from(pathsToDelete);
      for (let i = 0; i < pathsArray.length; i += 1000) {
        const chunk = pathsArray.slice(i, i + 1000);
        await s3.send(
          new DeleteObjectsCommand({
            Bucket: R2_BUCKET_NAME!,
            Delete: {
              Objects: chunk.map((Key: string) => ({ Key })),
              Quiet: true,
            },
          })
        );
      }

      for (let i = 0; i < fileIdsToDelete.length; i += 100) {
        const idChunk = fileIdsToDelete.slice(i, i + 100);
        await fetch(`${supabaseUrl}/rest/v1/files?id=in.(${idChunk.join(",")})`, {
          method: "DELETE",
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
        });
      }

      res.json({
        success: true,
        purgedCount: fileIdsToDelete.length,
        purgedR2Objects: pathsArray.length,
      });
    } catch (e: any) {
      console.error("Purge expired error:", e);
      res.status(500).json({ error: "Failed to purge expired files: " + e.message });
    }
  });

  // Inspect and purge orphaned R2 files that have no matching gallery in database
  app.post("/api/clean-orphaned-storage", async (req, res) => {
    if (!s3 || !isR2Configured) {
      return res.status(500).json({ error: "R2 is not configured" });
    }

    try {
      // 1. Fetch all existing gallery IDs and active file paths from Supabase
      const galRes = await fetch(`${supabaseUrl}/rest/v1/galleries?select=id`, {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
      });
      const galleries = (await galRes.json()) as any;
      const activeGalleryIds = new Set<string>();
      if (Array.isArray(galleries)) {
        for (const g of galleries) {
          if (g.id) activeGalleryIds.add(String(g.id).toLowerCase());
        }
      }

      // Also get all registered file_paths in the files table
      const filesRes = await fetch(`${supabaseUrl}/rest/v1/files?select=file_path`, {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
      });
      const registeredFiles = (await filesRes.json()) as any;
      const registeredPaths = new Set<string>();
      if (Array.isArray(registeredFiles)) {
        for (const f of registeredFiles) {
          if (f.file_path) registeredPaths.add(f.file_path);
        }
      }

      // 2. List all objects in Cloudflare R2
      let continuationToken = undefined;
      const orphanedKeys: string[] = [];
      let totalOrphanedBytes = 0;
      let totalR2ObjectsScanned = 0;

      do {
        const listCmd: any = new ListObjectsV2Command({
          Bucket: R2_BUCKET_NAME!,
          ContinuationToken: continuationToken,
        });
        const listRes = (await s3.send(listCmd)) as any;
        if (listRes.Contents) {
          totalR2ObjectsScanned += listRes.Contents.length;
          for (const item of listRes.Contents) {
            const key: string = item.Key || "";
            if (!key) continue;

            // Check if key belongs to a gallery
            // Common paths: galleries/<gallery_id>/... or <gallery_id>/...
            let extractedGalId: string | null = null;
            if (key.startsWith("galleries/")) {
              const parts = key.split("/");
              if (parts.length > 1) {
                extractedGalId = parts[1].toLowerCase();
              }
            } else if (key.includes("/")) {
              const parts = key.split("/");
              // Check if first part matches UUID pattern
              if (parts[0].match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
                extractedGalId = parts[0].toLowerCase();
              }
            }

            // If it belongs to a gallery ID that NO LONGER exists in the database
            const isOrphanedByGallery = extractedGalId && !activeGalleryIds.has(extractedGalId);
            
            // Also if it's an uploaded file inside galleries/ that is neither in registeredPaths nor a watermark of a registered path
            let isOrphanedFile = false;
            if (key.startsWith("galleries/") && !isOrphanedByGallery) {
              const baseKey = key.replace(/watermark_/, "");
              if (!registeredPaths.has(key) && !registeredPaths.has(baseKey)) {
                isOrphanedFile = true;
              }
            }

            if (isOrphanedByGallery || isOrphanedFile) {
              orphanedKeys.push(key);
              totalOrphanedBytes += item.Size || 0;
            }
          }
        }
        continuationToken = listRes.NextContinuationToken;
      } while (continuationToken);

      // If dryRun query parameter is passed (?dryRun=true), just report without deleting
      const isDryRun = req.query.dryRun === "true";
      if (!isDryRun && orphanedKeys.length > 0) {
        for (let i = 0; i < orphanedKeys.length; i += 1000) {
          const chunk = orphanedKeys.slice(i, i + 1000);
          await s3.send(
            new DeleteObjectsCommand({
              Bucket: R2_BUCKET_NAME!,
              Delete: {
                Objects: chunk.map((Key: string) => ({ Key })),
                Quiet: true,
              },
            })
          );
        }
      }

      res.json({
        success: true,
        dryRun: isDryRun,
        totalR2ObjectsScanned,
        orphanedCount: orphanedKeys.length,
        orphanedMB: Number((totalOrphanedBytes / (1024 * 1024)).toFixed(2)),
        sampleOrphanedKeys: orphanedKeys.slice(0, 10),
      });
    } catch (e: any) {
      console.error("Clean orphaned storage error:", e);
      res.status(500).json({ error: "Failed to scan/clean orphaned storage: " + e.message });
    }
  });

  // Delete an entire folder using a prefix (paginated so >1000 objects are completely purged)
  app.post("/api/delete-folder", async (req, res) => {
    if (!s3 || !isR2Configured) {
      return res.status(500).json({ error: "R2 is not configured" });
    }

    try {
      const { folderPath } = req.body;
      const cleanPrefix = typeof folderPath === "string" ? folderPath.replace(/^\/+/, "") : "";
      const prefixWithSlash = cleanPrefix.endsWith("/") ? cleanPrefix : cleanPrefix + "/";
      const forbiddenRoots = new Set(["/", "uploads/", "galleries/", "projects/", "blog/"]);
      if (!cleanPrefix || cleanPrefix.includes("..") || forbiddenRoots.has(prefixWithSlash)) {
        return res.status(400).json({ error: "Cannot delete the root folder" });
      }
      let deletedCount = 0;
      let isTruncated = true;
      let continuationToken: string | undefined = undefined;

      while (isTruncated) {
        const listCommand = new ListObjectsV2Command({
          Bucket: R2_BUCKET_NAME!,
          Prefix: prefixWithSlash,
          ContinuationToken: continuationToken,
        });

        const listResult = (await s3.send(listCommand)) as any;

        if (listResult.Contents && listResult.Contents.length > 0) {
          const pathsToDelete = listResult.Contents.map((obj: any) => obj.Key).filter(Boolean);

          for (let i = 0; i < pathsToDelete.length; i += 1000) {
            const chunk = pathsToDelete.slice(i, i + 1000);
            const command = new DeleteObjectsCommand({
              Bucket: R2_BUCKET_NAME!,
              Delete: {
                Objects: chunk.map((Key: string) => ({ Key })),
                Quiet: true,
              },
            });
            await s3.send(command);
            deletedCount += chunk.length;
          }
        }

        isTruncated = Boolean(listResult.IsTruncated);
        continuationToken = listResult.NextContinuationToken;
      }

      res.json({ success: true, deletedCount });
    } catch (e) {
      console.error("Delete folder error:", e);
      res.status(500).json({ error: "Failed to delete folder from R2." });
    }
  });

  // Robust download proxy endpoint with Content-Disposition attachment
  // This allows mobile browsers (iOS Safari, Android Chrome, in-app webviews) to natively download files without client-side memory exhaustion or popup blocks
  app.get("/api/download", async (req, res) => {
    try {
      const fileUrl = req.query.url as string;
      const fileName = (req.query.name as string) || "download";
      const fileKey = req.query.key as string;

      if (!fileUrl && !fileKey) {
        return res.status(400).json({ error: "Missing url or key parameter" });
      }

      let stream: any = null;
      let contentType = "application/octet-stream";
      let contentLength: number | undefined;

      // Clean the key from URL or parameter
      let targetKey = fileKey;
      if (!targetKey && fileUrl) {
        try {
          const parsed = new URL(fileUrl);
          targetKey = parsed.pathname.replace(/^\/+/, "");
        } catch {
          targetKey = fileUrl.replace(/^https?:\/\/[^\/]+\//, "");
        }
      }

      // Try reading directly from S3 / R2 if configured
      if (s3 && isR2Configured && targetKey) {
        try {
          const getCmd = new GetObjectCommand({
            Bucket: R2_BUCKET_NAME!,
            Key: targetKey,
          });
          const s3Res = await s3.send(getCmd);
          stream = s3Res.Body;
          contentType = s3Res.ContentType || "application/octet-stream";
          contentLength = s3Res.ContentLength;
        } catch (s3Err: any) {
          console.warn("Direct R2 fetch failed for key:", targetKey, s3Err?.message);
        }
      }

      // Fallback: fetch via HTTP if direct S3 stream failed or not configured
      if (!stream && fileUrl) {
        try {
          const fetchRes = await fetch(fileUrl);
          if (fetchRes.ok && fetchRes.body) {
            contentType = fetchRes.headers.get("content-type") || "application/octet-stream";
            const cl = fetchRes.headers.get("content-length");
            if (cl) contentLength = parseInt(cl, 10);
            stream = Readable.fromWeb(fetchRes.body as any);
          }
        } catch (fetchErr) {
          console.error("HTTP proxy fetch failed:", fetchErr);
        }
      }

      if (!stream) {
        return res.status(404).send("File not found or unavailable.");
      }

      // Encode filename for Content-Disposition header
      const safeFileName = fileName.replace(/["'\r\n]/g, "_");
      const encodedFileName = encodeURIComponent(safeFileName);

      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${safeFileName}"; filename*=UTF-8''${encodedFileName}`
      );
      res.setHeader("Content-Type", contentType);
      res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
      res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");
      if (contentLength) {
        res.setHeader("Content-Length", contentLength);
      }
      res.setHeader("Access-Control-Allow-Origin", "*");
      if (req.method === "HEAD") {
        return res.end();
      }

      stream.pipe(res);
    } catch (err: any) {
      console.error("Download endpoint error:", err);
      if (!res.headersSent) {
        res.status(500).send("Error downloading file");
      }
    }
  });

  app.get("/api/storage-usage", async (req, res) => {
    if (!s3 || !isR2Configured) {
      return res.status(500).json({ error: "R2 is not configured" });
    }
    try {
      let totalBytes = 0;
      let isTruncated = true;
      let continuationToken = undefined;

      while (isTruncated) {
        const command: any = new ListObjectsV2Command({
          Bucket: R2_BUCKET_NAME!,
          ContinuationToken: continuationToken,
        });
        const response: any = await s3.send(command);
        if (response.Contents) {
          totalBytes += response.Contents.reduce((acc: number, item: any) => acc + (item.Size || 0), 0);
        }
        isTruncated = response.IsTruncated;
        continuationToken = response.NextContinuationToken;
      }
      
      const totalMB = totalBytes / (1024 * 1024);
      res.json({ totalStorageUsedMB: totalMB });
    } catch (e: any) {
      console.error("Storage usage error:", e);
      res.status(500).json({ error: "Failed to fetch storage usage", details: e.message || e.toString() });
    }
  });

  // --- Analytics APIs ---
  interface AnalyticsData {
      galleries: Record<string, {
          views: number;
          clicks: number;
          daily: Record<string, { views: number; clicks: number }>;
      }>;
  }
  let cachedAnalytics: AnalyticsData | null = null;
  const ANALYTICS_FILE = "analytics/data_v2.json";

  const getAnalytics = async (): Promise<AnalyticsData> => {
      if (!s3 || !isR2Configured) return { galleries: {} };
      if (cachedAnalytics !== null) return cachedAnalytics;
      try {
          const command = new GetObjectCommand({ Bucket: R2_BUCKET_NAME!, Key: ANALYTICS_FILE });
          const response = await s3.send(command);
          const str = await response.Body?.transformToString();
          cachedAnalytics = str ? JSON.parse(str) : { galleries: {} };
          return cachedAnalytics!;
      } catch (e: any) {
          if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) {
              cachedAnalytics = { galleries: {} };
              return cachedAnalytics;
          }
          console.error("Error reading analytics:", e);
          return { galleries: {} };
      }
  };

  const saveAnalytics = async (data: AnalyticsData) => {
      if (!s3 || !isR2Configured) return;
      try {
          const command = new PutObjectCommand({
              Bucket: R2_BUCKET_NAME!,
              Key: ANALYTICS_FILE,
              Body: JSON.stringify(data),
              ContentType: "application/json"
          });
          await s3.send(command);
      } catch (e) {
          console.error("Error saving analytics:", e);
      }
  };

  app.get("/api/sys/state", async (req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Expires", "0");
      res.setHeader("Surrogate-Control", "no-store");
      const data = await getAnalytics();
      res.json(data);
  });

  app.post("/api/sys/interaction", async (req, res) => {
      const { galleryId, event } = req.body; // event: 'view' | 'click'
      if (!galleryId || !event) return res.status(400).json({ error: "missing galleryId or event" });
      
      const data = await getAnalytics();
      const dateStr = new Date().toISOString().split('T')[0]; // "YYYY-MM-DD"

      if (!data.galleries) data.galleries = {};
      if (!data.galleries[galleryId]) {
          data.galleries[galleryId] = { views: 0, clicks: 0, daily: {} };
      }
      if (!data.galleries[galleryId].daily[dateStr]) {
          data.galleries[galleryId].daily[dateStr] = { views: 0, clicks: 0 };
      }

      const galData = data.galleries[galleryId];

      if (event === 'view') {
          galData.views++;
          galData.daily[dateStr].views++;
      } else if (event === 'click') {
          galData.clicks++;
          galData.daily[dateStr].clicks++;
      }

      cachedAnalytics = data;
      saveAnalytics(data).catch(console.error);
      
      res.json({ success: true, count: galData[event === 'click' ? 'clicks' : 'views'] });
  });

  // Backwards compatibility for the dashboard
  app.get("/api/views", async (req, res) => {
      const data = await getAnalytics();
      const viewsOnly: Record<string, number> = {};
      Object.keys(data.galleries || {}).forEach(gid => {
          viewsOnly[gid] = data.galleries[gid].views;
      });
      res.json(viewsOnly);
  });

  app.post("/api/track-view", async (req, res) => {
      const { galleryId } = req.body;
      if (!galleryId) return res.status(400).json({ error: "missing galleryId" });
      
      const data = await getAnalytics();
      const dateStr = new Date().toISOString().split('T')[0];

      if (!data.galleries) data.galleries = {};
      if (!data.galleries[galleryId]) data.galleries[galleryId] = { views: 0, clicks: 0, daily: {} };
      if (!data.galleries[galleryId].daily[dateStr]) data.galleries[galleryId].daily[dateStr] = { views: 0, clicks: 0 };

      data.galleries[galleryId].views++;
      data.galleries[galleryId].daily[dateStr].views++;

      cachedAnalytics = data;
      saveAnalytics(data).catch(console.error);
      res.json({ success: true, count: data.galleries[galleryId].views });
  });

  // --- GALLERY PASSWORD MANAGEMENT ---
  const GALLERY_PASSWORDS_FILE = path.join(process.cwd(), "data", "gallery_passwords.json");
  const readGalleryPasswords = (): Record<string, string> => {
    try {
      if (fs.existsSync(GALLERY_PASSWORDS_FILE)) {
        return JSON.parse(fs.readFileSync(GALLERY_PASSWORDS_FILE, "utf8"));
      }
    } catch (e) {
      console.error("Error reading gallery passwords file:", e);
    }
    return {};
  };

  const writeGalleryPasswords = (passwords: Record<string, string>) => {
    try {
      const dir = path.dirname(GALLERY_PASSWORDS_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(GALLERY_PASSWORDS_FILE, JSON.stringify(passwords, null, 2), "utf8");
    } catch (e) {
      console.error("Error writing gallery passwords file:", e);
    }
  };

  // Check if gallery requires password - NEVER returns the plaintext password!
  app.get("/api/gallery/:id/auth-status", async (req, res) => {
    const { id } = req.params;
    const passwords = readGalleryPasswords();
    let hasPassword = Boolean(passwords[id] && passwords[id].trim() !== "");
    
    // Fallback check in Supabase files table if not in local json
    if (!hasPassword && supabaseUrl && supabaseKey) {
      try {
        const checkRes = await fetch(`${supabaseUrl}/rest/v1/files?gallery_id=eq.${id}&file_path=eq.GALLERY_PASSWORD&select=id&limit=1`, {
          headers: {
            "apikey": supabaseKey,
            "Authorization": `Bearer ${supabaseKey}`
          }
        });
        if (checkRes.ok) {
          const files = await checkRes.json();
          if (files && files.length > 0) hasPassword = true;
        }
      } catch (e) {}
    }
    
    res.json({ requiresPassword: hasPassword });
  });

  // Verify password securely on the server
  app.post("/api/gallery/:id/verify-password", async (req, res) => {
    const { id } = req.params;
    const { password } = req.body;
    const passwords = readGalleryPasswords();
    let target = passwords[id] || null;

    if (!target && supabaseUrl && supabaseKey) {
      try {
        const checkRes = await fetch(`${supabaseUrl}/rest/v1/files?gallery_id=eq.${id}&file_path=eq.GALLERY_PASSWORD&select=caption&limit=1`, {
          headers: {
            "apikey": supabaseKey,
            "Authorization": `Bearer ${supabaseKey}`
          }
        });
        if (checkRes.ok) {
          const files = await checkRes.json();
          if (files && files.length > 0 && files[0].caption) {
            target = files[0].caption.trim();
          }
        }
      } catch (e) {}
    }

    if (!target) {
      // Gallery has no password, access is open
      return res.json({ success: true, requiresPassword: false });
    }

    const cleanInput = (password || "").trim();
    if (cleanInput && cleanInput === target) {
      return res.json({ success: true, requiresPassword: true });
    }

    return res.status(401).json({ success: false, error: "Incorrect password" });
  });

  app.post("/api/gallery/:id/password", (req, res) => {
    const { id } = req.params;
    const { password } = req.body;
    const passwords = readGalleryPasswords();
    if (password && typeof password === "string" && password.trim()) {
      passwords[id] = password.trim();
    } else {
      delete passwords[id];
    }
    writeGalleryPasswords(passwords);
    res.json({ success: true, password: passwords[id] || null });
  });

  app.delete("/api/gallery/:id/password", (req, res) => {
    const { id } = req.params;
    const passwords = readGalleryPasswords();
    delete passwords[id];
    writeGalleryPasswords(passwords);
    res.json({ success: true, password: null });
  });

  // --- RATE LIMITING FOR GALLERY ACCESS ---
  // Protect against brute-forcing gallery passwords
  const galleryLimiter = rateLimit({
    windowMs: 5 * 60 * 1000, // 5 minutes
    max: 100, // limit each IP
    message: "Too many password verification attempts from this IP, please try again after 5 minutes.",
    skip: (req) => {
      // Always skip rate limiting in development or for any code/asset requests
      if (process.env.NODE_ENV !== "production") return true;
      return req.path.startsWith('/assets/') || 
             req.path.startsWith('/@') || 
             req.path.startsWith('/node_modules/') || 
             !!req.path.match(/\.(js|jsx|ts|tsx|mjs|css|json|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$/i);
    }
  });

  // Apply rate limiter specifically to password attempts, not global scripts
  app.use("/api/gallery/:id/verify-password", galleryLimiter);

  // 301 Permanent Redirect from legacy Netlify hostname to canonical domain
  app.use((req, res, next) => {
    const host = (req.headers.host || '').toLowerCase();
    if (host.includes('mwabonje.netlify.app')) {
      // Preserve API endpoints and Netlify functions without disrupting client calls
      if (req.path.startsWith('/api') || req.path.startsWith('/.netlify')) {
        return next();
      }
      return res.redirect(301, `https://mwabonje.co.ke${req.originalUrl}`);
    }
    next();
  });

  // --- VITE FRONTEND MIDDLEWARE & OG TAG INJECTION ---
  let vite: any = null;
  if (process.env.NODE_ENV !== "production") {
    vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
  }

  const escapeHtml = (val: string) =>
    val.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const escapeAttr = (val: string) =>
    val
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const escapeXml = (val: string) =>
    String(val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  const stripManagedSeoTags = (
    targetHtml: string,
    stripStaticJsonLd: boolean = false
  ): string => {
    let out = targetHtml;
    out = out.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "");
    out = out.replace(/<link\b[^>]*\brel=["']canonical["'][^>]*>/gi, "");
    out = out.replace(
      /<meta\b[^>]*\bname=["'](?:description|robots|googlebot|twitter:card|twitter:url|twitter:title|twitter:description|twitter:image|twitter:image:alt)["'][^>]*>/gi,
      ""
    );
    out = out.replace(
      /<meta\b[^>]*\bproperty=["'](?:og:site_name|og:title|og:description|og:type|og:url|og:image|og:image:secure_url|og:image:type|og:image:width|og:image:height|og:image:alt|article:published_time|article:author)["'][^>]*>/gi,
      ""
    );
    if (stripStaticJsonLd) {
      out = out.replace(
        /<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*\bdata-seo-static=["']true["'][^>]*>[\s\S]*?<\/script>/gi,
        ""
      );
    }
    return out;
  };

  const injectManagedSeoTags = (
    targetHtml: string,
    opts: {
      title: string;
      description: string;
      url?: string;
      canonicalUrl?: string;
      image?: string;
      imageAlt?: string;
      imageWidth?: string;
      imageHeight?: string;
      imageType?: string;
      type?: string;
      noindex?: boolean;
      allowSocialPreview?: boolean;
      replaceStaticJsonLd?: boolean;
    }
  ) => {
    const cleaned = stripManagedSeoTags(targetHtml, Boolean(opts.replaceStaticJsonLd));
    const lines: string[] = [
      `  <title data-rh="true" data-seo-static="true">${escapeHtml(opts.title)}</title>`,
      `  <meta name="description" content="${escapeAttr(opts.description)}" data-rh="true" data-seo-static="true" />`,
    ];

    if (opts.noindex) {
      lines.push(
        `  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet" data-rh="true" data-seo-static="true" />`,
        `  <meta name="googlebot" content="noindex, nofollow, noarchive, nosnippet" data-rh="true" data-seo-static="true" />`
      );
    }

    if (!opts.noindex || opts.allowSocialPreview) {
      const canonical = opts.canonicalUrl || opts.url || `${CANONICAL_ORIGIN}/`;
      const image = opts.image || DEFAULT_OG_IMAGE;
      const imageAlt = opts.imageAlt || opts.title || DEFAULT_OG_IMAGE_ALT;
      const type = opts.type || "website";

      if (!opts.noindex) {
        lines.push(
          `  <link rel="canonical" href="${escapeAttr(canonical)}" data-rh="true" data-seo-static="true" />`
        );
      }

      lines.push(
        `  <meta property="og:site_name" content="Mwabonje Photography" data-rh="true" data-seo-static="true" />`,
        `  <meta property="og:type" content="${escapeAttr(type)}" data-rh="true" data-seo-static="true" />`,
        `  <meta property="og:url" content="${escapeAttr(canonical)}" data-rh="true" data-seo-static="true" />`,
        `  <meta property="og:title" content="${escapeAttr(opts.title)}" data-rh="true" data-seo-static="true" />`,
        `  <meta property="og:description" content="${escapeAttr(opts.description)}" data-rh="true" data-seo-static="true" />`,
        `  <meta property="og:image" content="${escapeAttr(image)}" data-rh="true" data-seo-static="true" />`
      );
      if (image.startsWith("https://")) {
        lines.push(
          `  <meta property="og:image:secure_url" content="${escapeAttr(image)}" data-rh="true" data-seo-static="true" />`
        );
      }
      if (opts.imageType) {
        lines.push(
          `  <meta property="og:image:type" content="${escapeAttr(opts.imageType)}" data-rh="true" data-seo-static="true" />`
        );
      }
      if (opts.imageWidth) {
        lines.push(
          `  <meta property="og:image:width" content="${escapeAttr(opts.imageWidth)}" data-rh="true" data-seo-static="true" />`
        );
      }
      if (opts.imageHeight) {
        lines.push(
          `  <meta property="og:image:height" content="${escapeAttr(opts.imageHeight)}" data-rh="true" data-seo-static="true" />`
        );
      }
      lines.push(
        `  <meta property="og:image:alt" content="${escapeAttr(imageAlt)}" data-rh="true" data-seo-static="true" />`,
        `  <meta name="twitter:card" content="summary_large_image" data-rh="true" data-seo-static="true" />`,
        `  <meta name="twitter:url" content="${escapeAttr(canonical)}" data-rh="true" data-seo-static="true" />`,
        `  <meta name="twitter:title" content="${escapeAttr(opts.title)}" data-rh="true" data-seo-static="true" />`,
        `  <meta name="twitter:description" content="${escapeAttr(opts.description)}" data-rh="true" data-seo-static="true" />`,
        `  <meta name="twitter:image" content="${escapeAttr(image)}" data-rh="true" data-seo-static="true" />`,
        `  <meta name="twitter:image:alt" content="${escapeAttr(imageAlt)}" data-rh="true" data-seo-static="true" />`
      );

      if (opts.replaceStaticJsonLd && !opts.noindex) {
        const jsonLd = JSON.stringify({
          "@context": "https://schema.org",
          "@type": type === "article" ? "Article" : "CollectionPage",
          name: opts.title,
          headline: opts.title,
          description: opts.description,
          url: canonical,
          image: [image],
        }).replace(/</g, "\\u003c");
        lines.push(
          `  <script type="application/ld+json" data-seo-static="true">${jsonLd}</script>`
        );
      }
    }

    const block = `${lines.join("\n")}\n</head>`;
    return cleaned.replace(/<\/head>/i, () => block);
  };

  const getBaseHtml = async (req: express.Request) => {
    let html = "";
    if (process.env.NODE_ENV !== "production") {
      html = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf-8");
      html = await vite.transformIndexHtml(req.originalUrl, html);
    } else {
      html = fs.readFileSync(path.join(process.cwd(), "dist", "index.html"), "utf-8");
    }
    return html;
  };

  app.get("/sitemap.xml", async (req, res, next) => {
    try {
      const domain =
        process.env.SITE_URL && !process.env.SITE_URL.includes("netlify.app")
          ? process.env.SITE_URL.replace(/\/$/, "")
          : CANONICAL_ORIGIN;

      const UUID_REGEX =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const urlEntries = new Map<string, { loc: string; lastmod: string | null }>([
        [`${domain}/`, { loc: `${domain}/`, lastmod: null }],
        [`${domain}/about`, { loc: `${domain}/about`, lastmod: null }],
        [`${domain}/faq`, { loc: `${domain}/faq`, lastmod: null }],
        [`${domain}/blog`, { loc: `${domain}/blog`, lastmod: null }],
      ]);

      const publicSupabaseKey =
        process.env.VITE_SUPABASE_ANON_KEY ||
        process.env.REACT_APP_SUPABASE_ANON_KEY ||
        "sb_publishable_aQY9i_vVRwG-CEWB2Nz4lQ_GwtLYqib";

      let fetchedLive = false;
      try {
        const pageSize = 1000;
        let offset = 0;
        const now = new Date();
        while (true) {
          const blogsRes = await fetch(
            `${supabaseUrl}/rest/v1/blogs?select=slug,date,created_at,status&or=(status.eq.published,status.eq.scheduled,status.is.null)&order=date.desc`,
            {
              headers: {
                apikey: publicSupabaseKey,
                Authorization: `Bearer ${publicSupabaseKey}`,
                Range: `${offset}-${offset + pageSize - 1}`,
              },
            }
          );
          if (!blogsRes.ok) break;
          const rows = await blogsRes.json();
          if (!Array.isArray(rows)) break;
          fetchedLive = true;

          for (const b of rows) {
            if (!b || typeof b.slug !== "string") continue;
            const cleanSlug = b.slug.trim().replace(/^\/+|\/+$/g, "");
            if (!cleanSlug || cleanSlug.includes("/") || UUID_REGEX.test(cleanSlug)) continue;
            if (!isBlogPostPubliclyIndexable(b, now)) continue;
            const loc = `${domain}/blog/${encodeURIComponent(cleanSlug)}`;
            const rawDate = b.date || b.created_at;
            const parsedDate = rawDate ? new Date(rawDate) : null;
            const lastmod =
              parsedDate && !isNaN(parsedDate.getTime())
                ? parsedDate.toISOString().split("T")[0]
                : null;
            if (!urlEntries.has(loc)) urlEntries.set(loc, { loc, lastmod });
          }

          if (rows.length < pageSize) break;
          offset += pageSize;
        }
      } catch (fetchErr) {
        console.warn("Dynamic blog fetch for /sitemap.xml failed:", fetchErr);
      }

      if (!fetchedLive) {
        const distSitemap = path.join(process.cwd(), "dist", "sitemap.xml");
        const publicSitemap = path.join(process.cwd(), "public", "sitemap.xml");
        const fallbackFile = fs.existsSync(distSitemap)
          ? distSitemap
          : fs.existsSync(publicSitemap)
          ? publicSitemap
          : null;
        if (fallbackFile) {
          res.header("Content-Type", "application/xml; charset=UTF-8");
          res.header("Cache-Control", "public, max-age=300");
          return res.sendFile(fallbackFile);
        }
      }

      let sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`;
      for (const entry of urlEntries.values()) {
        sitemap += `\n  <url>\n    <loc>${escapeXml(entry.loc)}</loc>`;
        if (entry.lastmod) sitemap += `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`;
        sitemap += `\n  </url>`;
      }
      sitemap += `\n</urlset>\n`;

      res.header("Content-Type", "application/xml; charset=UTF-8");
      res.header("Cache-Control", "public, max-age=300");
      res.send(sitemap);
    } catch (err) {
      console.error("Sitemap generation error:", err);
      next(err);
    }
  });

  // SECURITY & SEO PROTECTION: Middleware for gallery and admin routes
  app.use(async (req, res, next) => {
    const reqPath = req.path;
    const isGallery = reqPath.startsWith("/g/") || reqPath.startsWith("/gallery/");
    const isUUID =
      /^\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i.test(
        reqPath
      );
    const isAdmin =
      reqPath.startsWith("/dashboard") ||
      reqPath.startsWith("/admin") ||
      reqPath.startsWith("/login");

    if (isGallery || isUUID || isAdmin) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
      res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");
    }

    if (isGallery || isUUID || isAdmin) {
      if (
        reqPath === "/" ||
        reqPath.startsWith("/about") ||
        reqPath.startsWith("/faq") ||
        reqPath.startsWith("/blog") ||
        reqPath.startsWith("/assets") ||
        reqPath.startsWith("/api")
      ) {
        return next();
      }

      try {
        let html = await getBaseHtml(req);
        const isDisplay = reqPath.includes("/display");
        const isAdminGalleryManager = reqPath.startsWith("/gallery/");
        const publicSupabaseKey =
          process.env.VITE_SUPABASE_ANON_KEY ||
          "sb_publishable_aQY9i_vVRwG-CEWB2Nz4lQ_GwtLYqib";

        if (!isAdmin && !isAdminGalleryManager && !isDisplay) {
          const preview = await fetchGallerySocialPreview({
            supabaseUrl,
            supabaseKey: publicSupabaseKey,
            path: reqPath,
            subQuery: typeof req.query.sub === "string" ? req.query.sub : null,
          });
          if (preview) {
            html = injectManagedSeoTags(html, {
              title: preview.title,
              description: preview.description,
              canonicalUrl: preview.canonicalUrl,
              image: preview.image,
              imageAlt: preview.imageAlt,
              imageWidth: preview.imageWidth,
              imageHeight: preview.imageHeight,
              noindex: true,
              allowSocialPreview: preview.allowSocialPreview,
            });
            return res.send(html);
          }
        }

        const genericTitle = isAdmin || isAdminGalleryManager
          ? reqPath.startsWith("/login")
            ? "Photographer Portal | Mwabonje"
            : "Dashboard | Mwabonje"
          : isDisplay
          ? "Live Display | Mwabonje"
          : "Private Client Gallery | Mwabonje";
        const genericDesc = isAdmin || isAdminGalleryManager
          ? "Mwabonje Photographer Portal"
          : isDisplay
          ? "Live gallery display."
          : "Private client delivery gallery.";

        html = injectManagedSeoTags(html, {
          title: genericTitle,
          description: genericDesc,
          noindex: true,
        });

        return res.send(html);
      } catch (err) {
        console.error("Gallery/Admin protection handler error:", err);
        return next();
      }
    }

    next();
  });

  app.get(["/", "/about", "/faq", "/blog"], async (req, res, next) => {
    try {
      let html = await getBaseHtml(req);
      const cleanPath = req.path === "/" ? "/" : req.path.replace(/\/+$/, "");

      if (cleanPath === "/") {
        html = injectManagedSeoTags(html, {
          ...STATIC_PAGE_SEO.home,
          canonicalUrl: STATIC_PAGE_SEO.home.url,
          imageWidth: "1200",
          imageHeight: "630",
        });
      } else if (cleanPath === "/about") {
        html = injectManagedSeoTags(html, {
          ...STATIC_PAGE_SEO.about,
          canonicalUrl: STATIC_PAGE_SEO.about.url,
          imageWidth: "1200",
          imageHeight: "630",
        });
      } else if (cleanPath === "/faq") {
        html = injectManagedSeoTags(html, {
          ...STATIC_PAGE_SEO.faq,
          canonicalUrl: STATIC_PAGE_SEO.faq.url,
        });
      } else if (cleanPath === "/blog") {
        html = injectManagedSeoTags(html, {
          ...STATIC_PAGE_SEO.blog,
          canonicalUrl: STATIC_PAGE_SEO.blog.url,
          imageWidth: "1200",
          imageHeight: "630",
        });
      }
      res.send(html);
    } catch (err) {
      console.error("Public route SEO handler error in server.ts:", err);
      next();
    }
  });

  app.get("/blog/:slug", async (req, res, next) => {
    try {
      const { slug } = req.params;
      const publicSupabaseUrl =
        process.env.VITE_SUPABASE_URL || "https://bdaqtpyzqutelkdgcoex.supabase.co";
      const publicSupabaseKey =
        process.env.VITE_SUPABASE_ANON_KEY ||
        "sb_publishable_aQY9i_vVRwG-CEWB2Nz4lQ_GwtLYqib";

      let html = await getBaseHtml(req);
      let handled = false;

      if (publicSupabaseUrl && publicSupabaseKey) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4500);
        try {
          const response = await fetch(
            `${publicSupabaseUrl}/rest/v1/blogs?slug=eq.${encodeURIComponent(
              slug
            )}&select=id,slug,title,excerpt,content,date,author,cover_image,category,tags,seo_title,seo_description,status&limit=1`,
            {
              headers: {
                apikey: publicSupabaseKey,
                Authorization: `Bearer ${publicSupabaseKey}`,
              },
              signal: controller.signal,
            }
          );

          if (response.ok) {
            const posts = await response.json();
            if (Array.isArray(posts) && posts.length > 0) {
              const post = posts[0];
              if (isBlogPostPubliclyIndexable(post)) {
                const { html: ssrHtml, seo } = injectBlogSsrIntoHtml(html, post);
                html = injectManagedSeoTags(ssrHtml, {
                  title: seo.title,
                  description: seo.description,
                  canonicalUrl: seo.canonicalUrl,
                  image: seo.image,
                  imageAlt: seo.imageAlt,
                  imageWidth: "1200",
                  imageHeight: "630",
                  type: "article",
                });
                res.setHeader(
                  "Cache-Control",
                  "public, max-age=60, s-maxage=300, stale-while-revalidate=60"
                );
                handled = true;
              }
            }
          }
        } catch (blogFetchErr) {
          console.warn("Express blog SSR fetch failed/timed out:", blogFetchErr);
        } finally {
          clearTimeout(timeoutId);
        }
      }

      if (!handled) {
        res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
        res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");
        html = injectManagedSeoTags(html, {
          title: "Post Not Found | Mwabonje",
          description: "Post not found",
          noindex: true,
        });
      }

      res.send(html);
    } catch (err) {
      console.error("OG injection error:", err);
      next();
    }
  });

  // Dynamic OG / social share tags for /projects and /projects/:slug
  app.get("/projects", async (req, res, next) => {
    try {
      const publicSupabaseUrl =
        process.env.VITE_SUPABASE_URL || "https://bdaqtpyzqutelkdgcoex.supabase.co";
      const publicSupabaseKey =
        process.env.VITE_SUPABASE_ANON_KEY ||
        "sb_publishable_aQY9i_vVRwG-CEWB2Nz4lQ_GwtLYqib";
      let html = await getBaseHtml(req);
      const preview = await fetchProjectSocialPreview({
        supabaseUrl: publicSupabaseUrl,
        supabaseKey: publicSupabaseKey,
      });
      if (preview) {
        html = injectManagedSeoTags(html, {
          title: preview.title,
          description: preview.description,
          canonicalUrl: preview.canonicalUrl,
          image: preview.image,
          imageAlt: preview.imageAlt,
          imageWidth: preview.imageWidth,
          imageHeight: preview.imageHeight,
          imageType: preview.imageType,
          type: preview.type,
          noindex: preview.noindex,
          replaceStaticJsonLd: true,
        });
      }
      res.setHeader(
        "Cache-Control",
        "public, max-age=60, s-maxage=300, stale-while-revalidate=60"
      );
      res.send(html);
    } catch (err) {
      console.error("Projects index OG injection error:", err);
      next();
    }
  });

  app.get("/projects/:slug", async (req, res, next) => {
    try {
      const { slug } = req.params;
      const publicSupabaseUrl =
        process.env.VITE_SUPABASE_URL || "https://bdaqtpyzqutelkdgcoex.supabase.co";
      const publicSupabaseKey =
        process.env.VITE_SUPABASE_ANON_KEY ||
        "sb_publishable_aQY9i_vVRwG-CEWB2Nz4lQ_GwtLYqib";
      let html = await getBaseHtml(req);
      const preview = await fetchProjectSocialPreview({
        supabaseUrl: publicSupabaseUrl,
        supabaseKey: publicSupabaseKey,
        slug,
      });
      if (preview) {
        html = injectManagedSeoTags(html, {
          title: preview.title,
          description: preview.description,
          canonicalUrl: preview.canonicalUrl,
          image: preview.image,
          imageAlt: preview.imageAlt,
          imageWidth: preview.imageWidth,
          imageHeight: preview.imageHeight,
          imageType: preview.imageType,
          type: preview.type,
          noindex: preview.noindex,
          replaceStaticJsonLd: true,
        });
        res.setHeader(
          "Cache-Control",
          "public, max-age=60, s-maxage=300, stale-while-revalidate=60"
        );
      } else {
        res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
        res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");
        html = injectManagedSeoTags(html, {
          title: "Project Not Found | Mwabonje Photography",
          description: "This project is unavailable or has not been published.",
          noindex: true,
          replaceStaticJsonLd: true,
        });
      }
      res.send(html);
    } catch (err) {
      console.error("Project detail OG injection error:", err);
      next();
    }
  });

  // Dynamic OG tags for portfolio vanity URLs (/:galleryId, /:galleryId/:subGallerySlug)
  // and slug-based client galleries served via Express
  app.use(async (req, res, next) => {
    if (req.method !== "GET") return next();
    const reqPath = req.path;
    if (
      reqPath === "/" ||
      reqPath.startsWith("/api") ||
      reqPath.startsWith("/.netlify") ||
      reqPath.startsWith("/assets") ||
      reqPath.startsWith("/@") ||
      reqPath.startsWith("/src/") ||
      reqPath.startsWith("/node_modules/") ||
      reqPath.startsWith("/pages/") ||
      reqPath.startsWith("/components/") ||
      reqPath.startsWith("/utils/") ||
      reqPath.startsWith("/services/") ||
      reqPath.startsWith("/contexts/") ||
      reqPath.startsWith("/data/") ||
      reqPath.startsWith("/blog") ||
      reqPath.startsWith("/projects") ||
      reqPath.startsWith("/about") ||
      reqPath.startsWith("/faq") ||
      reqPath.startsWith("/dashboard") ||
      reqPath.startsWith("/admin") ||
      reqPath.startsWith("/login") ||
      reqPath.startsWith("/gallery/") ||
      reqPath.startsWith("/g/") ||
      reqPath.startsWith("/p/") ||
      reqPath.startsWith("/prints") ||
      /\.[a-z0-9]+$/i.test(reqPath)
    ) {
      return next();
    }

    const accept = String(req.headers.accept || "");
    if (accept && !accept.includes("text/html") && !accept.includes("*/*")) {
      return next();
    }

    try {
      const publicSupabaseKey =
        process.env.VITE_SUPABASE_ANON_KEY ||
        "sb_publishable_aQY9i_vVRwG-CEWB2Nz4lQ_GwtLYqib";
      const preview = await fetchGallerySocialPreview({
        supabaseUrl,
        supabaseKey: publicSupabaseKey,
        path: reqPath,
        subQuery: typeof req.query.sub === "string" ? req.query.sub : null,
      });

      if (!preview) return next();

      let html = await getBaseHtml(req);
      if (preview.noindex) {
        res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
        res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");
      } else {
        res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300, stale-while-revalidate=60");
      }

      html = injectManagedSeoTags(html, {
        title: preview.title,
        description: preview.description,
        canonicalUrl: preview.canonicalUrl,
        image: preview.image,
        imageAlt: preview.imageAlt,
        imageWidth: preview.imageWidth,
        imageHeight: preview.imageHeight,
        noindex: preview.noindex,
        allowSocialPreview: preview.allowSocialPreview,
      });

      return res.send(html);
    } catch (err) {
      console.warn("Gallery OG middleware error in server.ts:", err);
      return next();
    }
  });

  if (process.env.NODE_ENV !== "production") {
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
