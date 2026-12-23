import {
  InMemoryOnboardingStore,
  OnboardingService,
} from '@/application/onboarding/OnboardingService';

describe('OnboardingService', () => {
  it('shows nothing until restored, then everything on a new device', async () => {
    const service = new OnboardingService(new InMemoryOnboardingStore());
    expect(service.isNew('welcome')).toBe(false);
    await service.restore();
    expect(service.isNew('welcome')).toBe(true);
    expect(service.isNew('calendar')).toBe(true);
  });

  it('remembers a dismissed introduction across starts', async () => {
    const store = new InMemoryOnboardingStore();
    const first = new OnboardingService(store);
    await first.restore();
    await first.dismiss('calendar');
    expect(first.isNew('calendar')).toBe(false);

    const next = new OnboardingService(store);
    await next.restore();
    expect(next.isNew('calendar')).toBe(false);
    expect(next.isNew('welcome')).toBe(true);
  });

  it('shows everything again when the saved value is unreadable', async () => {
    const service = new OnboardingService(new InMemoryOnboardingStore('{oops'));
    await service.restore();
    expect(service.isNew('welcome')).toBe(true);
  });

  it('hides the tip even when saving fails', async () => {
    const service = new OnboardingService({
      load: async () => null,
      save: async () => {
        throw new Error('disk full');
      },
    });
    await service.restore();
    await service.dismiss('notes');
    expect(service.isNew('notes')).toBe(false);
  });
});
