// The telescope in use, chosen in Setup. Reactive ($state), so the map and menus follow it.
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
