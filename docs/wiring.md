# Wiring: FT232RL USB-UART → NexStar 102GT hand-controller port

The hand controller (HC) jack on the mount is a **6P6C (RJ12) Celestron AUX-style bus**:
5 V TTL, 19200 baud 8N2, one shared **DATA** wire plus a **BUSY** handshake wire.
Two published designs agree on the pinout: the HBG3 AUX bus page and Ken Hutchinson's AS-GT PC
interface (2004), which plugs into the HC port of a GT-era mount. See [aux-protocol.md](aux-protocol.md).

> ⚠ **Pin 3 carries +12 V (the mount supply).** It must never reach the FT232 module.
> Measure your cable before connecting anything (step 1 below).

## Connector pinout

Pin numbers follow HBG3 / Hutchinson (accessory side, a 6P6C plug with the latch down and
contacts facing you, read left to right as 1→6). **Don't rely on this orientation or on wire
colours.** Phone cords are often "reversed" (1↔6, 2↔5, 3↔4), so identify the pins with a meter.

| Pin | Signal | Notes |
|---|---|---|
| 1 | n/c | unused |
| 2 | DATA ("TX") | tied to pin 4 **inside the mount** |
| 3 | **+12 V** | mount power out (for the HC). Do **not** connect to the FT232 |
| 4 | DATA ("RX") | same wire as pin 2 |
| 5 | GND | |
| 6 | BUSY ("DROP") | pulled up to ~5 V by the mount; pulled low by whichever device is talking |

## Step 1: identify the conductors with a multimeter

Cut one end off the RJ12 cable or use a 6P6C breakout. With **nothing** else connected:

1. **Mount OFF, continuity:** two conductors will beep or read a few ohms to each other. Those
   are **DATA** (pins 2 and 4). Use either one for DATA; you can tie both together on your side.
2. **Mount ON, DC volts against each conductor.** Find GND first: it's the one that reads ~+12 V
   against another conductor, with the meter's black lead on it.
   - **+12 V** (pin 3): ~12 V (less on AA batteries). **Insulate it and leave it unconnected.**
   - **BUSY** (pin 6): ~5 V (pulled up).
   - **DATA** (2/4): ~5 V or floating.
   - **n/c** (pin 1): 0 V / floating.
3. Write down the colour → signal mapping for your cable.

If you measure anything above 5.5 V on what should be DATA or BUSY, stop and re-check.

## Step 2: set up the FT232RL module

- Set the **interface-level jumper to 5V**. The bus is 5 V TTL, and VCCIO = 5 V keeps the FT232
  inputs and outputs at the bus levels.
- The module's **VCC pin is an output** (USB 5 V). Never connect it to the mount's +12 V.
- Header pins used: **GND, TX, RX, DTR, CTS**. RTS (top pad row) is an alternative to DTR.

## Option A: discrete parts (diodes + resistors), recommended for first tests

FT232 outputs are push-pull and idle HIGH. A diode with its **cathode (band) toward the FT232
pin** makes each output "pull-down only": it can pull the bus low, but it releases the line
(high-Z) when idle. That matches the bus requirement that idle devices tri-state.

```
 FT232RL module (5V jumper)                              Mount HC port (RJ12)

  TX  ──►|band├── 470Ω ──┐
         D1              │
  RX  ───── 1kΩ ─────────┼───────────────────────────────  DATA  (pin 2 and/or 4)
                         │
                       100kΩ (optional pull-up to module VCC 5V)

  DTR ──►|band├── 470Ω ──┐
         D2              │
  CTS ───── 1kΩ ─────────┴───────────────────────────────  BUSY  (pin 6)

  GND ───────────────────────────────────────────────────  GND   (pin 5)

  VCC  (leave unconnected, or only to the optional pull-up)      +12V (pin 3): NOT CONNECTED
                                                                 pin 1: NOT CONNECTED
```

`──►|band├──` = diode, **band (cathode) toward the FT232 pin**, anode toward the bus.

