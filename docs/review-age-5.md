# Review: is this usable by a 5-year-old with a parent?

Written on 28 Dec 2026, after the open issues were fixed (pull requests #15 and #21 to #24).
Four reviewers each took one angle: what the child sees and touches, the parent's night from
start to finish, stability and safety in the code, and what would make the first night fail. This
page is the ranked result. It is a proposal for the two owners to accept, change or drop.

**What "5 years old" changes.** The plan was written for "starting or early elementary school" and
lists the age as an open question. A 5-year-old mostly cannot read, cannot wait, presses things
for fun, and is thrilled by the Moon and bored by a faint smudge. So pictures and a voice have to
carry the meaning, there has to be one obvious thing to press, and the first night has to be short
and has to include the Moon.

Each item has a status:

- **Built**: done on the `age-5` branch, in the mock-up, the transport code, the test bench or the
  docs. One commit per item, so any of them can be dropped.
- **Proposed**: a design decision for the owners. Nothing was built.
- **Needs the mount**: can only be answered or tested with the hardware.

Nothing on this branch was tested on the real telescope or with a real child.

## 1. Safety and stability

1. **STOP must always work. Built.**
   - Mock-up: STOP acts the moment it is pressed, also with another finger on the screen. It sits
     above every overlay, including the countdown, and it is the biggest thing in the toolbar.
   - Transport: `stop()` now always answers within 4 s, even when the USB adapter hangs. A STOP is
     transmitted even when the bus stays busy; before, it could give up without sending anything.
   - Test bench: a STOP goes to both axes first on every connect, and after a move that was never
     acknowledged.
2. **Nothing stops a manual move when the laptop can't send.** The mount keeps a MOVE going until
   it is told to stop. A frozen page, a sleeping laptop, a crashed browser or a pulled cable all
   leave the motors running, and the planned 500 ms watchdog runs inside the same page.
   - **Built:** the plan no longer says "if the cable is pulled, everything stops". The parent's
     checklist says that the mount's power switch is the real emergency stop.
   - **Proposed, for issue #3:** drive with MOVE only at slow rates, and make faster driving a
     chain of short go-tos that end by themselves, renewed while the stick is held. Run the serial
     port and the watchdog in a Web Worker, so that a frozen page can't freeze the watchdog. A
     small microcontroller in the cable is the only design that covers every case.
   - **Needs the mount:** pull the USB plug during a slow move and see what the motors do. Check
     that MOVE 0 stops a go-to that is under way: the whole STOP design relies on it.
3. **Be truthful about the Sun.**
   - **Built:** Setup no longer says that the telescope "will never point near the Sun". It says
     that the app won't send it there, that the app can't stop a hand or the joystick, and that
     the lens cap stays on in daytime.
   - **Proposed:** every session the parent confirms "Is it dark outside?", apart from the clock.
     In daylight the joystick is locked behind a parent's press-and-hold. The Sun is checked
     during joystick moves and tracking too, not only for go-tos.
4. **Never say "motors are off" without proof. Proposed** for the real app: show "Stopped" only
   when both axes acknowledge, otherwise a full-screen "Switch the telescope off". The transport
   now reports this truthfully.
5. **Give the mount's body numbers. Needs the mount.** Measure where the tube meets the tripod and
   how far the cable allows the mount to turn, and apply both limits to every move.
6. **Notice a lost alignment. Proposed.** After a power blip both position counters read about 0,
   which looks like "north and level". Block go-to until the parent has aligned again.

## 2. The child's path

7. **"Go to it!" is always on screen. Built.** On a 1366 × 768 laptop it was below the fold for
   almost every object. It is now pinned to the bottom of the panel, 76 px high, with the
   object's picture on it.
8. **The page talks. Built.** It says the object's name and one short sentence, counts down aloud,
   says "It's moving. Hands behind your back", says when it has arrived, and says "Stopped". STOP
   cuts off any sentence. A button turns the sound off.
9. **The Moon first, and fewer tiles. Built.** The Moon and bright planets get a tile whenever the
   telescope can reach them. Single stars, which are only a dot in any telescope, don't. At most
   six tiles.
10. **Honest pictures. Built.** The eyepiece picture shows the Moon's phase and craters, a small
    Saturn with a thin ring, and faint galaxies as faint grey smudges. An object that is too faint
    tonight has no green button; a small "Try anyway" is there for the parent.
11. **Facts a 5-year-old can hear. Built.** Every object has one sentence of at most ten words
    about what the child will see. The longer fact stays below for the parent. Several facts were
    wrong or frightening and are corrected. They were written from memory, not looked up: please
    read them once.
12. **The move takes as long as it really will. Built.** The mock-up moved nine times faster than
    the mount. It now uses the measured speed, with a rocket, a progress bar and the seconds left.
    Moon to Saturn takes about a minute.
13. **Arriving is a step. Built.** A card stays until it is answered: "I saw it!" gives the
    object a star and offers the next one; "I can't see it" walks the parent through lens cap,
    eyepiece, focus, finder and joystick.
14. **After STOP, one big button to carry on. Built.** A child will press STOP for fun, and that
    also ends tracking.
15. **Accidental presses are harmless. Built.** A wobbly tap is still a tap. Two taps on one spot
    can't save settings. A labelled "Back to the telescope" button also resets the zoom.
16. **A kid's screen and a grown-up's screen. Proposed.** This is the largest step. The child's
    screen keeps four to six big picture cards, Go, STOP and the arrival step. Search, filters,
    the full list, connection, alignment, eyepieces and Setup move to the parent's screen behind a
    press-and-hold. Items 7 to 15 are steps toward it.
17. **Simpler driving. Proposed.** A drag joystick is hard for a small hand, and harder on a
    trackpad. Offer four big hold-to-move arrows at a slow speed, and consider moving the game
    controller from "v1" to the first version.

## 3. The parent's night

18. **Start with the Moon. Built.** The wizard's first target is the Moon when it is up: a parent
    can't mistake it, and it is the child's first look. The target steps now work in the mock-up,
    on a card beside the map, with "I can't find it" and "It's behind a tree" as ways out.
19. **A one-page checklist for the grown-up. Built** as a draft: `docs/first-night-checklist.md`.
20. **Pick the night.** The Moon is below the horizon in the early evening until about 10 January.
    From 12 to 17 January 2027, at 6:30 PM near Philadelphia, it is 33° to 69° up and 22% to 73%
    lit, with Saturn about 46° up. **Proposed** for the real app: a "good first nights" finder and
    a cloud check.
21. **Tracking has to work before the first night. Needs the mount.** The commands for it are
    still unverified. Without tracking, Saturn crosses the 7 mm view in about two and a half
    minutes, which is less than one child's turn at the eyepiece.
22. **Ways back from small accidents. Proposed.** A "Something's wrong" button with picture
    choices; keeping the laptop awake while connected; picking up after a reload with one tap;
    writing the saved positions back after a power loss.
23. **Work with no Wi-Fi in the garden. Proposed.** The plan loads the sky from the internet and
    leaves offline use for later, which contradicts its own fourth principle. Ship the basic sky
    with the app and move the service worker into the first version.
24. **Shorter waits. Proposed.** Move both axes at once, order the tiles by travel time as well,
    and send only the newest joystick value.

## Questions that only the owners can answer

- Does the telescope have a 90° star diagonal, and how high is the tripod? Together they decide
  whether a 5-year-old can reach the eyepiece, and whether a step stool is needed.
- Does the laptop have a touch screen? Is there a game controller in the house?
- Which design for issue #3?

## What nobody has checked

- Anything on the real mount, with a real adapter, or through a real laptop sleep.
- Anything with a real child, a real touch screen or a real trackpad.
- Whether the laptop has a voice that works without the internet.
- The corrected facts against a reference.
