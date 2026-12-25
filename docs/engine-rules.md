# Engine rules

> Built so far: one service. Services that call other services come next.

The engine is a pure function: `simulate(system, scenario, seed)`. The same input always gives the same result. It never uses Express, MongoDB or the clock.

## Order of each 10 ms step

1. Start or end the fault.
2. Finish completed work and free its workers.
3. Expire timeouts and schedule retries.
4. Admit new requests and due retries. Reject them if the queue is full.
5. Give waiting work to free workers, oldest first.
6. Record this second's counts.

## Rules

- A worker stays busy while it waits for the service it called, including the pause before each retry.
- Work that has timed out still runs to the end.
- A late reply is ignored. It cannot turn a failed attempt into a success.
- A retry is a new attempt by the same customer request, never a new customer.
- Every call has its own timeout and retry limit, including the customer's call.
- The pause before a retry starts at 100 ms and doubles each time. It then varies from 50% to 150%, so customers do not all retry together.
- An answer that arrives exactly on the deadline counts. An attempt turned away by a full queue fails at once.
- A service that calls two others calls them one after the other and stops at the first failure.
- Traffic is generated first, from its own random stream, so changing a setting never changes the traffic.

## Recovered

After the fault ends, look at each 10-second window, moving forward one second at a time. The system has recovered at the first window in which at least 95% of the requests that arrived eventually succeeded. Windows with no requests, or with unfinished requests, do not count.

## Limits

6 services, no circular calls, 300 simulated seconds, 200 requests per second, 5 retries per call, queues of 1 to 10,000, 500,000 attempts per run.
