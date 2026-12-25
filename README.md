# Faultline

**The fault is over, so why is the app still down?**

Faultline is a MERN app that simulates an outage in a system you describe, shows whether the system recovers, and lets you test which single change brings it back.

> Status: in development. The simulation engine and the API for systems, runs and comparisons work; the screens come next.

## Set up

Needs Node.js 22 (22.12 or later) or 24. You do not need to install MongoDB: the project downloads its own copy for development, which can take a few minutes the first time.

```bash
npm install
```

## Run the API

Use two terminals.

```bash
npm run db           # terminal 1: starts MongoDB
npm run dev:server   # terminal 2: starts the API
```

Then open http://localhost:4000/api/systems. A new database starts with one example system.

To use your own MongoDB instead, copy `.env.example` to `.env`, set `MONGODB_URI` and skip `npm run db`.

## Run the tests

```bash
npm test
```

The tests use a real, temporary MongoDB. They never touch your own data.

## See the main result

```bash
npm run demo
```

This runs the same outage against an example shop, changing one setting at a time.

## Documents

- [Engine rules](docs/engine-rules.md): how the simulation decides what happens
- [Code0 log](docs/code0-log.md): how AI tools were used during development

## License

MIT
