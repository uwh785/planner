import { GuestDataMoveError } from '@/application/auth/errors';
import { SessionService } from '@/application/auth/SessionService';
import { GUEST_SESSION, GUEST_USER_ID } from '@/domain/auth';
import { FakeAuthGateway, InMemorySessionStore } from '../../helpers/authFakes';

function setup(initial: typeof GUEST_SESSION | null = null) {
  const store = new InMemorySessionStore(initial as never);
  const gateway = new FakeAuthGateway();
  const users = { setUser: jest.fn(async (_id: string | null) => undefined) };
  const guestData = { moveTo: jest.fn(async (_userId: string) => undefined) };
  const service = new SessionService({ gateway, store, users, guestData });
  return { store, gateway, users, guestData, service };
}

it('continues as a guest with its own local database', async () => {
  const { service, users, store } = setup();
  await service.continueAsGuest();
  expect(service.state()).toEqual({ status: 'guest' });
  expect(users.setUser).toHaveBeenLastCalledWith(GUEST_USER_ID);
  expect(store.value).toEqual(GUEST_SESSION);
});

it('comes back as a guest after a restart', async () => {
  const { service, users } = setup(GUEST_SESSION);
  await service.restore();
  expect(service.state()).toEqual({ status: 'guest' });
  expect(users.setUser).toHaveBeenCalledWith(GUEST_USER_ID);
});

it('moves the guest data into the account on login, before opening it', async () => {
  const { service, users, guestData } = setup(GUEST_SESSION);
  await service.restore();
  const order: string[] = [];
  users.setUser.mockImplementation(async id => {
    order.push(`open ${id}`);
  });
  guestData.moveTo.mockImplementation(async id => {
    order.push(`move ${id}`);
  });
  await service.login({ email: 'a@b.co', password: 'pw' });
  expect(order).toEqual(['open null', 'move usr_1', 'open usr_1']);
  expect(service.state().status).toBe('signedIn');
});

it('moves the guest data on register too', async () => {
  const { service, guestData } = setup(GUEST_SESSION);
  await service.restore();
  await service.register({ email: 'a@b.co', password: 'pw' });
  expect(guestData.moveTo).toHaveBeenCalledWith('usr_1');
});

it('stays a guest, data untouched, when the move fails', async () => {
  const { service, users, guestData, store } = setup(GUEST_SESSION);
  await service.restore();
  guestData.moveTo.mockRejectedValue(new Error('disk full'));
  await expect(
    service.login({ email: 'a@b.co', password: 'pw' }),
  ).rejects.toBeInstanceOf(GuestDataMoveError);
  expect(service.state()).toEqual({ status: 'guest' });
  expect(users.setUser).toHaveBeenLastCalledWith(GUEST_USER_ID);
  expect(store.value).toEqual(GUEST_SESSION);
});

it('moves nothing when a signed-out user logs in', async () => {
  const { service, guestData } = setup();
  await service.restore();
  await service.login({ email: 'a@b.co', password: 'pw' });
  expect(guestData.moveTo).not.toHaveBeenCalled();
});

it('leaving guest mode keeps its data for next time', async () => {
  const { service, users, gateway } = setup(GUEST_SESSION);
  await service.restore();
  await service.logout();
  expect(service.state()).toEqual({ status: 'signedOut' });
  expect(users.setUser).toHaveBeenLastCalledWith(null);
  expect(gateway.logout).not.toHaveBeenCalled();
});
