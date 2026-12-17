const express = require('express');
const { requireAuth } = require('../middleware/authmiddleware');
const dashboard = require('../controllers/dashboardcontroller');

const router = express.Router();

router.get('/stats', requireAuth, dashboard.getStats);

module.exports = router;
