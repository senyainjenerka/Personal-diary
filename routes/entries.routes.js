const express = require('express');
const entriesController = require('../controllers/entries.controller');
const authMiddleware = require('../middleware/auth.middleware');

const router = express.Router();

router.use(authMiddleware);

router.get('/stats', entriesController.getStats);
router.get('/random', entriesController.getRandomEntry);
router.get('/trash', entriesController.getTrash);
router.get('/export', entriesController.getExportEntries);
router.get('/map', entriesController.getMindMap);
router.get('/digest', entriesController.getPeriodDigest);
router.post('/:id/restore', entriesController.restoreEntry);
router.delete('/:id/force', entriesController.forceDeleteEntry);
router.get('/:id/revisions', entriesController.getRevisions);
router.post('/:id/revisions/:revisionId/restore', entriesController.restoreRevision);
router.patch('/:id/bookmark', entriesController.toggleBookmark);
router.get('/', entriesController.getAllEntries);
router.get('/:id', entriesController.getEntryById);
router.post('/', entriesController.createEntry);
router.put('/:id', entriesController.replaceEntry);
router.delete('/:id', entriesController.removeEntry);

module.exports = router;
