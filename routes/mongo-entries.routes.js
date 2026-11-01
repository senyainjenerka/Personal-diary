const express = require('express');
const authMiddleware = require('../middleware/auth.middleware');
const { isMongoConnected } = require('../config/mongo');
const controller = require('../controllers/mongo-entries.controller');

const router = express.Router();

router.use(authMiddleware);
router.use((req, res, next) => {
  if (!isMongoConnected()) {
    return res.status(503).json({ error: 'MongoDB is not connected. Configure MONGO_URI and restart the server.' });
  }
  return next();
});

router.get('/', controller.getEntries);
router.post('/', controller.createEntry);
router.get('/:id', controller.getEntry);
router.put('/:id', controller.updateEntry);
router.patch('/:id', controller.updateEntry);
router.delete('/:id', controller.deleteEntry);
router.post('/:id/comments', controller.addComment);
router.patch('/:id/comments/:commentId', controller.updateComment);

module.exports = router;
