// The archipelago: seeded islands, a ridge, a lit harbour city,
// the courier ring course, the cargo drop zone and the home runway.

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry(20261219);

// Islands sit mostly off the flight corridor so the course reads clearly,
// with a ridge of peaks to the east and the harbour city to the west.
export const ISLANDS = [];
for (let i = 0; i < 46; i++) {
  const side = i % 2 ? 1 : -1;
  ISLANDS.push({
    x: side * (420 + rng() * 2600),
    z: -600 + rng() * 7600,
    r: 340 + rng() * 780,
    h: 60 + rng() * 300,
    seed: rng() * 20,
  });
}
// Home island under the runway and the start island behind the pilot.
ISLANDS.push({ x: 0, z: 5650, r: 980, h: 46, seed: 3.1 });
ISLANDS.push({ x: -260, z: -520, r: 760, h: 120, seed: 7.7 });
ISLANDS.push({ x: 1500, z: 3100, r: 900, h: 390, seed: 1.9 });
ISLANDS.push({ x: -1450, z: 2500, r: 820, h: 210, seed: 5.4 });
for (const [x, z, h] of [[-640, 1450, 130], [720, 2850, 160], [-600, 3850, 120], [860, 4400, 150], [520, 800, 100]]) {
  ISLANDS.push({ x, z, r: 560, h, seed: x * 0.01 + z * 0.001 });
}

export const RUNWAY = { x: 0, z0: 5280, z1: 6020, halfWidth: 58, alt: 34 };
export const DROP_ZONE = { x: 520, z: 4620, r: 190 };

export function buildCourse(ringCount) {
  const rings = [];
  const offsets = [0, -260, 240, -420, 90, 430, -180, -520, 330, 0, -340, 470, -90, 180];
  const alts = [300, 350, 290, 410, 330, 460, 380, 300, 430, 360, 470, 340, 400, 320];
  for (let i = 0; i < ringCount; i++) {
    rings.push({
      x: offsets[i % offsets.length],
      z: 620 + i * 360,
      alt: alts[i % alts.length],
      r: 92 - Math.min(24, i * 2),
      taken: false, missed: false,
    });
  }
  return rings;
}

export function terrainHeight(x, z) {
  let h = -14;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d2 = dx * dx + dz * dz;
    const rr = isle.r * isle.r;
    if (d2 > rr * 2.4) continue;
    const fall = Math.exp(-d2 / (rr * 0.55));
    const crag = 0.72 + 0.28 * Math.sin(x * 0.011 + isle.seed) * Math.cos(z * 0.009 - isle.seed);
    h = Math.max(h, isle.h * fall * crag - 10);
  }
  // Flatten the home field so the runway sits on honest ground.
  const rdx = Math.abs(x - RUNWAY.x);
  if (z > RUNWAY.z0 - 420 && z < RUNWAY.z1 + 420 && rdx < 420) {
    const t = Math.max(0, 1 - rdx / 420);
    h = h * (1 - t * 0.92) + (RUNWAY.alt - 4) * t * 0.92;
  }
  return h;
}

export const CITY = [];
{
  const cityRng = mulberry(88123);
  for (let i = 0; i < 130; i++) {
    const x = -1450 + (cityRng() - 0.5) * 980;
    const z = 2500 + (cityRng() - 0.5) * 1100;
    const ground = terrainHeight(x, z);
    if (ground < 6) continue;
    CITY.push({ x, z, ground, h: 46 + cityRng() * 190, w: 16 + cityRng() * 26, hue: cityRng() });
  }
}

// Harbour towns along the course, so the islands read as lived-in.
{
  const townRng = mulberry(90210);
  const towns = [[-640, 1450], [720, 2850], [-600, 3850], [860, 4400], [520, 800]];
  for (const [tx, tz] of towns) {
    for (let i = 0; i < 34; i++) {
      const x = tx + (townRng() - 0.5) * 520;
      const z = tz + (townRng() - 0.5) * 520;
      const ground = terrainHeight(x, z);
      if (ground < 4) continue;
      CITY.push({ x, z, ground, h: 30 + townRng() * 110, w: 14 + townRng() * 22, hue: townRng() });
    }
  }
}

export const BEACONS = [];
for (let i = 0; i < 26; i++) {
  const isle = ISLANDS[i % ISLANDS.length];
  BEACONS.push({ x: isle.x, z: isle.z, alt: terrainHeight(isle.x, isle.z) + 26, phase: i * 0.7 });
}

export const CLOUDS = [];
{
  const cloudRng = mulberry(4451);
  for (let i = 0; i < 70; i++) {
    CLOUDS.push({
      x: (cloudRng() - 0.5) * 6400, z: -400 + cloudRng() * 7600,
      alt: 560 + cloudRng() * 420, size: 130 + cloudRng() * 300, drift: 2 + cloudRng() * 5,
    });
  }
}

export function objectiveFor(state) {
  const next = state.rings.find((r) => !r.taken && !r.missed);
  if (next) return { kind: 'ring', x: next.x, z: next.z, alt: next.alt, label: `RING ${state.ringsTaken + 1}/${state.rings.length}` };
  if (state.sortie.cargo && !state.cargoDropped) {
    return { kind: 'drop', x: DROP_ZONE.x, z: DROP_ZONE.z, alt: 320, label: 'DROP ZONE · F' };
  }
  return { kind: 'runway', x: RUNWAY.x, z: (RUNWAY.z0 + RUNWAY.z1) / 2, alt: RUNWAY.alt, label: 'LAND 36' };
}
