// The rules for moving a report from one status to another
import { allowedNextStatuses, isAllowedStatusChange } from '../../src/policies/report-status.js';

describe('allowedNextStatuses', () => {
  it.each([
    ['OPEN', ['IN_PROGRESS']],
    ['IN_PROGRESS', ['RESOLVED', 'OPEN']],
    ['RESOLVED', ['IN_PROGRESS']],
  ])('lets a report that is %s move to %j', (status, expected) => {
    expect(allowedNextStatuses(status)).toEqual(expected);
  });

  it('allows nothing for a status it does not know', () => {
    expect(allowedNextStatuses('CLOSED')).toEqual([]);
  });
});

describe('isAllowedStatusChange', () => {
  it.each([
    ['OPEN', 'IN_PROGRESS'],
    ['IN_PROGRESS', 'RESOLVED'],
    ['IN_PROGRESS', 'OPEN'],
    ['RESOLVED', 'IN_PROGRESS'],
  ])('allows %s to %s, one step forward or back', (from, to) => {
    expect(isAllowedStatusChange(from, to)).toBe(true);
  });

  it.each([
    ['OPEN', 'RESOLVED'],
    ['RESOLVED', 'OPEN'],
  ])('refuses %s to %s, which skips a step', (from, to) => {
    expect(isAllowedStatusChange(from, to)).toBe(false);
  });

  it.each(['OPEN', 'IN_PROGRESS', 'RESOLVED'])('refuses %s to the same status', (status) => {
    expect(isAllowedStatusChange(status, status)).toBe(false);
  });
});
