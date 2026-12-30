# First night with the app: test checklist

For the first hardware test of the real app (`src/`). Work through the daytime part first,
with the **lens cap on**. Write down anything odd and bring the notes back.

## Start it

```powershell
npm run dev
```

Open <http://localhost:5173> in **Chrome or Edge**. Press **Ctrl+C** in that terminal when you're
done. Nothing else runs in the background.

The star data comes from jsDelivr on the first load and is cached after that, so load the page
once with internet before going outside.

## Indoors / daytime (lens cap on)

1. **Location:** 📍 → *Use my location* or a ZIP code.
2. **Setup tab:** check *Optics = NexStar 102GT*. Pick the eyepiece that's in from the 👁 menu.
3. **Connect:** Connect → pick *FT232R USB UART*. Expect "Motors answered ✓ (AZM v5.21, ALT v5.21)".
4. **Drive tab:**
   - Joystick up = tube up; right = clockwise seen from above.
   - Releasing stops the motors. So do the arrow keys and **Space / Esc**.
   - Watchdog: start a move, then click into another window. It should stop within about half a
     second.
5. **Go-to is switched off in daylight on purpose.** Check two things in the comms test bench
   instead (<http://localhost:5173/tools/aux-test/>, same server):
   - **STOP during a fast GoTo:** start *GoTo abs (fast)* 40° on AZM, then press STOP. The app's
     STOP sends the same command (MOVE rate 0). **It must stop the go-to.** If it doesn't, don't
     use go-to tonight.
   - **Crossing north:** from AZM ≈ 10°, *GoTo abs (fast)* to 350°. Does it go the short way
     (20°) or all the way round (340°)? Watch the cable. The app assumes the short way: its cable-wrap
     prediction and "Unwrap" route depend on it.
6. Pull the USB cable while moving at a low rate: the app should say it lost the telescope.
   **The motor keeps running** (that's the mount, not the app), so the power switch is the
   real emergency stop.

## At night

7. **Align** (🎯 in the toolbar, or it opens after connecting):
   1. Level the tripod, point the tube **north** and **level**, then press *It points north and level*.
   2. Pick star 1 → *Go there* → centre it with the joystick (finder first, then the eyepiece at
      speed 2–3) → *It's in the middle!*
   3. Same for star 2, far from the first.
   4. Note the numbers on the *Aligned!* card: north off, level off, tripod tilt.
8. **Go-to:** pick the Moon, Saturn, the Pleiades and M42 → *Go to it!*. For each one: is it in
   the 21 mm view (≈ 0.84°)? Roughly how far off?
9. **Tracking:** after a go-to, watch for about 5 minutes at 21 mm, then at 7 mm. Does it drift
   out? Which way? The default tracking makes a small slow go-to every 2 s, so expect tiny steps.
10. **Optional, experimental:** Setup → *Test the rate command* (AZM turns about 4°). Write down
    the result. If it says about 1.000°/s, try *Variable rate* tracking and compare it with the
    default.
11. **Track this spot** (Drive tab): nudge something to the middle by hand, press it, and check
    it stays.
12. **Point telescope here:** switch the map to *Free*, drag to something, then tracking chip →
    *Point telescope here*.

## Bring back

- Alignment numbers, and how far each go-to landed.
- Tracking drift: how long it stayed in the 21 mm and 7 mm views.
- Results of the STOP-during-go-to and the crossing-north checks.
- The *Test the rate command* result.
- Anything confusing for the child.

## Not in this version yet

Game controller, offline install (PWA), automatic light-pollution data (Setup has a manual sky
darkness setting), automatic reconnect, Wikipedia facts, phone/tablet layout.
