# Faultline

**The fault is over, so why is the app still down?**

Faultline is a MERN app that simulates an outage in a system you describe, shows whether the system recovers, and lets you test which single change brings it back.

> Status: in development. The simulation engine works; the API and screens come next.

## Run the tests

Needs Node.js 22 (22.12 or later) or 24.

```bash
npm install
npm test
```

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
