/** One way out of a dead session: AuthProvider listens, shows one message and signs out to the user's login page. */
export const SESSION_ENDED = "ilm:session-ended";

/** For a 401 from the app's API: never settles, so no store adds its own error on top of the sign-out. */
export function sessionEnded(): Promise<never> {
  window.dispatchEvent(new Event(SESSION_ENDED));
  return new Promise<never>(() => {});
}
