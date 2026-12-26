import { useCallback, useEffect, useState } from 'react';
import { api } from './api/api.js';
import { Notice } from './components/Notice.jsx';
import { useAddress } from './lib/useAddress.js';
import { BuildPage } from './pages/BuildPage.jsx';
import { ComparePage } from './pages/ComparePage.jsx';
import { RunPage } from './pages/RunPage.jsx';

const PAGES = { build: 'Build', run: 'Run', compare: 'Compare' };

const NEW_SYSTEM = {
  name: 'New system',
  services: [{ key: 'service-1', name: 'Service 1', workers: 10, workMs: 50, queueLimit: 1000 }],
  calls: [{ from: 'customer', to: 'service-1', timeoutMs: 2000, retries: 0 }],
};

export function App() {
  const [address, go] = useAddress();
  const [systems, setSystems] = useState(null);
  const [problem, setProblem] = useState(null);
  // The unsaved edit of the open system, or null when there is none.
  const [draft, setDraft] = useState(null);

  const load = useCallback(async () => {
    setProblem(null);
    try {
      setSystems(await api.listSystems());
    } catch (error) {
      setProblem(error);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const page = PAGES[address.page] ? address.page : 'build';
  const system = systems?.find((item) => item.id === address.system) ?? systems?.[0];

  const mayLeaveDraft = () => !draft || window.confirm('Discard your unsaved changes?');

  function openSystem(id) {
    if (!mayLeaveDraft()) return;
    setDraft(null);
    go({ system: id, run: null });
  }

  async function createSystem() {
    if (!mayLeaveDraft()) return;
    try {
      const created = await api.createSystem(NEW_SYSTEM);
      setSystems([created, ...systems]);
      setDraft(null);
      go({ page: 'build', system: created.id, run: null });
    } catch (error) {
      setProblem(error);
    }
  }

  function keepSaved(saved) {
    setSystems(systems.map((item) => (item.id === saved.id ? saved : item)));
    setDraft(null);
  }

  function forgetDeleted(id) {
    setSystems(systems.filter((item) => item.id !== id));
    setDraft(null);
    go({ system: null, run: null });
  }

  async function reload() {
    setDraft(null);
    await load();
  }

  return (
    <>
      <header className="top">
        <div className="top-inner">
          <p className="brand">Faultline</p>
          <nav aria-label="Pages">
            {Object.entries(PAGES).map(([key, name]) => (
              <button
                key={key}
                type="button"
                aria-current={page === key ? 'page' : undefined}
                onClick={() => go({ page: key })}
              >
                {name}
              </button>
            ))}
          </nav>
          {systems && (
            <div className="system-picker">
              <label htmlFor="system">System</label>
              <select
                id="system"
                value={system?.id ?? ''}
                disabled={systems.length === 0}
                onChange={(event) => openSystem(event.target.value)}
              >
                {systems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <button type="button" className="quiet" onClick={createSystem}>New system</button>
            </div>
          )}
        </div>
      </header>

      <main>
        {problem && (
          <Notice action={<button type="button" className="quiet" onClick={reload}>Try again</button>}>
            {problem.message}
          </Notice>
        )}
        {!systems && !problem && <p className="loading" role="status">Loading your systems…</p>}
        {systems?.length === 0 && (
          <section className="empty">
            <h1>No systems yet</h1>
            <p>A system is a set of services that call each other. Make one to test an outage on it.</p>
            <button type="button" className="main-action" onClick={createSystem}>New system</button>
          </section>
        )}
        {system && page === 'build' && (
          <BuildPage
            key={`${system.id} ${system.revision}`}
            system={system}
            draft={draft}
            onDraft={setDraft}
            onSaved={keepSaved}
            onDeleted={forgetDeleted}
            onReload={reload}
            onRun={() => go({ page: 'run', system: system.id, run: null })}
          />
        )}
        {system && page === 'run' && (
          <RunPage
            key={system.id}
            system={system}
            hasDraft={Boolean(draft)}
            runId={address.run}
            go={go}
            onReload={reload}
          />
        )}
        {system && page === 'compare' && (
          <ComparePage key={system.id} system={system} runId={address.run} go={go} />
        )}
      </main>
    </>
  );
}
