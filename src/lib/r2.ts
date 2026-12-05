/**
 * Identity image storage.
 * Priority:
 *   1. Neon Object Storage (AWS_* env vars from `neon deploy`, bucket "uploads")
 *   2. Cloudflare R2 (R2_* env vars)
 *   3. Local filesystem fallback (.data/identities) for offline dev
 */

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mkdir, writeFile, readFile, unlink } from "fs/promises";
import path from "path";
import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { getNeonStorageEnv } from "./neon-env";

const NEON_BUCKET = process.env.NEON_STORAGE_BUCKET ?? "uploads";
const R2_BUCKET = process.env.R2_BUCKET ?? "reengn-identities";
const LOCAL_DIR = path.resolve(process.cwd(), ".data", "identities");

function rawSignSecret(): string {
  return (
    process.env.GUEST_TOKEN_SECRET ??
    process.env.NEXTAUTH_SECRET ??
    "dev-local-identity-secret"
  );
}

export function signLocalRawKey(
  key: string,
  ttlSeconds = 900
): { exp: number; sig: string } {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = createHmac("sha256", rawSignSecret())
    .update(`${key}:${exp}`)
    .digest("base64url");
  return { exp, sig };
}

export function verifyLocalRawKey(
  key: string,
  expStr: string | null,
  sig: string | null
): boolean {
  if (!key.startsWith("local:") || !expStr || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;

  const expected = createHmac("sha256", rawSignSecret())
    .update(`${key}:${exp}`)
    .digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function resolveSafeLocalPath(sourceKey: string): string | null {
  if (!sourceKey.startsWith("local:")) return null;
  const rel = sourceKey.slice("local:".length);
  if (!rel || rel.includes("\0")) return null;
  const resolved = path.resolve(LOCAL_DIR, rel);
  if (!resolved.startsWith(LOCAL_DIR + path.sep)) return null;
  return resolved;
}

function neonStorageConfigured(): boolean {
  return getNeonStorageEnv() !== null;
}

function r2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY
  );
}

function getNeonS3Client(): S3Client {
  // Neon Object Storage requires path-style addressing and reads AWS_* env vars
  return new S3Client({ forcePathStyle: true });
}

function getR2Client(): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
}

export async function uploadIdentityImage(params: {
  userId: string;
  body: Buffer;
  contentType: string;
  ext: string;
}): Promise<{ key: string }> {
  const key = `identities/${params.userId}/${randomUUID()}.${params.ext}`;

  if (neonStorageConfigured()) {
    const client = getNeonS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: NEON_BUCKET,
        Key: key,
        Body: params.body,
        ContentType: params.contentType,
      })
    );
    return { key: `neon:${key}` };
  }

  if (r2Configured()) {
    const client = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
        Body: params.body,
        ContentType: params.contentType,
      })
    );
    return { key };
  }

  const full = resolveSafeLocalPath(`local:${key}`);
  if (!full) throw new Error("Invalid local storage path");
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, params.body);
  return { key: `local:${key}` };
}

export async function getImageUrlForVidu(
  sourceKey: string,
  expiresIn = 900
): Promise<string> {
  if (sourceKey.startsWith("neon:")) {
    if (!neonStorageConfigured()) {
      throw new Error("Neon Object Storage is not configured");
    }
    const key = sourceKey.slice("neon:".length);
    const client = getNeonS3Client();
    return getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: NEON_BUCKET, Key: key }),
      { expiresIn }
    );
  }

  if (sourceKey.startsWith("local:")) {
    const base =
      process.env.NEXTAUTH_URL ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "https://reengn.online";
    const { exp, sig } = signLocalRawKey(sourceKey, expiresIn);
    return `${base.replace(/\/$/, "")}/api/identities/raw?key=${encodeURIComponent(
      sourceKey
    )}&exp=${exp}&sig=${encodeURIComponent(sig)}`;
  }

  if (!r2Configured()) {
    throw new Error("R2 is not configured and key is not local");
  }

  if (process.env.R2_PUBLIC_URL) {
    const publicBase = process.env.R2_PUBLIC_URL.replace(/\/$/, "");
    return `${publicBase}/${sourceKey}`;
  }

  const client = getR2Client();
  const command = new GetObjectCommand({ Bucket: R2_BUCKET, Key: sourceKey });
  return getSignedUrl(client, command, { expiresIn });
}

export async function readLocalIdentity(
  sourceKey: string
): Promise<Buffer | null> {
  const full = resolveSafeLocalPath(sourceKey);
  if (!full) return null;
  try {
    return await readFile(full);
  } catch {
    return null;
  }
}

export async function deleteIdentityObject(sourceKey: string): Promise<void> {
  if (sourceKey.startsWith("neon:")) {
    if (!neonStorageConfigured()) return;
    const key = sourceKey.slice("neon:".length);
    const client = getNeonS3Client();
    await client
      .send(new DeleteObjectCommand({ Bucket: NEON_BUCKET, Key: key }))
      .catch(() => {});
    return;
  }

  if (sourceKey.startsWith("local:")) {
    const full = resolveSafeLocalPath(sourceKey);
    if (full) {
      await unlink(full).catch(() => {});
    }
    return;
  }

  if (!r2Configured()) return;
  const client = getR2Client();
  await client
    .send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: sourceKey }))
    .catch(() => {});
}
