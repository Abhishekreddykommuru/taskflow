const express = require('express');
const { requireAuth } = require('../middleware/authmiddleware');
const users = require('../controllers/usercontroller');

const router = express.Router();

router.use(requireAuth);

router.put('/me', users.updateProfile);
router.put('/me/password', users.changePassword);
router.delete('/me', users.deleteAccount);

module.exports = router;
