const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const controller = require('../controllers/telegram.controller');

const router = express.Router();
router.use(authMiddleware);
router.get('/question', controller.getQuestion);

module.exports = router;
