import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveStatus = 'saved' | 'saving' | 'error';

/**
 * Saves `value` a moment after the user stops changing it. `save` receives the
 * value as it is when the save runs, not when `touch` was called. A failed
 * save keeps the changes pending, so `retry`, the next edit or leaving the
 * screen tries again. Leaving saves what is pending; `cancel` drops it.
 */
export function useAutosave<T>(
  value: T,
  save: (value: T) => Promise<void>,
  delayMs = 800,
) {
  const [status, setStatus] = useState<SaveStatus>('saved');
  const latest = useRef({ value, save });
  latest.current = { value, save };
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef<Promise<void> | null>(null);
  const mounted = useRef(true);

  const flush = useCallback(async (): Promise<void> => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (running.current) {
      await running.current;
    }
    if (!dirty.current) {
      return;
    }
    dirty.current = false;
    const { value: current, save: run } = latest.current;
    const attempt = (async () => {
      try {
        await run(current);
        if (mounted.current && !dirty.current) {
          setStatus('saved');
        }
      } catch {
        dirty.current = true;
        if (mounted.current) {
          setStatus('error');
        }
      } finally {
        running.current = null;
      }
    })();
    running.current = attempt;
    await attempt;
  }, []);

  const touch = useCallback(() => {
    dirty.current = true;
    setStatus('saving');
    if (timer.current !== null) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => {
      flush();
    }, delayMs);
  }, [delayMs, flush]);

  const cancel = useCallback(() => {
    dirty.current = false;
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      flush();
    };
  }, [flush]);

  return { status, touch, flush, retry: flush, cancel };
}
