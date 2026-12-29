// [App name] — clickable UI MOCKUP. Not the real app.
// Fixed time/location, hand-entered approximate positions, simulated mount.
// Purpose: evaluate layout, flows and wording before writing functional code.

const $ = (id) => document.getElementById(id);
const D2R = Math.PI / 180, R2D = 180 / Math.PI;

// ---------------------------------------------------------------- mock site/time
const SITE = { lat: 40.0, lon: -75.2 }; // Philadelphia-ish
const WHEN = Date.UTC(2026, 11, 27, 3, 0, 0); // 26 Dec 2026 22:00 EST

function lstDeg(ms, lon) {
  const d = ms / 86400000 + 2440587.5 - 2451545.0;
  return (((280.46061837 + 360.98564736629 * d + lon) % 360) + 360) % 360;
}
const LST = lstDeg(WHEN, SITE.lon);
function radecToAltAz(raH, decD) {
  const ha = (LST - raH * 15) * D2R, dec = decD * D2R, lat = SITE.lat * D2R;
  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
  const alt = Math.asin(sinAlt);
  const y = -Math.cos(dec) * Math.sin(ha);
  const x = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(ha);
  return { alt: alt * R2D, az: ((Math.atan2(y, x) * R2D) + 360) % 360 };
}
// Where something is, for the child ("35° up · SE") and for the "Grown-up details" expanders.
const compassDir = (az) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8];
const plainPos = (p) => `${Math.round(p.alt)}° up · ${compassDir(p.az)}`;
const exactPos = (p) => `Altitude ${p.alt.toFixed(1)}° · Azimuth ${p.az.toFixed(1)}°`;

// ---------------------------------------------------------------- mock data
// Bright stars [name, RA h, Dec °, mag]
const STARS = [
  ['Betelgeuse', 5.919, 7.407, 0.5], ['Rigel', 5.242, -8.202, 0.13], ['Bellatrix', 5.418, 6.35, 1.64],
  ['Mintaka', 5.533, -0.299, 2.23], ['Alnilam', 5.603, -1.202, 1.69], ['Alnitak', 5.679, -1.943, 1.74],
  ['Saiph', 5.796, -9.67, 2.07], ['Meissa', 5.585, 9.934, 3.39], ['Aldebaran', 4.599, 16.509, 0.86],
  ['Elnath', 5.438, 28.608, 1.65], ['Castor', 7.577, 31.888, 1.58], ['Pollux', 7.755, 28.026, 1.14],
  ['Alhena', 6.629, 16.399, 1.93], ['Sirius', 6.752, -16.716, -1.46], ['Mirzam', 6.378, -17.956, 1.98],
  ['Adhara', 6.977, -28.972, 1.5], ['Wezen', 7.14, -26.393, 1.83], ['Procyon', 7.655, 5.225, 0.34],
  ['Gomeisa', 7.453, 8.289, 2.9], ['Capella', 5.278, 45.998, 0.08], ['Menkalinan', 5.992, 44.947, 1.9],
  ['Mirfak', 3.405, 49.861, 1.79], ['Algol', 3.136, 40.956, 2.1], ['Schedar', 0.675, 56.537, 2.24],
  ['Caph', 0.153, 59.15, 2.28], ['Navi', 0.945, 60.717, 2.15], ['Ruchbah', 1.43, 60.235, 2.68],
  ['Segin', 1.907, 63.67, 3.35], ['Alpheratz', 0.14, 29.09, 2.06], ['Mirach', 1.162, 35.62, 2.07],
  ['Almach', 2.065, 42.33, 2.1], ['Markab', 23.079, 15.205, 2.48], ['Scheat', 23.063, 28.08, 2.42],
  ['Algenib', 0.22, 15.18, 2.83], ['Dubhe', 11.062, 61.75, 1.79], ['Merak', 11.031, 56.38, 2.37],
  ['Phecda', 11.897, 53.69, 2.44], ['Megrez', 12.257, 57.03, 3.31], ['Alioth', 12.9, 55.96, 1.77],
  ['Mizar', 13.399, 54.93, 2.23], ['Alkaid', 13.792, 49.31, 1.86], ['Polaris', 2.53, 89.264, 1.98],
  ['Deneb', 20.69, 45.28, 1.25], ['Vega', 18.616, 38.78, 0.03], ['Altair', 19.846, 8.87, 0.77],
  ['Regulus', 10.139, 11.967, 1.36], ['Hamal', 2.12, 23.46, 2.0], ['Sheratan', 1.911, 20.81, 2.64],
  ['Menkar', 3.038, 4.09, 2.54], ['Diphda', 0.727, -17.99, 2.04], ['Alcyone', 3.791, 24.105, 2.87],
];
const LINES = [
  ['Betelgeuse', 'Bellatrix'], ['Betelgeuse', 'Alnitak'], ['Bellatrix', 'Mintaka'], ['Mintaka', 'Alnilam'],
  ['Alnilam', 'Alnitak'], ['Alnitak', 'Saiph'], ['Mintaka', 'Rigel'], ['Betelgeuse', 'Meissa'], ['Bellatrix', 'Meissa'],
  ['Aldebaran', 'Elnath'], ['Castor', 'Pollux'], ['Pollux', 'Alhena'], ['Sirius', 'Mirzam'], ['Sirius', 'Adhara'],
  ['Adhara', 'Wezen'], ['Sirius', 'Wezen'], ['Procyon', 'Gomeisa'], ['Capella', 'Menkalinan'], ['Capella', 'Elnath'],
  ['Menkalinan', 'Elnath'], ['Caph', 'Schedar'], ['Schedar', 'Navi'], ['Navi', 'Ruchbah'], ['Ruchbah', 'Segin'],
  ['Alpheratz', 'Mirach'], ['Mirach', 'Almach'], ['Alpheratz', 'Scheat'], ['Scheat', 'Markab'], ['Markab', 'Algenib'],
  ['Algenib', 'Alpheratz'], ['Dubhe', 'Merak'], ['Merak', 'Phecda'], ['Phecda', 'Megrez'], ['Megrez', 'Dubhe'],
  ['Megrez', 'Alioth'], ['Alioth', 'Mizar'], ['Mizar', 'Alkaid'], ['Mirfak', 'Algol'], ['Hamal', 'Sheratan'],
];
// Catalog shown in list/tiles. size in arcmin. say: at most 10 words, for a 5-year-old. fact: for a parent to read out.
const OBJECTS = [
  { id: 'moon', name: 'The Moon', type: 'moon', icon: '🌖', ra: 9.45, dec: 15, mag: -11.7, size: 31, wow: 10,
    say: 'The Moon has round holes called craters. Find one!',
    fact: 'The Moon goes around the Earth, about 384,000 km away. Look for craters along the line between light and dark: that\'s where the shadows are longest!',
    stats: { Distance: '384,400 km', Size: '3,474 km across', Phase: 'Waning gibbous (87%)' } },
  { id: 'jupiter', name: 'Jupiter', type: 'planet', icon: '🟠', ra: 9.95, dec: 13.5, mag: -2.4, size: 0.75, wow: 9,
    say: 'Jupiter is a giant! Can you spot its tiny moons?',
    fact: 'Jupiter is the biggest planet: more than 1,000 Earths would fit inside! It has lots of moons. Up to four of them show as tiny dots in a line.',
    stats: { Distance: '700 million km', Size: '11× Earth', Moons: 'lots' } },
  { id: 'saturn', name: 'Saturn', type: 'planet', icon: '🪐', ra: 0.57, dec: 1.0, mag: 0.7, size: 0.3, wow: 10,
    say: 'Saturn has rings! Can you see them?',
    fact: 'Saturn\'s rings are made of countless pieces of ice, with a little rock. Saturn is so light for its size that it would float in a (very, very big) bathtub!',
    stats: { Distance: '1.4 billion km', Size: '9× Earth', Rings: 'about 270,000 km wide' } },
  { id: 'uranus', name: 'Uranus', type: 'planet', icon: '🔵', ra: 4.03, dec: 20.5, mag: 5.6, size: 0.06, wow: 4,
    say: 'Uranus looks like a tiny blue-green dot.',
    fact: 'Uranus rolls around the Sun on its side. In the telescope it looks like a tiny blue-green dot.',
    stats: { Distance: '2.8 billion km', Size: '4× Earth', Year: '84 Earth years' } },
  { id: 'venus', name: 'Venus', type: 'planet', icon: '⚪', ra: 15.15, dec: -14.2, mag: -4.6, size: 0.4, wow: 7,
    say: 'Venus looks like a tiny, very bright Moon.',
    fact: 'Venus is the hottest planet — hotter than an oven. It shows phases like the Moon.',
    stats: { Distance: '92 million km', Size: 'about Earth', Rises: '3:33 AM' } },
  { id: 'm42', lp: 0.35, name: 'Orion Nebula', type: 'nebula', icon: '☁️', ra: 5.588, dec: -5.39, mag: 4.0, size: 65, cat: 'M42', con: 'Orion', wow: 9,
    say: 'See the soft cloud? Baby stars are born inside it.',
    fact: 'A giant cloud of gas where new stars are being born right now! The light you see left it about 1,300 years ago.',
    stats: { Distance: '1,344 light years', Size: '24 light years', Brightness: 'easy' } },
  { id: 'm45', lp: 0.15, name: 'Pleiades', type: 'cluster', icon: '✨', ra: 3.79, dec: 24.1, mag: 1.6, size: 110, cat: 'M45', con: 'Taurus', wow: 9,
    say: 'Look, a little family of sparkly blue stars!',
    fact: 'Also called the Seven Sisters. These blue stars were born together, and they are young for stars: they were born when dinosaurs were alive.',
    stats: { Distance: '444 light years', Stars: 'over 1,000', Brightness: 'very easy' } },
  { id: 'm31', lp: 0.75, name: 'Andromeda Galaxy', type: 'galaxy', icon: '🌀', ra: 0.712, dec: 41.27, mag: 3.4, size: 178, cat: 'M31', con: 'Andromeda', wow: 8,
    say: 'That soft smudge is lots and lots of stars!',
    fact: 'A whole galaxy, with about a trillion stars, 2.5 million light years away. Where the sky is really dark, it is the farthest thing most people can see with just their eyes.',
    stats: { Distance: '2.5 million ly', Stars: '~1 trillion', Brightness: 'easy (fuzzy)' } },
  { id: 'm44', lp: 0.3, name: 'Beehive Cluster', type: 'cluster', icon: '🐝', ra: 8.67, dec: 19.67, mag: 3.7, size: 95, cat: 'M44', con: 'Cancer', wow: 6,
    say: 'Lots of stars, like bees buzzing around a hive!',
    fact: 'A swarm of stars that looks like bees around a hive. Ancient people saw it as a little cloud.',
    stats: { Distance: 'about 600 light years', Stars: '~1,000', Brightness: 'easy' } },
  { id: 'dbl', lp: 0.3, name: 'Double Cluster', type: 'cluster', icon: '👯', ra: 2.33, dec: 57.13, mag: 3.7, size: 60, cat: 'NGC 869/884', con: 'Perseus', wow: 7,
    say: 'Two piles of sparkly stars, side by side!',
    fact: 'Two star clusters side by side, like twin sparkly treasure piles.',
    stats: { Distance: '7,500 light years', Stars: 'hundreds', Brightness: 'easy' } },
  { id: 'm35', lp: 0.45, name: 'M35', type: 'cluster', icon: '✨', ra: 6.15, dec: 24.33, mag: 5.1, size: 28, cat: 'M35', con: 'Gemini', wow: 5,
    say: 'So many tiny stars, all close together!',
    fact: 'A rich cluster of stars near the feet of the Gemini twins.', stats: { Distance: '2,800 ly', Stars: '~400' } },
  { id: 'm1', lp: 0.95, name: 'Crab Nebula', type: 'nebula', icon: '🦀', ra: 5.575, dec: 22.01, mag: 8.4, size: 6, cat: 'M1', con: 'Taurus', wow: 3,
    say: 'A puffy cloud, left behind by an old star.',
    fact: 'What is left of a star that exploded long, long ago. People on Earth saw the explosion in the year 1054, even in the daytime. It is faint: a challenge!', stats: { Distance: '6,500 ly', Brightness: 'hard' } },
  { id: 'm81', lp: 0.9, name: 'Bode\'s Galaxy', type: 'galaxy', icon: '🌀', ra: 9.93, dec: 69.07, mag: 6.9, size: 26, cat: 'M81', con: 'Ursa Major', wow: 4,
    say: 'A faraway swirl of stars. It looks like a smudge.',
    fact: 'A spiral galaxy near the Big Dipper, 12 million light years away.', stats: { Distance: '12 million ly', Brightness: 'medium' } },
  { id: 'sirius', name: 'Sirius', type: 'star', icon: '⭐', ra: 6.752, dec: -16.716, mag: -1.46, size: 0, wow: 7,
    say: 'The brightest star of the night! See it twinkle?',
    fact: 'The brightest star in the night sky! It twinkles in many colours when it\'s low.', stats: { Distance: '8.6 light years', Size: '1.7× Sun' } },
  { id: 'betelgeuse', name: 'Betelgeuse', type: 'star', icon: '🔴', ra: 5.919, dec: 7.407, mag: 0.5, size: 0, wow: 6,
    say: 'This star is orange, like a glowing pumpkin!',
    fact: 'A red supergiant: a huge, old, orange-red star, hundreds of times wider than the Sun. It is very, very far away.', stats: { Distance: 'about 550 light years', Size: 'hundreds of Suns wide' } },
  { id: 'capella', name: 'Capella', type: 'star', icon: '🟡', ra: 5.278, dec: 45.998, mag: 0.08, size: 0, wow: 4,
    say: 'A bright, golden star, like a tiny lamp!',
    fact: 'It looks like one star, but it is really four: two big ones very close together, and two small, faint ones farther out.', stats: { Distance: '43 light years' } },
  { id: 'rigel', name: 'Rigel', type: 'star', icon: '🔷', ra: 5.242, dec: -8.202, mag: 0.13, size: 0, wow: 4,
    say: 'A bright, blue-white star. It is Orion\'s foot!',
    fact: 'A giant blue-white star that marks Orion\'s foot. It shines tens of thousands of times brighter than the Sun, but it is very far away.', stats: { Distance: '860 light years' } },
  { id: 'polaris', name: 'Polaris', type: 'star', icon: '🧭', ra: 2.53, dec: 89.264, mag: 1.98, size: 0, wow: 5,
    say: 'This star stays still. The others go around it!',
    fact: 'The North Star. It hardly moves all night, because it is almost straight above the Earth\'s North Pole.', stats: { Distance: '430 light years' } },
  { id: 'vega', name: 'Vega', type: 'star', icon: '💎', ra: 18.616, dec: 38.78, mag: 0.03, size: 0, wow: 3,
    say: 'A bright, blue-white star, like a sparkly diamond!',
    fact: 'The Earth wobbles very slowly, like a spinning top. In about 12,000 years, Vega will take a turn as the North Star!', stats: { Distance: '25 light years', Rises: '3:20 AM' } },
  { id: 'mizar', name: 'Mizar & Alcor', type: 'star', icon: '👀', ra: 13.399, dec: 54.93, mag: 2.2, size: 12, wow: 4,
    say: 'Two stars close together. Can you see both?',
    fact: 'A famous pair in the Big Dipper\'s handle. Long ago, people tested their eyes by trying to see both stars.', stats: { Distance: '83 light years' } },
];
for (const o of OBJECTS) Object.assign(o, radecToAltAz(o.ra, o.dec));
// More than a dot in the telescope, so worth a tile. Of the stars, only the double Mizar & Alcor.
for (const o of OBJECTS) o.moreThanDot = o.type !== 'star' || o.id === 'mizar';
for (const o of OBJECTS) o.lp ??= 0; // 0 = not affected by city lights / moonlight (Moon, planets, stars)
const STAR_POS = Object.fromEntries(STARS.map(([n, ra, dec, mag]) => [n, { n, mag, ...radecToAltAz(ra, dec) }]));
// faint filler stars (deterministic)
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const FILL = Array.from({ length: 1400 }, () => ({ az: rnd() * 360, alt: Math.asin(rnd() * 2 - 1) * R2D, mag: 3.5 + rnd() * 2.8 }));

