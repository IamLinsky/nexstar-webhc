# Camera self-test for tracking (development only): plan

**Status: plan only, nothing built.**

Use the **QHY miniCAM8** at the telescope's prime focus as a measuring instrument while we
develop tracking. It's a dev tool. It is **not** part of the kids' app, and it doesn't ship to
GitHub Pages.

## 1. Goal

Answer, with numbers instead of eyeballing an eyepiece:

1. **Rate units:** what do the guide-rate commands `0x06`/`0x07` actually do on MC v5.21?
   This is open question 6 in [aux-protocol.md](aux-protocol.md). We need the units and byte
   count, and how accurate a commanded rate really is.
2. **Tracking quality:** how far does a star drift while the app tracks it, in arcsec per
   minute, split into alt and az? That covers the alt-az rate model, update cadence, and
   backlash on direction reversals.
3. **Later (optional):** **GoTo accuracy**, meaning how far a target lands from the frame
   centre after alignment and a GoTo. This needs plate solving (§6, M4).

## 2. What the camera gives us

| | Value | Source |
|---|---|---|
| Sensor | Sony IMX585, 3856 × 2180, 2.9 µm pixels, USB 3.0, 1.25" nose | QHY announcement; retailers |
| Plate scale at 1000 mm | 206.265 × 2.9 / 1000 ≈ **0.60″/px** | computed |
| Field of view | ≈ **38′ × 22′** (0.64° × 0.36°) | computed |
| Sidereal motion in the frame | 15.04″/s × cos δ ≈ up to **25 px/s**, so a star crosses the short side in about 1.5 min untracked | computed |
| Centroid precision | about 0.1 px on a decent star, so roughly **0.1″** per frame. Seeing (2–4″) dominates, so average over frames | rule of thumb |

That's far finer than any eyepiece test, and the frame is wide enough that a rough GoTo still
lands the target in it.

## 3. Current state on this laptop

- The camera enumerates as `USB\VID_1618&PID_0587` "WestBridge" on port 5, **error code 28
  (no driver)**. 0x1618 is QHYCCD. "WestBridge" is the camera's firmware loader. The QHY
  driver uploads the firmware, and the camera then re-enumerates under its real ID.
- **Prerequisite, done by the owner:** install QHY's **All-in-One** system driver pack from
  qhyccd.com, then replug. The pack also brings `qhyccd.dll` (the SDK) and EZCAP_Qt to
  confirm the camera works.

## 4. Options considered

| Option | Work | Verdict |
|---|---|---|
| **A. Python helper over `qhyccd.dll` (ctypes) + local HTTP** | ~200 lines Python + numpy | **Recommended.** Python is already on the machine (the static server); the SDK sequence is short and documented; numpy does centroids easily |
| B. ASCOM driver + ASCOM Remote (Alpaca REST) | Install only, no code | Fallback. Zero code, but an extra install, CORS setup, and slow JSON image transfer. Fine if A's ctypes binding fights us |
| C. WebUSB straight from Chrome | Reimplement QHY's USB protocol + FX3 firmware upload | Rejected. Undocumented and large, and the Windows driver claims the device anyway |
| D. Node native addon | Native build toolchain | Rejected. Heavier than A for no gain |

## 5. Design (option A)

```
Chrome page: tools/track-test/      ── fetch ──►   Python helper: tools/cam-helper/
  - drives the mount via AuxBus            http://127.0.0.1:8100       - qhyccd.dll via ctypes (WinDLL)
    (same transport as the test bench)                                 - exposes frames + centroids
  - plots drift, fits rates                                            - started by hand, stopped after use
```

Keep the mount control in the browser so tracking code under test is the **real** transport and
(later) the real app's tracking module. The helper only does camera work.

### 5.1 Helper (`tools/cam-helper/camhelper.py`)

- **Load:** `ctypes.WinDLL('qhyccd.dll')` (the SDK uses stdcall on Windows). Declare
  `argtypes`/`restype` for every call we use.
- **SDK sequence:** `InitQHYCCDResource` → `ScanQHYCCD` → `GetQHYCCDId` → `OpenQHYCCD` →
  `SetQHYCCDStreamMode(0)` (single frame) → `InitQHYCCD`. Then set exposure, gain,
  16-bit transfer, bin and ROI. For each frame: `ExpQHYCCDSingleFrame` →
  `GetQHYCCDMemLength` → `GetQHYCCDSingleFrame`. On exit: `CloseQHYCCD` →
  `ReleaseQHYCCDResource`.
- **HTTP** (stdlib `http.server`, bound to 127.0.0.1, CORS for `http://localhost:8000` only):

  | Endpoint | Does |
  |---|---|
  | `GET /info` | camera id, sensor size, pixel size, current settings |
  | `POST /settings` | `{exposure_ms, gain, bin, roi}` |
  | `GET /frame?fmt=png` | one exposure, stretched 8-bit PNG for display |
  | `GET /measure` | one exposure → `{t, x, y, flux, fwhm, snr}` of the brightest blob (sub-pixel centroid), with `t` = mid-exposure time |

- **Centroid:** subtract median background, threshold at about 5σ, take the brightest
  connected blob, intensity-weighted centroid in a box around it. Report `snr` so the page can
  reject bad frames (clouds, a blob that hit the edge).
- **Dependencies:** Python 3 + numpy (`pip install numpy`). PNG via a tiny encoder or Pillow.
- **Lifecycle:** run in a terminal only while testing, then Ctrl-C. Same rule as the dev server:
  nothing left running in the background.

### 5.2 Page (`tools/track-test/`)

