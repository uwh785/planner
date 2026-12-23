import type { OnboardingStore } from '../ports/OnboardingStore';

/** The welcome before sign-in, then one tip per main screen. */
export type OnboardingKey =
  | 'welcome'
  | 'panel'
  | 'tasks'
  | 'schedule'
  | 'calendar'
  | 'notes';

export interface OnboardingSnapshot {
  /** False until the saved state has been read, so nothing flashes. */
  ready: boolean;
  seen: ReadonlySet<string>;
}

/** In-memory store: the fake for tests. */
export class InMemoryOnboardingStore implements OnboardingStore {
  constructor(public value: string | null = null) {}

  async load(): Promise<string | null> {
    return this.value;
  }

  async save(value: string): Promise<void> {
    this.value = value;
  }
}

/**
 * Remembers which introductions were dismissed. A store that fails never
 * blocks the app: unreadable means "show them again", which is harmless.
 */
export class OnboardingService {
  private snapshot: OnboardingSnapshot = { ready: false, seen: new Set() };
  private readonly listeners = new Set<() => void>();

  constructor(private readonly store: OnboardingStore) {}

  getSnapshot = (): OnboardingSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Reads what was already shown. Never rejects. */
  async restore(): Promise<void> {
    let seen = new Set<string>();
    try {
      const parsed: unknown = JSON.parse((await this.store.load()) ?? '[]');
      if (Array.isArray(parsed)) {
        seen = new Set(parsed.filter(k => typeof k === 'string'));
      }
    } catch {
      // Unreadable: show the introductions again.
    }
    this.publish({ ready: true, seen });
  }

  isNew(key: OnboardingKey): boolean {
    return this.snapshot.ready && !this.snapshot.seen.has(key);
  }

  /** Hides it now, then saves. Never rejects. */
  async dismiss(key: OnboardingKey): Promise<void> {
    if (this.snapshot.seen.has(key)) {
      return;
    }
    const seen = new Set(this.snapshot.seen).add(key);
    this.publish({ ready: this.snapshot.ready, seen });
    try {
      await this.store.save(JSON.stringify([...seen]));
    } catch {
      // Hidden for this session; it may show again on the next start.
    }
  }

  /** Shows the welcome and every tip again (from Settings). Never rejects. */
  async reset(): Promise<void> {
    this.publish({ ready: this.snapshot.ready, seen: new Set() });
    try {
      await this.store.save('[]');
    } catch {
      // Shown again this session either way.
    }
  }

  private publish(next: OnboardingSnapshot): void {
    this.snapshot = next;
    [...this.listeners].forEach(listener => listener());
  }
}