// ---------------------------------------------------------------- optics (mock)
const SCOPE = { focal: 1000, aperture: 102 };
// Eyepieces on hand: H12.5 mm Huygens (came with the scope, AFOV assumed ~40°) and SVBONY SV135 7–21 mm zoom (60° at 7 mm → 40° at 21 mm)
const H_FL = 12.5;
const afovFor = (f) => (f === H_FL ? 40 : 40 + ((21 - f) / 14) * 20);
const MAX_USEFUL_MAG = 204; // ~2× aperture in mm
// Only names a focal length from the 👁️ menu: a zoom click-stop while the zoom is kept, else the eyepiece
// that's left. null when no eyepieces are kept.
function eyepieceFor(o) {
  const choices = epChoices();
  if (!choices.length) return null;
  const zoom = choices.some((c) => c.zoom);
  const stops = choices.filter((c) => c.zoom === zoom).map((c) => c.f);
  const maxMag = SCOPE.aperture * 2;
  if (o.type === 'star' && o.size === 0) return { f: stops.at(-1), zoom, why: `Stars are tiny points at any power.${zoom ? ' Start wide to find it, then zoom in.' : ''}` };
  if (o.type === 'planet' && !zoom) return { f: stops[0], zoom, why: 'Small and bright: it will look like a tiny disc.' };
  if (o.type === 'planet') return { f: stops[0], zoom, why: o.id === 'saturn' ? 'Small and bright: zoom all the way in to 7 mm to see the rings.' : 'Small and bright: zoom all the way in to 7 mm.' };
  // of the stops where the whole object fits, take the one it fills closest to 55%; if none, the widest
  const fill = (f) => (o.size / 60) / epNumbers(f).tfov;
  const fitting = stops.filter((f) => fill(f) <= 1);
  const fits = fitting.length > 0;
  const f = fits ? fitting.reduce((a, b) => (Math.abs(fill(b) - 0.55) < Math.abs(fill(a) - 0.55) ? b : a)) : stops.at(-1);
  void maxMag;
  return { f, zoom, why: fits ? `The whole thing fits at ${f} mm.` : `Too big to fit, even at ${f} mm: look around to see more.` };
}
function epNumbers(f) {
  const mag = SCOPE.focal / f;
  return { mag, tfov: afovFor(f) / mag };
}
// Eyepieces on hand (Setup can remove them). A zoom contributes its click-stops.
const EYEPIECES = [
  { setting: 'H12.5 mm eyepiece', type: 'Huygens (original)', stops: [H_FL] },
  { setting: 'SV135 zoom', type: 'SV135 zoom', stops: [7, 10, 14, 17, 21] },
];
// menu entries, sorted by focal length; only eyepieces kept in the *saved* settings
const epChoices = () => EYEPIECES.filter((e) => savedSettings[e.setting] !== 'off')
  .flatMap((e) => e.stops.map((f) => ({ f, type: e.type, zoom: e.stops.length > 1 }))).sort((a, b) => a.f - b.f);
// Setup's numbers come from the same place, so they can't go stale
$('scopeLine').textContent = `${SCOPE.aperture} mm lens · ${SCOPE.focal} mm focal length · f/${(SCOPE.focal / SCOPE.aperture).toFixed(1)}`;
for (const e of EYEPIECES) {
  const powers = [...new Set([e.stops.at(-1), e.stops[0]])].map((f) => Math.round(epNumbers(f).mag));
  document.querySelector(`[data-setting="${e.setting}"]`).closest('.ep-item').querySelector('.ep-power').textContent = `${powers.join('–')}×`;
}
const epName = (f) => `${f} mm`;

// ---------------------------------------------------------------- sky conditions (mock)
// Real app: light pollution from a light-pollution atlas at the saved location (overridable in Setup),
// Moon phase/position from astronomy-engine.
const SKY_LEVELS = {
  city: { name: 'City sky', icon: '🏙️', bortle: 7, pen: 0.7 },
  suburb: { name: 'Suburban sky', icon: '🏘️', bortle: 5, pen: 0.45 },
  country: { name: 'Country sky', icon: '🌾', bortle: 3, pen: 0.2 },
  dark: { name: 'Very dark sky', icon: '🌌', bortle: 1, pen: 0.05 },
};
let skySetting = 'auto';
const skyLevel = () => SKY_LEVELS[skySetting === 'auto' ? 'city' : skySetting];
const MOON = { illum: 0.87, limb: 160 }; // limb: where the lit edge faces, degrees counter-clockwise from straight up
const angSep = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(vec(a.az, a.alt), vec(b.az, b.alt))))) * R2D;
function seeing(o) {
  const moon = OBJECTS.find((x) => x.id === 'moon');
  const moonUp = moon.alt > 0 ? MOON.illum : 0;
  const near = o.id !== 'moon' && moonUp ? Math.max(0, 1 - angSep(o, moon) / 35) : 0;
  const pen = Math.min(1, skyLevel().pen + 0.2 * moonUp + 0.5 * near * moonUp);
  const loss = o.lp * pen;
  const score = o.wow * (1 - loss);
  let why = '';
  if (loss > 0.6) why = near > 0.3 ? 'Moon too close tonight' : 'Too faint with tonight\'s sky';
  else if (loss > 0.35) why = near > 0.3 ? 'Moonlight makes it harder' : 'Faint from here';
  return { score, loss, why };
}

const tooFaint = (o) => seeing(o).loss > 0.6;

// ---------------------------------------------------------------- voice
// The browser's own speech. It is only ever told to speak: nothing waits for it, and nothing depends on it.
// Browsers allow it only after the user has pressed something, so the page never speaks by itself on load.
const synth = window.speechSynthesis;
const voices = () => synth?.getVoices() ?? [];
let soundOn = true; // remembered until the tab is closed; storage can be blocked in the browser
try { soundOn = sessionStorage.getItem('sound') !== 'off'; } catch { /* starts on */ }
function hush() { try { synth?.cancel(); } catch { /* silent */ } }
// Replaces whatever is being said, unless it is a number of the countdown, which waits its turn.
function speak(text, { after = false } = {}) {
  if (!after) hush();
  if (!soundOn || !voices().length) return;
  try {
    const u = new SpeechSynthesisUtterance(text), lang = document.documentElement.lang;
    // a voice stored on the device works with no internet; without one, the browser's default
    const local = voices().filter((v) => v.localService && v.lang.toLowerCase().startsWith(lang));
    u.lang = lang;
    u.voice = local.find((v) => v.default) ?? local[0] ?? null;
    synth.speak(u);
  } catch { /* silent */ }
}
function renderSound() {
  document.body.classList.toggle('no-voice', !voices().length); // some browsers load their voices late
  document.body.classList.toggle('muted', !soundOn);
  $('btnSound').textContent = soundOn ? '🔊' : '🔇';
  $('btnSound').title = soundOn ? 'Sound is on' : 'Sound is off';
  $('btnSound').setAttribute('aria-label', $('btnSound').title);
}
synth?.addEventListener?.('voiceschanged', renderSound);
$('btnSound').onclick = () => {
  soundOn = !soundOn;
  try { sessionStorage.setItem('sound', soundOn ? 'on' : 'off'); } catch { /* not remembered */ }
  renderSound();
  speak('Sound on.'); // when it was switched off, this only cuts off what was being said
};
// The name and the child's line, or why it can't be seen now.
const aloud = (o) => `${o.name}. ${o.alt < 0 ? 'It is not up in the sky right now.' : o.alt < minAlt() ? 'It is too low right now. Trees and houses are in the way.'
  : tooFaint(o) ? 'It is too faint to see tonight.' : o.say}`;
$('btnSay').onclick = () => speak(aloud(state.sel));

// ---------------------------------------------------------------- view state
const START_FOV = 60;
const state = {
  az: 165, alt: 30, fov: START_FOV, // map center & field (deg)
  follow: 'scope',
  scope: { az: 0, alt: 0 },
  sel: OBJECTS.find((o) => o.id === 'm42'),
  tracking: null, // the object being followed, or null
  showLines: true,
  showNames: true,
  ep: { f: 21 },
  slewing: null,
};
state.scope = { az: state.sel.az, alt: state.sel.alt };
state.tracking = state.sel; // the page opens already tracking it
state.ep = { f: 21 }; // what is actually in the telescope; the user changes it from the 👁️ menu

