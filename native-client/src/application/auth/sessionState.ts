import { GUEST_USER_ID, type AuthSession, type AuthUser } from '@/domain/auth';

/**
 * What the UI needs to know about the session:
 * - `restoring`: the stored session is being read (no network involved);
 * - `unreadable`: secure storage failed, so we do not know; offer a retry;
 * - `signedOut`: nobody is signed in;
 * - `expired`: the server refused the refresh token; the identity (and its
 *   local data) is kept, the user only has to sign in again;
 * - `signedIn`: a working token pair is stored.
 */
export type SessionState =
  | { status: 'restoring' }
  | { status: 'unreadable' }
  | { status: 'signedOut' }
  /** Using the app without an account: local data only, no sync. */
  | { status: 'guest' }
  | { status: 'expired'; user: AuthUser }
  | { status: 'signedIn'; user: AuthUser };

export function stateOf(session: AuthSession | null): SessionState {
  if (session === null) {
    return { status: 'signedOut' };
  }
  if (session.userId === GUEST_USER_ID) {
    return { status: 'guest' };
  }
  const user = {
    userId: session.userId,
    email: session.email,
    name: session.name,
  };
  return session.accessToken && session.refreshToken
    ? { status: 'signedIn', user }
    : { status: 'expired', user };
}

/** Whose local database the app has open in this state, if any. */
export function localUserId(state: SessionState): string | null {
  if (state.status === 'signedIn') {
    return state.user.userId;
  }
  return state.status === 'guest' ? GUEST_USER_ID : null;
}
