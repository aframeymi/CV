// Report statistics: public totals for the graph page, and detailed figures for administrators
import { Router } from 'express';
import { requireAdmin, requireVerifiedUser } from '../middleware/access-control.js';
import {
  countReportsByCityAndStatus,
  findTopReporters,
  getPublicReportStatistics,
} from '../services/report-statistics.js';

const router = Router();

// Totals for the graph page, without any personal data
router.get('/api/stats', async (req, res, next) => {
  try {
    return res.json(await getPublicReportStatistics());
  } catch (error) {
    return next(error);
  }
});

// Every /admin route requires a logged-in, verified administrator
const adminOnly = [requireVerifiedUser, requireAdmin];

router.get('/admin/report-stats', adminOnly, async (req, res, next) => {
  try {
    const rows = await countReportsByCityAndStatus();
    return res.json({ rows });
  } catch (error) {
    return next(error);
  }
});

// The public totals plus the top reporters, who are identified by name and email
router.get('/admin/analytics', adminOnly, async (req, res, next) => {
  try {
    const [publicStatistics, topReporters] = await Promise.all([
      getPublicReportStatistics(),
      findTopReporters(),
    ]);
    return res.json({ ...publicStatistics, topReporters });
  } catch (error) {
    return next(error);
  }
});

export default router;
