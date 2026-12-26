import { useState } from 'react';
import { api } from '../api/api.js';
import { Notice } from '../components/Notice.jsx';
import { NumberField } from '../components/NumberField.jsx';
import { SystemDiagram } from '../components/SystemDiagram.jsx';
import {
  addCall, addService, CUSTOMER, MAX_SERVICES, removeCall, removeService, setCall, setService, toSystem,
} from '../lib/draft.js';

export function BuildPage({ system, draft, onDraft, onSaved, onDeleted, onReload, onRun }) {
  const [problem, setProblem] = useState(null);
  const [saving, setSaving] = useState(false);
  const shown = draft ?? system;
  const problemAt = (field) => problem?.fields?.[field];

  function edit(next) {
    onDraft(next);
    setProblem(null);
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      onSaved(await api.saveSystem(system.id, toSystem(shown)));
    } catch (error) {
      setProblem(error);
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${system.name}"? Its past runs are kept, but you cannot undo this.`)) return;
    try {
      await api.deleteSystem(system.id);
      onDeleted(system.id);
    } catch (error) {
      setProblem(error);
    }
  }

  return (
    <form onSubmit={save} noValidate>
      <div className="page-head">
        <div className="field name-field">
          <label htmlFor="system-name">System name</label>
          <input
            id="system-name"
            value={shown.name}
            maxLength={60}
            onChange={(event) => edit({ ...shown, name: event.target.value })}
            aria-invalid={Boolean(problemAt('name'))}
          />
          {problemAt('name') && <span className="field-problem">{problemAt('name')}</span>}
        </div>
        <div className="actions">
          {draft ? (
            <>
              <button type="button" className="quiet" onClick={() => edit(null)}>Discard changes</button>
              <button type="submit" className="main-action" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </>
          ) : (
            <button type="button" className="main-action" onClick={onRun}>Test an outage</button>
          )}
        </div>
      </div>

      {problem && (
        <Notice
          action={problem.code === 'changed-elsewhere' && (
            <button type="button" className="quiet" onClick={onReload}>Load the latest version</button>
          )}
        >
          {problem.message}
        </Notice>
      )}

      <SystemDiagram system={shown} />

      <Services draft={shown} edit={edit} problemAt={problemAt} />
      <Calls draft={shown} edit={edit} problemAt={problemAt} />

      <button type="button" className="quiet danger" onClick={remove}>Delete this system</button>
    </form>
  );
}

function Services({ draft, edit, problemAt }) {
  const columns = [
    { field: 'workers', label: 'Workers', min: 1 },
    { field: 'workMs', label: 'Work time', unit: 'ms', min: 1 },
    { field: 'queueLimit', label: 'Queue limit', min: 1 },
  ];

  return (
    <section>
      <h2>Services</h2>
      <p className="explain">
        Each worker handles one request at a time. Requests wait in the queue until a worker is free,
        and are turned away when the queue is full.
      </p>
      <div className="table-scroll">
        <table className="form-table">
          <thead>
            <tr>
              <th scope="col">Service</th>
              {columns.map(({ field, label }) => <th key={field} scope="col">{label}</th>)}
              <th scope="col"><span className="visually-hidden">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {draft.services.map((service, index) => {
              const nameProblem = problemAt(`services.${index}.name`);
              return (
                <tr key={service.key}>
                  <td>
                    <input
                      aria-label="Service name"
                      value={service.name}
                      maxLength={60}
                      onChange={(event) => edit(setService(draft, index, { name: event.target.value }))}
                      aria-invalid={Boolean(nameProblem)}
                    />
                    {nameProblem && <span className="field-problem">{nameProblem}</span>}
                  </td>
                  {columns.map(({ field, label, ...rest }) => (
                    <td key={field}>
                      <NumberField
                        label={`${service.name}: ${label}`}
                        hideLabel
                        value={service[field]}
                        onChange={(value) => edit(setService(draft, index, { [field]: value }))}
                        problem={problemAt(`services.${index}.${field}`)}
                        {...rest}
                      />
                    </td>
                  ))}
                  <td>
                    <button
                      type="button"
                      className="quiet"
                      disabled={draft.services.length === 1}
                      onClick={() => edit(removeService(draft, index))}
                    >
                      Remove<span className="visually-hidden"> {service.name}</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        className="quiet"
        disabled={draft.services.length >= MAX_SERVICES}
        onClick={() => edit(addService(draft))}
      >
        Add a service
      </button>
    </section>
  );
}

function Calls({ draft, edit, problemAt }) {
  const options = draft.services.map(({ key, name }) => <option key={key} value={key}>{name}</option>);
  const canAdd = addCall(draft) !== draft;

  return (
    <section>
      <h2>Calls</h2>
      <p className="explain">
        The caller gives up after waiting this long, then tries again up to its number of retries.
        The service still finishes the abandoned work.
      </p>
      <div className="table-scroll">
        <table className="form-table">
          <thead>
            <tr>
              <th scope="col">Caller</th>
              <th scope="col">Calls</th>
              <th scope="col">Gives up after</th>
              <th scope="col">Retries</th>
              <th scope="col"><span className="visually-hidden">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {draft.calls.map((call, index) => (
              // Calls have no name of their own, and their order matters, so the position is their key.
              <tr key={index}>
                <td>
                  {call.from === CUSTOMER ? <span className="fixed-value">Customers</span> : (
                    <select
                      aria-label="Caller"
                      value={call.from}
                      onChange={(event) => edit(setCall(draft, index, { from: event.target.value }))}
                    >
                      {options}
                    </select>
                  )}
                </td>
                <td>
                  <select
                    aria-label="Service called"
                    value={call.to}
                    onChange={(event) => edit(setCall(draft, index, { to: event.target.value }))}
                  >
                    {options}
                  </select>
                </td>
                <td>
                  <NumberField
                    label="Gives up after"
                    hideLabel
                    unit="ms"
                    min={10}
                    value={call.timeoutMs}
                    onChange={(value) => edit(setCall(draft, index, { timeoutMs: value }))}
                    problem={problemAt(`calls.${index}.timeoutMs`)}
                  />
                </td>
                <td>
                  <NumberField
                    label="Retries"
                    hideLabel
                    min={0}
                    max={5}
                    value={call.retries}
                    onChange={(value) => edit(setCall(draft, index, { retries: value }))}
                    problem={problemAt(`calls.${index}.retries`)}
                  />
                </td>
                <td>
                  {call.from !== CUSTOMER && (
                    <button type="button" className="quiet" onClick={() => edit(removeCall(draft, index))}>
                      Remove<span className="visually-hidden"> this call</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {draft.services.length > 1 && (
        <button type="button" className="quiet" disabled={!canAdd} onClick={() => edit(addCall(draft))}>
          Add a call
        </button>
      )}
    </section>
  );
}
