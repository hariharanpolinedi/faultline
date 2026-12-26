# Faultline

**The fault is over, so why is the app still down?**

Faultline is a MERN app that simulates an outage in a system you describe, shows whether the system recovers, and lets you test which single change brings it back.

> Status: in development. You can build a system, run an outage and compare changes. The safety map comes next.

## Set up

Needs Node.js 22 (22.12 or later) or 24. You do not need to install MongoDB: the project downloads its own copy for development, which can take a few minutes the first time.

```bash
npm install
```

## Run the app

```bash
npm run dev
```

This starts MongoDB, the API and the screens together. Open http://localhost:5173. A new database starts with one example system. Press Ctrl+C to stop everything.

To use your own MongoDB, copy `.env.example` to `.env`, set `MONGODB_URI`, and run `npm run build` and then `npm start`. The whole app is then at http://localhost:4000.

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
