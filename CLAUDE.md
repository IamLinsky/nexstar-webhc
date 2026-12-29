# CLAUDE.md

Context for Claude Code (or a new contributor) picking up this project.

## What this is

**nexstar-webhc** is a browser app that replaces the missing hand controller (HC) of a
**Celestron NexStar 102GT** (102 mm, 1000 mm f/9.8 refractor on a single-arm alt-az GT mount). The
browser talks straight to the mount's two motor controllers over the **AUX bus**, using
**Web Serial** and a USB-UART adapter (FT232RL module + RJ12 cable into the HC socket).

- **Target:** a static site (GitHub Pages), run in Chrome or Edge on a laptop (Mac or Windows,
  TBD). Safari has no Web Serial, and iOS has no wired path at all.
- **Audience:** a child at early elementary age, with a supervising adult; it's their first
  telescope. The UI must be simple, friendly and safe: a countdown before every go-to, an
  always-visible STOP, and Sun avoidance that can't be turned off.
- **App name:** a placeholder (`[App name]`). Don't use "Sky Buddy".

## Repository layout

| Path | What it is |
|---|---|
| `src/nexstar/protocol.js` | Pure AUX protocol helpers: frame `encode`, `checksum`, `FrameParser` (resyncs, reports junk and bad checksums), 24-bit position ↔ degrees, `describe`, `hex`/`parseHex`, `DEV`/`MC` tables |
| `src/nexstar/transport.js` | `AuxBus extends EventTarget`: Web Serial transport with BUSY-line handling, echo check, request/reply matching, retries and serialised requests |
| `tools/aux-test/` | **Comms test bench** (Phase 1), plain HTML/JS/ES modules |
| `tests/protocol.test.html` | Browser-run unit tests for `protocol.js` (10 tests, including real bus captures) |
| `mockup/` | **Clickable UI mockup** (Phase 2): static, fake data, simulated mount |
| `docs/wiring.md` | RJ12 pinout, meter procedure, FT232RL interface circuits (diodes or 74HC125) |
| `docs/aux-protocol.md` | AUX bus protocol notes, command table, sources, open questions to verify on hardware |
| `docs/frontend-plan.md` | **Design source of truth for the real app**: platforms, libraries and data, layout, flows, safety, game controller, storage/offline, architecture, milestones, open questions |
| `index.html`, `src/main.ts`, `src/ui/` | **The real app** (Phase 3): Vite + TypeScript + Svelte 5. `ui/` holds the components (App, SkyMap, Toolbar, panels, AlignCard, dialogs) |
| `src/astro/` | `vec.ts` (alt/az vectors, x=east y=north z=up), `sky.ts` (`SkyFrame`: astronomy-engine wrapper, J2000 → alt/az), `pointing.ts` (1- and 2-star alt-az model with altitude index error), unit tests |
| `src/mount/` | `MountDriver` interface; `auxmount.ts` (real mount over `AuxBus`, STOP jumps the queue), `sim.ts` (SimMount with a hidden random misalignment), `controller.svelte.ts` (polling, go-to fast→slow, tracking, joystick watchdog, STOP) |
| `src/catalog/` | `data.ts` (d3-celestial stars, constellations and Messier from jsDelivr, cached), `objects.ts` (curated objects with kid facts, planets, eyepieces), `scope.svelte.ts` (telescope presets) |
| `src/app/` | `store.svelte.ts` (app state), `settings.ts` (localStorage), `safety.ts` (daytime, altitude, Sun along the slew path) |
| `docs/first-night-app-test.md` | Checklist for the first night with the app |
| `.claude/launch.json` | Preview configs: `static` (Python http.server on port 8000) and `app` (`npm run dev`, Vite on port 5173) |

## Running it

**The app** needs Node (installed: `C:\Program Files\nodejs`). `npm install` once, then
`npm run dev` and open <http://localhost:5173>. Ctrl+C stops it. `npm test` runs the unit tests
(Vitest), `npm run check` type-checks, `npm run build` writes `dist/` (base `/nexstar-webhc/` for
GitHub Pages). The Vite server also serves `tools/`, `tests/` and `mockup/`.

