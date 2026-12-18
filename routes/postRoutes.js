const express = require('express');
const postController = require('../controllers/postController');
const { requireAuth } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

const router = express.Router();

router.post('/posts', requireAuth, upload.single('image'), postController.createPost);
router.delete('/posts/:id', requireAuth, postController.deletePost);

// Comments & Replies & Comment Reactions
router.post('/posts/:id/comments', requireAuth, postController.addComment);
router.delete('/comments/:commentId', requireAuth, postController.deleteComment);
router.post('/comments/:commentId/react', requireAuth, postController.reactToComment);

// Gen-Z Reactions & Cook Meter
router.post('/posts/:id/clock', requireAuth, postController.clockPost);
router.post('/posts/:id/bars', requireAuth, postController.toggleBars);
router.post('/posts/:id/slaps', requireAuth, postController.toggleSlaps);
router.post('/posts/:id/cook', requireAuth, postController.voteCook);

// Mog Battles
router.post('/posts/:id/mog', requireAuth, upload.single('challengerImage'), postController.createMogBattle);
router.post('/mog/:id/vote', requireAuth, postController.voteMogBattle);
router.post('/mog/:id/resolve', requireAuth, postController.resolveMogBattle);

module.exports = router;
