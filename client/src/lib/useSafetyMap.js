import { useEffect, useState } from 'react';
import { api } from '../api/api.js';

const POLL_MS = 500;

/** Finds a run's safety map, starts one on request, and follows it until it is finished. */
export function useSafetyMap(runId) {
  const [map, setMap] = useState(null);
  const [problem, setProblem] = useState(null);
  const [looking, setLooking] = useState(true);

  // Look for a map made earlier.
  useEffect(() => {
    let current = true;
    api.findMap(runId)
      .then((found) => current && setMap(found), (error) => current && setProblem(error))
      .finally(() => current && setLooking(false));
    return () => { current = false; };
  }, [runId]);

  // Ask again after each answer, for as long as the map is being worked out.
  useEffect(() => {
    if (map?.status !== 'running') return undefined;
    let current = true;
    const timer = setTimeout(() => {
      api.getMap(map.id).then(
        (latest) => current && setMap(latest),
        (error) => current && setProblem(error),
      );
    }, POLL_MS);
    return () => { current = false; clearTimeout(timer); };
  }, [map]);

  async function start() {
    setProblem(null);
    try {
      setMap(await api.startMap(runId));
    } catch (error) {
      setProblem(error);
    }
  }

  return { map, problem, looking, start };
}
