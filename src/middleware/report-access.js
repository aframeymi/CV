import prisma from '../../prismaClient.js';
import { canModifyReport } from '../policies/report-policy.js';
import { isRecordId } from '../validation/forms.js';
import { logSecurityEvent } from '../services/server-log.js';
import { notFound, showErrorPage } from './error-handler.js';

// Must run after requireVerifiedUser. Loads the report into req.report only if the user may change it.
export async function loadReportForModification(req, res, next) {
  if (!isRecordId(req.params.id)) {
    return notFound(req, res);
  }
  try {
    const report = await prisma.report.findUnique({ where: { id: req.params.id } });
    if (!report) {
      return notFound(req, res);
    }
    if (!canModifyReport(req.currentUser, report)) {
      logSecurityEvent('access.denied', req, { reason: 'not_report_author', reportId: report.id });
      return showErrorPage(res, { status: 403, message: 'You can only change your own reports.' });
    }
    req.report = report;
    return next();
  } catch (error) {
    return next(error);
  }
}
