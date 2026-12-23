import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import type { OnboardingStore } from '@/application/ports/OnboardingStore';

const KEY = 'planner.onboarding';

/** The part of Async Storage this adapter uses. */
interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

/** Saves which introductions were shown, in Async Storage (not a secret). */
export class AsyncStorageOnboardingStore implements OnboardingStore {
  constructor(
    private readonly storage: KeyValueStorage = createAsyncStorage('planner'),
  ) {}

  load(): Promise<string | null> {
    return this.storage.getItem(KEY);
  }

  save(value: string): Promise<void> {
    return this.storage.setItem(KEY, value);
  }
}
