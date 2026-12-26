import { describeMap } from '../lib/describe.js';
import { useSafetyMap } from '../lib/useSafetyMap.js';
import { Notice } from './Notice.jsx';

/** A table of traffic against outage length. A darker box means it recovered more often. */
export function SafetyMap({ run }) {
  const { map, problem, looking, start } = useSafetyMap(run.id);

  if (problem) {
    return (
      <Notice action={<button type="button" className="quiet" onClick={start}>Try again</button>}>
        {problem.message}
      </Notice>
    );
  }
  if (looking) return <p className="loading" role="status">Looking for a safety map…</p>;
  if (!map) return <button type="button" onClick={start}>Make the safety map</button>;
  if (map.status === 'failed') {
    return (
      <Notice action={<button type="button" className="quiet" onClick={start}>Make it again</button>}>
        The safety map could not be finished.
      </Notice>
    );
  }

  const total = map.trafficLevels.length * map.faultLengths.length;
  const cells = new Map(map.cells.map((cell) => [`${cell.traffic} ${cell.faultSeconds}`, cell]));
  const { requestsPerSecond, fault } = run.scenario;

  return (
    <div className="map">
      <p className="map-summary" role="status">
        {map.status === 'running'
          ? `Working it out: ${map.cells.length} of ${total} boxes…`
          : describeMap(map, requestsPerSecond)}
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Customers per second</th>
              {map.faultLengths.map((length) => <th key={length} scope="col">{length} s</th>)}
            </tr>
          </thead>
          <tbody>
            {[...map.trafficLevels].reverse().map((traffic) => (
              <tr key={traffic}>
                <th scope="row">{traffic}</th>
                {map.faultLengths.map((length) => (
                  <Box
                    key={length}
                    cell={cells.get(`${traffic} ${length}`)}
                    runs={map.seeds.length}
                    isThisRun={traffic === requestsPerSecond && length * 1000 === fault.durationMs}
                  />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="map-note">Columns show how long the outage lasts. The outlined box matches this run.</p>
    </div>
  );
}

function Box({ cell, runs, isThisRun }) {
  const outline = isThisRun ? ' is-this-run' : '';
  if (!cell) return <td className={`box box-waiting${outline}`}><span className="visually-hidden">Not ready</span></td>;
  if (cell.overloaded === runs) {
    return <td className={`box box-overloaded${outline}`} title="Failing even before the outage">Too busy</td>;
  }
  const shade = Math.round((cell.recovered / runs) * 5);
  return <td className={`box box-${shade}${outline}`}>{cell.recovered} of {runs}</td>;
}
