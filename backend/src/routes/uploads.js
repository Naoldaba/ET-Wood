import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Served statically by the frontend root at /uploads.
// __dirname is backend/src/routes, so three levels up reaches the project root.
const uploadDir = path.resolve(__dirname, '..', '..', '..', 'frontend', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safe = path.basename(file.originalname, ext)
      .replace(/[^a-z0-9_-]+/gi, '_').slice(0, 40) || 'poster';
    cb(null, `${Date.now()}_${safe}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED.has(ext)) return cb(new Error('Unsupported image type.'));
    cb(null, true);
  },
});

const router = Router();

// POST /api/uploads  (admin, multipart field "poster") -> { path }
router.post('/', requireAuth, requireAdmin, (req, res) => {
  upload.single('poster')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
    res.status(201).json({ data: { path: `/uploads/${req.file.filename}` } });
  });
});

export default router;
