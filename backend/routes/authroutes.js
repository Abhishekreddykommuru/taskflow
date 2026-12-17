const express = require('express');
const config = require('../config/env');
const rateLimit = require('../middleware/ratelimiter');
const { requireAuth } = require('../middleware/authmiddleware');
const auth = require('../controllers/authcontroller');

const router = express.Router();

// At most N login/register attempts per IP every 15 minutes.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.authRateLimit,
  message: 'Too many attempts. Please wait a few minutes and try again.',
});

router.post('/register', authLimiter, auth.register);
router.post('/login', authLimiter, auth.login);
router.get('/me', requireAuth, auth.me);
router.post('/logout', auth.logout);

module.exports = router;
