# Frontend plan: [App name] (placeholder)

A browser app that replaces the NexStar 102GT hand controller for a **child's first telescope**
(starting / early elementary school, to be confirmed), used with an adult. Simple, friendly and informative, with the **sky map as the main screen**.

A clickable mockup settled layout, flows and wording in Phase 2. It was deleted once the real
app (`src/`) was ahead of it; this plan and the app are now the reference.

---

## 1. Principles

1. **Safe first.** Never point at or near the Sun. Count down before every go-to. A big STOP is
   always on screen (and the Space key). The app stops the motors if the page loses focus. It
   cannot stop them once the cable is out or the laptop has frozen: then the mount's power switch
   is the emergency stop, and the app says so.
2. **Kid-readable.** Big touch targets, short sentences, emoji and icons, "up / down / left /
   right" rather than "Alt / Az". Numbers and jargon live behind a "grown-up details" expander.
3. **Honest expectations.** Show what the object will *really* look like in the eyepiece
   (Saturn is small; galaxies are faint smudges) to avoid disappointment.
4. **Works in the field.** Installable PWA that works offline after the first visit. Night
   (red) mode. Big UI usable with gloves on a tablet.
5. **Don't reinvent.** Use maintained open-source libraries and open data from CDNs; write only
   the glue and the kid-specific UI.

## 2. Platform support

