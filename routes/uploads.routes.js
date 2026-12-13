const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const multer = require('multer');
const { v2: cloudinary } = require('cloudinary');
const authMiddleware = require('../middleware/auth.middleware');

const router = express.Router();
const uploadDirectory = path.join(__dirname, '..', 'uploads');
const allowedTypes = new Map([
  ['image/jpeg', new Set(['.jpg', '.jpeg'])],
  ['image/png', new Set(['.png'])],
  ['image/webp', new Set(['.webp'])],
  ['image/gif', new Set(['.gif'])],
]);

const hasCloudinary = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
);

if (hasCloudinary) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

const storage = hasCloudinary
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: uploadDirectory,
      filename: (req, file, callback) => {
        callback(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
      },
    });

const upload = multer({
  storage,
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

function uploadBufferToCloudinary(buffer) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'diary-uploads', resource_type: 'image' },
      (error, result) => {
        if (error) return reject(error);
        return resolve(result.secure_url);
      }
    );
    stream.end(buffer);
  });
}

router.post('/', authMiddleware, upload.array('photos', 10), async (req, res, next) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: 'No files uploaded' });
  }

  try {
    const urls = hasCloudinary
      ? await Promise.all(req.files.map((file) => uploadBufferToCloudinary(file.buffer)))
      : req.files.map((file) => `/uploads/${file.filename}`);

    return res.status(201).json({ urls });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
