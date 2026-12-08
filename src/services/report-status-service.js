// Changes the status of a report and records the change in its history
import prisma from '../../prismaClient.js';

// Someone else changed the status after this page was loaded
export class StatusChangedMeanwhileError extends Error {}

// The report is only updated if it still has the status the administrator saw. Without this check,
// two administrators clicking at the same time could both succeed, and the history would show a change
// from a status the report no longer had.
export async function changeReportStatus(report, newStatus, changedBy) {
  await prisma.$transaction(async (transaction) => {
    const { count } = await transaction.report.updateMany({
      where: { id: report.id, status: report.status },
      data: { status: newStatus },
    });
    if (count === 0) {
      throw new StatusChangedMeanwhileError();
    }
    await transaction.statusChange.create({
      data: { reportId: report.id, from: report.status, to: newStatus, changedBy },
    });
  });
}
