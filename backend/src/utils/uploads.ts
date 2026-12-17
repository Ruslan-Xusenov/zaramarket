import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import fs from 'node:fs';
import path from 'node:path';
import { FastifyRequest } from 'fastify';
import { env } from '../config/env';
import { badRequest, notFound } from './errors';
import { generateId } from './security';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_BASE64_CHARS = Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 256;

type ImageExt = 'jpg' | 'png' | 'webp' | 'gif';

const CONTENT_TYPE_BY_EXT: Record<ImageExt, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

type CustomObjectUploader = (
  key: string,
  buffer: Buffer,
  contentType: string
) => Promise<string>;

let cachedS3Client: S3Client | null = null;
let testObjectUploader: CustomObjectUploader | null = null;

export function setObjectStorageForTesting(
  uploader: CustomObjectUploader | null
): void {
  testObjectUploader = uploader;
}

function getS3Client(): S3Client {
  if (!cachedS3Client) {
    cachedS3Client = new S3Client({
      region: env.s3.region,
      endpoint: env.s3.endpoint || undefined,
      forcePathStyle: env.s3.forcePathStyle,
      credentials: {
        accessKeyId: env.s3.accessKeyId,
        secretAccessKey: env.s3.secretAccessKey,
      },
    });
  }
  return cachedS3Client;
}

export function resolveS3PublicUrl(objectKey: string): string {
  if (env.s3.publicBaseUrl) {
    return `${env.s3.publicBaseUrl}/${objectKey}`;
  }
  if (env.s3.endpoint) {
    const cleanEndpoint = env.s3.endpoint.replace(/\/+$/, '');
    if (env.s3.forcePathStyle) {
      return `${cleanEndpoint}/${env.s3.bucket}/${objectKey}`;
    }
    const parsed = new URL(cleanEndpoint);
    return `${parsed.protocol}//${env.s3.bucket}.${parsed.host}/${objectKey}`;
  }
  return `https://${env.s3.bucket}.s3.${env.s3.region}.amazonaws.com/${objectKey}`;
}

export function detectImageExtension(buffer: Buffer): ImageExt | null {
  if (buffer.length < 6) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }

  // PNG: 89 50 4E 47
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }

  // GIF: GIF87a / GIF89a
  const head6 = buffer.subarray(0, 6).toString('ascii');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') {
    return 'gif';
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

export async function saveUploadedImage(buffer: Buffer): Promise<{
  filename: string;
  imageUrl: string;
}> {
  if (buffer.length === 0) {
    throw badRequest('Rasm fayli bo‘sh');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw badRequest('Rasm hajmi 5 MB dan oshmasligi kerak');
  }

  const ext = detectImageExtension(buffer);
  if (!ext) {
    throw badRequest('Faqat JPG, PNG, WEBP yoki GIF rasm yuklash mumkin');
  }

  const filename = `${generateId()}.${ext}`;
  const contentType = CONTENT_TYPE_BY_EXT[ext];
  const objectKey = `${env.s3.keyPrefix}/${filename}`;

  if (testObjectUploader) {
    const imageUrl = await testObjectUploader(objectKey, buffer, contentType);
    return { filename, imageUrl };
  }

  if (env.s3.isEnabled) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.s3.bucket,
        Key: objectKey,
        Body: buffer,
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );
    return {
      filename,
      imageUrl: resolveS3PublicUrl(objectKey),
    };
  }

  fs.mkdirSync(env.uploadsDir, { recursive: true });
  const targetPath = path.join(env.uploadsDir, filename);
  fs.writeFileSync(targetPath, buffer);

  return {
    filename,
    imageUrl: `/uploads/${filename}`,
  };
}

export async function saveBase64Image(raw: string): Promise<{
  filename: string;
  imageUrl: string;
}> {
  const stripped = raw
    .trim()
    .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '')
    .replace(/\s+/g, '');

  if (!stripped || !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
    throw badRequest('Rasm ma’lumotlari yaroqsiz');
  }

  if (stripped.length > MAX_BASE64_CHARS) {
    throw badRequest('Rasm hajmi 5 MB dan oshmasligi kerak');
  }

  const buffer = Buffer.from(stripped, 'base64');
  return saveUploadedImage(buffer);
}

export async function handleImageUpload(request: FastifyRequest): Promise<{
  filename: string;
  imageUrl: string;
}> {
  if (request.isMultipart()) {
    const file = await request.file();
    if (!file) {
      throw badRequest('Rasm fayli yuborilmadi');
    }
    const buffer = await file.toBuffer();
    return saveUploadedImage(buffer);
  }

  const body = request.body as { imageBase64?: unknown } | undefined;
  if (!body || typeof body.imageBase64 !== 'string' || !body.imageBase64.trim()) {
    throw badRequest('Rasm fayli yuborilmadi');
  }

  return saveBase64Image(body.imageBase64);
}

export function readUploadedImage(filename: string): {
  buffer: Buffer;
  contentType: string;
} {
  if (!/^[a-f0-9-]+\.(jpg|png|webp|gif)$/i.test(filename)) {
    throw notFound('Rasm topilmadi');
  }

  const ext = path.extname(filename).slice(1).toLowerCase() as ImageExt;
  const resolvedBase = path.resolve(env.uploadsDir);
  const resolvedTarget = path.resolve(resolvedBase, filename);

  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw notFound('Rasm topilmadi');
  }

  if (!fs.existsSync(resolvedTarget)) {
    throw notFound('Rasm topilmadi');
  }

  return {
    buffer: fs.readFileSync(resolvedTarget),
    contentType: CONTENT_TYPE_BY_EXT[ext],
  };
}
