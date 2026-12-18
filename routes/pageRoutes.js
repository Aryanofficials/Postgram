const express = require('express');
const pageController = require('../controllers/pageController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', pageController.getFeed);
router.get('/leaderboard', pageController.getLeaderboard);
router.get('/profile/:username', pageController.getProfile);
router.get('/messages/:username?', requireAuth, pageController.getMessages);

module.exports = router;
