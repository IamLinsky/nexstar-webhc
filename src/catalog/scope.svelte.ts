// The optics in use: telescope preset and the eyepiece list, both chosen in Setup. Reactive ($state),
// so the map, the menus and the eyepiece preview follow them.
export type Telescope = { id: string; name: string; focal: number; aperture: number; note: string };
export const TELESCOPES: Telescope[] = [
  { id: 'nexstar102gt', name: 'NexStar 102GT', focal: 1000, aperture: 102, note: '102 mm, 1000 mm, f/9.8' },
  { id: 'draco62', name: 'Founder Optics Draco 62', focal: 300, aperture: 62, note: '62 mm, 300 mm, f/4.8' },
  { id: 'draco62r', name: 'Draco 62 + 0.83× reducer', focal: 250, aperture: 62, note: '62 mm, 250 mm, f/3.9 (the reducer is meant for cameras)' },
];
export const SCOPE: Telescope = $state({ ...TELESCOPES[0] });
export function setTelescope(id: string) {
  Object.assign(SCOPE, TELESCOPES.find((t) => t.id === id) ?? TELESCOPES[0]);
}
export const maxUsefulMag = () => SCOPE.aperture * 2;

/**
 * An eyepiece: a fixed one has one stop; a zoom has its click-stops. afov = apparent field in degrees
 * at the shortest and at the longest focal length (the same for a fixed eyepiece).
 */
export type Eyepiece = { id: string; name: string; stops: number[]; afov: [number, number] };
export const DEFAULT_EYEPIECES: Eyepiece[] = [
  { id: 'sv135', name: 'SV135 zoom', stops: [7, 10, 14, 17, 21], afov: [60, 40] },
  { id: 'h125', name: 'Huygens (original)', stops: [12.5], afov: [40, 40] },
];
export const OPTICS: { eyepieces: Eyepiece[] } = $state({ eyepieces: DEFAULT_EYEPIECES });
export function setEyepieces(list: Eyepiece[]) {
  OPTICS.eyepieces = list;
}

export type EpChoice = { f: number; ep: Eyepiece; afov: number; zoom: boolean };
/** Every focal length on hand, shortest first (a zoom adds each click-stop). */
export function epChoices(list: Eyepiece[] = OPTICS.eyepieces): EpChoice[] {
  const out: EpChoice[] = [];
  for (const ep of list) {
    const lo = Math.min(...ep.stops), hi = Math.max(...ep.stops);
    for (const f of ep.stops) {
      if (out.some((c) => c.f === f)) continue; // same focal length twice: the first one wins
      const k = hi === lo ? 0 : (f - lo) / (hi - lo);
      out.push({ f, ep, afov: ep.afov[0] + (ep.afov[1] - ep.afov[0]) * k, zoom: ep.stops.length > 1 });
    }
  }
  return out.sort((a, b) => a.f - b.f);
}
export const widestEyepiece = (): EpChoice | undefined => epChoices().at(-1);
export const afovFor = (f: number) => epChoices().find((c) => c.f === f)?.afov ?? 50;
export const epLabel = (f: number) => `${f} mm · ${epChoices().find((c) => c.f === f)?.ep.name ?? 'eyepiece'}`;
export function epNumbers(f: number) {
  if (!f) return { mag: 0, tfov: 1 };
  const mag = SCOPE.focal / f;
  return { mag, tfov: afovFor(f) / mag };
}
