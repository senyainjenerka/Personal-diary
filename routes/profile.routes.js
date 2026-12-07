const express = require('express');
const authController = require('../controllers/auth.controller');
const authMiddleware = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/', authMiddleware, authController.getProfile);
router.patch('/email', authMiddleware, authController.updateProfileEmail);
router.post('/email/verify', authMiddleware, authController.verifyProfileEmail);
router.post('/email/resend-code', authMiddleware, authController.resendProfileEmailCode);
router.post('/telegram/link', authMiddleware, authController.createTelegramLink);

module.exports = router;