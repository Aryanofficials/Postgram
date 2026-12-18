const express = require('express');
const messageController = require('../controllers/messageController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/messages/unread-count', requireAuth, messageController.getUnreadCount);
router.post('/messages/:userId', requireAuth, messageController.sendMessage);
router.post('/messages/:userId/read', requireAuth, messageController.markConversationRead);

module.exports = router;