| Platform | Mount control | Notes |
|---|---|---|
| Desktop Chrome / Edge / Opera (Win, macOS, Linux, ChromeOS) | ✅ Web Serial | Primary target. **Likely device: a Mac or Windows laptop (TBD).** On a Mac use Chrome or Edge: **Safari has no Web Serial** |
| Desktop Firefox 151+ | ✅ Web Serial | One extra "site permission add-on" prompt the first time |
| Android Chrome | ⚠️ experimental | Native Web Serial over USB is shipping with Chrome 148 + Android 17, but only on devices that expose wired serial ports. Fallback: WebUSB with a small FTDI driver (`Shaped/webusb-ftdi` or a port of `usb-serial-for-android`'s FTDI requests). Needs a USB-OTG cable |
| iPad / iPhone (any browser) | ❌ | iOS has no Web Serial, WebUSB or Web Bluetooth. Sky map, planning and practice mode only. A future ESP32 Wi-Fi/BLE bridge could change this, but browsers block a GitHub Pages (https) page from talking to a local ws:// device, so it would need extra work |

"Auto port scanning": browsers need one user click through the port picker the first time,
filtered to FTDI (VID 0x0403 / PID 0x6001) so only the adapter shows. After that the app
reconnects automatically: on load via `navigator.serial.getPorts()`, and when the adapter is
plugged in via the `connect` event. Then it pings the motor controllers (GET_VERSION to
0x10/0x11) to confirm it's a telescope.

## 3. Reusable pieces and data

| Need | Choice | License | Why / notes |
|---|---|---|---|
| Positions, Sun/Moon/planets, rise/set, moon phase, sidereal time, RA/Dec↔Alt/Az | **astronomy-engine** (cosinekitty) | MIT | Accurate, small (116 KB), browser build on jsDelivr |
| Sky map renderer | **Our own canvas renderer** (~800 lines) | — | See §3.1 |
| Stars, star names, constellation lines/names, Milky Way | **d3-celestial data files** (GeoJSON) from jsDelivr | BSD-3 (repo) | `stars.6.json` (657 KB) by default, `stars.8.json` (5.4 MB) when zoomed in. Pin a commit SHA |
| Deep-sky catalog (search list) | **OpenNGC** `NGC.csv` + `addendum.csv` | CC BY-SA 4.0 | ~13k objects with Messier numbers and common names. Credit required |
| Curated "Tonight's best" + kid facts | **Our own JSON** (~60 objects) | ours | Hand-written kid-level facts, picture hints, best eyepiece |
| More facts / pictures | **Wikipedia REST** `page/summary` | CC BY-SA | CORS OK; pre-map catalog objects to article titles |
| ZIP → location | **zippopotam.us** | free | CORS OK, no key |
| Place search | **Open-Meteo geocoding** | CC BY 4.0 | CORS OK, no key, OK for type-ahead |
| Map picker | **Leaflet** + OpenStreetMap tiles | BSD-2 / ODbL | Credit required. One-off reverse lookups only (Nominatim allows 1 req/s and no autocomplete) |
| Cloud forecast | **Pirate Weather** (hourly `cloudCover`, `precipProbability`) | free plan, own key | Needs an API key: entered in Setup and kept in the browser (or `VITE_PIRATE_WEATHER_KEY` at build time, which makes it public). CORS OK |
| Light pollution at the location | **D. Lorenz, World Atlas of Artificial Night Sky Brightness** (2025 VIIRS), its binary tiles (1/120°) | no licence stated; credited | The same tiles its own map reads for point queries; CORS OK, cached |
| Name lookup for anything else | CDS Sesame / SIMBAD | — | Optional with fallback. It was down when tested |
| Eyepiece preview with real imagery (later) | **Aladin Lite v3** + DSS2 colour HiPS | LGPL-3 | Small round viewer set to the eyepiece's true field |
| Magnetic declination for compass | `geomagnetism` (WMM) npm | MIT | Converts compass north to true north |

### 3.1 Why our own sky renderer

| Candidate | Verdict |
|---|---|
| Stellarium Web Engine | Most capable, but **AGPL**, needs an emscripten/Docker build with no prebuilt files, and needs self-hosted data. Hard to restyle for kids. Strong fallback if we accept AGPL. |
| VirtualSky | Closest match, but **no license** (can't legally reuse), minimum field 1°, no pinch-zoom, unmaintained. |
| d3-celestial | Great data and BSD license, but **no local horizon view**, no object picking, uses D3 v3, dormant since 2022. **We use its data.** |
| Aladin Lite | No horizon/alt-az view. Good later for the eyepiece preview only. |
| WWT engine | Has a horizon mode and MIT license, but ~3.5 MB and tied to WWT servers. |

What we need is narrow: an alt-az view with the horizon kept level, a ground and cardinal points,
a stereographic projection (gnomonic when zoomed in), pan, pinch and wheel zoom from 120° down
to 0.5°, tap-to-pick, overlays (telescope reticle, FoV circle, target marker), device-orientation
follow, and a red theme. The mockup already does most of this in ~250 lines with hand-entered
data. The real version adds the data loaders, magnitude-limited levels of detail and labels.

## 4. Screen layout (as mocked)

```
┌──────────────────────── translucent toolbar ─────────────────────────────────┐
│ 🔭 │ Telescope ● │ 🎯 Aligned │ Map follows [Free|Scope|Device] │ 👁 21 mm ▾ │ Tracking ▾ │ … │ 🎮 │ 📍 time │ 🌙 │ STOP │
├──────────────┬──────────────────────────────────────────────┬────────────────┤
│ 🔍 search    │                                              │ Info|Drive|Setup│
│ sky: city·🌔 │              SKY MAP (full window)           │                │
│ Tonight's    │   horizon · ground · N/E/S/W · constellations│ selected object│
│ best (tiles) │   🔭 reticle + eyepiece FoV circle           │ kid fact, stats│
│ ───────────  │   ⌜target⌟ marker                            │ best eyepiece +│
│ scrollable   │                                   [+ 60° − 🔭]│ preview        │
│ list         │          "Looking SE · 35° up"               │ [Go to it! 🚀] │
└──────────────┴──────────────────────────────────────────────┴────────────────┘
```

- **Toolbar:** one way into each thing. Connection chip → connect dialog; location/time chip →
  "where" step; **👁 eyepiece menu** says which eyepiece is in the telescope (entries
  "7 mm · SV135 zoom", sorted by focal length, from the saved eyepiece list) and stars the one
  recommended for the selected object, with a dot on the button when the one in use differs;
  **tracking chip** menu: **Point telescope here** (always there: in Free mode "here" is the map
  centre; otherwise it resumes tracking where the telescope points) and **Pause tracking**. No
  "show telescope" item (the Telescope map mode does that). **🎮 controller chip** appears only
  while a game controller is connected and opens the controller section of the Drive tab (§5.5.1). No gear button: Setup
  is a right-panel tab.
- **Left:** search box, filter chips (Planets, Stars, Clusters, Nebulae, Galaxies), a **sky
  conditions line** (darkness + Moon), then **Tonight's best** tiles (everything above the lowest height that shows well tonight and is
  more than a dot in the telescope, ranked by "wow" × how well it shows tonight, see §5.9; no fixed number), then the full list sorted by altitude, with low, set or
  washed-out objects greyed and labelled ("Too faint with tonight's sky", "Moon too close").
  Picking from the list or tiles **flies the map** to the object and switches to Free.
- **Right:** tabbed panels.
  - **Info:** a short fact, **What you will see** (a simulated view for the eyepiece that is in, a plain line on
    what to expect, and the best eyepiece for the object), stats, the exact numbers (altitude, azimuth,
    magnitude) always shown in lighter text, visibility, **Go to it!** (pinned to the bottom of the
    panel, so it never scrolls away). Tracking starts by itself after every
    go-to, so there is no separate tracking button.
  - **Drive:** virtual joystick (speed grows with distance from centre) or arrow buttons, a large
    top-speed slider (1–9) with **Slow / Medium / Fast** above it, the game controller section,
    readout, and **📌 Track this spot**: starts tracking wherever the
    telescope points now (snapping to a catalog object if one is in the eyepiece view). It never
    touches the alignment.
  - **Setup:** deliberately minimal: telescope model, eyepieces (✕ to remove, ＋ to add), map
    toggles, sky darkness (Automatic from location, or City/Suburbs/Country/Very dark),
    countdown length, lowest altitude. Location and connection live only in the toolbar.
    Edits are staged: **Save N changes** turns the bar into an inline list of changes
    (old → new) with **Confirm** / **Cancel** (Cancel is where Save was, so a double tap
    saves nothing); **Undo** reverts edits. No modal, no PIN lock.
    Sun safety is not a setting; it's always on.
- **Overlays:** go-to countdown with Cancel and STOP; alignment wizard; connection help. The
  toolbar's STOP stays above all of them, and acts the moment it is pressed.
- **Toasts** sit at the bottom of the map area, above the compass (above the bottom sheet on
  phones), so they never cover the toolbar or its drop-down menus. After a STOP, a card there
  stays with one big button to carry on: the stopped go-to again (with its countdown), or following
  the same object again (as **Point telescope here**, §5.3). It never moves anything by itself.
- **Tablet portrait / phone:** the right panel becomes a bottom sheet, the left list becomes a
  slide-out drawer, and the toolbar's middle section scrolls. On a phone held sideways that is too wide
  for this layout, the list is still a drawer but the right panel stays at the side. **STOP is always
  visible**, also while the drawer is open, and on a small phone the whole toolbar scrolls beside it.

## 5. Key flows

### 5.1 Connect
1. First visit: "Plug in the cable → **Connect** → pick *FT232R USB UART*". The picker is
   filtered to FTDI.
2. The app pings 0x10 and 0x11. "Motors answered ✓ (v5.21)" or plain-language troubleshooting:
   power on? cable in the HC socket? bench test link.
3. Later visits connect automatically. If the cable is pulled, the app can no longer reach the
   motors: a move that was under way **keeps going** until the mount is switched off (a MOVE runs
   until it gets a stop; see issue #3). A large, lasting banner says "If the telescope is still
   moving, switch it off at the mount" and offers to reconnect. On reconnecting, the app sends a
   STOP to both axes before anything else.
4. **Practice mode** (simulated mount) is always available and is the default when no adapter is
   present. Good for daytime learning and iPad.

### 5.2 Alignment wizard (modal steps, then a non-blocking card for the targets)
1. **Where & when.** Default: **"Same place as last time"**, using the location saved with the
   settings, so this step is one tap. Otherwise use device location (Geolocation API), *or* a ZIP code (zippopotam), *or*
   a city search (Open-Meteo), *or* pick on a map (Leaflet). Time and time zone come from the
   device clock, with a manual override. Remembered for next time.
2. **Get the telescope ready.** The mount is already on and connected by now. Four short steps in
   larger text, each with one small icon: level the tripod; point the tube **north** and **level**
   (the GT's natural "north & level" start; it needn't be exact); put in the **widest eyepiece in
   the list** (whatever that is), which makes the targets easier to find; lens caps off and red-dot finder on.
   - If the device has a compass (`deviceorientationabsolute` on Android, `webkitCompassHeading`
     on iOS), show a live "turn left / right" arrow, corrected to true north with WMM
     declination.
   - Warn that compasses are ±10–20° near metal and that the star step fixes it.
   - The app then sets both motor positions to 0 (SET_POSITION): AZM 0 = north, ALT 0 = level.
3. **First target.** List **every** usable target that is up: 1st-magnitude stars 20–70° up and
   bright planets, brightest first, with the **Moon last** (allowed, never the default: its disc is
   harder to centre exactly than a point). They show as **tiles like Tonight's best** (icon, name,
   height, direction, brightness), and on the sky map each target gets a bold **cyan diamond** with a dark edge
   (bigger, with a light tint, for the chosen one); no other map symbol is a diamond or that colour. Picking
   one **flies the map to it**. The app slews there with the countdown, but can stop well to one side;
   centre it with the joystick, first in the red-dot finder, then in the eyepiece. Only **"It's
   centred"** completes the step; "Can't see it (hidden)" takes it off the list. This step shows as a **side card** (over
   the left list; on phones at the top of the map) so the map, joystick and STOP stay usable.
