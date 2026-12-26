# Faultline

**The fault is over, so why is the app still down?**

A slow service gets fixed, but the app stays broken, because customers keep retrying and the servers keep working on requests nobody is waiting for any more. Faultline is a MERN app that simulates this. You describe a system, run an outage on it, and find out which single change brings it back.

![A run that is still down 270 seconds after the fault ended](docs/screenshots/run.png)

In the example shop, Payments runs 5x slower for 10 seconds and then returns to normal. Customers retry up to 3 times.

| One change | Recovered | Typical recovery time |
| --- | --- | --- |
| Nothing | 0 of 20 runs | Still down after 270 s |
| Double the workers in every service | 0 of 20 runs | Still down after 270 s |
| Customers wait 6 s instead of 3 s | 0 of 20 runs | Still down after 270 s |
| No customer retries | 20 of 20 runs | 18 s |
| Website queue limit of 200 | 20 of 20 runs | 9 s |
| Payments queue limit of 50 | 20 of 20 runs | Straight away |

Run `npm run demo` to get this table yourself.

## Features

- **Build:** describe up to 6 services and the calls between them, with a live diagram. Mistakes are explained next to the field that caused them.
- **Run:** slow one service down and see whether customers are served again afterwards. Drag along the chart to see each queue at any second.
- **Compare:** repeat the same outage with one setting changed. The traffic is identical, so the change explains any difference.
- **Safety map:** see how long an outage the system survives at different traffic levels.
- **Saved runs:** each run keeps its own copy of the system, so later edits never change an old result.

The same system before and after giving Payments a shorter queue:

![Two safety maps: the first recovers only from very short outages, the second from all of them](docs/screenshots/safety-map.png)

## Technologies

| Part | Tools |
| --- | --- |
| Screens | React, Vite, plain SVG for the chart and diagram |
| API | Node.js, Express, Zod for checking input |
| Database | MongoDB, Mongoose |
| Tests | Vitest, Supertest, a real temporary MongoDB |

## Set up and run

You need Node.js 22 (22.12 or later) or 24. You do not need to install MongoDB: the project downloads its own copy for development, which can take a few minutes the first time.

```bash
git clone https://github.com/hariharanpolinedi/faultline.git
cd faultline
npm install
npm run dev
```

Open http://localhost:5173. This one command starts MongoDB, the API and the screens. A new database starts with the example shop. Press Ctrl+C to stop everything.

**To use your own MongoDB:** copy `.env.example` to `.env`, set `MONGODB_URI`, then run `npm run build` and `npm start`. The whole app is then at http://localhost:4000.

## Try it in one minute

1. Click **Test an outage**, then **Run the outage**. The shop is still down 270 seconds after the fault ended.
2. Click **Find what fixes it** and change **Payments, workers** to 20. It is still down.
3. Change **Payments, queue limit** to 50. It recovers straight away.
4. Under the chart, make the safety map for both.

![Results of two changes, side by side](docs/screenshots/compare.png)

## Architecture

```mermaid
flowchart TD
  screens["React screens<br/>Build, Run, Compare"] <-->|JSON| api["Express API<br/>routes, input checks, services"]
  api <-->|Mongoose| db[("MongoDB<br/>systems, runs, safety maps")]
  api <-->|jobs and results| worker["Worker thread"]
  worker --> engine["Simulation engine<br/>pure function, no Express or MongoDB"]
```

| Folder | What it holds |
| --- | --- |
| `engine/` | The simulation. It knows nothing about the web or the database |
| `server/` | The API, the database models and the worker thread |
| `client/` | The screens |
| `docs/` | The engine's rules and the AI tools log |

Decisions worth knowing about:

- **The engine is a pure function.** The same system, scenario and seed always give the same result, so runs can be repeated and tested.
- **Traffic comes from its own random stream.** Changing a retry limit cannot change who arrives, which keeps comparisons fair.
- **Simulations run in a worker thread.** Otherwise a long calculation would block every other request. A person's run goes ahead of waiting safety map work.
- **Saves check a revision number.** If two people edit the same system, the second gets a clear message and nobody's work is overwritten.
- **Safety maps are saved box by box.** If the server restarts, the map continues where it stopped.

[Engine rules](docs/engine-rules.md) explains how each step of the simulation works.

## Tests

```bash
npm test
```

The tests cover the engine, the API with a real MongoDB, the worker thread and the logic behind the screens. They include:

- small runs worked out by hand
- a comparison with the M/M/1 queueing formula
- a check that every customer is counted exactly once
- 8 people saving the same system at the same moment

The screens themselves were checked by hand and with a browser script that is not part of this repository.

## Known limits

- This is a simplified model. It explains a kind of failure, but does not predict how a real system will behave.
- Network delay, autoscaling, caches and parallel calls are not simulated. A service makes its calls one after another.
- A fault can only slow a service down. A large slowdown is close to a service being down.
- "Still down" covers the 270 seconds that were simulated. It does not mean the system would never recover.
- There is no login, so everyone who can open the app shares the same data.

## How AI tools were used

**Code0** reviewed the riskiest parts of the project. Every answer was tested before it was accepted, and some of its claims turned out to be wrong.

| Task | What Code0 said | What testing showed |
| --- | --- | --- |
| 1. Traffic generator | Two inputs cause endless loops | Correct. Both were fixed, and the inputs are now checked |
| 2. Request counting in the engine | No request is lost or counted twice | Correct. The tests also caught 9 bugs added on purpose |
| 3. Two people saving at once | Safe, and so is deleting during a save | Half right. The delete case was a real bug, now fixed |
| 4. Slow answers and double clicks | Three problems | One was real and is fixed. Two were not. Testing also found a worse bug that Code0 missed |

**Claude** helped with planning and wrote most of the code and tests, and **ChatGPT** helped review the idea and the architecture. The [AI tools log](docs/code0-log.md) has the prompts, what was accepted or rejected, and how each answer was checked.

## Similar tools

Simulating system failures is not a new idea. [Breakscale](https://github.com/xevrion/breakscale/wiki) lets you load a system until it breaks, and [these Python simulators](https://github.com/bhatti/simulators) include the same kind of lasting failure. Faultline focuses on what happens after the fault is fixed, on fair one-change comparisons and on the safety map.

## License

MIT
