# Celestron NexStar AUX bus protocol notes

A working summary for controlling a NexStar 102GT mount directly, without its hand controller.
The **Confidence** column marks what is confirmed by a source or capture versus commonly cited.
Update it as we verify things on the real mount.

## Sources reviewed

| Source | What it gave us |
|---|---|
| Mark Lord, *The Celestron Nexstar AUX Bus* (rtr.ca/hbg3/aux_bus.html) | Pinout, electrical behaviour (tri-state, BUSY line, series resistors), 19200 8N2, framing, checksum, retry policy |
| Ken Hutchinson, *A Homebrew PC Interface For The Celestron AS-GT Mount* (2004, ea4su.org PDF) | Schematic for the **HC port of a GT-era mount**: pin 1 unused, 2 data out, 3 +12 V, 4 data in, 5 GND, 6 "DROP" (BUSY); 74HC125 tri-state buffers, 100 k pull-ups; NexRemote talks to the mount through it with no HC |
| Wayne Holder, *NexStar Direct Telescope Mount Control* (+ "revisited") | Arduino driving a GT-series mount over AUX: diode + ≥50 k pull-up on DATA, open-collector SELECT (= BUSY), captured frames, commands 0x01/02/04/17/24/25/FE |
| INDI `celestron_aux` driver page | Confirms AUX = 5 V TTL, 19200, half-duplex with echo; **never** connect RS-232 ±12 V levels; HC should be disconnected while driving the bus |
| indigo-astronomy/libnexstar | HC serial protocol (9600, ASCII) and the `P` pass-through: shows the MC commands 0x06/07 (variable rate), 0x10/11/40/41 (backlash), 0x46/47 (autoguide rate) |
| Mraanderson/HBG3 | Mirror of HBG3 docs and firmware. HBG3 should be plugged in **before** powering the mount |

Not yet read: the Andre Paquette *NexStar AUX Command Set* PDF, the canonical command list.
Several "reported" entries below come from it second-hand.

## Physical / electrical

- 6P6C connector. Pins (accessory numbering): 1 n/c, 2 DATA, 3 +12 V, 4 DATA, 5 GND, 6 BUSY.
  Pins 2 and 4 are joined inside the mount.
- 5 V TTL. Every device **tri-states** DATA and BUSY when idle. BUSY is gently pulled high.
- Devices use 100 Ω – 47 kΩ series resistors (470 Ω – 1 k works best) to survive collisions.

## Serial and bus access

- **19200 baud, 8 data bits, no parity, 2 stop bits.** Hutchinson didn't state framing; HBG3 and
  Wayne's original code use 8N2.
- To transmit: check BUSY is high → drive BUSY low → wait ~50 µs → send frame → release BUSY.
- Because TX and RX share one wire, **every device hears its own bytes** (echo).
- The addressed device then claims BUSY and replies, usually within a few ms. Wayne waited up
  to ~50 ms.
- No reply or a collision: **retry after ≥ 100 ms, up to ~5 times** (HBG3).
- Don't poll position too fast (Wayne). Start at ~2–5 Hz.

## Frame format

```
3B  LEN  SRC  DST  CMD  DATA[0..10]  CHK
```

- `LEN` = count of SRC..DATA (= 3 + data bytes), range 0x03–0x0D.
- `CHK` = two's complement of the 8-bit sum of LEN..last DATA byte (LEN + … + CHK ≡ 0 mod 256).
- Replies swap SRC/DST and repeat CMD. A plain ack has no data (some MCs return `01`).

Captured examples (Wayne Holder, HC = 0x0D):

```
3B 04 0D 11 24 09 B1   HC → ALT  MOVE_POS rate 9
3B 04 11 0D 24 01 B9   ALT → HC  ack
```

## Device addresses

| Addr | Device | Confidence |
|---|---|---|
| 0x10 | AZM / RA motor controller | confirmed (Wayne, libnexstar) |
| 0x11 | ALT / DEC motor controller | confirmed |
| 0x0D | NexStar+ HC | confirmed (capture) |
| 0x04 | original NexStar HC (probably a GT-era HC) | reported |
| 0x01 | main board | reported |
| 0x0E | StarSense HC | reported |
| 0x12 | focuser | reported |
| 0x20 | PC / NexRemote / apps | reported. **Default source address for this project** |
| 0xB0 | GPS | reported |
| 0xB2 | RTC (CGE/AVX) | libnexstar |
| 0xB5 | WiFi adapter | reported |

