import { useCallback, useEffect, useState } from 'react';

const read = () => Object.fromEntries(new URLSearchParams(window.location.search));

/**
 * Keeps the page, system and run in the address bar, for example
 * ?page=run&system=1&run=2, so refresh, Back and shared links all work.
 */
export function useAddress() {
  const [address, setAddress] = useState(read);

  useEffect(() => {
    const update = () => setAddress(read());
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);

  const go = useCallback((changes) => {
    const next = { ...read(), ...changes };
    const filled = Object.entries(next).filter(([, value]) => value);
    window.history.pushState(null, '', `?${new URLSearchParams(filled)}`);
    setAddress(Object.fromEntries(filled));
  }, []);

  return [address, go];
}
