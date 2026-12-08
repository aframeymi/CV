// Changing the status of a report: who may do it, which changes are allowed, and what is recorded
import request from 'supertest';
import app from '../../src/app.js';
import prisma from '../../prismaClient.js';
import { SESSION_COOKIE, admin, citizen, logInAs } from './helpers/auth.js';
import { verifySessionCookie } from './mocks/firebase.js';
import { REPORT_ID } from './helpers/ids.js';
import { postForm } from './helpers/browser.js';

function reportWithStatus(status) {
  return { id: REPORT_ID, authorId: citizen.id, title: 'Light', description: 'Out', status };
}

function changeStatus(status, { loggedIn = true } = {}) {
  return postForm(`/track/${REPORT_ID}/status`, { status }, { sessionCookie: loggedIn ? SESSION_COOKIE : undefined });
}

beforeEach(() => {
  logInAs(admin);
  prisma.report.findUnique.mockResolvedValue(reportWithStatus('OPEN'));
  prisma.report.updateMany.mockResolvedValue({ count: 1 });
});

describe('POST /track/:id/status', () => {
  it('asks a visitor who is not logged in to log in', async () => {
    const response = await changeStatus('IN_PROGRESS', { loggedIn: false });

    expect(response.status).toBe(401);
    expect(prisma.report.updateMany).not.toHaveBeenCalled();
  });

  it('refuses a citizen, even the author of the report', async () => {
    logInAs(citizen);

    const response = await changeStatus('IN_PROGRESS');

    expect(response.status).toBe(403);
    expect(prisma.report.updateMany).not.toHaveBeenCalled();
  });

  it('lets an administrator move a report one step forward and records the change', async () => {
    const response = await changeStatus('IN_PROGRESS');

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/track');
    expect(prisma.report.updateMany).toHaveBeenCalledWith({
      where: { id: REPORT_ID, status: 'OPEN' },
      data: { status: 'IN_PROGRESS' },
    });
    expect(prisma.statusChange.create).toHaveBeenCalledWith({
      data: { reportId: REPORT_ID, from: 'OPEN', to: 'IN_PROGRESS', changedBy: admin.id },
    });
  });

  it('lets an administrator move a report one step back to correct a mistake', async () => {
    prisma.report.findUnique.mockResolvedValue(reportWithStatus('RESOLVED'));

    const response = await changeStatus('IN_PROGRESS');

    expect(response.status).toBe(302);
    expect(prisma.statusChange.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ from: 'RESOLVED', to: 'IN_PROGRESS' }),
    });
  });

  it('refuses a change that skips a step', async () => {
    const response = await changeStatus('RESOLVED');

    expect(response.status).toBe(409);
    expect(response.text).toContain('one step at a time');
    expect(prisma.report.updateMany).not.toHaveBeenCalled();
  });

  it('refuses a status that does not exist', async () => {
    const response = await changeStatus('CLOSED');

    expect(response.status).toBe(422);
    expect(response.text).toBe('Please choose a valid status.');
    expect(prisma.report.updateMany).not.toHaveBeenCalled();
  });

  it('records nothing when someone else changed the status in the meantime', async () => {
    prisma.report.updateMany.mockResolvedValue({ count: 0 });

    const response = await changeStatus('IN_PROGRESS');

    expect(response.status).toBe(409);
    expect(response.text).toContain('Someone else changed the status');
    expect(prisma.statusChange.create).not.toHaveBeenCalled();
  });

  it('shows the not-found page for a report that does not exist', async () => {
    prisma.report.findUnique.mockResolvedValue(null);

    const response = await changeStatus('IN_PROGRESS');

    expect(response.status).toBe(404);
    expect(prisma.report.updateMany).not.toHaveBeenCalled();
  });

  it('writes the change to the security log', async () => {
    const info = jest.spyOn(console, 'info').mockImplementation(() => {});

    await changeStatus('IN_PROGRESS');

    const entries = info.mock.calls.map(([line]) => JSON.parse(line));
    expect(entries).toContainEqual(
      expect.objectContaining({ event: 'report.status_changed', reportId: REPORT_ID, from: 'OPEN', to: 'IN_PROGRESS' })
    );
    info.mockRestore();
  });
});

describe('GET /track', () => {
  beforeEach(() => {
    prisma.report.findMany.mockResolvedValue([reportWithStatus('IN_PROGRESS')]);
    prisma.report.count.mockResolvedValue(1);
  });

  function openTrackPage({ loggedIn = true } = {}) {
    const call = request(app).get('/track');
    return loggedIn ? call.set('Cookie', SESSION_COOKIE) : call;
  }

  it('marks the current status of each report', async () => {
    const response = await openTrackPage({ loggedIn: false });

    expect(response.text).toContain('aria-label="Status: In progress"');
    expect(response.text.match(/aria-current="step"/g)).toHaveLength(1);
    expect(response.text.match(/class="step reached"/g)).toHaveLength(2);
  });

  it('shows an administrator the buttons for the next and the previous step only', async () => {
    const response = await openTrackPage();

    expect(response.text).toContain(`action="/track/${REPORT_ID}/status"`);
    expect(response.text).toContain('value="RESOLVED"');
    expect(response.text).toContain('value="OPEN"');
    expect(response.text).not.toContain('value="IN_PROGRESS"');
  });

  it('shows no status buttons to a citizen', async () => {
    logInAs(citizen);

    const response = await openTrackPage();

    expect(response.text).not.toContain('/status"');
  });

  it('shows no status buttons to a visitor, and does not look up a profile', async () => {
    verifySessionCookie.mockReset();

    const response = await openTrackPage({ loggedIn: false });

    expect(response.text).not.toContain('/status"');
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });
});
