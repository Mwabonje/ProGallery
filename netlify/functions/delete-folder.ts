import { Handler } from "@netlify/functions";
import { S3Client, ListObjectsV2Command, DeleteObjectsCommand } from "@aws-sdk/client-s3";

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME;

export const handler: Handler = async (event) => {
  if (event.httpMethod !== "POST") return { statusCode: 405, body: "Method Not Allowed" };

  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
     return { statusCode: 500, body: JSON.stringify({ error: "Missing Cloudflare keys" }) };
  }

  try {
    const accountId = R2_ACCOUNT_ID.replace(/^https?:\/\//, '').replace(/\.r2\.cloudflarestorage\.com.*$/, '').replace(/\/$/, '');
    const s3 = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      forcePathStyle: true,
      credentials: {
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
      },
    });

    const body = JSON.parse(event.body || "{}");
    const { folderPath } = body;
    const cleanPrefix = typeof folderPath === "string" ? folderPath.replace(/^\/+/, "") : "";
    const prefixWithSlash = cleanPrefix.endsWith("/") ? cleanPrefix : cleanPrefix + "/";
    const forbiddenRoots = new Set(["/", "uploads/", "galleries/", "projects/", "blog/"]);
    if (!cleanPrefix || cleanPrefix.includes("..") || forbiddenRoots.has(prefixWithSlash)) {
      return { statusCode: 400, body: JSON.stringify({ error: "Invalid or protected folderPath" }) };
    }

    // List all objects in the folder
    let deletedCount = 0;
    let isTruncated = true;
    let continuationToken: string | undefined = undefined;

    while (isTruncated) {
      const listParams = { Bucket: R2_BUCKET_NAME!, Prefix: prefixWithSlash, ContinuationToken: continuationToken };
      const listRes = await s3.send(new ListObjectsV2Command(listParams));

      if (listRes.Contents && listRes.Contents.length > 0) {
        const objectsToDelete = listRes.Contents.map(obj => ({ Key: obj.Key })).filter(o => Boolean(o.Key));
        if (objectsToDelete.length > 0) {
          await s3.send(new DeleteObjectsCommand({
            Bucket: R2_BUCKET_NAME!,
            Delete: { Objects: objectsToDelete, Quiet: true }
          }));
          deletedCount += objectsToDelete.length;
        }
      }

      isTruncated = listRes.IsTruncated ?? false;
      continuationToken = listRes.NextContinuationToken;
    }

    return { statusCode: 200, body: JSON.stringify({ success: true, deletedCount }) };
  } catch (error) {
    console.error("Delete folder error:", error);
    return { statusCode: 500, body: JSON.stringify({ error: "Failed to delete folder" }) };
  }
};
