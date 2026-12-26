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

### 3. Review of saving a system (25 Dec 2026)

- **Problem:** Two people can edit the same system. Neither should lose a change without being told.
- **Prompt:** "Review server/src/services/systems.js. If two people save the same system at the same moment, can one change be lost? Also check what happens if the system is deleted during a save. Don't change any code."
- **What Code0 suggested:** It said the revision check lets only one of two saves succeed. It also said a system deleted during a save is handled, because `getSystem` will not find it.
- **Accepted:** The first point. A test that sends 8 saves at once confirms that exactly 1 succeeds and the other 7 get a 409 error.
- **Rejected:** The second point. `getSystem` ran before the save, so a delete between the two steps was missed. The person was told that the system "was changed", with a revision that no longer existed.
- **How it was checked:** Claude helped write a test that deletes the system just before the save reaches MongoDB. It failed with 409 instead of 404. A second test showed that the revision in the error message could also be out of date.
- **Result:** The save now runs first, and the system is looked up only if nothing was saved. This removed one database read from every successful save. Both tests pass.

### 4. Review of how the screens handle slow answers and double clicks (26 Dec 2026)

- **Problem:** A slow answer from the server should never replace a newer one, and an impatient click should not start the same work twice.
- **Prompt:** "Review client/src/lib/useLoaded.js, client/src/pages/RunPage.jsx and client/src/pages/ComparePage.jsx. Can a slow, old answer replace a newer one on screen? Can clicking a button twice cause a problem? Don't change any code."
- **What Code0 suggested:**
  1. An old list of results can replace a newer one on the Compare screen.
  2. Pressing Enter sends the form again while its button is disabled, which creates duplicate runs.
  3. If someone picks another result while a new one is running, their choice is lost when it finishes.
- **How it was checked:** Claude helped test each claim in a real browser, with the server's answers delayed on purpose.
- **Rejected:** Claims 1 and 2. The old list arrived late and was ignored, because `useLoaded` returns nothing for an old key. Pressing Enter 5 times, or double-clicking, sent 1 request: browsers do not submit a form while its submit button is disabled.
- **Accepted:** Claim 3. The person's choice is now kept.
- **Found while checking:** Code0 missed a worse case. Switching to another system while a run was in progress opened the old system's result under the new system's name. A finished run now changes the page only if its screen is still open.
- **Result:** Both problems were reproduced in the browser, fixed and tested again.

## Other AI tools

- Claude: helped with planning and architecture, and wrote the starter files, the engine, the API and the screens, with their tests. It also ran most of the checks described above.
- ChatGPT: helped review the project idea and the architecture.