## Motor-controller commands

Position = **24-bit unsigned fraction of a revolution**, MSB first: `0x000000` = 0°,
`0x400000` = 90°, `0x1000000` wraps to 0°. Resolution ≈ 0.077 arcsec.

| Cmd | Name | Payload → | ← Reply | Confidence |
|---|---|---|---|---|
| 0x01 | GET_POSITION | – | 3-byte position | confirmed |
| 0x02 | GOTO_FAST | 3-byte position | ack | confirmed |
| 0x04 | SET_POSITION | 3-byte position (no motion) | ack | confirmed |
| 0x05 | GET_MODEL | – | model bytes | reported |
| 0x06 | SET_POS_GUIDERATE | rate (2 or 3 bytes; units TBD, used for tracking) | ack | libnexstar (2-byte, ¼ arcsec/s) / reported (3-byte) |
| 0x07 | SET_NEG_GUIDERATE | as above | ack | as above |
| 0x10 / 0x11 | SET_POS / NEG_BACKLASH | 1 byte 0–99 | ack | libnexstar |
| 0x13 | SLEW_DONE | – | 1 byte: 0xFF done, 0x00 moving | **confirmed on 102GT** (2026-12-28) |
| 0x17 | GOTO_SLOW | 3-byte position | ack | confirmed |
| 0x24 | MOVE_POS | 1 byte rate 0–9 (0 = stop) | ack | confirmed |
| 0x25 | MOVE_NEG | 1 byte rate 0–9 (0 = stop) | ack | confirmed |
| 0x40 / 0x41 | GET_POS / NEG_BACKLASH | – | 1 byte | libnexstar |
| 0x46 / 0x47 | SET / GET_AUTOGUIDE_RATE | 1 byte (0–255 ≈ 0–99 %) | ack / 1 byte | libnexstar |
| 0xFE | GET_VERSION | – | 2 bytes major.minor (some send 4) | confirmed |

Wayne's measurements on a GT: fast GOTO ≈ 2.8°/s, ending a few hundredths of a degree short;
slow GOTO is about 5× slower and lands exactly. The HC moves at rate 9 on button press and sends
rate 0 on release. **A MOVE runs until it gets a stop.**

On our 102GT (2026-12-28, MC v5.21), on AZM:
- A **slow** GOTO of +10° ended at **10.007°** (0.007° past), and SLEW_DONE reported done after
  **20.5 s** (≈ 0.5°/s).
- A **fast** GOTO of 40° took **15 s** (≈ 2.7°/s).

That's the same ≈ 5:1 ratio and fast speed as Wayne's figures.

## Open questions to settle on the 102GT

1. Does the 102GT HC port follow this pinout? (Measure. Hutchinson's AS-GT design suggests yes.)
   **Yes (2026-12-28):** +12 V on pin 3 against GND on pin 5, about 5 V on DATA and BUSY, and the
   MCs answer through pins 2/4 (DATA) and 6 (BUSY).
2. Do the MCs answer GET_VERSION? What versions are they?
   **Yes (2026-12-28): AZM 0x10 and ALT 0x11 both report v5.21.**
3. Which physical direction is MOVE_POS on each axis? Is ALT position 0 at power-on, or arbitrary?
   **Partly answered (2026-12-28):** MOVE_POS on ALT raises the tube. MOVE_POS on AZM turns the
   mount clockwise seen from above (east→south→west, the same sense as azimuth). At power-on
   ALT reads 0.000° and AZM 359.999° (0 minus a count or so), so both start at about 0, wherever
   the mount happens to point. Low rates work: they're too slow to see by eye (rates 1–5 are about
   2–32× sidereal, and the gears have slop), but position polling shows them moving.
4. Which source address does the MC accept? 0x20 is expected to work; try 0x04 / 0x0D if not.
5. Is 8N1 tolerated as well as 8N2? (Affects framing errors only.)
6. Tracking: which guide-rate command and units does this MC firmware accept? (Phase 2.)
7. Does the MC chatter on power-up, or expect a periodic keep-alive from an HC?