Plain ES modules like the test bench. It reuses `src/nexstar/transport.js`.

1. **Connect** the mount (Web Serial) and the helper (`/info`).
2. **Live view:** a PNG every few seconds, with the centroid marked. Used for focusing and
   centring.
3. **Calibrate axes:** nudge AZM+ then ALT+ for a fixed time at a fixed rate, measure the
   centroid shift, and derive the 2×2 matrix from image px to (alt, az) arcsec. That covers
   camera rotation and any mirror flip. Repeat in reverse to measure **backlash** per axis.
4. **Run a test** (below): sample `/measure` every N s, plot x/y and alt/az drift against time,
   least-squares fit drift rate (″/min) and RMS scatter, and export CSV.
5. **Safety:** the same rules as everywhere: STOP always visible, Space/Esc stop, the Sun
   check, and the motor watchdog.

## 6. Test procedures

### T1 Indoors / daytime: rate check against a fixed target (no stars needed)

- Target: an artificial star, a white LED behind a pinhole (about 0.5 mm) across the longest
  room or down a hallway, or a distant fixed point outdoors. **Never anywhere near the Sun**:
  lens cap rules still apply outdoors in daytime.
- Command a known rate on one axis (e.g. a guide rate meant to be 1× sidereal), and the fixed
  target drifts across the frame at exactly the rate the mount turns. Fit px/s → ″/s →
  compare with the command.
- Sweep a few commanded values on both axes and both directions. That pins down the units and
  byte format of `0x06`/`0x07` and the MOVE rates 1–5. **This answers open question 6 without
  waiting for a clear night.**
- **Focus:** a 1000 mm scope focusing at distance d needs about f²/d of extra back focus:
  ≈ 33 mm at 30 m, ≈ 100 mm at 10 m. It may not reach focus indoors. That's fine: a defocused
  disc still gives a good centroid, as long as it isn't clipped.

### T2 On sky: tracking error

- After alignment, GoTo a bright star 30–60° up, start tracking, centre it, then log
  `/measure` every 2–5 s for 10–20 min.
- Result: drift in alt and az (″/min), periodic error (look for a period in the residuals),
  and any jump when an axis reverses direction (backlash).
- Repeat at a few altitudes and azimuths. Alt-az rate errors depend on position, and the
  test near the zenith is the worst case.
- Acceptance target for a kid's scope: the object stays in the **21 mm field** (≈ 0.84°) for
  several minutes, and in the 7 mm field (≈ 0.4°) for at least about a minute. The camera
  frame (0.64° × 0.36°) is about the size of the 7 mm field.

### T3 Later: GoTo accuracy (needs plate solving)

- Add ASTAP (free, offline, Windows CLI) to the helper: `/solve` returns the frame-centre
  RA/Dec. GoTo error = solved centre − target.
- This also allows an automatic "where am I pointing" check during alignment development.
  Not needed for the tracking work.

## 7. Milestones

| | Deliverable | Done when |
|---|---|---|
| M0 | Owner installs the QHY All-in-One driver | The camera shows as a QHY device in Device Manager and EZCAP shows an image |
| M1 | `camhelper.py`: open camera, `/info`, `/frame` | A PNG of the room appears in the browser |
| M2 | `/measure` centroid + the page's live view and logging | Centroid of the LED pinhole is stable to < 0.2 px with the mount still |
| M3 | Calibrate + T1 rate sweep | Units of `0x06`/`0x07` written into aux-protocol.md |
| M4 | T2 on sky | Drift numbers recorded; they feed the real app's tracking design |
| M5 | Optional: ASTAP `/solve` + T3 | GoTo error measured |

## 8. Hardware notes and risks

- **Balance and clutches:** the miniCAM8 with its built-in filter wheel is heavier than an
  eyepiece. Rebalance the tube in its dovetail, and check that the GT's alt drive doesn't
  slip or stall under the load. A heavy rear end changes the drive load, so tracking results
  with the camera may be a little worse than with an eyepiece.
- **Power:** the camera images over USB. Its cooler needs a separate 12 V supply. Not needed
  for these tests: run it uncooled, and don't load the mount's 1.5 A supply with it.
- **USB:** the mount cable (FTDI) and the camera both on the laptop. Use a USB 3 port for the
  camera; keep cables strain-relieved so a tracking move can't yank them.
- **SDK binding risk:** ctypes signatures for the DLL are untested. Check against the SDK's
  `qhyccd.h`. If it gets stuck, fall back to option B (ASCOM + Alpaca).
- **Driver packs change PIDs:** the camera re-enumerates after the firmware upload. Expect a
  different PID once the driver is installed.

## 9. Open questions

1. Which way does the tube need to go for focus with the camera? Do we need an extension tube
   or a 1.25" adapter, and does the 102GT focuser have enough travel?
2. Will the helper and the page ever run on the Mac, or only on this Windows laptop? QHY has a
   macOS SDK (`libqhyccd.dylib`), so a ctypes helper could be made to work there too.
3. Keep `tools/track-test/` in this repo, or in a separate dev-only folder that's excluded from
   the Pages build?

## Sources

- QHY miniCAM8 announcement (atscope.com.au PDF) and retailer listings (astroshop.eu): IMX585,
  3856 × 2180, 2.9 µm, USB 3.0.
- QHYCCD SDK API manual (qhyccd.com, `QHYCCD SDK API MENU_EN.pdf`) and the C# example
  ("Use QHYCCD.DLL in C#"): call sequence, stdcall on Windows.
- Python ctypes example for the QHY SDK on Linux (rkblog, "Scripting machine vision and
  astronomical cameras in Python").