// ---------------------------------------------------------------- projection
const canvas = $('sky');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1, CX = 0, CY = 0;
function resize() {
  DPR = window.devicePixelRatio || 1;
  W = canvas.clientWidth; H = canvas.clientHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  draw();
}
const vec = (az, alt) => [Math.cos(alt * D2R) * Math.sin(az * D2R), Math.cos(alt * D2R) * Math.cos(az * D2R), Math.sin(alt * D2R)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
let basis;
function updateBasis() {
  const f = vec(state.az, state.alt);
  let r = cross(f, [0, 0, 1]);
  if (Math.hypot(...r) < 1e-6) r = [1, 0, 0];
  r = norm(r);
  const u = cross(r, f);
  // centre the projection in the area not covered by the side panels / toolbar
  const lp = $('left'), rp = $('right'), tb = $('toolbar'), ac = $('alignCard');
  const side = (el) => el.offsetWidth > 0 && el.offsetWidth < W * 0.6; // docked at a side (not hidden, not bottom sheet)
  const drawer = $('btnFind').offsetWidth > 0; // the list opens over the map, so the map doesn't make room for it
  const lx = side(ac) ? ac.getBoundingClientRect().right : side(lp) && !drawer ? lp.getBoundingClientRect().right : 0;
  const rx = side(rp) ? rp.getBoundingClientRect().left : W;
  const ty = (ac.offsetWidth && !side(ac) ? ac : tb).getBoundingClientRect().bottom;
  const by = side(rp) || rp.offsetWidth === 0 ? H : rp.getBoundingClientRect().top;
  CX = (lx + rx) / 2; CY = (ty + by) / 2;
  updateBasis.view = { lx, rx, ty, by };
  const scale = (Math.min(rx - lx, by - ty) / 2) / (2 * Math.tan((state.fov * D2R) / 4));
  basis = { f, r, u, scale };
}
function project(az, alt) {
  const p = vec(az, alt);
  const d = dot(p, basis.f);
  if (d < -0.3) return null;
  const k = 2 / (1 + d);
  return [CX + k * dot(p, basis.r) * basis.scale, CY - k * dot(p, basis.u) * basis.scale];
}
function unproject(x, y) {
  const X = (x - CX) / basis.scale, Y = -(y - CY) / basis.scale;
  const rho2 = X * X + Y * Y;
  const d = (4 - rho2) / (4 + rho2), k = (1 + d) / 2;
  const p = basis.f.map((fv, i) => fv * d + k * (X * basis.r[i] + Y * basis.u[i]));
  return { az: ((Math.atan2(p[0], p[1]) * R2D) + 360) % 360, alt: Math.asin(Math.max(-1, Math.min(1, p[2]))) * R2D };
}
const pxPerDeg = () => basis.scale * D2R; // near center
function offTarget() {
  if (state.follow !== 'free') return false;
  const { tfov } = epNumbers(state.ep.f);
  const sepDeg = angSep({ az: state.az, alt: state.alt }, state.scope);
  return sepDeg * pxPerDeg() > 24 && sepDeg > tfov * 0.4;
}

// ---------------------------------------------------------------- drawing
const C = {
  sky0: '#0b1430', sky1: '#03050c', ground: '#0d130d', horizon: '#3d6b3d', line: 'rgba(110,150,255,0.35)',
  label: 'rgba(200,210,240,0.8)', accent: '#ffb547', scope: '#ff5d5d', fov: '#ffb547', grid: 'rgba(255,255,255,0.07)',
};
const PLANET_COLOR = { jupiter: '#f2c38b', saturn: '#e8d49a', uranus: '#8fe0dc', venus: '#fff6dc' };
// A ball lit from one side, with "up" turned towards the light. Leaves that turned frame in place for paint().
function drawLit(c, x, y, r, illum, color, paint) {
  c.save(); c.translate(x, y); c.rotate(-MOON.limb * D2R);
  c.fillStyle = '#191b22'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); // the dark part, only just visible
  c.beginPath(); c.arc(0, 0, r, Math.PI, 0); c.ellipse(0, 0, r, r * Math.abs(2 * illum - 1), 0, 0, Math.PI, illum < 0.5);
  c.fillStyle = color; c.fill();
  if (paint) { c.clip(); paint(); }
  c.restore();
}
// Dark patches and a few craters [x, y, radius], as parts of the Moon's radius: roughly the real ones, seen
// with the lit edge at the top. The craters sit near the shadow, where they show best.
const MOON_SEAS = [[0.5, -0.25, 0.3], [0.45, 0.3, 0.18], [0.12, 0.45, 0.22], [0.15, -0.65, 0.27], [-0.1, 0.68, 0.14], [-0.4, -0.6, 0.1], [-0.3, -0.25, 0.2]];
const MOON_CRATERS = [[-0.68, -0.15, 0.08], [0.17, -0.33, 0.06], [-0.35, 0.42, 0.08], [-0.6, 0.25, 0.09], [0.68, 0.2, 0.06], [-0.15, 0.15, 0.06]];
function drawMoon(c, x, y, r) {
  drawLit(c, x, y, r, MOON.illum, '#efe7c6', () => {
    c.fillStyle = 'rgba(110,108,105,0.45)';
    c.beginPath(); // one shape, so that patches that touch don't show as rings
    for (const [a, b, s] of MOON_SEAS) { c.moveTo((a + s) * r, b * r); c.arc(a * r, b * r, s * r, 0, 2 * Math.PI); }
    c.fill();
    if (r < 20) return; // too small on the map for craters
    for (const [a, b, s] of MOON_CRATERS) {
      c.fillStyle = '#fffbe8'; c.beginPath(); c.arc(a * r, b * r, s * r, 0, 7); c.fill();
      c.fillStyle = 'rgba(70,66,60,0.75)'; c.beginPath(); c.arc(a * r, (b - s * 0.3) * r, s * r * 0.7, 0, 7); c.fill();
    }
  });
}
function draw() {
  if (!W) return;
  updateBasis();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, C.sky1); g.addColorStop(1, C.sky0);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // constellation lines
  if (state.showLines) {
    ctx.strokeStyle = C.line; ctx.lineWidth = 1;
    for (const [a, b] of LINES) {
      const A = STAR_POS[a], B = STAR_POS[b];
      const pa = project(A.az, A.alt), pb = project(B.az, B.alt);
      if (pa && pb) { ctx.beginPath(); ctx.moveTo(...pa); ctx.lineTo(...pb); ctx.stroke(); }
    }
  }
  // stars
  const magLimit = 4.5 + Math.log2(60 / state.fov) * 0.9;
  const starR = (m) => Math.max(0.5, (5.2 - m) * 0.9) * Math.min(2.2, Math.max(1, 30 / state.fov) ** 0.3);
  ctx.fillStyle = '#fff';
  for (const s of FILL) {
    if (s.mag > magLimit) continue;
    const p = project(s.az, s.alt); if (!p) continue;
    ctx.globalAlpha = Math.max(0.25, 1 - (s.mag - 3.5) / 3);
    ctx.beginPath(); ctx.arc(p[0], p[1], starR(s.mag) * 0.7, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = '12px Segoe UI, sans-serif';
  for (const s of Object.values(STAR_POS)) {
    const p = project(s.az, s.alt); if (!p) continue;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(p[0], p[1], starR(s.mag), 0, 7); ctx.fill();
    if (state.showNames && (s.mag < 1.7 || state.fov < 30)) { ctx.fillStyle = C.label; ctx.fillText(s.n, p[0] + 6, p[1] - 4); }
  }
  // catalog objects (non-star)
  for (const o of OBJECTS) {
    if (o.type === 'star') continue;
    const p = project(o.az, o.alt); if (!p) continue;
    const r = Math.max(7, (o.size / 60) * pxPerDeg() / 2);
    if (o.type === 'moon') {
      drawMoon(ctx, p[0], p[1], Math.max(9, r));
    } else if (o.type === 'planet') {
      ctx.fillStyle = PLANET_COLOR[o.id];
      ctx.beginPath(); ctx.arc(p[0], p[1], 4.5, 0, 7); ctx.fill();
      if (o.id === 'saturn') { ctx.strokeStyle = PLANET_COLOR.saturn; ctx.beginPath(); ctx.ellipse(p[0], p[1], 10, 1.5, 0.7, 0, 7); ctx.stroke(); }
    } else {
      ctx.strokeStyle = o.type === 'galaxy' ? '#c9a0ff' : o.type === 'nebula' ? '#7fe0c0' : '#9fc3ff';
      ctx.setLineDash(o.type === 'cluster' ? [3, 3] : []);
      ctx.beginPath();
      if (o.type === 'galaxy') ctx.ellipse(p[0], p[1], r, r * 0.4, 0.6, 0, 7); else ctx.arc(p[0], p[1], r, 0, 7);
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (state.showNames) { ctx.fillStyle = C.accent; ctx.fillText(o.name, p[0] + 10, p[1] + 14); }
  }

  // ground + horizon (drawn after sky objects so it hides what is below)
  ctx.fillStyle = C.ground;
  for (let az = 0; az < 360; az += 4) {
    const q = [project(az, 0.0), project(az + 4.5, 0), project(az + 4.5, -45), project(az, -45)];
    if (q.some((v) => !v)) continue;
    ctx.beginPath(); ctx.moveTo(...q[0]); for (const v of q.slice(1)) ctx.lineTo(...v); ctx.fill();
  }
  ctx.strokeStyle = C.horizon; ctx.lineWidth = 2; ctx.beginPath();
  let started = false;
  for (let az = 0; az <= 360; az += 2) {
    const p = project(az, 0);
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(...p); started = true; } else ctx.lineTo(...p);
  }
  ctx.stroke(); ctx.lineWidth = 1;
  // min-altitude dashed line
  const limit = minAlt();
  ctx.strokeStyle = 'rgba(240,168,58,0.35)'; ctx.setLineDash([6, 6]); ctx.beginPath(); started = false;
  for (let az = 0; az <= 360; az += 2) {
    const p = project(az, limit);
    if (!p) { started = false; continue; }
    if (!started) { ctx.moveTo(...p); started = true; } else ctx.lineTo(...p);
  }
  ctx.stroke(); ctx.setLineDash([]);
  // cardinal points
  ctx.font = 'bold 16px Segoe UI, sans-serif'; ctx.fillStyle = '#e0d080';
  for (const [n, az] of [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]]) {
    const p = project(az, -2.5); if (p) ctx.fillText(n, p[0] - 8, p[1] + 14);
  }

  // selected object marker
  if (state.sel) {
    const p = project(state.sel.az, state.sel.alt);
    if (p) {
      ctx.strokeStyle = C.accent; ctx.lineWidth = 2;
      const s = 16;
      for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath(); ctx.moveTo(p[0] + dx * s, p[1] + dy * (s - 7)); ctx.lineTo(p[0] + dx * s, p[1] + dy * s); ctx.lineTo(p[0] + dx * (s - 7), p[1] + dy * s); ctx.stroke();
      }
      ctx.lineWidth = 1;
    }
  }
  // map-centre eyepiece circle (gray) when the map has been moved away from the telescope
  const { tfov } = epNumbers(state.ep.f);
  const rFov = Math.max(6, (tfov / 2) * pxPerDeg());
  const off = offTarget();
  if (off) {
    // Only a dashed ring and a dot. Never a cross: inside a small ring its arms join the dashes into a swastika.
    const dashes = Math.max(12, Math.round((rFov * 2 * Math.PI) / 9)), step = (rFov * 2 * Math.PI) / dashes;
    ctx.strokeStyle = ctx.fillStyle = 'rgba(200,205,220,0.75)'; ctx.lineWidth = 2; ctx.setLineDash([step * 0.55, step * 0.45]);
    ctx.beginPath(); ctx.arc(CX, CY, rFov, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(CX, CY, 1.8, 0, 7); ctx.fill();
    ctx.lineWidth = 1;
  }
  // telescope reticle + eyepiece FoV circle (red) where the telescope is pointing
  const raw = project(state.scope.az, state.scope.alt);
  const V = updateBasis.view, M = 26; // visible map area (not under toolbar/panels), with a margin
  const hidden = !raw || raw[0] < V.lx + M || raw[0] > V.rx - M || raw[1] < V.ty + M || raw[1] > V.by - M;
  const sp = raw && raw[0] > -50 && raw[0] < W + 50 && raw[1] > -50 && raw[1] < H + 50 ? raw : null;
  if (sp) {
    const r = rFov;
    ctx.strokeStyle = C.scope; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sp[0], sp[1], r, 0, 7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sp[0] - r - 14, sp[1]); ctx.lineTo(sp[0] - r - 3, sp[1]); ctx.moveTo(sp[0] + r + 3, sp[1]); ctx.lineTo(sp[0] + r + 14, sp[1]);
    ctx.moveTo(sp[0], sp[1] - r - 14); ctx.lineTo(sp[0], sp[1] - r - 3); ctx.moveTo(sp[0], sp[1] + r + 3); ctx.lineTo(sp[0], sp[1] + r + 14);
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.font = '11px Segoe UI, sans-serif'; ctx.fillStyle = C.scope;
    ctx.fillText(`🔭 ${tfov.toFixed(2)}° view`, sp[0] + r + 6, sp[1] - r - 2);
  }
  if (hidden) {
    // telescope is under the toolbar/panels or off screen: arrow on the edge of the visible map
    let ang;
    if (raw) ang = Math.atan2(raw[1] - CY, raw[0] - CX);
    else { const v = vec(state.scope.az, state.scope.alt); ang = Math.atan2(-dot(v, basis.u), dot(v, basis.r)); }
    const c = Math.cos(ang), s = Math.sin(ang), E = M + 4;
    const t = Math.min(c > 0 ? (V.rx - E - CX) / c : c < 0 ? (V.lx + E - CX) / c : Infinity,
                       s > 0 ? (V.by - E - CY) / s : s < 0 ? (V.ty + E - CY) / s : Infinity);
    const ex = CX + c * t, ey = CY + s * t;
    ctx.fillStyle = C.scope; ctx.font = 'bold 13px Segoe UI, sans-serif';
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8); ctx.fill(); ctx.restore();
    const label = '🔭 telescope', lw = ctx.measureText(label).width;
    ctx.fillText(label, Math.max(V.lx + 4, Math.min(V.rx - lw - 4, ex - lw / 2 - c * (lw / 2 + 18))), ey - s * 24 + 4);
  }
  $('fovRead').textContent = `${state.fov < 10 ? state.fov.toFixed(1) : Math.round(state.fov)}°`;
  $('compassTxt').textContent = `Looking ${compassDir(state.az)} · ${Math.round(state.alt)}° up`;
  $('roPointing').textContent = plainPos(state.scope);
  $('roExact').textContent = exactPos(state.scope);
}

