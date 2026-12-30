# CLAUDE.md

Context for Claude Code (or a new contributor) picking up this project.

## What this is

**nexstar-webhc** is a browser app that replaces the missing hand controller (HC) of a
**Celestron NexStar 102GT** (102 mm, 1000 mm f/9.8 refractor on a single-arm alt-az GT mount). The
browser talks straight to the mount's two motor controllers over the **AUX bus**, using
**Web Serial** and a USB-UART adapter (FT232RL module + RJ12 cable into the HC socket).

- **Target:** a static site (GitHub Pages), run in Chrome or Edge on a **Mac** laptop (the users
  have Apple hardware only; phone/tablet layout is low priority). Safari has no Web Serial, and iOS has no wired path at all.
- **Audience:** a child at early elementary age (to confirm), with a supervising adult; it's their
  first telescope. The UI must be simple, friendly and safe, with plain wording (not baby talk), few
  emoji in running text and no sound: a countdown before every go-to, an
  always-visible STOP, and Sun avoidance that can't be turned off.
- **App name:** a placeholder (`[App name]`). Don't use "Sky Buddy".

## Repository layout

| Path | What it is |
|---|---|
| `src/nexstar/protocol.js` | Pure AUX protocol helpers: frame `encode`, `checksum`, `FrameParser` (resyncs, reports junk and bad checksums), 24-bit position ↔ degrees, `describe`, `hex`/`parseHex`, `DEV`/`MC` tables |
| `src/nexstar/transport.js` | `AuxBus extends EventTarget`: Web Serial transport with BUSY-line handling, echo check, request/reply matching, retries and serialised requests. **Stop motors with `stop()`**, not a queued MOVE 0: it goes ahead of everything and cancels moves that haven't been sent |
| `tools/aux-test/` | **Comms test bench** (Phase 1), plain HTML/JS/ES modules |
| `tests/protocol.test.html` | Browser-run unit tests for `protocol.js` (including real bus captures) |
| `tests/transport.test.html` | Browser-run STOP and timing tests for `transport.js`, against a fake serial port |
| `docs/wiring.md` | RJ12 pinout, meter procedure, FT232RL interface circuits (diodes or 74HC125) |
| `docs/aux-protocol.md` | AUX bus protocol notes, command table, sources, open questions to verify on hardware |
| `docs/frontend-plan.md` | **Design source of truth for the real app**: platforms, libraries and data, layout, flows, safety, game controller, storage/offline, architecture, milestones, open questions |
| `index.html`, `src/main.ts`, `src/ui/` | **The real app** (Phase 3): Vite + TypeScript + Svelte 5. `ui/` holds the components (App, SkyMap, Toolbar, panels, AlignCard, dialogs) |
| `src/astro/` | `vec.ts` (alt/az vectors, x=east y=north z=up), `sky.ts` (`SkyFrame`: astronomy-engine wrapper, J2000 → alt/az), `pointing.ts` (1- and 2-star alt-az model with altitude index error), unit tests |
| `src/mount/` | `MountDriver` interface; `auxmount.ts` (real mount over `AuxBus`, STOP jumps the queue), `sim.ts` (SimMount with a hidden random misalignment), `controller.svelte.ts` (polling, go-to fast→slow, tracking, joystick watchdog, STOP) |
| `src/catalog/` | `data.ts` (d3-celestial stars, constellations and Messier from jsDelivr, cached), `objects.ts` (curated objects with facts, planets, alignment candidates), `scope.svelte.ts` (telescope presets and the editable eyepiece list), `advisor.ts` (best eyepiece, sky darkness + Moon ranking), `lightpollution.ts` (Lorenz atlas tiles), `weather.ts` (Pirate Weather), `openngc.ts`, `wiki.ts` |
| `src/app/` | `store.svelte.ts` (app state, auto-reconnect), `settings.ts` (localStorage), `safety.ts` (daytime, altitude, Sun along the slew path), `gamepad.svelte.ts` (game controller) |
| `docs/first-night-app-test.md` | Checklist for the first night with the app |
| `docs/first-night-checklist.md` | Draft one-page checklist for the grown-up: before the child comes out, with the child, when something goes wrong |
| `docs/review-age-5.md` | Ranked review of the project against "a 5-year-old with a parent": what was built on the `age-5` branch, what is proposed, what needs the mount |
| `.github/workflows/pages.yml` | Builds and deploys the app to GitHub Pages on every push to `main` |
| `.claude/launch.json` | Preview configs: `static` (Python http.server on port 8000), `app` (`npm run dev`, port 5173) and `preview` (`npm run preview`, the production build on port 4173) |

## Running it

**The app** needs Node (installed: `C:\Program Files\nodejs`). `npm install` once, then
`npm run dev` and open <http://localhost:5173>. Ctrl+C stops it. `npm test` runs the unit tests
(Vitest), `npm run check` type-checks, `npm run build` writes `dist/` (base `/nexstar-webhc/` for
GitHub Pages). The Vite server also serves `tools/` and `tests/`.

