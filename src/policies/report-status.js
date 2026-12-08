// The steps a report goes through, in order. An administrator moves a report one step at a time:
// forward as the work progresses, or back one step to correct a mistake. Skipping a step is not allowed,
// so the history in StatusChange always shows every step a report went through.
export const STATUS_STEPS = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];

// The names the pages show for each status
export const STATUS_LABELS = {
  OPEN: 'Received',
  IN_PROGRESS: 'In progress',
  RESOLVED: 'Resolved',
};

// The statuses a report with this status may move to next: the step after it, then the step before it
export function allowedNextStatuses(status) {
  const position = STATUS_STEPS.indexOf(status);
  if (position === -1) {
    return [];
  }
  return [STATUS_STEPS[position + 1], STATUS_STEPS[position - 1]].filter(Boolean);
}

export function isAllowedStatusChange(from, to) {
  return allowedNextStatuses(from).includes(to);
}