// ---------------------------------------------------------------- map interaction
const pointers = new Map();
let pinchStart = null, dragMoved = false;
const TAP_SLOP = 12; // px a press may wobble and still be a tap
let multiTouch = false; // two fingers were down during this gesture, so it can't end as a tap
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
  dragMoved = false;
  multiTouch = pointers.size > 1;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchStart = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: state.fov };
  }
});
canvas.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId); if (!prev) return;
  const cur = { ...prev, x: e.clientX, y: e.clientY };
  pointers.set(e.pointerId, cur);
  if (pointers.size === 2 && pinchStart) {
    const [a, b] = [...pointers.values()];
    setFov(pinchStart.fov * pinchStart.d / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)));
    cur.x0 = cur.x; cur.y0 = cur.y; // the finger that stays down after a pinch may wobble too
    return;
  }
  const dx = cur.x - prev.x, dy = cur.y - prev.y;
  if (Math.hypot(cur.x - cur.x0, cur.y - cur.y0) >= TAP_SLOP) dragMoved = true;
  if (!dragMoved) return;
  stopFly();
  setFollow('free');
  const k = 1 / pxPerDeg();
  state.az = (state.az - dx * k / Math.max(0.2, Math.cos(state.alt * D2R)) + 360) % 360;
  state.alt = Math.max(-20, Math.min(90, state.alt + dy * k));
  draw();
});
const endPtr = (e) => {
  const wasTap = pointers.size === 1 && !dragMoved && !multiTouch;
  pointers.delete(e.pointerId); if (pointers.size < 2) pinchStart = null;
  if (wasTap && e.type === 'pointerup') pick(e.offsetX, e.offsetY);
};
canvas.addEventListener('pointerup', endPtr);
canvas.addEventListener('pointercancel', endPtr);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); setFov(state.fov * (e.deltaY > 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
function setFov(f) { state.fov = Math.max(0.5, Math.min(120, f)); draw(); }
let viewAnim = null;
// Smoothly move the map centre to a target (a function, so a moving telescope can be chased).
function flyTo(getTarget, { fov, ms = 900, then } = {}) {
  const from = { az: state.az, alt: state.alt, fov: state.fov };
  const t0 = performance.now();
  const a = (viewAnim = { stop: false });
  (function step(t) {
    if (a.stop || viewAnim !== a) return;
    const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3;
    const to = getTarget();
    const daz = ((to.az - from.az + 540) % 360) - 180;
    state.az = (from.az + daz * e + 360) % 360;
    state.alt = from.alt + (to.alt - from.alt) * e;
    if (fov) state.fov = from.fov * (fov / from.fov) ** e;
    draw();
    if (k < 1) requestAnimationFrame(step); else { viewAnim = null; then?.(); }
  })(t0);
}
const stopFly = () => { if (viewAnim) viewAnim.stop = true; viewAnim = null; };
document.querySelectorAll('[data-zoom]').forEach((b) => b.onclick = () => setFov(state.fov * (b.dataset.zoom === 'in' ? 1 / 1.4 : 1.4)));
$('btnCenterScope').onclick = () => setFollow('scope', { fov: START_FOV }); // also undoes the zoom

function pick(x, y) {
  let best = null, bd = 28;
  for (const o of OBJECTS) {
    const p = project(o.az, o.alt); if (!p) continue;
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < bd) { bd = d; best = o; }
  }
  if (best) select(best);
  else {
    const c = unproject(x, y);
    toast(c.alt < 0 ? 'That\'s the ground! Tap higher up, in the sky.' : `Empty sky here: ${plainPos(c)} (real app: nearest catalog object)`);
  }
}

// ---------------------------------------------------------------- follow modes
function setFollow(mode, { instant = false, fov } = {}) {
  const was = state.follow;
  if (mode !== 'scope') stopFly();
  state.follow = mode;
  document.querySelectorAll('[data-follow]').forEach((b) => b.classList.toggle('on', b.dataset.follow === mode));
  $('mapctl').classList.toggle('away', mode !== 'scope');
  if (mode === 'scope' && (was !== 'scope' || fov)) {
    if (instant) { state.az = state.scope.az; state.alt = state.scope.alt; draw(); }
    else { state.follow = 'flying'; flyTo(() => state.scope, { fov, then: () => { if (state.follow === 'flying') state.follow = 'scope'; } }); }
  }
  if (mode === 'free') draw();
  if (mode === 'device') toast('Real app: map follows the tablet/phone orientation (compass + tilt). Hold it up to the sky!');
}
document.querySelectorAll('[data-follow]').forEach((b) => b.onclick = () => setFollow(b.dataset.follow));

// ---------------------------------------------------------------- left list
const LABEL = { moon: 'Moon', planet: 'Planet', star: 'Star', cluster: 'Star cluster', nebula: 'Nebula', galaxy: 'Galaxy' };
let filter = 'all';
// What was seen tonight gets a ⭐. This is the smallest form of the plan's sticker book (§6), which is the real feature.
const seen = new Set();
let tonight = []; // the objects on the tiles, in order
const star = (o) => (seen.has(o) ? ' <span class="star" title="Seen tonight">⭐</span>' : '');
// "Lowest height" as saved in Setup
const minAlt = () => Number(savedSettings['Lowest height']);
function visibilityText(o) {
  if (o.alt < 0) return 'Below the horizon';
  if (o.alt < minAlt()) return 'Too low right now';
  return plainPos(o);
}
// Magnitude in plain words, for objects without a hand-written Brightness. Lower is brighter:
// below 2.5 it shows even in a city sky, below 4.5 in a suburban sky, below 7 in binoculars.
const brightnessWord = (mag) => (mag < 2.5 ? 'very easy' : mag < 4.5 ? 'easy' : mag < 7 ? 'medium' : 'hard');
function renderLeft() {
  const lv = skyLevel(), moon = OBJECTS.find((x) => x.id === 'moon');
  $('skyCond').innerHTML = `${lv.icon} <b>${lv.name}</b> ${skySetting === 'auto' ? '<span class="dim">(from location)</span> ' : ''}· 🌖 Moon ${Math.round(MOON.illum * 100)}% ${moon.alt > 0 ? '<span class="dim">and up</span>' : '<span class="dim">set</span>'}`;
  // At most six tiles. The showpieces always get one while the telescope may point at them; the rest must be
  // 20° up, show well tonight and be more than a dot. The Moon comes first, then the best score.
  const showpiece = (o) => ['moon', 'jupiter', 'saturn', 'venus'].includes(o.id);
  const tiles = OBJECTS.filter((o) => o.alt >= minAlt()).map((o) => ({ o, ...seeing(o) }))
    .filter((t) => showpiece(t.o) || (t.o.moreThanDot && t.o.alt > 20 && t.score >= 3.5))
    .sort((a, b) => showpiece(b.o) - showpiece(a.o) || b.score - a.score).slice(0, 6)
    .sort((a, b) => (b.o.id === 'moon') - (a.o.id === 'moon') || b.score - a.score);
  tonight = tiles.map((t) => t.o);
  $('highlights').innerHTML = tiles.map(({ o, why }) =>
    `<button class="tile ${state.sel === o ? 'sel' : ''}" data-id="${o.id}"><span class="ti">${o.icon}</span><span><div class="tn">${o.name}${star(o)}</div><div class="ta">${visibilityText(o)}</div>${why ? `<div class="tw">${why}</div>` : ''}</span></button>`).join('');
  const q = $('search').value.trim().toLowerCase();
  const rows = OBJECTS.filter((o) => (filter === 'all' || o.type === filter || (filter === 'planet' && o.type === 'moon')))
    .filter((o) => !q || (o.name + ' ' + (o.cat || '') + ' ' + (o.con || '')).toLowerCase().includes(q))
    .sort((a, b) => b.alt - a.alt);
  $('objlist').innerHTML = rows.map((o) => { const sg = seeing(o); return (
    `<li data-id="${o.id}" class="${o.alt < 0 || o.alt < minAlt() ? 'low' : ''} ${tooFaint(o) ? 'faint' : ''} ${state.sel === o ? 'sel' : ''}"><span class="li-i">${o.icon}</span><span>${o.name}${o.cat && o.cat !== o.name ? ` <span class="dim">${o.cat}</span>` : ''}${star(o)}${sg.why && o.alt > 0 && o.alt >= minAlt() ? `<div class="tw">${sg.why}</div>` : ''}</span><span class="li-a">${o.alt < 0 ? 'set' : Math.round(o.alt) + '°'}</span></li>`); }).join('')
    + `<li class="dim" style="cursor:default">Real app: ~13,000 more from OpenNGC + online lookup</li>`;
  $('listCount').textContent = `${rows.length} shown`;
}
$('left').addEventListener('click', (e) => {
  const el = e.target.closest('[data-id]'); if (!el) return;
  select(OBJECTS.find((o) => o.id === el.dataset.id), { fly: true });
  openLeft(false);
});
// Phones: the list is a drawer, opened by the Find button (which only shows there).
function openLeft(open) {
  if (open === document.body.classList.contains('left-open')) return;
  document.body.classList.toggle('left-open', open);
  $('btnFind').setAttribute('aria-expanded', open);
  if (!open) $('search').blur(); // so Space means STOP again, not a space in the hidden search box
}
$('btnFind').onclick = () => openLeft(!document.body.classList.contains('left-open'));
$('btnLeftClose').onclick = $('leftShade').onclick = () => openLeft(false);
$('skyCond').addEventListener('click', () => openLeft(false)); // it opens Setup, which the drawer would hide
$('search').addEventListener('input', () => { $('left').scrollTop = 0; });
window.addEventListener('resize', () => { if (!$('btnFind').offsetWidth) openLeft(false); });
$('search').addEventListener('input', renderLeft);
$('skyCond').onclick = () => { showPanel('setup'); $('setSky').focus(); toast('Sky darkness is set in Setup. Automatic uses a light-pollution map for your location.'); };
document.querySelectorAll('.fchip').forEach((b) => b.onclick = () => {
  filter = b.dataset.f;
  document.querySelectorAll('.fchip').forEach((x) => x.classList.toggle('on', x === b));
  renderLeft();
});

// ---------------------------------------------------------------- info panel
function select(o, { fly = false } = {}) {
  state.sel = o;
  showPanel('info');
  renderInfo(); renderLeft(); renderEpButton();
  if (fly) { setFollow('free'); flyTo(() => o, { fov: Math.min(state.fov, 40) }); } else draw();
  speak(aloud(o));
}
function renderInfo() {
  const o = state.sel;
  $('infoIcon').textContent = o.icon;
  $('infoName').textContent = o.name;
  $('infoType').textContent = [LABEL[o.type], o.cat, o.con && `in ${o.con}`].filter(Boolean).join(' · ');
  $('infoSay').textContent = o.say;
  $('infoFact').textContent = o.fact;
  const stats = { ...o.stats, 'Height in sky': o.alt < 0 ? 'below horizon' : `${o.alt.toFixed(0)}°`, Brightness: tooFaint(o) ? 'too faint tonight' : o.stats.Brightness || brightnessWord(o.mag) };
  $('infoStats').innerHTML = Object.entries(stats).map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
  const lv = skyLevel();
  $('infoExact').innerHTML = `${exactPos(o)}<br>Magnitude ${o.mag}<br>${lv.name}: Bortle class ${lv.bortle}`;
  const vis = $('infoVis');
  const reachable = o.alt >= minAlt();
  const sg = seeing(o);
  vis.textContent = reachable
    ? `${tooFaint(o) ? '⚠' : '✅'} Up now: ${visibilityText(o)}. ${sg.why ? sg.why + '.' : 'Good time to look!'}`
    : o.alt < 0 ? `🌍 Below the horizon right now.${o.stats.Rises ? ` It comes up at ${o.stats.Rises}.` : ''}` : '⬇ Too low — trees and houses are in the way. Wait for it to rise higher.';
  // a reason not to go stays next to the button, where it can't scroll away
  $('goWhy').textContent = reachable ? '' : vis.textContent;
  $('goWhy').classList.toggle('hidden', reachable);
  vis.classList.toggle('hidden', !reachable);
  $('goIcon').textContent = o.icon;
  $('btnGoto').disabled = !reachable;
  const faint = reachable && tooFaint(o);
  $('btnGoto').classList.toggle('faint', faint);
  $('goText').textContent = faint ? 'Too faint to see tonight' : 'Go to it! 🚀';
  $('btnGoAnyway').classList.toggle('hidden', !faint);
  renderEyepiece();
}
// One plain line under the picture, so that nobody expects a photograph.
function expectation(o) {
  if (tooFaint(o)) return 'So faint tonight that you may not see it at all.';
  const part = epChoices().length && o.size / 60 > epNumbers(state.ep.f).tfov ? 'It is bigger than the view. You will see part of it: ' : '';
  if (o.type === 'moon') return part ? `${part}dark patches and round craters.` : 'Big and bright, with dark patches and round craters.';
  if (o.type === 'planet') return 'It looks tiny, but it is really there.';
  if (o.type === 'cluster') return part ? `${part}${o.size / 60 > 3 * epNumbers(state.ep.f).tfov ? 'a few' : 'lots of'} sparkly stars.` : 'Lots of sparkly little stars.';
  if (o.type === 'star') return o.size ? 'Two bright dots, close together.' : 'A bright dot. Stars always look like dots.';
  return part ? `${part}a faint grey smudge.` : 'A faint grey smudge.';
}
const PLANET_ZOOM = 8; // planets are drawn this much bigger: to scale, they would be about 4 pixels or less in so small a picture
const PREVIEW = 140; // px across
const planetR = (o, tfov) => Math.max(1.5, ((o.size / 60) * (PREVIEW / tfov) * PLANET_ZOOM) / 2); // never too small to see (Uranus)
const planetTimes = (o, tfov) => Math.round((2 * planetR(o, tfov)) / ((o.size / 60) * (PREVIEW / tfov)));
function renderEyepiece() {
  const o = state.sel;
  const rec = eyepieceFor(o);
  document.querySelector('.eyepiece').classList.toggle('none', !rec);
  if (!rec) {
    $('epBest').textContent = 'Add an eyepiece in Setup to see what it will look like.';
    return draw();
  }
  const { mag, tfov } = epNumbers(state.ep.f);
  $('epMain').innerHTML = `With the <b>${epName(state.ep.f)}</b> eyepiece that is in the telescope now`;
  $('epSub').textContent = `${Math.round(mag)}× · ${tfov.toFixed(2)}° view`;
  $('epSee').textContent = expectation(o);
  $('epScale').textContent = o.type === 'planet' ? `The planet is drawn ${planetTimes(o, tfov)} times bigger here, to show its shape.` : '';
  $('epBest').innerHTML = `${state.ep.f === rec.f ? '✅ This is the best one for it.' : `⭐ Better: ${rec.zoom ? 'zoom to' : 'use'} <b>${rec.f} mm</b>, then tell the <b>👁️</b> menu at the top.`} <span class="dim">${rec.why}</span>`;
  drawPreview($('epCanvas'), o, tfov);
  draw();
}
// The view in the eyepiece that is in, to scale (except planets), the way up it looks in the sky.
// The drawing is PREVIEW units across, whatever size the canvas has on the page.
function drawPreview(cv, o, tfov) {
  const c = cv.getContext('2d'), R = PREVIEW / 2, px = (cv.clientWidth || PREVIEW) * DPR; // sharp on any screen
  cv.width = cv.height = px;
  c.scale(px / PREVIEW, px / PREVIEW);
  c.save(); c.beginPath(); c.arc(R, R, R, 0, 7); c.clip();
  c.fillStyle = '#02030a'; c.fillRect(0, 0, PREVIEW, PREVIEW);
  const sz = (o.size / 60) * (PREVIEW / tfov);
  const disc = (x, y, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  seed = 99;
  // background stars: none beside the bright Moon, few and dim beside a planet (they'd pass for its moons)
  const planet = o.type === 'planet', count = o.type === 'moon' ? 0 : planet ? 8 : 25;
  for (let i = 0; i < count; i++) { c.globalAlpha = planet ? 0.25 : 0.3 + rnd() * 0.5; disc(rnd() * PREVIEW, rnd() * PREVIEW, planet ? 0.5 : 0.5 + rnd() * 0.7, '#fff'); }
  c.globalAlpha = 1;
  if (o.type === 'moon') drawMoon(c, R, R, sz / 2);
  else if (planet) {
    const r = planetR(o, tfov);
    c.translate(R, R);
    if (o.id === 'venus') drawLit(c, 0, 0, r, 0.46, PLANET_COLOR.venus);
    else disc(0, 0, r, PLANET_COLOR[o.id]);
    if (o.id === 'saturn') {
      // wider than the ball and nearly edge-on, with a dark gap on each side of the ball
      c.rotate(0.7); c.strokeStyle = '#fff3cf'; c.lineWidth = Math.max(0.8, r * 0.3);
      c.beginPath(); c.ellipse(0, 0, r * 2.1, r * 0.3, 0, 0, 7); c.stroke();
    }
    if (o.id === 'jupiter') { // this evening's moons in a line: distances in Jupiter widths, moved out so the enlarged planet doesn't cover them
      c.rotate(-0.9);
      for (const d of [-6.1, -1.2, 4.3, 4.9]) disc(d * sz + Math.sign(d) * r * 0.8, 0, 1, '#fff');
    }
  } else if (o.type === 'star') {
    disc(R, R, 2.6, { betelgeuse: '#ffb27a', capella: '#ffe7a8' }[o.id] ?? '#eef3ff');
    if (o.size) disc(R + sz * 0.9, R - sz * 0.4, 1.8, '#fff');
  } else {
    // as dim, and as small, as the sky score says: city light and moonlight drown the outer parts first
    const left = 1 - seeing(o).loss;
    if (o.type === 'cluster') {
      for (let i = 0; i < 45; i++) {
        const a = rnd() * 7, d = (Math.sqrt(rnd()) * sz) / 2, side = o.id === 'dbl' ? (i % 2 ? 0.27 : -0.27) * sz : 0; // two clumps
        const k = side ? 0.4 : 1;
        c.globalAlpha = 0.45 + 0.55 * left;
        disc(R + side + Math.cos(a) * d * k, R + Math.sin(a) * d * k, 0.6 + rnd() * 1.2, '#dfe9ff');
      }
    } else {
      const r = Math.max(3, (sz / 2) * left), a = Math.max(0.14, 0.75 * left ** 2);
      c.translate(R, R);
      if (o.type === 'galaxy') { c.rotate(0.6); c.scale(1, 0.4); }
      const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(205,210,215,${a})`); g.addColorStop(0.35, `rgba(205,210,215,${a * 0.45})`); g.addColorStop(1, 'rgba(205,210,215,0)');
      disc(0, 0, r, g);
    }
  }
  c.restore();
  c.strokeStyle = '#444'; c.lineWidth = 2; c.beginPath(); c.arc(R, R, R - 1, 0, 7); c.stroke();
}
// ---------------------------------------------------------------- toolbar eyepiece menu
function renderEpButton() {
  $('epNow').textContent = epName(state.ep.f);
  const rec = (state.sel && eyepieceFor(state.sel)?.f) ?? null;
  $('epTip').classList.toggle('hidden', rec === null || rec === state.ep.f);
}
function placeMenu(menu, btn) {
  menu.classList.remove('hidden');
  const b = btn.getBoundingClientRect();
  menu.style.top = `${b.bottom + 8}px`;
  menu.style.left = `${Math.max(8, Math.min(window.innerWidth - menu.offsetWidth - 8, b.left))}px`;
}
function closeMenus() { document.querySelectorAll('.menu').forEach((m) => m.classList.add('hidden')); }
$('btnEp').onclick = (e) => {
  e.stopPropagation();
  const menu = $('epMenu');
  if (!menu.classList.contains('hidden')) return closeMenus();
  closeMenus();
  const rec = (state.sel && eyepieceFor(state.sel)?.f) ?? null;
  const choices = epChoices();
  menu.innerHTML = `<h4>Which eyepiece is in?</h4>` + (choices.length ? '' : '<div class="note">No eyepieces. Add one in Setup.</div>') + choices.map((c) => {
    const { mag, tfov } = epNumbers(c.f);
    return `<button data-f="${c.f}" class="${state.ep.f === c.f ? 'on' : ''}">
      <span><b>${c.f} mm</b> · ${c.type}<br><span class="dim small">${Math.round(mag)}× · ${tfov.toFixed(2)}° view</span></span>
      ${c.f === rec ? `<span class="best">⭐ best for ${state.sel.name}</span>` : mag > MAX_USEFUL_MAG ? '<span class="warnt">⚠ blurry</span>' : ''}</button>`;
  }).join('') + `<div class="note">This tells the app what is in the telescope, so the circle on the map shows what you will see.</div>`;
  placeMenu(menu, $('btnEp'));
};
$('epMenu').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-f]'); if (!b) return;
  state.ep.f = Number(b.dataset.f);
  closeMenus(); renderEpButton(); renderEyepiece(); renderArrive();
  if (epNumbers(state.ep.f).mag > MAX_USEFUL_MAG) toast(`⚠ More than this telescope can show sharply (max ~${MAX_USEFUL_MAG}×): dim, blurry and shaky.`);
});
document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) closeMenus(); });

// ---------------------------------------------------------------- panels
function showPanel(name) {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.panel === name));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('on', p.id === `panel-${name}`));
}
document.querySelectorAll('[data-panel]').forEach((b) => b.onclick = () => showPanel(b.dataset.panel));

// ---------------------------------------------------------------- goto + countdown + e-stop
let cdTimer = null;
const goTo = (o) => { if (state.follow === 'free' && offTarget()) setFollow('scope'); startCountdown(o); };
const goToSelected = () => goTo(state.sel);
$('btnGoto').onclick = () => {
  if (tooFaint(state.sel)) toast(`${state.sel.name} is too faint to see tonight. Let's pick something else!`);
  else goToSelected();
};
$('btnGoAnyway').onclick = goToSelected;
// a catalog object inside the eyepiece view around c, else "this spot"
function targetAt(c) {
  const { tfov } = epNumbers(state.ep.f);
  const near = OBJECTS.map((o) => ({ o, d: angSep(o, c) })).filter((x) => x.d < Math.max(tfov / 2, 0.75)).sort((a, b) => a.d - b.d)[0];
  return near ? near.o : { name: 'this spot', az: c.az, alt: c.alt, type: 'spot' };
}
// Track wherever the telescope is pointing now. Only starts tracking; never changes the alignment.
function trackSpot() {
  if (state.slewing) return;
  const t = targetAt(state.scope);
  setTracking(t);
  toast(`📌 Tracking ${t.name}. It will stay in view as the sky turns.`);
}
// Point at the map centre: Free mode = where the map is; Telescope mode = where it already points (resume).
function pointHere() {
  const c = { az: state.az, alt: state.alt };
  const { tfov } = epNumbers(state.ep.f);
  if (angSep(c, state.scope) < tfov / 2) return trackSpot(); // already there: just (re)start tracking
  if (c.alt < minAlt()) return toast(`⬇ That spot is too low (below ${minAlt()}°). Pick somewhere higher in the sky.`);
  const target = targetAt(c);
  if (target.type !== 'spot') select(target);
  startCountdown(target);
}
$('btnTrackSpot').onclick = trackSpot;
// "Countdown before moving" as saved in Setup ("5 s" → 5). Never skipped: anything unreadable counts from 3.
const countdownSecs = () => { const n = parseInt(savedSettings.Countdown, 10); return n > 0 ? n : 3; };
let cdTarget = null; // what the countdown on screen is for
function startCountdown(o) {
  offerResume(null); showArrive(null);
  cdTarget = o;
  let n = countdownSecs();
  $('cdTarget').textContent = o.name; $('cdNum').textContent = n;
  $('countdown').classList.remove('hidden');
  speak(`Hands off! ${n}`);
  clearInterval(cdTimer);
  cdTimer = setInterval(() => {
    n--;
    if (n > 0) { $('cdNum').textContent = n; speak(`${n}`, { after: true }); return; }
    cancelCountdown();
    slewTo(o);
  }, 1000);
}
function cancelCountdown(msg) { clearInterval(cdTimer); cdTarget = null; $('countdown').classList.add('hidden'); if (msg) toast(msg); }
$('cdCancel').onclick = () => { cancelCountdown('Go-to cancelled.'); hush(); };
// End the go-to in progress. Each slew animates on its own, so clearing state.slewing isn't enough.
function cancelSlew() {
  if (state.slewing) state.slewing.cancel = true;
  state.slewing = null;
  showMove(null);
}
// The card with the rocket. s: the go-to in progress, or null.
function showMove(s, done = 0) {
  $('moveCard').classList.toggle('hidden', !s);
  document.body.classList.toggle('moving', !!s);
  if (!s) return;
  $('mvIcon').textContent = s.to.icon ?? '📌';
  $('mvTo').textContent = `seconds to ${inText(s.to)}`;
  $('mvSecs').textContent = Math.ceil((1 - done) * s.secs);
  $('moveCard').style.setProperty('--done', `${done * 100}%`);
}
// The mount's two go-to speeds, in degrees per second (docs/aux-protocol.md; both measured on the sideways axis only).
const SLEW_FAST = 2.7; // a fast go-to: 40° in 15 s
const SLEW_SLOW = 0.49; // a slow go-to: 10° in 20.5 s
// Seconds an axis runs fast before it goes on slowly, to turn d degrees in secs seconds. 0: slow all the way.
const fastSecs = (d, secs) => Math.max(0, (Math.abs(d) - SLEW_SLOW * secs) / (SLEW_FAST - SLEW_SLOW));
// Degrees an axis has turned, t seconds into a go-to of d degrees that runs fast for the first tf seconds.
const axisAt = (d, tf, t) => Math.sign(d) * Math.min(Math.abs(d), SLEW_FAST * Math.min(t, tf) + SLEW_SLOW * Math.max(0, t - tf));
function slewTo(o) {
  cancelSlew(); // a new go-to replaces the one in progress…
  releaseStick(); // …and takes over from the stick
  const from = { ...state.scope };
  const daz = ((o.az - from.az + 540) % 360) - 180;
  const dalt = o.alt - from.alt;
  // The longer way runs fast throughout and decides how long it takes. The other axis slows down
  // part-way (or is slow from the start), so that both move all the way and finish together.
  const secs = Math.max(Math.abs(daz), Math.abs(dalt)) / SLEW_FAST;
  const tfAz = fastSecs(daz, secs), tfAlt = fastSecs(dalt, secs);
  const dur = Math.max(800, secs * 1000);
  const t0 = performance.now();
  state.slewing = { cancel: false, to: o, secs: dur / 1000 };
  const s = state.slewing;
  setTracking(null); $('trackName').textContent = o.name; $('roMotors').textContent = 'slewing…';
  speak('It\'s moving. Hands behind your back.');
  (function step(t) {
    if (s.cancel) return;
    // t can be a little before t0 in the first frame
    const k = Math.max(0, Math.min(1, (t - t0) / dur));
    const turned = (d, tf) => (k === 1 ? d : axisAt(d, tf, k * dur / 1000)); // from the time alone, so a slow frame can't overshoot
    state.scope = { az: (from.az + turned(daz, tfAz) + 360) % 360, alt: from.alt + turned(dalt, tfAlt) };
    showMove(s, k);
    if (state.follow === 'scope') { state.az = state.scope.az; state.alt = state.scope.alt; }
    draw();
    if (k < 1) requestAnimationFrame(step);
    else {
      cancelSlew(); setTracking(o); draw();
      if (alignOpen() && o === align.target) return toast(`Nearly there! Look for ${inText(o)} through the red-dot finder.`);
      if (o.type !== 'spot' && !alignOpen()) return showArrive(o);
      toast(`Arrived at ${o.name}! Look in the eyepiece 👀`);
      speak(`We're here! ${LOOK}`);
    }
  })(t0);
}
// ---------------------------------------------------------------- arrival card
const LOOK = 'Look in the little eyepiece. Don\'t touch, just look.';
let arrive = null; // { o, step }: 'look', 'seen', or the number of a help step. null: no card
const wideEyepiece = () => epChoices().at(-1); // the one that shows the most sky; undefined when none is kept in Setup
// For the parent, one at a time: [picture, question, what to do]
const helpSteps = (o) => [
  ['🔭', 'Is the lens cap off?', 'Look at the big front end of the telescope.'],
  ['👁️', !wideEyepiece() ? 'Is an eyepiece in?' : wideEyepiece().zoom ? `Is the eyepiece turned to ${wideEyepiece().f} mm?` : `Is the ${wideEyepiece().f} mm eyepiece in?`, 'That one shows the most sky. Tell the 👁️ menu at the top too.'],
  ['🔄', 'Turn the focus knob slowly.', 'Stop when it looks sharp.'],
  ['🔴', `Is the red dot on ${inText(o)}?`, 'Look through the red-dot finder on top of the tube.'],
  ['🕹️', 'Nudge it with the joystick.', `Put the red dot on ${inText(o)} and look again. Then press Track this spot.`],
];
function showArrive(o, step = 'look') {
  arrive = o && { o, step };
  $('arriveCard').classList.toggle('hidden', !o);
  renderArrive();
  if (!o) return;
  if (step === 'look') speak(`Here it is: ${inText(o)}! ${LOOK}`);
  else if (step === 'seen') speak(nextTile() ? `Well done! Next: ${inText(nextTile())}?` : 'Well done! That\'s all for tonight!');
  else speak(helpSteps(o)[step][1]);
}
const nextTile = () => tonight.find((o) => !seen.has(o));
function renderArrive() {
  if (!arrive) return;
  const { o, step } = arrive, next = nextTile(), help = helpSteps(o)[step];
  const saw = '<button class="big go" data-ar="saw"><span>⭐</span>I saw it!</button>';
  let title, pic, text, buttons;
  if (step === 'look') {
    title = `Here it is: ${inText(o)}!`;
    pic = epChoices().length ? '<canvas></canvas>' : `<span>${o.icon}</span>`;
    text = `<b>👁️ ${LOOK}</b><span class="dim small">${expectation(o)}${o.type === 'planet' && epChoices().length ? ` Drawn ${planetTimes(o, epNumbers(state.ep.f).tfov)} times bigger here.` : ''}</span>`;
    buttons = `${saw}<button class="big secondary" data-ar="help"><span>🤷</span>I can't see it</button>`;
  } else if (step === 'seen') {
    title = 'Well done!'; pic = '<span>⭐</span>';
    text = next ? '<b>What shall we look at next?</b>' : '<b>That\'s all for tonight! 🌙</b>';
    buttons = next ? `<button class="big go" data-ar="next"><span>${next.icon}</span>${next.name}</button>` : '';
  } else {
    title = `Grown-up help: ${step + 1} of ${helpSteps(o).length}`;
    pic = `<span>${help[0]}</span>`; text = `<b>${help[1]}</b>${help[2]}`;
    const last = step === helpSteps(o).length - 1;
    buttons = `${last ? '<button class="secondary" data-ar="joystick">🕹️ Show joystick</button><button class="secondary" data-ar="track">📌 Track this spot</button>' : ''}
      ${saw}<button class="big secondary" data-ar="${last ? 'look' : 'help'}"><span>${last ? '👁️' : '➡️'}</span>${last ? 'Look again' : 'Next'}</button>`;
  }
  $('arriveCard').innerHTML = `<h2>${title}</h2><button class="icon" data-ar="close" title="Close" aria-label="Close">✕</button>
    <div class="ar-pic">${pic}</div><div class="ar-text">${text}</div><div class="ar-btns">${buttons}</div>`;
  const cv = $('arriveCard').querySelector('canvas');
  if (cv) drawPreview(cv, o, epNumbers(state.ep.f).tfov);
}
$('arriveCard').addEventListener('click', (e) => {
  const a = e.target.closest('button')?.dataset.ar; if (!a) return;
  const { o, step } = arrive;
  if (a === 'saw') { seen.add(o); renderLeft(); showArrive(o, 'seen'); }
  if (a === 'help') showArrive(o, step === 'look' ? 0 : step + 1);
  if (a === 'look') showArrive(o);
  if (a === 'joystick') showPanel('control');
  if (a === 'track') trackSpot();
  if (a === 'close') { showArrive(null); hush(); }
  if (a === 'next') { const n = nextTile(); showArrive(null); select(n, { fly: true }); } // only shows it: Go is the child's to press
});
function setTracking(o) {
  if (o) offerResume(null);
  state.tracking = o || null;
  $('trackChip').classList.toggle('off', !o && !state.slewing);
  $('trackVerb').textContent = o ? 'Tracking' : state.slewing ? 'Moving' : 'Telescope';
  $('trackName').textContent = o ? o.name : state.slewing ? '…' : 'stopped';
  $('roMotors').textContent = o ? `tracking ${o.name}` : 'idle';
  if (alignOpen()) alignMoved(o);
}
$('trackChip').onclick = (e) => {
  e.stopPropagation();
  const menu = $('trackMenu');
  if (!menu.classList.contains('hidden')) return closeMenus();
  closeMenus();
  const t = state.tracking;
  menu.innerHTML = `<h4>${t ? `Following ${t.name} as the sky turns` : 'Telescope is not moving'}</h4>
    <button data-a="here" ${state.slewing ? 'disabled' : ''}>🎯 Point telescope here <span class="dim small">${offTarget() ? 'map centre' : t ? '' : 'resume tracking'}</span></button>
    ${t ? '<button data-a="stop">⏸ Pause tracking <span class="dim small">stays pointed here</span></button>' : ''}
    <div class="note">Tracking starts by itself after every go-to. In Free mode, “here” is the grey circle in the middle of the map. The big STOP button stops everything.</div>`;
  placeMenu(menu, $('trackChip'));
};
$('trackMenu').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  closeMenus();
  if (b.dataset.a === 'here') pointHere();
  if (b.dataset.a === 'stop') { const n = state.tracking.name; setTracking(null); toast(`Stopped following ${n}. It will slowly drift out of view.`); }
});
// The card after a STOP. It only offers: nothing moves until its button is pressed. It stays until it is
// used or closed, or the telescope gets something new to do.
let resume = null; // { o, goto, look }: look: whose arrival card was still open
function offerResume(r) {
  if (alignOpen()) r = null; // the wizard's card has its own "Go there again"
  resume = r;
  $('resume').classList.toggle('hidden', !r);
  if (!r) return;
  $('resumeIcon').textContent = r.o.icon ?? '📌';
  $('resumeText').textContent = r.goto ? `Go to ${r.o.name}` : `Follow ${r.o.name} again`;
}
$('btnResumeClose').onclick = () => offerResume(null);
$('btnResume').onclick = () => {
  const { o, goto, look } = resume;
  // Following again needs no countdown while the telescope still points there: same rule as pointHere().
  if (!goto && angSep(o, state.scope) < epNumbers(state.ep.f).tfov / 2) {
    setTracking(o);
    if (look) return showArrive(look);
    return toast(`📌 Following ${o.name} again. It will stay in view as the sky turns.`);
  }
  if (o.alt < minAlt()) return toast(`⬇ ${o.name} is too low now. Pick something higher in the sky.`);
  if (state.follow === 'free' && offTarget()) setFollow('scope');
  startCountdown(o);
};
function estop() {
  const going = cdTarget ?? state.slewing?.to;
  if (going) offerResume({ o: going, goto: true });
  else if (state.tracking) { // else keep a card that is already there
    offerResume({ o: state.tracking, goto: false, look: arrive && arrive.step !== 'seen' ? arrive.o : null });
    showArrive(null); // the carry-on card brings it back
  }
  cancelCountdown();
  cancelSlew();
  releaseStick();
  setTracking(null);
  toast('🛑 Stopped. Telescope motors are off.');
  speak('Stopped.');
}
// STOP acts when it is pressed, not on release: with another finger down, Chrome sends no click at all.
for (const b of [$('btnEstop'), $('cdStop')]) {
  b.addEventListener('pointerdown', estop);
  b.addEventListener('click', (e) => { if (e.detail === 0) estop(); }); // Enter key; a press has already stopped
  b.addEventListener('keydown', (e) => { if (e.repeat) e.preventDefault(); }); // holding Enter is one press
  // no click after a touch: the countdown's STOP is gone by then, and the click would hit what was under it
  b.addEventListener('touchend', (e) => e.preventDefault());
}
// Space types a space only in a text box. On a slider, menu, tick box or number it means STOP.
const isTextBox = (el) => el.matches('input[type="search"], input[type="text"]');
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' && (e.key !== ' ' || isTextBox(e.target))) return;
  e.preventDefault();
  if (!e.repeat) estop();
});

