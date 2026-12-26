import { afterEach, describe, expect, it } from 'vitest';
import { createJobQueue } from '../src/worker/jobQueue.js';

const workerFile = new URL('./fixtures/testWorker.js', import.meta.url);
let queue;
afterEach(() => queue.close());

describe('job queue', () => {
  it('gives every job its own answer, in order', async () => {
    queue = createJobQueue({ workerFile });
    const finished = [];
    await Promise.all(['a', 'b', 'c'].map(async (job) => finished.push(await queue.run(job))));
    expect(finished).toEqual(['done a', 'done b', 'done c']);
  });

  it('lets normal jobs go before background jobs', async () => {
    queue = createJobQueue({ workerFile });
    const finished = [];
    const run = async (job, options) => { await queue.run(job, options); finished.push(job); };
    await Promise.all([
      run('running'),
      run('map 1', { background: true }),
      run('map 2', { background: true }),
      run('person'),
    ]);
    expect(finished).toEqual(['running', 'person', 'map 1', 'map 2']);
  });

  it.each(['crash', 'exit'])('fails only the job that made the worker %s', async (bad) => {
    queue = createJobQueue({ workerFile });
    const results = await Promise.allSettled([queue.run('a'), queue.run(bad), queue.run('b')]);
    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
    expect(results[2].value).toBe('done b');
  });

  it('refuses new jobs when too many are waiting, then accepts them again', async () => {
    queue = createJobQueue({ workerFile, maxWaiting: 1 });
    const accepted = [queue.run('a'), queue.run('b')]; // one running, one waiting
    expect(() => queue.run('c')).toThrow('Too many simulations');
    await Promise.all(accepted);
    await expect(queue.run('d')).resolves.toBe('done d');
  });
});
