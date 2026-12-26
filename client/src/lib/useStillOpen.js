import { useEffect, useRef } from 'react';

/**
 * Tells code that has been waiting for the server whether its page is still open.
 * Without this, a finished run could move someone who has already gone elsewhere.
 */
export function useStillOpen() {
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
  return () => open.current;
}