// ---------------------------------------------------------------- joystick (mock: moves reticle)
// Lets go of the stick for the user: after a STOP it has to be pressed again to move.
const releaseStick = (() => {
  const joy = $('joy'), knob = $('knob');
  let active = null, vec2 = [0, 0], raf = null;
  const R = 110 - 38;
  function setKnob(x, y) { knob.style.transform = `translate(${x}px, ${y}px)`; }
  joy.addEventListener('pointerdown', (e) => {
    if (active !== null) return; // a second finger doesn't take over, or start a second loop
    joy.setPointerCapture(e.pointerId); active = e.pointerId;
    cancelSlew(); // the stick takes over from a go-to
    move(e); loop();
  });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === active) move(e); });
  const release = () => { if (active !== null) setTracking(null); active = null; vec2 = [0, 0]; setKnob(0, 0); cancelAnimationFrame(raf); $('roMotors').textContent = 'idle'; };
  const end = (e) => { if (e.pointerId === active) release(); };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  const lostSight = () => { if (active !== null) release(); };
  window.addEventListener('blur', lostSight);
  document.addEventListener('visibilitychange', () => { if (document.hidden) lostSight(); });
  function move(e) {
    const b = joy.getBoundingClientRect();
    let x = e.clientX - (b.left + b.width / 2), y = e.clientY - (b.top + b.height / 2);
    const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; }
    setKnob(x, y); vec2 = [x / R, -y / R];
  }
  function loop() {
    raf = requestAnimationFrame(loop);
    const max = Number($('maxRate').value);
    const mag = Math.hypot(...vec2), rate = Math.round(mag * max);
    setTracking(null); // before the motors line below, which it also writes
    const ways = [vec2[1] > 0.15 ? 'up' : vec2[1] < -0.15 ? 'down' : '', vec2[0] > 0.15 ? 'right' : vec2[0] < -0.15 ? 'left' : ''];
    if (rate) { $('trackChip').classList.remove('off'); $('trackVerb').textContent = 'Moving'; $('trackName').textContent = 'by hand'; }
    $('roMotors').textContent = rate ? `moving ${ways.filter(Boolean).join(' and ')} (speed ${rate})` : 'idle';
    const degPerFrame = [0, 0.0005, 0.001, 0.003, 0.01, 0.03, 0.08, 0.15, 0.3, 0.5][rate] * 4;
    state.scope.az = (state.scope.az + vec2[0] * degPerFrame + 360) % 360;
    // can't go below the lowest height; if it's already lower, it can only go up
    const floor = Math.min(state.scope.alt, minAlt());
    state.scope.alt = Math.max(floor, Math.min(90, state.scope.alt + vec2[1] * degPerFrame));
    if (state.follow === 'scope') { state.az = state.scope.az; state.alt = state.scope.alt; }
    draw();
  }
  return release;
})();
$('maxRate').oninput = () => $('maxRateVal').textContent = $('maxRate').value;

