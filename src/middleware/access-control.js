import { isAdmin } from '../policies/roles.js';
import { logSecurityEvent } from '../services/server-log.js';
import { showErrorPage } from './error-handler.js';
import { readSession } from '../services/session-service.js';
import { findOrCreateProfile, ProfileConflictError } from '../services/user-profile-service.js';

function rememberToken(req, res, token) {
  req.user = token;
  res.locals.user = token;
}

// Lets through a logged-in user with a verified email, and loads their profile into req.currentUser
export async function requireVerifiedUser(req, res, next) {
  const token = await readSession(req);
  if (!token) {
    logSecurityEvent('access.denied', req, { reason: 'not_logged_in' });
    return res.status(401).render('sign_in', { title: 'Login', error: 'Please log in to continue.' });
  }
  rememberToken(req, res, token);
  if (!token.email_verified) {
    logSecurityEvent('access.denied', req, { reason: 'email_not_verified' });
    return showErrorPage(res, { status: 403, message: 'Please verify your email address, then log in again.' });
  }
  try {
    req.currentUser = await findOrCreateProfile(token);
    return next();
  } catch (error) {
    if (error instanceof ProfileConflictError) {
      logSecurityEvent('access.denied', req, { reason: 'profile_conflict' });
      return showErrorPage(res, { status: 403, message: error.message });
    }
    return next(error);
  }
}

// Must run after requireVerifiedUser
export function requireAdmin(req, res, next) {
  if (!isAdmin(req.currentUser)) {
    logSecurityEvent('access.denied', req, { reason: 'not_admin' });
    return showErrorPage(res, { status: 403, message: 'Administrator access only.' });
  }
  return next();
}

// Runs on every request so pages can show whether someone is logged in. Never blocks a request.
export async function attachUserIfPresent(req, res, next) {
  const token = await readSession(req);
  if (token) {
    rememberToken(req, res, token);
  } else {
    res.locals.user = null;
  }
  return next();
}

export default {
  requireVerifiedUser,
  requireAdmin,
  attachUserIfPresent,
}
