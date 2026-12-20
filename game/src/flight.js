// Flight model and sortie rules: throttle discipline, banked turns,
// stall, gusts, fuel, hull, ring scoring, cargo drop and landing grades.

import { PLANE, SORTIES, clamp, wrapAngle } from './config.js';
import { buildCourse, terrainHeight, RUNWAY, DROP_ZONE } from './world.js';

export function newSortie(index = 0) {
  const sortie = SORTIES[clamp(index, 0, SORTIES.length - 1)];
  return {
    sortie, sortieIndex: index, phase: 'flying', camera: 'chase',
    x: 0, z: -160, alt: 300, heading: 0, bank: 0, pitch: 0,
    speed: 196, throttle: 0.62, climb: 0, wind: sortie.wind,
    fuel: sortie.fuel, hull: 100, score: 0, combo: 1, comboTimer: 0,
    rings: buildCourse(sortie.rings), ringsTaken: 0,
    cargoDropped: false, cargoScore: 0, time: 0, message: sortie.brief,
    messageTimer: 6, popups: [], particles: [], trail: [],
    stall: false, warning: '', grade: '', shake: 0, landed: false,
    gear: false, flaps: false, bestCombo: 1, events: [],
  };
}

function say(state, text, seconds = 3.4) {
  state.message = text;
  state.messageTimer = seconds;
}

function popup(state, text, color) {
  state.popups.push({ text, color, life: 1.6, y: 0 });
  if (state.popups.length > 4) state.popups.shift();
}

export function dropCargo(state) {
  if (state.cargoDropped || state.phase !== 'flying') return;
  state.cargoDropped = true;
  const d = Math.hypot(state.x - DROP_ZONE.x, state.z - DROP_ZONE.z);
  if (d < DROP_ZONE.r) {
    const pts = Math.round(900 + (1 - d / DROP_ZONE.r) * 900);
    state.cargoScore = pts;
    state.score += pts;
    popup(state, `PARCEL DELIVERED +${pts}`, '#43ffb0');
    say(state, 'Parcel away — clean drop. Bring her home to runway 36.');
    state.events.push('cargo-good');
  } else {
    popup(state, 'PARCEL IN THE SEA', '#ff4655');
    say(state, 'The parcel splashed wide. Land anyway — mail waits for no one.');
    state.events.push('cargo-bad');
  }
}

function finishSortie(state, grade, bonus) {
  state.phase = 'debrief';
  state.grade = grade;
  state.score += bonus;
  const parBonus = Math.max(0, Math.round((state.sortie.par - state.time) * 12));
  state.score += parBonus;
  say(state, `${grade} · time bonus +${parBonus}`, 9);
  state.events.push('finish');
}

function checkRings(state, prevZ) {
  for (const ring of state.rings) {
    if (ring.taken || ring.missed) continue;
    const crossed = (prevZ - ring.z) * (state.z - ring.z) <= 0 && Math.abs(state.z - ring.z) < 90;
    const near = Math.hypot(state.x - ring.x, state.z - ring.z) < 70;
    if (!crossed && !near) continue;
    const off = Math.hypot(state.x - ring.x, state.alt - ring.alt);
    if (off < ring.r) {
      ring.taken = true;
      state.ringsTaken += 1;
      const centre = 1 - off / ring.r;
      const pts = Math.round((500 + centre * 650) * state.combo);
      state.score += pts;
      state.combo = Math.min(8, state.combo + 1);
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.comboTimer = 9;
      popup(state, centre > 0.72 ? `DEAD CENTRE +${pts}` : `RING CLEAN +${pts}`, centre > 0.72 ? '#ffc53d' : '#35f1ff');
      say(state, centre > 0.72 ? 'Dead centre. The archipelago approves.' : 'Through the ring. Next one is lit gold.');
      state.events.push('ring');
      for (let i = 0; i < 26; i++) {
        state.particles.push({
          x: ring.x + (Math.random() - 0.5) * ring.r, z: ring.z,
          alt: ring.alt + (Math.random() - 0.5) * ring.r,
          vx: (Math.random() - 0.5) * 60, vz: (Math.random() - 0.5) * 60,
          life: 0.9, color: i % 3 ? '#35f1ff' : '#ffc53d',
        });
      }
    } else if (state.z > ring.z + 130) {
      ring.missed = true;
      state.combo = 1;
      popup(state, 'RING MISSED', '#ff7a2f');
      say(state, 'Missed that ring — combo reset. The next one still counts.');
      state.events.push('miss');
    }
  }
}

