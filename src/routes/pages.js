// Pages that show information or a form, without changing anything
import { Router } from 'express';
import { requireVerifiedUser } from '../middleware/access-control.js';
import { listCitiesWithNeighborhoods } from '../services/locations.js';
import { toScriptJson } from '../utils/script-json.js';

const router = Router();

router.get('/', (req, res) => {
  res.render('index', { title: 'Community Voice' });
});

router.get('/sign_in', (req, res) => {
  res.render('sign_in', { title: 'Login' });
});

router.get('/sign_up', (req, res) => {
  res.render('sign_up', { title: 'Register' });
});

router.get('/graph', (req, res) => {
  res.render('graph', { title: 'Graph' });
});

router.get('/profile', requireVerifiedUser, (req, res) => {
  res.render('profile', { title: 'Profile' });
});

// The report form, with the cities and their neighborhoods to choose from
router.get('/report', async (req, res, next) => {
  try {
    const cities = await listCitiesWithNeighborhoods();
    return res.render('report', { title: 'Report', cities, citiesJson: toScriptJson(cities) });
  } catch (error) {
    return next(error);
  }
});

export default router;
