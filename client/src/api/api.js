/** An error the API explained, or a server that did not answer. */
export class ApiProblem extends Error {
  constructor(code, message, fields = {}) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

async function send(method, path, body) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw noAnswer();
  }
  if (response.status === 204) return null;

  const answer = await response.json().catch(() => null);
  if (response.ok && answer) return answer;
  if (answer?.error) {
    throw new ApiProblem(answer.error.code, answer.error.message, answer.error.fields);
  }
  throw noAnswer();
}

const noAnswer = () =>
  new ApiProblem('no-answer', 'The server did not answer. Check that it is running, then try again.');

export const api = {
  listSystems: () => send('GET', '/systems'),
  createSystem: (system) => send('POST', '/systems', system),
  saveSystem: (id, system) => send('PUT', `/systems/${id}`, system),
  deleteSystem: (id) => send('DELETE', `/systems/${id}`),

  listRuns: (systemId) => send('GET', `/runs?systemId=${systemId}`),
  listVariants: (runId) => send('GET', `/runs?baselineRunId=${runId}`),
  getRun: (id) => send('GET', `/runs/${id}`),
  createRun: (run) => send('POST', '/runs', run),
  createVariant: (runId, change) => send('POST', `/runs/${runId}/variants`, { change }),

  findMap: async (runId) => (await send('GET', `/maps?runId=${runId}`))[0] ?? null,
  getMap: (id) => send('GET', `/maps/${id}`),
  startMap: (runId) => send('POST', `/runs/${runId}/maps`),
};