export function stepFlight(state, input, dt) {
  if (state.phase !== 'flying') return;
  state.time += dt;
  state.messageTimer = Math.max(0, state.messageTimer - dt);
  state.comboTimer -= dt;
  if (state.comboTimer <= 0) state.combo = 1;

  // Throttle, boost and brake trade speed against fuel.
  if (input.throttleUp) state.throttle = clamp(state.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) state.throttle = clamp(state.throttle - dt * 0.55, 0, 1);
  const boost = input.boost && state.fuel > 0 ? 1 : 0;
  const targetSpeed = 78 + state.throttle * 205 + boost * 58 - (input.brake ? 62 : 0) - state.pitch * 46;
  state.speed += clamp(targetSpeed - state.speed, -dt * 74, dt * 52);
  state.fuel = Math.max(0, state.fuel - dt * PLANE.fuelBurn * (0.35 + state.throttle + boost * 1.5));
  if (state.fuel <= 0) { state.throttle = 0; state.warning = 'FUEL EMPTY — GLIDE HOME'; }

  // Bank turns the aircraft; mouse and keys both feed the same stick.
  const stickX = clamp(input.bank + input.mouseX, -1, 1);
  const stickY = clamp(input.pitch + input.mouseY, -1, 1);
  state.bank += (stickX * 0.92 - state.bank) * Math.min(1, dt * 5.2);
  state.pitch += (stickY * 0.62 - state.pitch) * Math.min(1, dt * 4.4);
  const authority = clamp(state.speed / PLANE.cruiseKnots, 0.35, 1.25);
  state.heading = wrapAngle(state.heading + Math.sin(state.bank) * PLANE.turnRate * authority * dt);

  state.stall = state.speed < PLANE.stallKnots && state.pitch > 0.12;
  // On final with the throttle back, she settles toward the strip on her
  // own; the pilot's job is alignment and the flare, not fighting sink.
  const onFinal = Math.abs(state.x - RUNWAY.x) < 260
    && state.z > RUNWAY.z0 - 900 && state.z < RUNWAY.z1
    && state.alt < 240 && state.throttle < 0.48;
  const settle = onFinal && state.pitch <= 0.05 ? -26 : 0;
  const lift = state.stall ? -150 : state.pitch * PLANE.climbRate * authority + settle;
  state.climb += (lift - state.climb) * Math.min(1, dt * 2.6);
  state.alt += state.climb * dt;
  state.alt = clamp(state.alt, 4, 1250);

  // Gusts wander; a steady crosswind drifts the courier off line.
  state.wind = state.sortie.wind + Math.sin(state.time * 0.23) * 6 + Math.sin(state.time * 0.91) * 2.5;
  const prevZ = state.z;
  const dist = state.speed * 1.72 * dt;
  state.x += Math.sin(state.heading) * dist + state.wind * dt * 1.4;
  state.z += Math.cos(state.heading) * dist;
  state.x = clamp(state.x, -3400, 3400);
  state.z = clamp(state.z, -900, 7000);

  state.gear = state.alt < 190 && state.speed < 185;
  state.flaps = state.speed < 175;

  checkRings(state, prevZ);

  // Ground truth: runway landing, terrain scrape, or a wet ending.
  const ground = terrainHeight(state.x, state.z);
  const overRunway = Math.abs(state.x - RUNWAY.x) < RUNWAY.halfWidth + 18
    && state.z > RUNWAY.z0 && state.z < RUNWAY.z1;
  if (overRunway && state.alt <= RUNWAY.alt + 14) {
    const gentle = state.climb > -95 && state.speed < 196 && Math.abs(state.bank) < 0.4;
    state.landed = true;
    if (gentle) {
      const centreBonus = Math.round(1200 - Math.abs(state.x) * 9 - Math.max(0, state.speed - 130) * 4);
      finishSortie(state, state.speed < 152 ? 'SILK LANDING' : 'FIRM LANDING', Math.max(350, centreBonus));
    } else {
      state.hull = Math.max(8, state.hull - 34);
      finishSortie(state, 'HARD ARRIVAL — SHE HELD TOGETHER', 180);
    }
    return;
  }
  if (state.alt <= ground + 12) {
    if (ground < 2) {
      state.hull = Math.max(0, state.hull - 55);
      finishSortie(state, 'DITCHED IN THE LAGOON', 60);
    } else if (state.climb < -120 || state.speed > 250) {
      state.hull = 0;
      finishSortie(state, 'INTO THE RIDGE', 0);
    } else {
      state.hull = Math.max(0, state.hull - 22);
      state.alt = ground + 46;
      state.climb = Math.abs(state.climb) * 0.4 + 26;
      state.shake = 0.7;
      popup(state, 'TERRAIN SCRAPE −22 HULL', '#ff4655');
      say(state, 'You kissed the hillside. Climb, courier, climb.');
      state.events.push('scrape');
    }
  }
  if (state.hull <= 0 && state.phase === 'flying') finishSortie(state, 'AIRFRAME SPENT', 0);

  state.warning = state.stall ? 'STALL — NOSE DOWN, ADD POWER'
    : state.alt < ground + 90 && state.climb < -30 ? 'TERRAIN — PULL UP'
    : state.fuel < 14 && state.fuel > 0 ? 'FUEL LOW'
    : state.fuel <= 0 ? 'FUEL EMPTY — GLIDE HOME' : '';

  // Contrail trail and ring sparks.
  state.trail.push({ x: state.x, z: state.z, alt: state.alt, life: 1.15 });
  if (state.trail.length > 90) state.trail.shift();
  for (const p of state.trail) p.life -= dt;
  state.trail = state.trail.filter((p) => p.life > 0);
  for (const p of state.particles) {
    p.life -= dt; p.x += p.vx * dt; p.z += p.vz * dt; p.alt -= 22 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const p of state.popups) { p.life -= dt; p.y += dt * 34; }
  state.popups = state.popups.filter((p) => p.life > 0);
  state.shake = Math.max(0, state.shake - dt);
}