// ---------------------------------------------------------------- night mode
$('btnNight').onclick = () => { document.body.classList.toggle('night'); $('btnNight').classList.toggle('on'); };

// ---------------------------------------------------------------- toast
let toastT;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 3200); }

// ---------------------------------------------------------------- modals
const modal = $('modal'), body = $('modalBody');
function openModal(html, onMount) { body.innerHTML = html; modal.classList.remove('hidden'); document.body.classList.add('modal-open'); onMount?.(body); }
function closeModal() { modal.classList.add('hidden'); document.body.classList.remove('modal-open'); }
modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('[data-close]')) closeModal(); });

// What the wizard can aim at, worked out from the sky right now: the Moon first, then bright planets, then bright
// stars, brightest first. The Moon and planets only have to clear the lowest height; stars must be 20–70° up.
const ALIGN_SPOTS = [
  ...OBJECTS.filter((o) => ['moon', 'planet', 'star'].includes(o.type)),
  ...Object.values(STAR_POS).filter((s) => !OBJECTS.some((o) => o.name === s.n)).map((s) => ({ ...s, name: s.n, type: 'star', icon: '⭐' })),
].filter((o) => o.mag < 1.5).sort((a, b) => (b.type === 'moon') - (a.type === 'moon') || (a.type === 'star') - (b.type === 'star') || a.mag - b.mag);
const azApart = (a, b) => Math.abs(((a.az - b.az + 540) % 360) - 180);
// What the wizard aims at now, the first and second target once they are done, the ones that couldn't be used, and how far the
// telescope is with this one: 'idle' | 'moving' | 'stopped' (before it got there) | 'there'.
const newAlign = () => ({ step: 0, target: null, first: null, second: null, skipped: [], at: 'idle' });
let align = newAlign();
// Up to three choices, well apart from each other and from the ones that couldn't be used (a tree hides what is
// next to it too); the second target must be far round the sky from the first.
function alignChoices() {
  const picked = [];
  for (const o of ALIGN_SPOTS) {
    if (o.alt < minAlt() || (o.type === 'star' && (o.alt < 20 || o.alt > 70))) continue;
    if (align.first && azApart(o, align.first) <= 60) continue;
    if (picked.length < 3 && [...picked, ...align.skipped].every((x) => angSep(o, x) >= 30)) picked.push(o);
  }
  return picked;
}
const inText = (o) => o.name.replace(/^The /, 'the ');
const dirWord = (o) => ({ N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' })[compassDir(o.az)];
const howToSpot = (o) => (o.type === 'moon' ? 'You can\'t mistake it.' : o.type === 'planet' ? 'It looks like a bright star that doesn\'t twinkle.' : 'It is one of the brightest stars, and it twinkles.');
const alignOpen = () => !$('alignCard').classList.contains('hidden');
function closeAlignCard() { $('alignCard').classList.add('hidden'); document.body.classList.remove('aligning'); hush(); draw(); }
// The card for the target steps. It shows only what is needed now: choose and go, or centre.
function renderAlignCard() {
  const second = align.step === 3, list = alignChoices();
  if (align.at !== 'moving' && align.at !== 'there' && !list.includes(align.target)) align.target = list[0] ?? null;
  const t = align.target, last = align.skipped.at(-1);
  let text, buttons;
  if (!t) {
    text = `<p>${last ? 'That was the last bright one that is high enough.' : 'Nothing bright is high enough for this right now.'}</p>`;
    buttons = last ? '<button class="big go" data-al="again">Show them all again</button>' : '';
  } else if (align.at === 'moving') {
    text = `<p><b>Moving to ${inText(t)}…</b></p><p>Keep hands clear. <b>STOP</b> stops it at once.</p>`;
    buttons = '';
  } else if (align.at === 'there') {
    text = `<ol><li>The finder's <b>red dot</b> shows where the telescope points. Drive with the joystick until it is on ${inText(t)}.</li>
      <li>Look in the <b>eyepiece${epChoices().length ? ` (${wideEyepiece().f} mm)` : ''}</b> and nudge ${inText(t)} to the middle.</li>
      <li>Blurry? Turn the <b>focus knob</b> slowly until it is sharp.</li></ol>`;
    buttons = `<button class="big go" data-al="middle">✅ It's in the middle!</button><button class="secondary" data-al="joystick">🕹️ Show joystick</button>
      <button class="secondary" data-al="next">I can't find it</button><button class="secondary" data-al="go">Go again</button>`;
  } else {
    const intro = align.at === 'stopped' ? `<b>Stopped before it got to ${inText(t)}.</b> Go there again when you are ready.`
      : `${last && !second ? `Let's try another one. ` : ''}<b>${t.name}</b> is in the ${dirWord(t)}. ${howToSpot(t)}${second || last ? '' : ' This is also your child\'s first look!'}`;
    text = `<p>${intro}</p>
      <div class="choice">${list.map((o) => `<button data-target="${o.name}" class="${o === t ? 'on' : ''}">${o.icon} ${o.name}<br><small class="dim">${dirWord(o)} · ${Math.round(o.alt)}° up</small></button>`).join('')}</div>
      <p class="dim">It only turns <b>roughly</b> that way${second ? '.' : ', and can stop well to one side. The red-dot finder and the joystick do the rest.'}</p>`;
    buttons = `<button class="big go" data-al="go">Go there${align.at === 'stopped' ? ' again' : ''} 🚀</button><button class="secondary" data-al="next">It's behind a tree or a house</button>`;
  }
  if (second && align.at !== 'moving') buttons += '<button class="secondary" data-al="skip">Skip</button>';
  $('alignCard').innerHTML = `<div class="ac-head"><button class="icon" data-al="back" title="Back" aria-label="Back" ${align.at === 'moving' ? 'disabled' : ''}>←</button><small class="dim">Step ${align.step + 1} of ${ALIGN_STEPS.length}</small><button class="icon" data-al="close" title="Close" aria-label="Close">✕</button></div>
    <h2>${ALIGN_STEPS[align.step].t}${t ? `: ${inText(t)} ${t.icon}` : ''}</h2>
    <div class="ac-text">${second && align.at === 'idle' ? '<p class="dim">More accurate, but you can skip it: one is enough for the Moon and planets.</p>' : ''}${text}</div>
    <div class="ac-btns">${buttons}</div>`;
  $('alignCard').classList.remove('hidden');
  document.body.classList.add('aligning');
  draw(); // the map makes room for the card
  // Aloud: the heading and the one instruction that matters. The go-to and STOP have their own words.
  const now = !t ? 'Nothing bright is high enough right now.' : align.at === 'idle' ? 'Press the green button to go there.'
    : align.at === 'there' ? `Drive with the joystick until the red dot is on ${inText(t)}.` : '';
  if (now) speak(`${ALIGN_STEPS[align.step].t}${t ? `: ${inText(t)}` : ''}. ${now}`);
}
// The telescope started, stopped or arrived (called for every change of tracking, so also while the stick is held).
function alignMoved(tracked) {
  const was = align.at, to = state.slewing?.to;
  if (to) align.at = to === align.target ? 'moving' : 'idle';
  else if (was === 'moving') align.at = tracked === align.target ? 'there' : 'stopped';
  if (align.at !== was) renderAlignCard();
}
$('alignCard').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const t = align.target, a = b.dataset.al;
  if (b.dataset.target) { align.target = ALIGN_SPOTS.find((x) => x.name === b.dataset.target); align.at = 'idle'; return renderAlignCard(); }
  if (a === 'go') return t.alt < minAlt() ? toast(`⬇ ${t.name} is too low now. Pick something higher in the sky.`) : goTo(t);
  if (a === 'joystick') return showPanel('control');
  if (a === 'next') { align.skipped.push(t); align.at = 'idle'; return renderAlignCard(); }
  if (a === 'again') { align.skipped = []; return renderAlignCard(); }
  if (a === 'close') return closeAlignCard();
  if (a === 'middle') {
    // From now on the app knows where the telescope really points: at the target.
    releaseStick();
    state.scope = { az: t.az, alt: t.alt };
    if (state.follow === 'scope') { state.az = t.az; state.alt = t.alt; }
    setTracking(t);
    toast(`✅ Got it! The telescope is on ${inText(t)}.`);
    if (align.step === 2) align.first = t; else align.second = t;
  }
  openAlign(align.step + (a === 'back' ? -1 : 1));
});

