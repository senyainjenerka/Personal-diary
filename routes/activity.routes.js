const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const controller = require('../controllers/activity.controller');

const router = express.Router();
router.use(authMiddleware);
router.get('/', controller.list);

module.exports = router;
