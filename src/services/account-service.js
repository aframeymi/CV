// Creating an account: the Firebase identity, its display name, the verification email, and the profile
import { sendVerificationEmail, setDisplayName, signUpWithPassword } from './firebase-identity.js';
import { findOrCreateProfile } from './user-profile-service.js';

// Returns the new account's Firebase ID. The user must verify their email before they can sign in.
export async function createAccount({ name, surname, email, password }) {
  const account = await signUpWithPassword(email, password);
  const displayName = `${name} ${surname}`;
  await nameAccount(account.uid, displayName);
  await sendVerificationEmail(account.idToken);
  await findOrCreateProfile({ uid: account.uid, email: account.email, name: displayName });
  return account.uid;
}

// The name is only for display, so a failure here must not stop the registration
async function nameAccount(uid, displayName) {
  try {
    await setDisplayName(uid, displayName);
  } catch (error) {
    console.error('Could not set the display name of a new account:', error.message);
  }
}