4. **Second target (optional, recommended).** It must be at least **40° from the first on the sky**
   (60–120° is best, and those come first). Targets that are too close stay in the list, dimmed, with
   the reason ("only 25° from the first"). Same flow, with **Skip**.
5. **Done.** Show the estimated pointing error compared with the eyepiece field ("Things should land
   inside the 0.84° view at 21 mm, so look there first, then zoom in").
6. **Time between targets:** each target is recorded with the moment it was centred, and the model
   works in the local alt/az frame (the mount stands still on the ground), so minutes between the two
   targets don't matter. Tracking keeps the first target in view meanwhile.

Pointing model:
- One star: azimuth offset + altitude offset (index error).
- Two stars: add tripod tilt with a two-star alt-az model (e.g. Toshimi Taki's matrix method,
  widely used in DIY go-to firmware).
- **No sync outside the alignment wizard.** A sync on the wrong object corrupts the model, and a
  child can easily centre the wrong star. Improving the alignment means re-running the wizard
  (the "Aligned" chip offers "add a star"). Day-to-day, **Track this spot** covers "I nudged it
  to the middle, keep it there" without touching the model.
- Alternative entry: "Solar-system align" with just the Moon or a planet, for when it's still
  twilight.

### 5.3 Go-to
1. Select an object (tile, list, search or tap on map). The Info panel shows the kid fact and a
   visibility check.
2. **Go to it!** is disabled with a plain reason if:
   - it's below the altitude limit (default 10°, adjustable),
   - it's within **15° of the Sun** (always enforced; not a setting),
   - the mount isn't aligned, or
   - it's outside the mechanical limits.

   If the object is too faint tonight (§5.9), the visibility line says so, but **Go to it** still
   goes there.
3. **3 s or 5 s countdown overlay.** Cancel or STOP. No sound.
4. Slew in a **straight line** (in alt/az): the axis with further to go runs at full speed and the
   other at the proportional lower speed, so both start and finish together. GOTO_FAST can't do this
   on its own: it runs both axes at the same speed, a 45° dog-leg until the shorter axis arrives.
   - **Plan:** drive both axes with the variable-rate commands (0x06/0x07) at the two speeds,
     corrected from GET_POSITION a few times a second, then finish with GOTO_SLOW on both axes for an
     exact landing (Wayne found fast lands ~0.02° short). A variable rate doesn't end by itself, so
     the watchdog and STOP rules apply as for the joystick.
   - **Needs on the mount:** the units of 0x06/0x07 (Setup's "Test the rate command" in the app) and
     the top rate it accepts. Until that's confirmed, the fallback is GOTO_FAST on both axes (the
     dog-leg) with the Sun check covering that path. Poll SLEW_DONE. The
   map follows the reticle. A small card shows "Moving to …", the seconds left and a progress bar with a small
   rocket riding it.
5. On arrival, tracking starts automatically and a short message says it arrived. No arrival card.
6. **Point telescope here** (tracking chip menu). When the map is moved off the telescope, a
   grey eyepiece circle marks the map centre; the red one stays on the telescope. It snaps to a
   catalog object inside the circle if there is one, otherwise it targets that patch of sky and
   tracks it, with the same checks and countdown as any go-to. If the telescope is already there
   (Telescope mode, or after pausing), it just resumes tracking, with no countdown.

### 5.3a Sun safety without a star alignment
Where the Sun is in the sky is pure arithmetic from the clock and the location (astronomy-engine),
so the app always knows the Sun's altitude and azimuth. What it doesn't know before alignment is
how the **motors** map to that sky. The plan:
- **Daytime rule (no alignment needed):** if the Sun is above the horizon (or within ~6° below),
  go-to and "point here" are disabled outright, whatever the alignment state. Daytime use is
  manual joystick only, at low speed, with a "Lens cap on? Never at the Sun" banner.
- **Before star alignment:** the "north & level" start already gives a rough model (compass
  error ±10–20°), so any automatic slew uses a much wider exclusion (e.g. 45°) until a star is
  centred.
- **After alignment:** 15° exclusion. The check covers the **whole slew path**, since the two
  axes move independently and an L-shaped path could sweep past the Sun even when the end point
  is safe.
- This is a backup, not the safety system: a grown-up, the lens cap and a covered finder are.
  Software can't stop someone pushing the tube by hand or using the joystick in daylight.

### 5.4 Tracking (alt-az)
The 102GT is alt-az, so both axes must move at changing rates.
- **Plan A:** every 1 s, compute the target's alt/az rate and send the variable-rate commands
  (0x06/0x07 per axis; exact units to be verified on the hardware). Add a small proportional
  correction from GET_POSITION error.
- **Plan B (fallback):** GOTO_SLOW to the predicted position every 2–5 s.
- Stop tracking on STOP, on joystick use (resume with one tap), or when the target drops below
  the limit.
- **Cable wrap:** the app counts the azimuth turn since home (clockwise positive) from the position
  reads, and keeps it with a saved alignment. The limit is a Setup setting (default 270° either way,
  90–540°). Before every go-to it predicts the short-way turn; if that would pass the limit it asks
  **Unwrap** (go the long way round in steps of ≤ 150°, each an absolute go-to, so the cable unwinds
  on the way; altitude goes straight to the target) or **Continue** (short way anyway) or Cancel.
  Tracking stops at the limit and offers Unwrap or Keep tracking (another 45° before asking again);
  driving past it shows a warning. The Drive tab shows the current wrap. The prediction assumes the
  motor controller takes the short way to an absolute position (to verify: crossing-north check).

### 5.5 Manual control
- Joystick: the deflection direction picks MOVE_POS/MOVE_NEG on each axis, and the magnitude
  picks rate 1–9, capped by the **Top speed** slider: a large 1–9 slider with **Slow / Medium /
  Fast** above it (1–3 / 4–6 / 7–9; tapping a word jumps there), a thick unfilled track whose ends
  are 1 and 9, and a line on what that speed is
  for. Low rates are for centring.
- A **Joystick | Arrow buttons** switch, centred above it, swaps the joystick for four
  hold-to-move buttons at the top speed. Both fill the same square, so nothing below moves.
- **Keyboard arrows** drive too (hold one, or two for a diagonal, at the top speed; not while typing
  in a text box), and a game controller (§5.5.1).
- Driving pauses tracking. **"Automatically resume tracking after a move"** (a checkbox in the Drive
  tab) goes back to tracking the nudged spot when the stick is let go; without it, the card after
  STOP offers "Follow … again". Pause tracking shows the same card.
- Releasing always sends rate 0. A watchdog stops the motors if no update arrives within
  ~500 ms (lost touch events).

#### 5.5.1 Game controller
A cheap USB or Bluetooth game controller makes a great kid-friendly hand controller. It uses
the browser's **Gamepad API**, with no driver or install.

**Detection and the toolbar chip**
- Listen for `gamepadconnected` / `gamepaddisconnected` and poll `navigator.getGamepads()`
  every animation frame while the page is visible.
- Browsers only reveal a controller after a button is pressed (a privacy rule). So the
  connect dialog and Drive tab say "Got a game controller? Press any button on it."
- On connect, a **🎮 chip** appears in the toolbar with the controller's family name and a green
  dot ("🎮 Xbox"), plus a toast: "Controller ready. Right stick drives." It disappears when the
  controller disconnects. The chip opens the controller section of the **Drive tab**, where all
  controller setup lives.
- The family is guessed from the USB vendor ID in `gamepad.id` (Microsoft 045e → Xbox,
  Sony 054c → PlayStation, Nintendo 057e → Switch Pro) and can be changed in the Drive tab's
  controller section. Unknown controllers show as "Controller" with Xbox-style labels.
- Only controllers that report `mapping === "standard"` are supported. Chrome and Edge give
  Xbox, DualShock 4 / DualSense and Switch Pro controllers that layout; each one must be checked
  on the chosen laptop (USB and Bluetooth).

**Controller section in the Drive tab**
- Tabs: **Xbox · PlayStation · Switch Pro**, with the detected one preselected.
- A drawing of that controller, with each control labelled with its action and its own symbol
  (A/B/X/Y, ✕/○/□/△, B/A/Y/X).
- **Live test:** pressed buttons and stick positions light up on the drawing. This is handy
  for checking the controller works and for a child learning the controls. Motors don't move
  while the dialog is open.
- Buttons are mapped by **position, not by letter**. On Switch Pro the bottom button is labelled
  "B" and the right one "A" (the reverse of Xbox), and the dialog shows each controller's own
  letters.

**Controls**

| Control | Xbox | PlayStation | Switch Pro | Action |
|---|---|---|---|---|
| Right stick | R stick | R stick | R stick | **Drive the telescope.** Direction picks the axes; how far it's pushed picks the speed, 1 up to the current top speed. Deadzone ~15%. Letting go stops the motors. Driving pauses tracking |
| Left stick, up/down | L stick | L stick | L stick | **Zoom the map** (up = zoom in), only while the map follows the telescope. In Free and Device mode it does nothing (touch or mouse pans there) |
| D-pad up / down | D-pad | D-pad | D-pad | **Change eyepiece:** up = next shorter focal length (more zoom), down = longer (wider). Steps through the saved list sorted by focal length (7, 10, 12.5, 14, 17, 21 mm), with a toast "👁 10 mm · SV135 zoom". It records which eyepiece is in, like the 👁 menu |
| Bottom face button | A | ✕ | B | **Track:** same as **Point telescope here** in the tracking menu. Tracks this spot where the telescope points, or resumes after a pause; in Free mode it goes to the map centre, with the countdown |
| Right face button (suggested) | B | ○ | A | **STOP**: same as the big STOP button, and also cancels a countdown |
| Hold left shoulder | LB | L1 | L | **Slow:** top speed limited to 3 while held, for centring in the eyepiece |
| Hold right shoulder | RB | R1 | R | **Fast:** top speed 9 while held, for big moves |
| Neither shoulder | | | | Top speed = the Drive tab's "Top speed" slider |

- The current top speed shows next to the 🎮 chip while a shoulder button is held ("🐢 3" /
  "🐇 9").
- Left/right D-pad, the other face buttons, the triggers and Start/Options/+ are left free for
  later (go to the selected object, next "Tonight's best", night mode, and so on).
- **Safety:** the controller follows the same rules as the on-screen joystick. That means the
  500 ms watchdog and Sun and altitude limits; stop on disconnect, on the page going hidden
  and on window blur.
- **Optional:** a short rumble (`vibrationActuator`) on arrival after a go-to, where the
  controller supports it.

### 5.6 Sky map behaviour
- Follow modes:
  - **Free:** drag or pinch to explore; any drag switches to Free (a press that moves less than
    12 px is still a tap).
  - **Telescope:** map centred on the reticle. In the other modes the 🔭 map button is a wide **Back to
    the telescope**. It keeps the zoom, like the Map follows switch.
  - **Device:** the map follows the phone or tablet held up to the sky (orientation sensors);
    needs the iOS permission tap.
- Time "now" by default. A grown-up time slider ("what's up at 10 pm?") comes later.
- Layers: stars (magnitude limit grows with zoom), constellation lines and names, planets with
  phase and size, Moon with phase, deep-sky symbols, Milky Way band, horizon, ground and
  cardinal points, an altitude-limit dashed line, and an optional alt/az grid.
- Tap or click picks the nearest object within a radius. Tapping empty sky shows the nearest
  catalog object.
- In Free mode the eyepiece FoV is drawn twice: **red** where the telescope points, **grey** at
  the map centre (§5.3).
- When the red reticle goes under the toolbar or a side panel (or off screen), a red
  "🔭 telescope" arrow appears on the edge of the visible map area, pointing to it.
- Switching Free → Telescope **flies** the map back to the reticle (~0.9 s ease-out, chasing it if
  it's moving) instead of snapping. Selecting from the list flies to the object.

### 5.7 Eyepiece advisor
Inputs: scope (1000 mm f/9.8, 102 mm), the eyepiece list, and the object's angular size and type.
Eyepieces on hand:
- **SVBONY SV135 7–21 mm zoom**, AFOV 40° (at 21 mm) to 60° (at 7 mm): 48× to 143×, true field
  0.84° to 0.42°. This is the workhorse.
- **H12.5 mm**, 1.25" barrel (came with the thrift-store scope; "H" = Huygens, a simple old two-lens design;
  AFOV assumed ~40°): 80×, true field ~0.50°. Usable, but the zoom is sharper at the same
  power, so the advisor recommends zoom settings and only lists the H12.5 as an alternative.
- The app keeps a general warning for any eyepiece above ~204× (2× aperture), in case one is
  added later.
- No Barlow.
- The 👁 menu records which eyepiece is physically in; selecting an object never changes it
  (the app can't swap eyepieces). The recommendation is starred in the menu and shown as a static
  suggestion in the Info panel. The FoV circles use the eyepiece that's in.

| Situation | Suggestion |
|---|---|
| Point-like (stars, doubles, planets) | Planets: zoom fully in to 7 mm (143×). Stars: 21 mm to find, then zoom. Cap at 2× aperture (204×) |
| Extended object | Choose the focal length so the object fills ~55% of the true field (TFOV = AFOV ÷ mag) |
| Larger than the widest field (0.84°: the Pleiades, Andromeda, Beehive, Orion Nebula, Double Cluster) | "Too big to fit, even at 21 mm: look around to see more". The preview shows only the part that is in view, and its caption says so |

Show the magnification, the true field, the FoV circle on the map, and a **simulated eyepiece
view** drawn to scale (planets are enlarged, and the page says so). Real DSS imagery via Aladin Lite comes later.

### 5.8 Night mode
A red multiply overlay over the whole page tints the map, panels and emoji (proven in the mockup),
plus reduced brightness. One tap in the toolbar. The default can come on automatically after
sunset.

### 5.9 Ranking by sky darkness and the Moon
"Tonight's best" score = wow × (1 − sensitivity × sky penalty).
- **Sensitivity** per object comes from its surface brightness (OpenNGC gives magnitude and
  size): Moon, planets, bright stars and doubles ≈ 0; bright compact clusters low; large faint
  galaxies and nebulae high.
- **Sky penalty** = light pollution + Moon:
  - Light pollution from the location: **Automatic** (the default) reads David Lorenz's World Atlas
    of Artificial Night Sky Brightness (2025 data) at the location: brightness ratio → zenith
    mag/arcsec² → penalty (22 → ~0.03, 21 → 0.2, 20 → 0.42, 19 → 0.64, 18 → 0.87) and a name (Very
    dark / Country / Suburban / City). Setup can override it (City / Suburbs / Country / Very dark),
    e.g. at a dark site with no internet. The atlas states no licence; it is credited in Setup.
  - Moon: illumination × above-horizon, plus extra for objects within ~35° of it
    (astronomy-engine gives phase, position and rise/set).
- The Moon, Jupiter, Saturn and Venus have a tile whenever they are above the lowest height. Anything else
  must be above the lowest height (Setup) and more than a dot in the telescope (planets, clusters, nebulae,
  galaxies, wide doubles).
- Objects that score too low drop out of the tiles; the list keeps them, greyed, with the reason.
- Later: also add twilight (Sun altitude) and the cloud forecast from Open-Meteo.

## 6. Feature list and priorities

**MVP (first usable night):**
- [ ] Connect: Web Serial, FTDI-filtered picker, auto-reconnect, motor ping, practice mode
- [ ] Location and time: geolocation, ZIP, manual entry
- [ ] Sky map: stars to mag 6, constellations, planets, Moon, Messier list, horizon/ground,
      reticle, FoV circle, pan/zoom/pinch, tap to select
- [ ] Alignment: north & level, then 1–2 star wizard; Track this spot
- [ ] Go-to with countdown, STOP, Sun lockout and altitude limits
- [ ] Tracking (plan A or B, whichever the hardware supports)
- [ ] Joystick and arrow control; keyboard shortcuts
- [ ] Tonight's best (curated, kid facts), ranked by light pollution and Moon; searchable list
- [ ] Eyepiece advisor
- [ ] Night mode
- [ ] Simulated mount (also used for all development)

**v1 (polish):**
- [ ] PWA install plus offline cache of catalogs (service worker)
- [ ] Device-orientation follow and compass-assisted north
- [ ] Map picker (Leaflet), place search
- [ ] Wikipedia facts and pictures in the Info panel
- [ ] Game controller (§5.5.1): auto-detect + toolbar chip, controller section in the Drive tab for Xbox /
      PlayStation / Switch Pro, stick drive, map zoom, eyepiece cycling, track, speed hold
- [ ] Android experimental transport (WebUSB FTDI)
- [ ] OpenNGC full catalog with search

**Suggested extras (common in similar apps, good for kids):**
- [ ] **Observing log / sticker book**: earn a badge for each object seen (Moon, Jupiter's moons,
      Saturn's rings, Orion Nebula…). Builds motivation.
- [ ] **Tonight's tour**: a guided sequence of 5–8 objects with a short story each.
- [ ] **Sky conditions card**: sunset and darkness times, Moon phase and rise/set, cloud forecast.
- [ ] **"What will I see?"** realistic eyepiece previews (Aladin Lite / DSS).
- [ ] **Time slider** to plan ahead.
- [ ] **Park / Home**: return to north & level at the end, so tomorrow's setup is quick.
- [ ] **Battery reminder**: the GT eats AA batteries, and low voltage causes erratic slews.
      Suggest a 12 V supply.
- [ ] **Backlash and slew-limit settings** (grown-up section), motor firmware versions, test page
      link.
- [ ] **Constellation stories** (mythology) as a "fun fact" tab.
- [ ] **Daytime mode**: Moon, Venus and Sun safety lessons, and practice mode.
- [ ] **Language / units** (km vs miles) setting.

## 7. Storage, settings and offline

Everything lives in the browser on the device, per site origin. Nothing goes to a server.

| What | Where | Notes |
|---|---|---|
| Settings (location + label, eyepieces, map toggles, countdown, altitude limit, last connection type) | **`localStorage`**, one JSON object, versioned (`{v:1, …}`) for future migrations | Small, synchronous, survives restarts. Keys are prefixed with the app name, because every project on `iamlinsky.github.io` shares one origin and one storage area |
| Last alignment (pointing model + time + the mount's motor positions at save time) | `localStorage` | Reusable only while the mount stays powered and untouched; the app checks the motor positions on reconnect and offers "Keep last alignment?" or redo. Motor positions reset at power-off, so after a power cycle we use **Park → power off → next time start from home** |
| Observing log / sticker book (later) | **IndexedDB** | Grows over time, structured records |
| App code (HTML/JS/CSS/icons) | **Cache Storage** via a **service worker** (PWA) | Precached on first visit, so the app opens with no internet |
| Catalog data (stars, constellations, OpenNGC, curated JSON) | **Cache Storage**, cached on first fetch, kept as "cache first" | ~2–6 MB total. A "Download for offline" button in Setup prefetches all levels |
| Wikipedia summaries, map tiles, geocoding results | Cache Storage, "stale-while-revalidate", size-capped | Nice to have offline; not required |

- Call `navigator.storage.persist()` so the browser doesn't evict the cache under storage
  pressure. Chrome grants it to installed PWAs.
- Clearing site data in the browser wipes settings. Setup gets a small **Export / Import
  settings** (JSON file) option.
- Initial use will have internet (home Wi-Fi or a phone hotspot), so offline is v1 polish, not
  MVP. The data loaders are written cache-friendly from the start.

## 8. Architecture

```
src/
  nexstar/        protocol.js, transport.js   (exists: AUX framing + Web Serial)
  mount/          MountDriver interface → AuxMount (real) | SimMount (simulated)
                  goto(), move(axis, rate), stop(), getPosition(), track(target), events
  astro/          time & site, coordinate transforms, pointing model (alignment), wrappers
                  around astronomy-engine
  catalog/        loaders (d3-celestial JSON, OpenNGC CSV, curated.json), search index,
                  "tonight's best" ranking, eyepiece advisor
  sky/            canvas renderer, projection, hit-testing, input (pan/pinch/wheel),
                  device-orientation follow
  ui/             toolbar, left list, right panels, overlays, alignment wizard, theme
  app/            state store, settings persistence (localStorage), PWA service worker
```

- **Stack recommendation:** Vite + TypeScript + **Svelte 5** (small bundles, simple components)
  with `vite-plugin-pwa`. Deploy to GitHub Pages with a GitHub Actions workflow. The existing
  `src/nexstar/*.js` ports to TypeScript unchanged in logic.
- **What Node.js is for: build time only.** Vite (dev server + bundler), the TypeScript and
  Svelte compilers, the PWA/service-worker generator and the test runner all run on Node. The
  output of `npm run build` is a plain folder of static HTML, JS, CSS and assets. **Nothing runs
  on a server**, so it hosts on GitHub Pages as-is. A GitHub Actions workflow runs the build on
  each push and publishes it, so Node is only needed locally for development (live reload, tests).
  The no-Node alternative (plain ES modules like the current test bench) also works, but gives up
  type checking, components and the PWA tooling.
- **Tests:** Vitest for protocol, astro, pointing-model and eyepiece logic. Browser checks against
  SimMount. This needs **Node.js** installed (not present on Windows yet; WSL or `winget install
  OpenJS.NodeJS.LTS`).
- **SimMount:** models two axes with MC-like behaviour: rates 1–9 mapped to real GT speeds, fast
  and slow goto with acceleration, an optional deliberate misalignment (random az/alt offset and
  tilt) to exercise the alignment math, backlash, and an "unplug" fault. It also runs behind the
  real AUX protocol (a fake serial port) so the transport layer is tested too.

## 9. Milestones

1. **Skeleton:** Vite/Svelte app shell matching the mockup layout; settings store; SimMount;
   Pages deploy.
2. **Sky:** renderer with real data (stars, constellations, planets, Moon, Messier), time and
   location, pan, zoom and pick.
3. **Drive:** MountDriver over real AUX + SimMount; joystick; STOP; connection flow. *Hardware
   test night 1.*
4. **Align & go-to:** wizard, pointing model, countdown, safety limits, slew and arrival.
   *Hardware test night 2.*
5. **Track & advise:** tracking, eyepiece advisor, tonight's best, curated facts.
6. **Field polish:** night mode, PWA/offline, device orientation, gamepad, sticker book.

## 10. Open questions

Answered:
- Eyepieces: H12.5 mm Huygens (came with the scope; first read as "2 mm") and SVBONY SV135
  7–21 mm zoom (AFOV 40–60°).
  No Barlow.
- Name: keep a placeholder ("Sky Buddy" dropped).
- Settings: minimal, no lock; Save → inline Confirm / Cancel (no modal). Location and
  connection only in the toolbar.
- Stack: Vite + TypeScript + Svelte, Node for development only. The dev server runs only while
  `npm run dev` is running in a terminal (Ctrl+C stops it); nothing is installed as a service or
  left running in the background.
- Internet: available at first (Wi-Fi or hotspot).

Still open:
1. **Device:** Mac or Windows laptop (TBD). Either works in Chrome or Edge; not Safari.
2. **Child's age / reading level:** starting or early elementary (to confirm). Wording stays plain
   and short, not baby talk; few emoji in running text. No sound for now.
3. **Light-pollution licence:** the Lorenz atlas (chosen, §5.9) states no licence; ask the author
   before a wider release.
4. **The H12.5 mm's field of view:** any marking would refine its FoV circle (assumed ~40°).