**The test bench, browser tests and mockup** need no build. Web Serial needs a secure context (`https://` or `http://localhost`), and ES modules
won't load from `file://`, so **serve the repo root over localhost**:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

In Claude Code, `preview_start` with the name `static` starts the same server from
`.claude/launch.json`. **Stop the server when you're done.** The owner doesn't want dev servers
left running in the background.

| Open in Chrome or Edge | What |
|---|---|
| <http://localhost:8000/tools/aux-test/> | Comms test bench (needs the adapter for anything past loading) |
| <http://localhost:8000/tests/protocol.test.html> | Protocol unit tests (all should pass) |
| <http://localhost:8000/mockup/> | UI mockup (works without any hardware) |

## Comms test bench (`tools/aux-test/`)

Verifies host ↔ mount communication and physical movement before any real UI is built. Its
settings are saved in `localStorage`.

1. **Connection:** Web Serial picker filtered to FTDI (VID 0x0403, PID 0x6001), 19200 8N2.
   BUSY output on DTR, RTS or none; option to sense BUSY on CTS. DTR/RTS are released right
   after open, because Windows asserts DTR when the port opens.
2. **Bench self-test** (mount unplugged): *Data echo test* (TX→DATA→RX loop) and
   *BUSY / CTS test*.
3. **Probe mount:** ping AZM (0x10) and ALT (0x11) for firmware versions; or scan common
   addresses.
4. **Position:** read both axes (with 2 Hz polling), or set both to 0.
5. **Manual move:** hold-to-move pad at rate 0–9, with per-axis invert. Keyboard arrows; Space or
   Esc stops. It also stops on window blur or when the page is hidden.
6. **GoTo (single axis):** absolute fast or slow, or relative move, polling SLEW_DONE until done.
7. **Raw command:** send any MC command or raw bytes. The log has Clear and Copy.

The bring-up checklist is in `README.md`. Wiring and safety are in `docs/wiring.md`: identify
pins with a meter first, put the module jumper on 5V, and **never connect +12 V**.

## UI mockup (`mockup/`)

A static, clickable prototype for judging layout, flows and wording. It is **not** the real app.
The time is fixed (26 Dec 2026, 9 PM EST), the site is fixed (≈ Philadelphia, 40.0°N 75.2°W),
the bright stars and objects are hand-entered, and the mount is simulated. Its features:

- **Sky map** (canvas, stereographic projection, horizon kept level): pan, pinch and wheel zoom;
  tap to select.
  - **Follow modes:** Free, Telescope or Device.
  - **Smooth fly-to** when switching to Telescope or when picking from the list.
  - **Red** eyepiece field-of-view circle where the telescope points. In Free mode, a **grey** one
    marks the map centre.
  - An edge arrow shows when the telescope is under a panel or off screen.
- **Toolbar** (in order):
  - connection chip, alignment chip, map follow mode;
  - **👁 eyepiece menu**: which eyepiece is in, sorted by focal length, with the best one for the
    selected object starred;
  - **tracking menu**: "Point telescope here" (resumes tracking when already there) and
    "Pause tracking";
  - location/time, night mode, **STOP**.
- **Left panel:** search, filter chips, a sky conditions line (light pollution + Moon),
  "Tonight's best" tiles ranked by wow × visibility tonight, and the full object list.
- **Right panel tabs:**
  - **Info:** kid fact, stats, static best-eyepiece suggestion with a simulated eyepiece view,
    Go to it!
  - **Drive:** virtual joystick, top-speed slider, **Track this spot**. It doesn't touch the
    alignment.
  - **Setup:** minimal. Changes are staged and **Save → Confirm / Cancel** applies them; eyepieces
    can be removed; sky darkness setting.
- **Overlays:** go-to countdown with Cancel and STOP; a 5-step alignment wizard; connect dialog.
  Toasts appear at the bottom.
- **Night mode:** a red multiply overlay over everything.
- **Keyboard:** Space or Esc = STOP.

## Equipment facts

