// Builds the Express application: settings, middleware in the order requests pass through it,
// the route modules, and the error handlers. The routes themselves live in src/routes/.
import express from 'express';
import path from 'path';
import cookieParser from 'cookie-parser';
import { trustedProxyHops } from './config/proxy.js';
import { attachUserIfPresent } from './middleware/access-control.js';
import { provideCsrfToken, requireCsrfToken } from './middleware/csrf-protection.js';
import { handleError, notFound } from './middleware/error-handler.js';
import { preventCaching, securityHeaders } from './middleware/security-headers.js';
import accountRoutes from './routes/accounts.js';
import pageRoutes from './routes/pages.js';
import reportRoutes from './routes/reports.js';
import reportStatusRoutes from './routes/report-status.js';
import statisticsRoutes from './routes/statistics.js';

const app = express();

// Render terminates HTTPS at its proxies, so trust their X-Forwarded headers for req.secure and req.ip
app.set('trust proxy', trustedProxyHops());
app.set('view engine', 'ejs');
app.set('views', path.join(process.cwd(), 'views'));

// First, so that every response carries the headers, including static files and errors
app.use(securityHeaders);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Static files never need the session, so serve them before it is checked.
// The security headers include nosniff, so browsers never treat an upload as a different type.
app.use(express.static('public'));
// Chart.js is served from the installed npm package, so pages load no code from other sites
const CHART_JS = path.join(process.cwd(), 'node_modules', 'chart.js', 'dist', 'chart.umd.js');
app.get('/vendor/chart.umd.js', (req, res) => res.sendFile(CHART_JS));
app.use(preventCaching);
app.use(cookieParser());
// Before the session is checked, so a forged request is refused without any further work
app.use(provideCsrfToken);
app.use(requireCsrfToken);
app.use(attachUserIfPresent);

app.use(accountRoutes);
app.use(pageRoutes);
app.use(reportRoutes);
app.use(reportStatusRoutes);
app.use(statisticsRoutes);

// Last, so they only see requests that no route above answered
app.use(notFound);
app.use(handleError);

export default app;
