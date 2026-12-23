/**
 * Which introductions this device has already shown (the welcome and each
 * screen's tip). Device-level like the language: the welcome comes before
 * sign-in, and a guest who signs in should not see the tips again.
 */
export interface OnboardingStore {
  /** The saved value as stored (parsed by the caller), or null. */
  load(): Promise<string | null>;
  save(value: string): Promise<void>;
}
