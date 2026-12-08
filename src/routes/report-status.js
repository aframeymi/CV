// Administrators move a report through its steps: Received, In progress, Resolved
import { Router } from 'express';
import { requireAdmin, requireVerifiedUser } from '../middleware/access-control.js';
import { loadReportForModification } from '../middleware/report-access.js';
import { isAllowedStatusChange } from '../policies/report-status.js';
import { changeReportStatus, StatusChangedMeanwhileError } from '../services/report-status-service.js';
import { logSecurityEvent } from '../services/server-log.js';
import { checkForm, statusChangeForm } from '../validation/forms.js';

const router = Router();

const STATUS_CHANGE_NOT_ALLOWED = 'A report moves one step at a time. Please choose the next or the previous step.';
const STATUS_CHANGED_MEANWHILE = 'Someone else changed the status of this report. Please reload the page and try again.';

// Only an administrator may change the status
const statusChangeAccess = [requireVerifiedUser, requireAdmin, loadReportForModification];

router.post('/track/:id/status', statusChangeAccess, async (req, res, next) => {
  const { values, problem } = checkForm(statusChangeForm, req.body);
  if (problem) {
    return res.status(422).send(problem);
  }
  const from = req.report.status;
  if (!isAllowedStatusChange(from, values.status)) {
    return res.status(409).send(STATUS_CHANGE_NOT_ALLOWED);
  }
  try {
    await changeReportStatus(req.report, values.status, req.currentUser.id);
    logSecurityEvent('report.status_changed', req, { reportId: req.report.id, from, to: values.status });
    return res.redirect('/track');
  } catch (error) {
    if (error instanceof StatusChangedMeanwhileError) {
      return res.status(409).send(STATUS_CHANGED_MEANWHILE);
    }
    return next(error);
  }
});

export default router;
