/**
 * Leading and trailing throttle for UI updates. `post` emits at once if `ms` have passed since the last emit,
 * otherwise keeps only the newest value and emits it when the window ends. `flush` emits now and drops anything
 * pending (use it for the final event). The caller still processes every input; only the UI update is limited.
 */
export interface Throttle<T> {
  post(value: T): void;
  flush(value: T): void;
  cancel(): void;
}

export function createThrottle<T>(ms: number, emit: (value: T) => void, now: () => number = Date.now): Throttle<T> {
  let lastEmit = -Infinity;
  let pending: { value: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fire = (value: T) => {
    lastEmit = now();
    emit(value);
  };
  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = undefined;
    pending = null;
  };
  return {
    post(value) {
      const wait = lastEmit + ms - now();
      if (wait <= 0 && !timer) return fire(value);
      pending = { value };
      timer ??= setTimeout(() => {
        timer = undefined;
        const p = pending;
        pending = null;
        if (p) fire(p.value);
      }, Math.max(0, wait));
    },
    flush(value) {
      cancel();
      fire(value);
    },
    cancel,
  };
}
