# AI tools log

Only record what really happened. Add each entry when it happens.

## Code0 activities

<!-- Copy this block for each activity.

### 1. Short title (date, time)

- **Problem:**
- **Prompt:**
- **What Code0 suggested:**
- **Accepted or rejected, and why:**
- **How I checked it:**
- **Result:**
- **Commit:**

-->

### 1. Review of the traffic generator (25 Dec 2026)

- **Problem:** `random.js` and `arrivals.js` decide the traffic for every run, so a mistake there would affect every result.
- **Prompt:** "Review engine/random.js and engine/arrivals.js. Are there any bugs, bias or missing edge cases? Don't change any code."
- **What Code0 suggested:** It found two endless loops, when the request rate or the duration is infinite. It also listed missing checks for the seed, the average and very large inputs, and found no bias in the random numbers.
- **Accepted:** The endless loops and the missing checks. Invalid input now throws an error that names the problem.
- **Rejected:**
  - Returning an empty list for invalid input. That would hide the mistake and look like a run with no traffic.
  - Forcing a minimum gap between requests. It would change the traffic pattern, and it is not needed once the inputs are checked.
- **How it was checked:** Claude helped run each claim in a small script. Both loops were still going after 2,000,000 steps. One detail was wrong: Code0 said a missing seed turns the starting value into 0. It really acts like seed 0, and each label still gets its own numbers. Tests for the bad inputs were written first and failed, then passed after the fix.
- **Result:** 13 new tests, 24 in total, all passing.

### 2. Review of the one-service engine (25 Dec 2026)

- **Problem:** If the engine counts a request twice or loses one, every result is wrong but still looks believable.
- **Prompt:** "Review engine/simulate.js and engine/verdict.js against docs/engine-rules.md. Is any request counted twice or lost? Does the step order match the rules? Don't change any code."
- **What Code0 suggested:** Nothing to change. It answered in one sentence: no requests are counted twice or lost, and the step order matches the rules.
- **Accepted or rejected:** Accepted, but only after checking, because the answer gave no evidence.
- **How it was checked:** Claude broke the engine on purpose in 9 ways, one at a time, such as counting late answers as successes, forgetting rejected requests and never freeing a worker. The tests failed every time, as they should.
- **Result:** No bug found. The checks showed that the tests can catch this kind of mistake.

## Other AI tools

- Claude: helped with planning and architecture, and wrote the starter files, the simulation engine and the API, with their tests.
- ChatGPT: helped review the project idea and the architecture.
