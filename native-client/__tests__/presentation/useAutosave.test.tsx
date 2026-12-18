import { act, renderHook } from '@testing-library/react-native';
import { useAutosave } from '@/presentation/hooks/useAutosave';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const setup = (save: (v: string) => Promise<void>, initial = 'a') =>
  renderHook(({ value }: { value: string }) => useAutosave(value, save), {
    initialProps: { value: initial },
  });

describe('useAutosave', () => {
  it('saves once after the delay, with the latest value', async () => {
    const save = jest.fn(async () => undefined);
    const hook = setup(save);
    expect(hook.result.current.status).toBe('saved');
    hook.rerender({ value: 'ab' });
    act(() => hook.result.current.touch());
    act(() => {
      jest.advanceTimersByTime(500);
    });
    hook.rerender({ value: 'abc' });
    act(() => hook.result.current.touch());
    expect(hook.result.current.status).toBe('saving');
    await act(async () => {
      jest.advanceTimersByTime(799);
    });
    expect(save).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('abc');
    expect(hook.result.current.status).toBe('saved');
  });

  it('flush saves now, and does nothing when nothing changed', async () => {
    const save = jest.fn(async () => undefined);
    const hook = setup(save);
    await act(async () => hook.result.current.flush());
    expect(save).not.toHaveBeenCalled();
    act(() => hook.result.current.touch());
    await act(async () => hook.result.current.flush());
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('keeps the changes after a failed save, and retry saves them', async () => {
    const save = jest
      .fn<Promise<void>, [string]>()
      .mockRejectedValueOnce(new Error('no'))
      .mockResolvedValue(undefined);
    const hook = setup(save);
    hook.rerender({ value: 'x' });
    act(() => hook.result.current.touch());
    await act(async () => {
      jest.advanceTimersByTime(800);
    });
    expect(hook.result.current.status).toBe('error');
    await act(async () => hook.result.current.retry());
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith('x');
    expect(hook.result.current.status).toBe('saved');
  });

  it('saves the last text when the screen goes away', () => {
    const save = jest.fn(async () => undefined);
    const hook = setup(save);
    hook.rerender({ value: 'typed' });
    act(() => hook.result.current.touch());
    hook.unmount();
    expect(save).toHaveBeenCalledWith('typed');
  });

  it('cancel drops pending changes, so leaving saves nothing', () => {
    const save = jest.fn(async () => undefined);
    const hook = setup(save);
    act(() => hook.result.current.touch());
    act(() => hook.result.current.cancel());
    hook.unmount();
    jest.advanceTimersByTime(2000);
    expect(save).not.toHaveBeenCalled();
  });
});
