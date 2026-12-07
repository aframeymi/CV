// Submitting, listing, editing, and deleting reports
import { Router } from 'express';
import middleware from '../middleware/index.js';
import { checkCsrfToken } from '../middleware/csrf-protection.js';
import { notFound } from '../middleware/error-handler.js';
import { receiveImage } from '../middleware/image-upload.js';
import { limitReportSubmissions } from '../middleware/rate-limits.js';
import { loadReportForModification } from '../middleware/report-access.js';
import { UnsupportedImageError } from '../services/image-storage.js';
import { findReportPage } from '../services/report-listing.js';
import { createReport, deleteReport, UnknownNeighborhoodError, updateReportText } from '../services/report-service.js';
import { logSecurityEvent } from '../services/server-log.js';
import { checkForm, newReportForm, pageQuery, reportChangesForm } from '../validation/forms.js';

const router = Router();

// Fixed texts for the visitor, so the message of an error never ends up in a response
const UNKNOWN_NEIGHBORHOOD = 'Invalid neighborhoodId.';
const UNSUPPORTED_IMAGE = 'Please upload a JPEG, PNG, or WebP image.';

const limitReports = limitReportSubmissions((req, res) =>
  res.status(429).send('You have sent many reports in a short time. Please try again in an hour.')
);

// The image is saved only once the rest of the form is valid.
// The limit comes before the image is read, so a client over the limit cannot fill the memory either.
router.post('/submit-report', middleware.requireVerifiedUser, limitReports, receiveImage, checkCsrfToken, async (req, res, next) => {
  const { values, problem } = checkForm(newReportForm, req.body);
  if (problem) {
    return res.status(422).send(problem);
  }
  try {
    const report = await createReport(values, req.currentUser, req.file);
    logSecurityEvent('report.created', req, { reportId: report.id });
    return res.redirect('/track');
  } catch (error) {
    if (error instanceof UnknownNeighborhoodError) {
      return res.status(422).send(UNKNOWN_NEIGHBORHOOD);
    }
    if (error instanceof UnsupportedImageError) {
      logSecurityEvent('upload.rejected', req, { reason: 'unsupported_type' });
      return res.status(415).send(UNSUPPORTED_IMAGE);
    }
    return next(error);
  }
});

router.get('/track', async (req, res, next) => {
  const { values, problem } = checkForm(pageQuery, req.query);
  if (problem) {
    return notFound(req, res);
  }
  try {
    const { reports, pageCount } = await findReportPage(values.page);
    if (values.page > pageCount) {
      return notFound(req, res);
    }
    return res.render('track', { title: 'Track', reports, page: values.page, pageCount });
  } catch (error) {
    return next(error);
  }
});

// Only the author or an admin may open the edit form, save changes, or delete a report
const modifiableReport = [middleware.requireVerifiedUser, loadReportForModification];

// Records who changed a report, and whether an admin changed a report by someone else
function logReportChange(event, req) {
  const byAdminForAuthor = req.report.authorId !== req.currentUser.id;
  logSecurityEvent(event, req, { reportId: req.report.id, authorId: req.report.authorId, byAdminForAuthor });
}

router.get('/track/:id/edit', modifiableReport, (req, res) => {
  res.render('edit', { title: 'Edit Report', report: req.report });
});

router.post('/track/:id/edit', modifiableReport, async (req, res, next) => {
  const { values, problem } = checkForm(reportChangesForm, req.body);
  if (problem) {
    return res.status(422).send(problem);
  }
  try {
    await updateReportText(req.report.id, values);
    logReportChange('report.updated', req);
    return res.redirect('/track');
  } catch (error) {
    return next(error);
  }
});

router.post('/track/:id/delete', modifiableReport, async (req, res, next) => {
  try {
    await deleteReport(req.report.id);
    logReportChange('report.deleted', req);
    return res.redirect('/track');
  } catch (error) {
    return next(error);
  }
});

export default router;
