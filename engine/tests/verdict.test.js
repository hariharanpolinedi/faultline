import { describe, expect, it } from 'vitest';
import { judgeRecovery } from '../verdict.js';

const fault = { startMs: 10000, durationMs: 5000 };

// `served` says how many of the 10 customers arriving in each second were served.
const seconds = (served) =>
  served.map((count) => ({ arrived: 10, arrivedThenSucceeded: count, arrivedThenFailed: 10 - count }));
const repeat = (count, times) => Array(times).fill(count);

describe('judgeRecovery', () => {
  it('finds a slow recovery and measures it from the end of the fault', () => {
    const run = seconds([...repeat(10, 10), ...repeat(0, 5), ...repeat(0, 7), ...repeat(10, 20)]);
    expect(judgeRecovery(run, fault)).toEqual({ status: 'recovered', recoverySeconds: 7 });
  });

  it('accepts exactly 95% and refuses less', () => {
    const at95 = [...repeat(10, 5), ...repeat(9, 5)];
    const at94 = [...repeat(10, 4), ...repeat(9, 6)];
    const run = (after) => seconds([...repeat(10, 10), ...repeat(0, 5), ...after]);
    expect(judgeRecovery(run(at95), fault).status).toBe('recovered');
    expect(judgeRecovery(run(at94), fault).status).toBe('not-recovered');
  });

  it('says how long it watched when nothing recovered', () => {
    const run = seconds([...repeat(10, 10), ...repeat(0, 35)]);
    expect(judgeRecovery(run, fault)).toEqual({ status: 'not-recovered', secondsWatched: 30 });
  });

  it('refuses to judge a system that was already failing', () => {
    expect(judgeRecovery(seconds(repeat(5, 40)), fault).status).toBe('unhealthy-before-fault');
  });

  it('does not count a window with unfinished requests', () => {
    const run = seconds([...repeat(10, 10), ...repeat(0, 5), ...repeat(10, 10)]);
    run.at(-1).arrivedThenSucceeded = 9; // 99% served, but one customer is still waiting
    expect(judgeRecovery(run, fault).status).toBe('not-recovered');
  });
});
