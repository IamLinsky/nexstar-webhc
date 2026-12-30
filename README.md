# nexstar-webhc

A browser-based replacement for the missing hand controller of a **Celestron NexStar 102GT**,
driving the mount's motor controllers directly over the AUX bus via **Web Serial** and a USB-UART
adapter (FT232RL). The target is a static site (GitHub Pages) usable from desktop and, where
Web Serial exists, tablet or phone browsers.

## Status

Phase 1: hardware bring-up and protocol verification.

- [docs/wiring.md](docs/wiring.md): RJ12 pinout, meter procedure, FT232RL interface circuits
- [docs/aux-protocol.md](docs/aux-protocol.md): AUX bus protocol notes, sources, open questions
- [tools/aux-test/](tools/aux-test/): Web Serial test bench (bench self-test, probe, position, hold-to-move, GoTo, raw)
- [src/nexstar/](src/nexstar/): reusable protocol (`protocol.js`) and Web Serial transport (`transport.js`)
- [tests/protocol.test.html](tests/protocol.test.html): protocol unit tests (run in a browser)
- [tests/transport.test.html](tests/transport.test.html): STOP and timing tests for the transport, against a fake serial port (run in a browser)

Phase 2: frontend planning.

- [docs/frontend-plan.md](docs/frontend-plan.md): audience, platforms, reused libraries and data, flows, feature priorities, architecture, open questions

Phase 3: the real app (Vite + TypeScript + Svelte 5) in [src/](src/), first version for a night
test. See [docs/first-night-app-test.md](docs/first-night-app-test.md).

## Run the app

```powershell
npm install
npm run dev
```

Open <http://localhost:5173> in Chrome or Edge. Ctrl+C stops it. `npm test` runs the unit tests.

## The published site

<https://iamlinsky.github.io/nexstar-webhc/> (Chrome or Edge). `.github/workflows/pages.yml` builds and
deploys it on every push to `main` (or from the Actions tab). To try the production build first:

```powershell
npm run build
```

```powershell
npm run preview
```

and open <http://localhost:4173/nexstar-webhc/>. The cloud forecast key is not built into the site:
paste it in Setup on each device (a local build does pick it up from `.env.local`).

## Run the test bench without Node

Web Serial needs a secure context (`https://` or `http://localhost`), and ES modules don't load
from `file://`. Serve the repo root:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Then, in Chrome or Edge, open:

- <http://localhost:8000/tools/aux-test/>: the test bench
- <http://localhost:8000/tests/protocol.test.html> and <http://localhost:8000/tests/transport.test.html>: unit tests

## Bring-up checklist

1. Build the cable per [docs/wiring.md](docs/wiring.md) and **identify the pins with a meter first**.
2. Module jumper on **5V**. Optionally set the FTDI latency timer to 1 ms in Device Manager.
3. Mount disconnected: **Data echo test** and **BUSY / CTS test** must both pass.
4. Connect GND / DATA / BUSY to the mount (never +12 V), power on, then **Probe AZM + ALT**.
5. **Read positions**, then try **hold-to-move** at a low rate. Note which way + goes on each axis.
6. Try a small relative **GoTo** (e.g. 5°) and watch it finish.
7. Save the log (Copy button) and record the answers to the open questions in `docs/aux-protocol.md`.
