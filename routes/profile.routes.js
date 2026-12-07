const express = require('express');
const authController = require('../controllers/auth.controller');
const authMiddleware = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/', authMiddleware, authController.getProfile);
router.patch('/email', authMiddleware, authController.updateProfileEmail);
router.post('/telegram/link', authMiddleware, authController.createTelegramLink);

module.exports = router;