| Part | Value | Why |
|---|---|---|
| D1, D2 | Schottky (BAT85, BAT43, 1N5817) preferred; 1N4148 OK | lets the FT232 pull the line low but not drive it high. A Schottky's ~0.3 V drop gives a cleaner logic low than a 1N4148 (~0.7 V) |
| 470 Ω series | 470 Ω – 1 kΩ | limits current if two devices collide (HBG3 uses 470 Ω) |
| 1 kΩ on RX / CTS | 1 kΩ | protects the FT232 inputs |
| 100 kΩ pull-up | optional, ≥ 50 kΩ | defines DATA when idle. The FT232R RXD already has a ~200 kΩ internal pull-up. Don't go lower than ~50 kΩ or the MC can't pull the line low reliably (Wayne Holder) |

How it works:
- **RX** listens to DATA, so it hears the mount **and our own transmissions** (echo). The test
  page uses the echo to confirm the TX path and to know when the frame has fully left.
- **DTR** asserted (pin goes LOW) pulls **BUSY** low, which claims the bus.
- **CTS** reads BUSY so the software can wait for a free bus. It also lets you watch the MC claim
  the bus when it replies.

## Option B: 74HC125 tri-state buffer (more robust; Hutchinson's approach)

Use this if Option A shows marginal logic lows or framing errors. Power the 74HC125 from the
module's VCC (5 V) and GND, with a 100 nF decoupling cap.

```
 74HC125 gate 1:  A = FT232 TX     /OE = FT232 DTR   Y ── 470Ω ── DATA
 74HC125 gate 2:  A = GND          /OE = FT232 DTR   Y ── 470Ω ── BUSY
 FT232 RX  ── 1kΩ ── DATA
 FT232 CTS ── 1kΩ ── BUSY
 unused gates: tie A to GND and /OE to VCC
```

DTR asserted (low) enables both gates: BUSY is driven low and TX drives DATA actively. With DTR
released, both outputs are high-Z. Software is the same as Option A (BUSY via DTR).

## Bench self-test before plugging into the mount

With the RJ12 side **disconnected**:

1. Plug the module into USB and open the test page (see the README).
2. **Data echo test:** sends a frame and expects to receive it back on RX through D1 → DATA → RX.
3. **BUSY / CTS test:** asserts DTR and expects CTS to read the line low, then releases it.

Both should pass before you connect the mount.

> ⚠ **The echo test still passes with TX and RX swapped.** TX then reaches RX through the
> diode branch. But FT232 TX drives DATA high through the 1 kΩ resistor, so the mount can't
> pull the line low to reply: you see clean echoes and "no reply" from every address.
> Check that the diode goes to **TX** and the 1 kΩ to **RX**. This happened on the first bring-up.

**Hold DATA low (break)** and **Hold BUSY low** keep a line low so you can measure it with a
meter. With the mount connected and on, the held line should read well under 1 V against GND.

## Connecting to the mount

1. Mount **off**. Unplug the hand controller (it's missing anyway).
2. Connect GND, DATA and BUSY only. +12 V and pin 1 stay unconnected.
3. Plug in USB, open the page, connect.
4. Power the mount on and watch the log. Possible power-on chatter from the MCs is logged as RX.
5. Run **Probe AZM + ALT**. If you get version replies, you're talking to the motor controllers.

## Mount power

- Celestron's GT-family manuals give **12 V DC, 750 mA, tip positive**, or 8 × AA alkaline.
  Plug: **5.5 × 2.1 mm, centre positive** (a 2.5 mm pin fits loosely and drops out).
- A **regulated** 12 V supply rated **1.5 A or more** is plenty (twice the rating). Avoid
  unregulated wall warts: they can sit at 15 V or more with no load.
- Celestron's current adapter is the 18778 (2 A). The older 18772/18773 were 1.5 A.
  Sources: the 80GTL manual (manualsdir.com) and nexstarsite.com "Power Sources". No measured
  current for the 102GT itself has been found yet.

## Notes

- **Ground loops:** the module takes its ground from the PC. That's fine with a laptop on
  battery, or a mount on batteries or a floating 12 V brick. If the PC and mount are both on
  mains with earthed supplies, consider a USB isolator.
- **Power from the mount (future):** for a standalone or Bluetooth build, pin 3 (+12 V) can feed
  a 5 V regulator. Not needed for USB tests.
- **Android/tablet:** the same cable works where the browser supports Web Serial over USB-OTG.
  That's a requirements item to confirm.
