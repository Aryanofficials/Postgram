const express = require('express');
const pageController = require('../controllers/pageController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', pageController.getFeed);
router.get('/leaderboard', pageController.getLeaderboard);
router.get('/about', pageController.getAbout);
router.get('/contact', pageController.getContact);
router.post('/contact', pageController.postContact);
router.get('/posts/:id', pageController.getPost);
router.get('/profile/:username', pageController.getProfile);
router.get('/messages/:username?', requireAuth, pageController.getMessages);
router.get('/sitemap.xml', pageController.getSitemap);

module.exports = router;
