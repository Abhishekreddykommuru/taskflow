const dashboardService = require('../services/dashboardservice');

// GET /api/dashboard/stats
async function getStats(req, res) {
  res.json(await dashboardService.getDashboardStats(req.user.id));
}

module.exports = { getStats };
