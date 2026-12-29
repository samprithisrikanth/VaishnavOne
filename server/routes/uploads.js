import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, mkdir, open, unlink } from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';

const formats = {
  'image/png': { extensions: ['.png'], header: Buffer.from('89504e470d0a1a0a', 'hex') },
  'image/jpeg': { extensions: ['.jpg', '.jpeg', '.jfif'], header: Buffer.from('ffd8ff', 'hex') },
  'image/gif': { extensions: ['.gif'], header: Buffer.from('GIF8') },
  'image/webp': { extensions: ['.webp'], header: Buffer.from('RIFF') },
  'application/pdf': { extensions: ['.pdf'], header: Buffer.from('%PDF-') },
};

async function matchesFile(file, relative) {
  const format = formats[file.mimetype];
  if (!format?.extensions.includes(path.extname(relative).toLowerCase())) return false;
  const handle = await open(file.path, 'r');
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    return bytesRead === 12 && header.subarray(0, format.header.length).equals(format.header)
      && (file.mimetype !== 'image/webp' || header.toString('ascii', 8, 12) === 'WEBP');
  } finally { await handle.close(); }
}

export function uploadHandler(uploadDir) {
  const upload = multer({
    dest: uploadDir,
    limits: { fileSize: Number(process.env.MAX_UPLOAD_MB || 10) * 1024 * 1024, fields: 5, files: 1, fieldSize: 1024 },
  });
  return [upload.single('file'), async (req, res, next) => {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
    try {
      const { id, role } = req.user;
      const bucket = String(req.body.bucket || '');
      let relative = String(req.body.path || '');
      if (bucket === 'complaint-evidence' && !relative.includes('/')) {
        // The AI complaint composer uploads proof before a complaint ID exists.
        relative = `${id}/${randomUUID()}${path.extname(relative)}`;
      }
      const parts = relative.split('/');
      if (parts[0] !== id || parts.some(part => !/^[\w.-]+$/.test(part) || /^\.+$/.test(part) || part.length > 255)) {
        return res.status(400).json({ error: 'Invalid upload path.' });
      }
      const allowed =
        (bucket === 'complaint-evidence' && ['student', 'staff'].includes(role)) ||
        (bucket === 'library-books' && ['librarian', 'campus_admin', 'super_admin'].includes(role) && req.file.mimetype.startsWith('image/')) ||
        (bucket === 'academic-assignment-files' && ['student', 'staff', 'hod', 'campus_admin', 'super_admin'].includes(role)
          && parts[1] === (role === 'student' ? 'answers' : 'questions'));
      if (!allowed) return res.status(403).json({ error: 'Upload not permitted for this folder.' });
      if (!await matchesFile(req.file, relative)) return res.status(400).json({ error: 'Choose a JPEG, PNG, WebP, GIF or PDF with a matching extension.' });
      const destination = path.resolve(uploadDir, bucket, relative);
      await mkdir(path.dirname(destination), { recursive: true });
      await copyFile(req.file.path, destination, constants.COPYFILE_EXCL);
      res.status(201).json({ data: { path: relative, fullPath: `${bucket}/${relative}`, size: req.file.size, mimetype: req.file.mimetype } });
    } catch (error) {
      if (error.code === 'EEXIST') return res.status(409).json({ error: 'A file already exists at that path.' });
      next(error);
    } finally {
      await unlink(req.file.path).catch(() => console.error('Temporary upload cleanup failed.'));
    }
  }];
}
