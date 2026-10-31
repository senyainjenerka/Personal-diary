const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const multer = require('multer');
const authMiddleware = require('../middleware/auth.middleware');

const router = express.Router();
const uploadDirectory = path.join(__dirname, '..', 'uploads');
const allowedTypes = new Map([
  ['image/jpeg', new Set(['.jpg', '.jpeg'])],
  ['image/png', new Set(['.png'])],
  ['image/webp', new Set(['.webp'])],
  ['image/gif', new Set(['.gif'])],
]);

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDirectory,
    filename: (req, file, callback) => {
      callback(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const extensions = allowedTypes.get(file.mimetype);
    if (!extensions || !extensions.has(path.extname(file.originalname).toLowerCase())) {
      const error = new Error('Only JPEG, PNG, WebP, and GIF images are allowed');
      error.status = 400;
      callback(error);
      return;
    }
    callback(null, true);
  },
});

router.post('/', authMiddleware, upload.array('photos', 10), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: 'No files uploaded' });
  }

  return res.status(201).json({
    urls: req.files.map((file) => `/uploads/${file.filename}`),
  });
});

module.exports = router;