const ALIGN_STEPS = [
  { t: 'Where?', html: () => `
    <h2>Where are you? 📍</h2>
    <p class="dim">The sky looks different from every place on Earth, so the telescope needs to know where you are and what time it is.</p>
    <div class="choice" style="grid-template-columns:1fr"><button class="on">⭐ Same place as last time: <b>Philadelphia, PA</b> <span class="dim">(saved 26 Dec)</span></button></div>
    <div class="dim small" style="margin:6px 2px">…or somewhere new:</div>
    <div class="choice"><button>📡 Use this device's location</button><button>🔢 Type a ZIP code</button><button>🗺️ Pick on a map</button></div>
    <div class="mapbox">[ map / ZIP entry appears here when "somewhere new" is picked ]</div>
    <p>🕙 Time from this device: <b>Sat 26 Dec 2026, 10:00 PM EST</b> ✓</p>` },
  { t: 'Set up', html: () => `
    <h2>Set up the telescope 🔭</h2>
    <p><b>Grown-up: do this before your child comes outside.</b></p>
    <ol class="setup">
      <li><span>📐</span><div>Stand the tripod on firm, flat ground. Make it level with the bubble level.</div></li>
      <li><span>🔌</span><div>Turn the power switch <b>on</b>.</div></li>
      <li><span>🧭</span><div>Point the tube <b>north</b> and <b>level</b> with the ground. <span class="dim">(Compass: a little left ↺)</span></div></li>
      <li><span>⚫</span><div>Take the lens cap <b>off</b> the big front end. <span class="dim">Never while the Sun is up.</span></div></li>
      <li><span>🔴</span><div>Switch on the <b>red-dot finder</b>, the little sight on top of the tube.</div></li>
      <li><span>👁️</span><div>Put in the ${wideEyepiece()?.zoom ? `<b>zoom eyepiece</b> and turn it to <b>${wideEyepiece().f} mm</b>` : `<b>${wideEyepiece() ? `${wideEyepiece().f} mm ` : ''}eyepiece</b>`}.</div></li>
    </ol>
    <p class="dim">Tip: Polaris (the North Star) is straight north. The phone compass helps, but stay away from metal.</p>` },
  { t: 'First target', card: true },
  { t: 'Second target', card: true },
  { t: 'Done', html: () => `
    <h2>All set! 🎉</h2>
    <div class="illus">🌌</div>
    <p>Pointing accuracy: <b>about 0.3°</b>.${accuracyNote(0.3)}</p>
    <p>Try one of <b>Tonight's best</b> on the left. Tip: if something isn't quite centred after a go-to, center it with the joystick and press <b>📌 Track this spot</b> on the Drive tab.</p>` },
];
// An object that lands `err` degrees from the middle is in view only if half the view is wider than that
function accuracyNote(err) {
  const w = wideEyepiece(); if (!w) return '';
  const { tfov } = epNumbers(w.f), view = `the ${tfov.toFixed(2)}° view at ${w.f} mm`;
  return err < tfov / 2 ? ` Things should land inside ${view}${w.zoom ? ', so look there first, then zoom in' : ''}.` : ` Things may land just outside ${view}: nudge with the joystick.`;
}
function openAlign(i = 0) {
  if (i < 2) align = newAlign();
  if (ALIGN_STEPS[i].card) {
    if (i === 2 && align.first) align = { ...newAlign(), target: align.first }; // back from the second target
    else if (i !== align.step) align.target = null;
    Object.assign(align, { step: i, second: null, at: 'idle' });
    closeModal(); offerResume(null); showArrive(null);
    return renderAlignCard();
  }
  align.step = i;
  closeAlignCard();
  if (i === 4) document.querySelector('[data-open="align"] b').textContent = align.second ? '2 targets' : '1 target';
  const steps = ALIGN_STEPS.map((s, k) => `<div class="st ${k < i ? 'done' : k === i ? 'cur' : ''}"><div class="b"></div>${s.t}</div>`).join('');
  openModal(`<div class="steps">${steps}</div><div class="step-body">${ALIGN_STEPS[i].html()}</div>
    <div class="step-nav"><button class="secondary" id="stBack" ${i === 0 ? 'disabled' : ''}>← Back</button>
    <button class="big go" id="stNext" style="padding:10px 22px">${i === ALIGN_STEPS.length - 1 ? 'Start observing' : 'Next →'}</button></div>`, (el) => {
    el.querySelector('#stBack').onclick = () => openAlign(i - 1);
    el.querySelector('#stNext').onclick = () => (i === ALIGN_STEPS.length - 1 ? closeModal() : openAlign(i + 1));
    choiceButtons(el);
  });
}
function choiceButtons(el) {
  el.querySelectorAll('.choice').forEach((ch) => ch.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    ch.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  }));
}
function openConnect() {
  openModal(`
    <h2>Connect the telescope 🔌</h2>
    <div class="choice">
      <button class="on">🔌 USB cable<br><small class="dim">FT232R adapter</small></button>
      <button>🎮 Practice mode<br><small class="dim">simulated telescope</small></button>
      <button disabled style="opacity:.4">📶 Bluetooth<br><small class="dim">future</small></button>
    </div>
    <ol class="checklist" style="font-size:15px;line-height:1.8">
      <li>Plug the cable into the telescope's hand-control socket and the computer. ✅ <span class="dim">adapter found (remembered from last time)</span></li>
      <li>Turn on the telescope power. ✅ <span class="dim">both motors answered (v5.21)</span></li>
    </ol>
    <p class="dim">First time only: the browser asks which device to use — pick <b>FT232R USB UART</b>. After that it reconnects automatically.</p>
    <div class="row gap"><button class="big go" style="padding:10px 16px" data-close>Connected ✓</button><button class="secondary">Choose a different adapter…</button></div>`);
}
// Only the where-and-when step: it doesn't lead on into the wizard, and leaves one that is open as it is.
function openWhere() {
  openModal(`${ALIGN_STEPS[0].html()}<div class="step-nav"><span></span><button class="big go" style="padding:10px 22px" data-close>Done</button></div>`, choiceButtons);
}
document.querySelectorAll('[data-open]').forEach((b) => b.onclick = () => ({ align: openAlign, connect: openConnect, where: openWhere })[b.dataset.open]());

