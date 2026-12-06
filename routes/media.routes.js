const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const mediaController = require('../controllers/media.controller');

const router = express.Router();

router.use(authMiddleware);
router.get('/search', mediaController.search);
router.get('/library', mediaController.library);

module.exports = router;
