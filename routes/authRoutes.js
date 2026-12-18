const express = require('express');
const authController = require('../controllers/authController');

const router = express.Router();

router.get('/login', authController.getLogin);
router.get('/register', authController.getRegister);
router.post('/auth/register', authController.postRegister);
router.post('/auth/login', authController.postLogin);
router.post('/auth/demo', authController.postDemoLogin);
router.post('/auth/logout', authController.postLogout);

module.exports = router;