- Scope: 102 mm aperture, 1000 mm focal length (f/9.8; the 660 mm f/6.5 tube is the 102SLT). Max useful magnification ≈ 204×.
- Eyepieces (both 1.25"):
  - **SVBONY SV135 7–21 mm zoom**: AFOV 60° at 7 mm to 40° at 21 mm, 48–143×.
  - **H12.5 mm Huygens** that came with the scope: AFOV assumed ~40°, 80×.
- No Barlow.
- Adapter: FT232RL USB-UART module (5V/3.3V jumper) + RJ12 6P6C cable.

## AUX protocol essentials

(Details and sources in `docs/aux-protocol.md`.)

- **Frame:** `3B LEN SRC DST CMD DATA… CHK`.
  - LEN = 3 + data length.
  - CHK = two's complement of the low byte of the sum of LEN..DATA.
- **Line:** 19200 baud, 8N2, 5 V TTL, shared half-duplex DATA line.
  - Whoever transmits pulls **BUSY** low first.
  - Every sender hears its own echo.
- **Devices:** AZM 0x10, ALT 0x11, HC 0x0D. This app uses source 0x20.
- **Commands:**
  - Confirmed: 0x01 GET_POS, 0x02 GOTO_FAST, 0x04 SET_POS, 0x17 GOTO_SLOW, 0x24/0x25 MOVE ±
    (rate 0–9), 0xFE GET_VER.
  - Still to verify on hardware: 0x13 SLEW_DONE, 0x06/0x07 guide rates.
- **Positions** are 24-bit fractions of a full turn.

## Status and next steps

- **Phase 1** (wiring docs + test bench) is done. **Hardware bring-up started 2026-12-28:** the
  cable works, and both MCs answer GET_VERSION with v5.21 (after fixing swapped TX/RX).
  Next: positions, manual moves and GoTo per the bring-up checklist; record answers in
  `docs/aux-protocol.md`.
- **Phase 2** (plan + mockup) is done and agreed in several review rounds.
- **Phase 3** (started 2026-12-28) is the real app, per `docs/frontend-plan.md` §8–9. First
  version for a night test: connect (Web Serial, FTDI picker, practice mode), sky map with real
  data, 2-star alignment wizard, go-to with countdown and safety checks, tracking, joystick and
  arrow keys with a watchdog, telescope presets (NexStar 102GT, Draco 62, Draco 62 + reducer).
  Tested against SimMount only. Not yet: game controller, PWA/offline, Save/Confirm settings,
  phone layout, light-pollution ranking, GitHub Pages workflow.
  - Stack: Vite + TypeScript + Svelte 5 (+ `vite-plugin-pwa` later), deployed to GitHub Pages
    by GitHub Actions (workflow not written yet).
  - Node is for development only. Run `npm run dev` only while working, and stop it after.
  - Tracking: default is a small GOTO_SLOW every 2 s (plan B). Variable rate (0x06/0x07,
    2 bytes, ¼″/s as in libnexstar) is experimental until *Test the rate command* passes.
  - Data comes from open sources at runtime (d3-celestial star/constellation JSON, OpenNGC,
    astronomy-engine) rather than being bundled.
  - Build everything against a simulated mount (SimMount) first.
- **Open questions:** see `docs/frontend-plan.md` §10 (child's age, laptop, light-pollution data
  source).

## Conventions and gotchas

- **Don't name a folder or file `aux` (`aux.ts` too).** It's a reserved device name on Windows, and git can't add it.
  That's why the protocol code lives in `src/nexstar/`.
- Line endings: the repo uses LF (`core.autocrlf false`).
- **Git remote:** uses an SSH host alias, `git@iamlinsky.github.com:IamLinsky/nexstar-webhc.git`.
  A plain `github.com` remote fails with "Permission denied (publickey)" on the owner's machine.
- Commit or push only when asked.
- Keep the mockup and `docs/frontend-plan.md` in sync when design decisions change. The plan is
  the spec for the real app.
- Safety rules are not settings: STOP always visible, a countdown before automatic moves,
  Sun exclusion, the altitude limit, and a motor watchdog (~500 ms) for joystick and controller.
