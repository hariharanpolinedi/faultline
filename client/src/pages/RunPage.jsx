import { useState } from 'react';
import { api } from '../api/api.js';
import { Notice } from '../components/Notice.jsx';
import { NumberField } from '../components/NumberField.jsx';
import { SafetyMap } from '../components/SafetyMap.jsx';
import { SystemDiagram } from '../components/SystemDiagram.jsx';
import { TimelineChart } from '../components/TimelineChart.jsx';
import { Verdict } from '../components/Verdict.jsx';
import { describeVerdict, formatShare, lastSeconds, nameOf } from '../lib/describe.js';
import { useLoaded } from '../lib/useLoaded.js';
import { useStillOpen } from '../lib/useStillOpen.js';

// Every run has 20 calm seconds first, then the fault, then time to recover.
const FAULT_START_MS = 20000;
const RUN_MS = 300000;

export function RunPage({ system, hasDraft, runId, go, onReload }) {
  const lastService = system.services.at(-1).key;
  const [form, setForm] = useState({
    requestsPerSecond: 80, service: lastService, slowFactor: 5, faultSeconds: 10, seed: 1,
  });
  const [problem, setProblem] = useState(null);
  const [running, setRunning] = useState(false);
  const [runsMade, setRunsMade] = useState(0);
  const isStillOpen = useStillOpen();

  const earlier = useLoaded(`${system.id} ${runsMade}`, () => api.listRuns(system.id));
  const opened = useLoaded(runId, () => api.getRun(runId));
  // A service may have been removed since it was chosen.
  const service = system.services.some(({ key }) => key === form.service) ? form.service : lastService;
  const set = (field) => (value) => setForm({ ...form, [field]: value });
  const problemAt = (field) => problem?.fields?.[field];

  async function run(event) {
    event.preventDefault();
    setRunning(true);
    setProblem(null);
    try {
      const made = await api.createRun({
        systemId: system.id,
        revision: system.revision,
        seed: Number(form.seed),
        scenario: {
          requestsPerSecond: Number(form.requestsPerSecond),
          durationMs: RUN_MS,
          fault: {
            service,
            startMs: FAULT_START_MS,
            durationMs: Number(form.faultSeconds) * 1000,
            slowFactor: Number(form.slowFactor),
          },
        },
      });
      setRunsMade((count) => count + 1);
      if (isStillOpen()) go({ run: made.id });
    } catch (error) {
      setProblem(error);
    } finally {
      setRunning(false);
    }
  }

  const baselines = (earlier.data ?? []).filter((item) => !item.baselineRunId);

  return (
    <>
      <form className="scenario" onSubmit={run} noValidate>
        <NumberField
          label="Customers per second"
          min={1}
          max={200}
          value={form.requestsPerSecond}
          onChange={set('requestsPerSecond')}
          problem={problemAt('scenario.requestsPerSecond')}
        />
        <div className="field">
          <label htmlFor="faulty">Service that slows down</label>
          <select id="faulty" value={service} onChange={(event) => set('service')(event.target.value)}>
            {system.services.map(({ key, name }) => <option key={key} value={key}>{name}</option>)}
          </select>
        </div>
        <NumberField
          label="Times slower"
          min={1}
          max={100}
          value={form.slowFactor}
          onChange={set('slowFactor')}
          problem={problemAt('scenario.fault.slowFactor')}
        />
        <NumberField
          label="For how long"
          unit="s"
          min={1}
          max={200}
          value={form.faultSeconds}
          onChange={set('faultSeconds')}
          problem={problemAt('scenario.fault.durationMs')}
        />
        <NumberField
          label="Traffic pattern"
          min={0}
          value={form.seed}
          onChange={set('seed')}
          problem={problemAt('seed')}
        />
        <button type="submit" className="main-action" disabled={running}>
          {running ? 'Running…' : 'Run the outage'}
        </button>
      </form>

      {hasDraft && (
        <Notice
          tone="unclear"
          action={<button type="button" className="quiet" onClick={() => go({ page: 'build' })}>Back to Build</button>}
        >
          You have unsaved changes to this system. Runs use the last saved version.
        </Notice>
      )}
      {problem && (
        <Notice
          action={problem.code === 'changed-elsewhere' && (
            <button type="button" className="quiet" onClick={onReload}>Load the latest version</button>
          )}
        >
          {problem.message}
        </Notice>
      )}
      {opened.problem && <Notice>{opened.problem.message}</Notice>}
      {earlier.problem && !opened.problem && <Notice>{earlier.problem.message}</Notice>}

      {baselines.length > 0 && (
        <div className="earlier">
          <label htmlFor="earlier">Earlier runs</label>
          <select id="earlier" value={runId ?? ''} onChange={(event) => go({ run: event.target.value })}>
            <option value="" disabled>Choose a run</option>
            {baselines.map((item) => <option key={item.id} value={item.id}>{describeRun(item)}</option>)}
          </select>
        </div>
      )}

      {opened.loading && <p className="loading" role="status">Loading the run…</p>}
      {opened.data && (
        <Result key={opened.data.id} run={opened.data} onCompare={() => go({ page: 'compare' })} />
      )}
      {!runId && (
        <section className="empty">
          <h1>What happens after the fault is fixed?</h1>
          <p>
            Faultline slows one service down, returns it to normal, and watches whether customers are
            served again. The run lasts 300 simulated seconds and takes about a second.
          </p>
        </section>
      )}
    </>
  );
}

function describeRun(run) {
  const time = new Date(run.createdAt).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
  const { fault, requestsPerSecond } = run.scenario;
  const what = `${nameOf(run.system, fault.service)} ${fault.slowFactor}x slower for ${fault.durationMs / 1000} s at ${requestsPerSecond} per second`;
  return `${time}: ${what}. ${describeVerdict(run.verdict).short}`;
}

function Result({ run, onCompare }) {
  const { system, scenario, verdict, summary, perSecond } = run;
  const { fault } = scenario;
  const [second, setSecond] = useState(Math.min(perSecond.length - 1, 60));
  const end = lastSeconds(perSecond);
  const faultyName = nameOf(system, fault.service);
  const { help } = describeVerdict(verdict);

  return (
    <section>
      <Verdict verdict={verdict}>
        <p>
          In the last 10 seconds, {end.arrived} customers arrived each second and {end.succeeded} were
          served. Over the whole run, {formatShare(summary.successRate)} were served.
          {help && ` ${help}`}
        </p>
        <button type="button" onClick={onCompare}>
          {verdict.status === 'not-recovered' ? 'Find what fixes it' : 'Change one setting'}
        </button>
      </Verdict>

      <h3>Customers each second</h3>
      <TimelineChart
        series={[
          { name: 'Arrived', values: perSecond.map((s) => s.arrived), tone: 'context' },
          { name: 'Served', values: perSecond.map((s) => s.succeeded), tone: 'main' },
        ]}
        fault={fault}
        faultLabel={`${faultyName} ${fault.slowFactor}x slower`}
        second={second}
        onSecond={setSecond}
      />

      <h3>Inside the system at {second} s</h3>
      <p className="explain">Drag along the chart to see where requests pile up.</p>
      <SystemDiagram
        system={system}
        state={perSecond[second]}
        faultyService={isDuring(fault, second) ? fault.service : null}
      />

      <h3>How big an outage can it survive?</h3>
      <p className="explain">
        This repeats the outage at other traffic levels and lengths. Each box counts how many of 5
        runs recovered.
      </p>
      <SafetyMap run={run} />
    </section>
  );
}

const isDuring = (fault, second) =>
  second * 1000 >= fault.startMs && second * 1000 < fault.startMs + fault.durationMs;