// ---------------------------------------------------------------- settings: edit → Save → Confirm / Cancel
const settingEls = [...document.querySelectorAll('[data-setting]')];
const valOf = (el) => (el.type === 'checkbox' ? (el.checked ? el.dataset.on || 'on' : el.dataset.off || 'off') : el.value);
const textOf = (el, v) => (el.tagName === 'SELECT' ? [...el.options].find((o) => o.value === v)?.text ?? v : v);
const keyOf = (el) => (el.type === 'checkbox' ? (el.checked ? 'on' : 'off') : el.value);
let savedSettings = Object.fromEntries(settingEls.map((el) => [el.dataset.setting, keyOf(el)]));
let confirming = false;
function pendingChanges() {
  return settingEls.filter((el) => keyOf(el) !== savedSettings[el.dataset.setting]).map((el) => {
    const from = savedSettings[el.dataset.setting];
    const fromTxt = el.type === 'checkbox' ? (from === 'on' ? el.dataset.on || 'on' : el.dataset.off || 'off') : textOf(el, from);
    return { name: el.dataset.setting, from: fromTxt, to: el.type === 'checkbox' ? valOf(el) : textOf(el, el.value) };
  });
}
function refreshSaveBar() {
  document.querySelectorAll('.ep-item').forEach((row) => {
    const cb = row.querySelector('input'), b = row.querySelector('.rm'); if (!cb) return;
    row.classList.toggle('removed', !cb.checked);
    b.textContent = cb.checked ? '✕' : '↺'; b.title = cb.checked ? 'Remove this eyepiece' : 'Keep this eyepiece';
  });
  const ch = pendingChanges(), n = ch.length;
  if (!n) confirming = false;
  $('panel-setup').classList.toggle('confirming', confirming);
  $('pendingList').classList.toggle('hidden', !confirming);
  $('pendingList').innerHTML = confirming ? `<div class="confirm-q">Grown-up check: save these?</div>` + ch.map((c) => `<li><b>${c.name}</b>: <s>${c.from}</s> → <b>${c.to}</b></li>`).join('') : '';
  const save = $('btnSaveSettings'), undo = $('btnUndoSettings');
  save.disabled = undo.disabled = !n;
  save.textContent = confirming ? '✓ Confirm' : n ? `Save ${n} change${n > 1 ? 's' : ''}` : 'Save changes';
  undo.textContent = confirming ? 'Cancel' : 'Undo';
}
// Keep a typed number inside its limits; a blank box goes back to the saved value.
settingEls.filter((el) => el.type === 'number').forEach((el) => el.addEventListener('change', () => {
  el.value = el.value === '' ? savedSettings[el.dataset.setting] : Math.max(Number(el.min), Math.min(Number(el.max), Number(el.value)));
}));
settingEls.forEach((el) => { el.addEventListener('change', refreshSaveBar); el.addEventListener('input', refreshSaveBar); });
document.querySelectorAll('.ep-item .rm').forEach((b) => b.onclick = () => {
  const cb = b.closest('.ep-item').querySelector('input');
  cb.checked = !cb.checked;
  refreshSaveBar();
});
function revertSettings() {
  for (const el of settingEls) {
    const v = savedSettings[el.dataset.setting];
    if (el.type === 'checkbox') el.checked = v === 'on'; else el.value = v;
  }
  refreshSaveBar();
}
$('btnUndoSettings').onclick = () => { if (confirming) { confirming = false; refreshSaveBar(); } else revertSettings(); };
$('btnSaveSettings').onclick = () => {
  if (!confirming) { confirming = true; refreshSaveBar(); $('btnUndoSettings').focus(); return; } // focus: Enter twice cancels
  savedSettings = Object.fromEntries(settingEls.map((x) => [x.dataset.setting, keyOf(x)]));
  confirming = false;
  applySettings(); refreshSaveBar();
  toast('Settings saved on this device ✓');
};
function applySettings() {
  skySetting = savedSettings['Sky darkness'];
  state.showLines = savedSettings['Constellation lines'] === 'on';
  state.showNames = savedSettings['Names'] === 'on';
  if (!epChoices().some((c) => c.f === state.ep.f) && epChoices().length) state.ep.f = epChoices().at(-1).f;
  renderLeft(); renderInfo(); renderEpButton(); draw();
}

// ---------------------------------------------------------------- boot
window.addEventListener('resize', resize);
resize();
state.az = state.scope.az; state.alt = state.scope.alt;
setFollow('scope', { instant: true });
renderLeft();
renderInfo();
renderEpButton();
renderSound();
