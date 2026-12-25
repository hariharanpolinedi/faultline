// Prints what brings the example system back after the same outage.
// Run it with: npm run demo
import { checkoutSystem, slowPayments } from './examples.js';
import { simulate } from './simulate.js';

const RUNS = 20;

const changes = {
  'Nothing': () => {},
  'Double the workers in every service': (system) => {
    system.services.forEach((service) => { service.workers *= 2; });
  },
  'Customer timeout 6 s instead of 3 s': (system) => { system.calls[0].timeoutMs = 6000; },
  'No customer retries': (system) => { system.calls[0].retries = 0; },
  'Website queue limit 200': (system) => { system.services[0].queueLimit = 200; },
  'Payments queue limit 50': (system) => { system.services[2].queueLimit = 50; },
};

const rows = Object.entries(changes).map(([name, change]) => {
  const system = structuredClone(checkoutSystem);
  change(system);

  const recoveryTimes = [];
  for (let seed = 1; seed <= RUNS; seed += 1) {
    const { verdict } = simulate(system, slowPayments, seed);
    if (verdict.status === 'recovered') recoveryTimes.push(verdict.recoverySeconds);
  }
  recoveryTimes.sort((a, b) => a - b);

  return {
    'One change': name,
    'Recovered': `${recoveryTimes.length} of ${RUNS}`,
    'Typical recovery (s)': recoveryTimes[Math.floor(recoveryTimes.length / 2)] ?? 'none',
  };
});

console.log('Payments runs 5x slower for 10 seconds, then returns to normal.');
console.table(rows);
