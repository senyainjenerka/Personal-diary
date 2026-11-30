const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const controller = require('../controllers/diaries.controller');

const router = express.Router();
router.use(authMiddleware);
router.get('/', controller.list);
router.post('/', controller.create);
router.patch('/:id', controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
