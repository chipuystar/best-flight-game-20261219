// DUSKLINE COURIER — tuning, palette and sortie definitions.
// One original job: deliver dawn-mail across a neon archipelago before dark.

export const VIEW = { w: 1280, h: 720, focal: 640, horizon: 318 };

export const PALETTE = {
  ink: '#0a0618', panel: 'rgba(10,8,34,.78)', panelEdge: '#35f1ff',
  cyan: '#35f1ff', pink: '#ff2e88', gold: '#ffc53d', orange: '#ff7a2f',
  mint: '#43ffb0', violet: '#8b5cff', paper: '#fff4df', dim: '#a9b7ff',
  danger: '#ff4655',
};

export const PLANE = {
  stallKnots: 92, cruiseKnots: 205, maxKnots: 330,
  turnRate: 0.62, climbRate: 118, fuelBurn: 0.62,
};

export const SORTIES = [
  {
    id: 'dawn-mail', name: 'SORTIE 01 · DAWN MAIL', rings: 10,
    wind: 7, fuel: 100, par: 150, cargo: true,
    brief: 'Thread the mail rings, drop the parcel, land before dark.',
  },
  {
    id: 'storm-post', name: 'SORTIE 02 · STORM POST', rings: 12,
    wind: 16, fuel: 88, par: 165, cargo: true,
    brief: 'Gusts over the ridge. Keep the wings level, keep the combo alive.',
  },
  {
    id: 'last-light', name: 'SORTIE 03 · LAST LIGHT', rings: 14,
    wind: 11, fuel: 76, par: 180, cargo: true,
    brief: 'Low fuel, low sun. Every throttle decision counts.',
  },
];

export const CONTROLS = [
  ['MOUSE', 'steer'], ['A / D', 'bank'], ['↑ / ↓', 'climb / dive'],
  ['W / S', 'throttle'], ['SHIFT', 'boost'], ['SPACE', 'air brake'],
  ['F', 'drop cargo'], ['C', 'camera'], ['1–3', 'sortie'],
  ['P', 'pause'], ['R', 'restart'], ['M', 'sound'],
];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const headingDeg = (rad) => ((rad * 180 / Math.PI) % 360 + 360) % 360;
export const pad = (n, w = 3) => String(Math.round(n)).padStart(w, '0');
export const fmtTime = (s) => `${Math.floor(s / 60)}:${pad(Math.max(0, s) % 60, 2)}`;
