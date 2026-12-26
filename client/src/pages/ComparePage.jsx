import { useState } from 'react';
import { api } from '../api/api.js';
import { Notice } from '../components/Notice.jsx';
import { NumberField } from '../components/NumberField.jsx';
import { SafetyMap } from '../components/SafetyMap.jsx';
import { TimelineChart } from '../components/TimelineChart.jsx';
import { ShortVerdict, Verdict } from '../components/Verdict.jsx';
import {
  describeChange, formatNumber, formatShare, listSettings, measure, nameOf,
} from '../lib/describe.js';
import { useLoaded } from '../lib/useLoaded.js';

export function ComparePage({ system, runId, go }) {
  // Without a chosen run, compare with the newest one.
  const newest = useLoaded(runId ? null : system.id, async () => {
    const runs = await api.listRuns(system.id);
    return runs.find((run) => !run.baselineRunId) ?? 'none';
  });
  const baselineId = runId ?? newest.data?.id;
  const baseline = useLoaded(baselineId, () => api.getRun(baselineId));
  const problem = newest.problem ?? baseline.problem;

  if (problem) return <Notice>{problem.message}</Notice>;
  if (newest.data === 'none') {
    return (
      <section className="empty">
        <h1>Nothing to compare yet</h1>
        <p>Run an outage first. Then change one setting at a time to see what brings the system back.</p>
        <button type="button" className="main-action" onClick={() => go({ page: 'run' })}>Go to Run</button>
      </section>
    );
  }
  if (!baseline.data) return <p className="loading" role="status">Loading the run…</p>;
  return <Comparison key={baselineId} baseline={baseline.data} />;
}

function Comparison({ baseline }) {
  const settings = listSettings(baseline.system);
  const [settingId, setSettingId] = useState(settings[0].id);
  const setting = settings.find((item) => item.id === settingId);
  const [value, setValue] = useState('');
  const [problem, setProblem] = useState(null);
  const [running, setRunning] = useState(false);
  const [made, setMade] = useState(0);
  const [chosenId, setChosenId] = useState(null);

  const variants = useLoaded(`${baseline.id} ${made}`, () => api.listVariants(baseline.id));
  // While the list reloads, keep showing the last one instead of flashing empty.
  const [shownVariants, setShownVariants] = useState([]);
  if (variants.data && variants.data !== shownVariants) setShownVariants(variants.data);

  const variantId = chosenId ?? shownVariants[0]?.id;
  const variant = useLoaded(variantId, () => api.getRun(variantId));

  async function rerun(event) {
    event.preventDefault();
    if (value === '') {
      setProblem({ message: 'Enter a new value first.' });
      return;
    }
    const chosenBefore = chosenId;
    setRunning(true);
    setProblem(null);
    try {
      const run = await api.createVariant(baseline.id, { ...setting.target, value: Number(value) });
      setMade((count) => count + 1);
      // Show the new result, unless another one was chosen while this was running.
      setChosenId((chosenNow) => (chosenNow === chosenBefore ? run.id : chosenNow));
      setValue('');
    } catch (error) {
      setProblem(error);
    } finally {
      setRunning(false);
    }
  }

  const { fault, requestsPerSecond } = baseline.scenario;
  const faultyName = nameOf(baseline.system, fault.service);

  return (
    <>
      <section>
        <h1>Same outage, one change</h1>
        <p className="explain">
          {faultyName} runs {fault.slowFactor}x slower for {fault.durationMs / 1000} seconds,
          with {requestsPerSecond} customers per second. The traffic is identical in every rerun, so any
          difference comes from your change.
        </p>
        <form className="scenario" onSubmit={rerun} noValidate>
          <div className="field">
            <label htmlFor="setting">Setting to change</label>
            <select
              id="setting"
              value={settingId}
              onChange={(event) => { setSettingId(event.target.value); setValue(''); setProblem(null); }}
            >
              {[...Map.groupBy(settings, (item) => item.group)].map(([group, items]) => (
                <optgroup key={group} label={group}>
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {group}, {item.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <NumberField
            label={`New value, now ${formatNumber(setting.value)}`}
            min={0}
            value={value}
            onChange={setValue}
          />
          <button type="submit" className="main-action" disabled={running}>
            {running ? 'Running…' : 'Run with this change'}
          </button>
        </form>
        {problem && <Notice>{problem.message}</Notice>}
        {variants.problem && <Notice>{variants.problem.message}</Notice>}
      </section>

      <Results
        baseline={baseline}
        variants={shownVariants}
        chosenId={variantId}
        onChoose={setChosenId}
      />

      {variant.problem && <Notice>{variant.problem.message}</Notice>}
      {variant.data && <SideBySide key={variant.data.id} baseline={baseline} variant={variant.data} />}
    </>
  );
}

function Results({ baseline, variants, chosenId, onChoose }) {
  const row = (run, title) => {
    const { served, attemptsPerCustomer, rejected } = measure(run);
    return (
      <>
        <th scope="row">{title}</th>
        <td><ShortVerdict verdict={run.verdict} /></td>
        <td className="number">{formatShare(served)}</td>
        <td className="number">{attemptsPerCustomer.toFixed(1)}</td>
        <td className="number">{formatNumber(rejected)}</td>
      </>
    );
  };

  return (
    <section>
      <h2>Results so far</h2>
      <div className="table-scroll">
        <table className="results">
          <thead>
            <tr>
              <th scope="col">Change</th>
              <th scope="col">Recovered</th>
              <th scope="col" className="number">Customers served</th>
              <th scope="col" className="number">Tries per customer</th>
              <th scope="col" className="number">Requests turned away</th>
            </tr>
          </thead>
          <tbody>
            <tr>{row(baseline, 'Nothing changed')}</tr>
            {variants.map((variant) => (
              <tr key={variant.id} className={variant.id === chosenId ? 'is-chosen' : undefined}>
                {row(variant, (
                  <button
                    type="button"
                    className="link"
                    aria-pressed={variant.id === chosenId}
                    onClick={() => onChoose(variant.id)}
                  >
                    {describeChange(baseline.system, variant.change)}
                  </button>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {variants.length === 0 && (
        <p className="explain">
          Try something you would expect to help, such as more workers. Then try a shorter queue.
        </p>
      )}
    </section>
  );
}

function SideBySide({ baseline, variant }) {
  const { fault } = baseline.scenario;
  const [second, setSecond] = useState(Math.min(baseline.perSecond.length - 1, 60));

  return (
    <section>
      <h2>{describeChange(baseline.system, variant.change)}</h2>
      <div className="verdict-pair">
        <div><p>Before</p><Verdict verdict={baseline.verdict} /></div>
        <div><p>After</p><Verdict verdict={variant.verdict} /></div>
      </div>
      <h3>Customers served each second</h3>
      <TimelineChart
        series={[
          { name: 'Before', values: baseline.perSecond.map((s) => s.succeeded), tone: 'context' },
          { name: 'After', values: variant.perSecond.map((s) => s.succeeded), tone: 'main' },
        ]}
        fault={fault}
        faultLabel={`${nameOf(baseline.system, fault.service)} ${fault.slowFactor}x slower`}
        second={second}
        onSecond={setSecond}
      />

      <h3>How big an outage can each one survive?</h3>
      <p className="explain">Each box counts how many of 5 runs recovered.</p>
      <div className="map-pair">
        <div><p>Before</p><SafetyMap run={baseline} /></div>
        <div><p>After</p><SafetyMap run={variant} /></div>
      </div>
    </section>
  );
}
