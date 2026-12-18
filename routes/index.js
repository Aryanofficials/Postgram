const express = require('express');
const authRoutes = require('./authRoutes');
const pageRoutes = require('./pageRoutes');
const postRoutes = require('./postRoutes');
const userRoutes = require('./userRoutes');
const messageRoutes = require('./messageRoutes');

const router = express.Router();

router.use('/', authRoutes);
router.use('/', pageRoutes);
router.use('/api', postRoutes);
router.use('/api', userRoutes);
router.use('/api', messageRoutes);

module.exports = router;