**The test bench and browser tests** need no build. Web Serial needs a secure context (`https://` or `http://localhost`), and ES modules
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
| <http://localhost:8000/tests/transport.test.html> | STOP and timing tests (all should pass) |

## Comms test bench (`tools/aux-test/`)

Verifies host ↔ mount communication and physical movement before any real UI is built. Its
settings are saved in `localStorage`.

1. **Connection:** Web Serial picker filtered to FTDI (VID 0x0403, PID 0x6001) unless
   "Show all ports" is ticked in Settings, 19200 8N2.
   BUSY output on DTR, RTS or none; option to sense BUSY on CTS. DTR/RTS are released right
   after open, because Windows asserts DTR when the port opens. Every connect then sends a STOP to
   both axes first, in case the mount was still moving.
2. **Bench self-test** (mount unplugged): *Data echo test* (TX→DATA→RX loop) and
   *BUSY / CTS test*.
3. **Probe mount:** ping AZM (0x10) and ALT (0x11) for firmware versions; or scan common
   addresses.
4. **Position:** read both axes (with 2 Hz polling), or set both to 0.
5. **Manual move:** hold-to-move pad at rate 1–9 (rate 0 is only sent as the stop), with per-axis
   invert. Keyboard arrows; Space or
   Esc stops, whatever has the focus (except Space in a text box). It also stops on window blur, when the page is hidden, or when a move isn't acknowledged.
6. **GoTo (single axis):** absolute fast or slow, or relative move, polling SLEW_DONE until done.
   The axis is stopped if it stalls, stops answering, or takes far too long.
7. **Raw command:** send any MC command or raw bytes. The log has Clear and Copy.

The bring-up checklist is in `README.md`. Wiring and safety are in `docs/wiring.md`: identify
pins with a meter first, put the module jumper on 5V, and **never connect +12 V**.

## The app (`src/`, PR #27 / branch `phase3-app`)

The real app. It replaced the Phase 2 mockup, which was deleted once the app was ahead of it
(the plan is the spec). Its features:

- **Sky map** (canvas, stereographic projection, horizon kept level): real stars, constellations,
  Messier/OpenNGC objects, planets, the Moon and the Sun; pan, pinch and wheel zoom; tap to select
  (empty sky says where you tapped).
  - **Follow modes:** Free or Telescope, with a smooth fly-to; a go-to puts the map on the telescope.
  - **Red** eyepiece circle where the telescope points; a **grey** one at the map centre in Free mode;
    an edge arrow when the telescope is under a panel or off screen; a wide "Back to the telescope"
    button in Free mode (keeps the zoom).
- **Toolbar:** connection, alignment, map follow mode, **👁 eyepiece menu** (best one starred),
  **tracking menu** (Point telescope here, Pause tracking), a 🎮 chip when a controller is
  connected, **clouds** (Pirate Weather) and **light pollution** chips with drop-downs,
  location/time, night mode, **STOP**.
