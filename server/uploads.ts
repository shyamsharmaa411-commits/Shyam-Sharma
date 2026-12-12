import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';

export const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
const PRODUCTS_UPLOAD_DIR = path.join(UPLOADS_ROOT, 'products');
const SITE_UPLOAD_DIR = path.join(UPLOADS_ROOT, 'site');

for (const dir of [UPLOADS_ROOT, PRODUCTS_UPLOAD_DIR, SITE_UPLOAD_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function createUploader(targetSubdir: 'products' | 'site') {
  const destDir = path.join(UPLOADS_ROOT, targetSubdir);
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, destDir);
    },
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME_TO_EXT[file.mimetype] || '.jpg';
      const unique = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
      cb(null, unique);
    },
  });

  return multer({
    storage,
    limits: {
      fileSize: 5 * 1024 * 1024, // 5MB max per image
      files: 8,
    },
    fileFilter: (_req, file, cb) => {
      if (!ALLOWED_MIME_TO_EXT[file.mimetype]) {
        cb(new Error('Only JPG, PNG, and WEBP high-resolution images are allowed.'));
        return;
      }
      cb(null, true);
    },
  });
}

export const uploadProductImages = createUploader('products');
export const uploadSiteImage = createUploader('site');

export function verifyImageMagicBytes(filePath: string): boolean {
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep)) {
    return false;
  }
  const fd = fs.openSync(resolved, 'r');
  try {
    const buf = Buffer.alloc(12);
    fs.readSync(fd, buf, 0, 12, 0);
    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
    // WEBP: RIFF....WEBP
    if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return true;
    return false;
  } finally {
    fs.closeSync(fd);
  }
}
