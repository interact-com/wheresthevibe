import { useCallback, useRef, useState } from 'react';
import { errorMessage } from './errors';

/**
 * The busy flag + error message + try/catch that every button which calls the server needs.
 * `run` ignores a second press while the first is still running.
 */
export function useAsyncAction(fallbackMessage = 'Something went wrong') {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const run = useCallback(
    async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
      if (running.current) return undefined;
      running.current = true;
      setBusy(true);
      setError(null);
      try {
        return await action();
      } catch (e) {
        setError(errorMessage(e, fallbackMessage));
        return undefined;
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [fallbackMessage],
  );

  return { run, busy, error, setError };
}