- **Left panel:** search (name matches first), filter chips, the Moon, "Tonight's best" tiles
  (ranked by wow × how well it shows with tonight's sky and Moon), the full list with "too faint" notes.
- **Right panel tabs:**
  - **Info:** a fact, the "What you will see" eyepiece preview with the best-eyepiece advice, a
    Wikipedia summary, stats, exact numbers, and a pinned **Go to it** (greyed while on target).
  - **Drive:** Joystick | Arrow buttons switch, 1–9 top-speed slider (Slow / Medium / Fast), auto-resume
    option, the game controller section, Track this spot, and the cable-wrap readout.
  - **Setup:** staged edits with **Save → Confirm / Cancel / Undo**: telescope preset, eyepiece list,
    map toggles, sky darkness (Automatic from the light-pollution atlas), cloud-forecast API key,
    lowest height, countdown, cable-wrap limit, fixed-speed or variable-rate moving; data credits.
- **Overlays:** connect and location dialogs (device location, place search, ZIP, map picker,
  coordinates), go-to countdown, progress card, the card after STOP, the cable-wrap prompt, and the
  alignment card (Where?, set-up steps, target tiles with cyan diamonds on the map, Back, step counter).
- **Practice mode:** a simulated mount with a hidden tripod error; while aligning, a dashed "real view"
  circle shows where it really points.
- **Keyboard:** arrow keys drive (hold; two for a diagonal); Space or Esc = STOP.

## Equipment facts

- Scope: 102 mm aperture, 1000 mm focal length, f/9.8. Max useful magnification ≈ 204×.
  These are Celestron's figures for the 102GT (item 22093), and the label on the tube says 1000 mm
  (read by Gleb on 28 Dec 2026). An older 102GT from 2004 was a 500 mm f/5 short tube, and the
  102SLT is 660 mm, so don't take the figure from a catalogue page for a similar name.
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
  - Confirmed: 0x01 GET_POS, 0x02 GOTO_FAST, 0x04 SET_POS, 0x13 SLEW_DONE (on our 102GT,
    2026-12-28), 0x17 GOTO_SLOW, 0x24/0x25 MOVE ± (rate 0–9), 0xFE GET_VER.
  - Still to verify on hardware: 0x06/0x07 guide rates.
- **Positions** are 24-bit fractions of a full turn.

## Status and next steps

- **Phase 1** (wiring docs + test bench) is done. **Hardware bring-up started 2026-12-28:** the
  cable works, and both MCs answer GET_VERSION with v5.21 (after fixing swapped TX/RX).
  Also recorded that day: positions at power-on, the MOVE_POS direction on both axes (that question
  is only partly answered), and one slow and one fast GoTo, both on AZM.
  Still open: which source addresses the MCs accept, whether 8N1 works, the guide-rate command and
  units for tracking, and power-up chatter or keep-alive. Record answers in `docs/aux-protocol.md`.
- **Phase 2** (plan + mockup) is done. The mockup was deleted on 2026-12-30 once the app was ahead of it.
- **Phase 3** (started 2026-12-28) is the real app, per `docs/frontend-plan.md` §8–9. First
  version for a night test: connect (Web Serial, FTDI picker, practice mode), sky map with real
  data, 2-star alignment wizard, go-to with countdown and safety checks, tracking, joystick and
  arrow keys with a watchdog, telescope presets (NexStar 102GT, Draco 62, Draco 62 + reducer).
  Tested against SimMount only. The reviewed mockup design is ported (2026-12-29): set-up steps,
  alignment targets as tiles with cyan diamonds and fly-to, second target ≥ 40° away, Joystick |
  Arrow buttons switch, big 1–9 speed slider, exact numbers in Info, progress card, straight-line
  go-tos in variable-rate mode. Also in (2026-12-29): Setup with an editable eyepiece list, sky
  darkness and Save → Confirm / Cancel / Undo; ranking by sky darkness and the Moon with "too faint"
  notes; "What you will see" eyepiece preview; pinned Go to it; the card after STOP; the wide Back
  to the telescope button; empty-sky taps; the alignment Where step, Back and step counter.
  Then (2026-12-29, round 2): smooth practice motion; practice alignment with a "real view" circle
  centred by joystick; Go there disabled after arriving; map follows a go-to; Pause → the STOP
  card; optional auto-resume after driving; ground filled below the horizon; Automatic sky darkness
  from the Lorenz light-pollution atlas; Pirate Weather cloud forecast (key in Setup); auto-reconnect;
  Wikipedia summaries; OpenNGC in search; place search and map picker (Leaflet + OSM); game
  controller (Gamepad API, Drive tab section, toolbar chip; untested with a real controller).
  Round 3 (2026-12-30): driving by direction (exact in variable-rate mode), toolbar clouds and
  light-pollution chips, Go to it greyed while on target, alignment guards (degenerate second target,
  non-finite positions, queued commands dropped on halt), cable-wrap limit with Unwrap / Continue.
  GitHub Pages (2026-12-30): `.github/workflows/pages.yml` (push to `main` → npm ci, test, build,
  deploy), Pages enabled with source "GitHub Actions", site https://iamlinsky.github.io/nexstar-webhc/.
  `npm run preview` serves the build at http://localhost:4173/nexstar-webhc/. The repo is public;
  ruleset "protect main" lets only the repo admin update `main` (PRs need 1 review; admin bypasses).
  Not yet: PWA/offline; phone layout last.
  - Stack: Vite + TypeScript + Svelte 5 (+ `vite-plugin-pwa` later), deployed to GitHub Pages
    by GitHub Actions.
  - Node is for development only. Run `npm run dev` only while working, and stop it after.
  - Tracking: default is a small GOTO_SLOW every 2 s (plan B). Variable rate (0x06/0x07,
    2 bytes, ¼″/s as in libnexstar) is experimental until *Test the rate command* passes.
  - Data comes from open sources at runtime (d3-celestial star/constellation JSON, OpenNGC,
    astronomy-engine) rather than being bundled.
  - Build everything against a simulated mount (SimMount) first.
- **Open questions:** see `docs/frontend-plan.md` §10 (laptop, reading level, light-pollution data
  source).

## Conventions and gotchas

- **Don't name a folder or file `aux` (`aux.ts` too).** It's a reserved device name on Windows, and git can't add it.
  That's why the protocol code lives in `src/nexstar/`.
- Line endings: the repo uses LF (`core.autocrlf false`).
- **Git remote:** uses an SSH host alias, `git@iamlinsky.github.com:IamLinsky/nexstar-webhc.git`.
  A plain `github.com` remote fails with "Permission denied (publickey)" on the owner's machine.
- Commit or push only when asked.
- Keep `docs/frontend-plan.md` in sync with the app when design decisions change. The plan is the
  spec for the real app.
- Safety rules are not settings: STOP always visible, a countdown before automatic moves,
  Sun exclusion, the altitude limit, and a motor watchdog (~500 ms) for joystick and controller.
