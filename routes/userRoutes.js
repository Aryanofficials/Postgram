const express = require('express');
const userController = require('../controllers/userController');
const { requireAuth } = require('../middleware/auth');
const { upload } = require('../middleware/upload');

const router = express.Router();

router.post('/users/:id/follow', requireAuth, userController.toggleFollow);
router.post('/profile', requireAuth, upload.single('avatar'), userController.updateProfile);

module.exports = router;
