const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

// isGuest DIHAPUS dari route API
// isGuest hanya cocok untuk route HTML di server.js
router.post('/login',           controller.login);
router.post('/logout',          authenticate, controller.logout);
router.post('/change-password', authenticate, controller.changePassword);
router.get('/me',               authenticate, controller.me);

module.exports = router;