import { useEffect, useState } from 'react';

/**
 * Loads something whenever `key` changes. An answer that arrives after the key
 * has changed again is ignored, so a slow old request cannot replace a new one.
 */
export function useLoaded(key, load) {
  const [state, setState] = useState({ key: null, data: null, problem: null });

  useEffect(() => {
    if (!key) return undefined;
    let current = true;
    load().then(
      (data) => current && setState({ key, data, problem: null }),
      (problem) => current && setState({ key, data: null, problem }),
    );
    return () => { current = false; };
    // `load` is a new function on every render. Only the key decides when to load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const ready = state.key === key;
  return {
    data: ready ? state.data : null,
    problem: ready ? state.problem : null,
    loading: Boolean(key) && !ready,
  };
}
