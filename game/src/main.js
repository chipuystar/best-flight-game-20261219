// DUSKLINE COURIER — session wiring: canvas, input, audio, the fixed-step
// flight loop, HUD buttons and deterministic screenshot staging (?shot=1..4).

import { newSortie, stepFlight, dropCargo } from './flight.js';
import { drawScene } from './render.js';
import { drawHud, BUTTONS } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { clamp } from './config.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const status = document.getElementById('sr-status');
const params = new URLSearchParams(location.search);
const audio = createAudio();

let state = newSortie(0);
let paused = false;

function announce(text) { status.textContent = text; }

function startSortie(index) {
  state = newSortie(index);
  paused = false;
  announce(`${state.sortie.name}. ${state.sortie.brief}`);
}

const hooks = {
  wake: () => audio.wake(),
  camera() {
    state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
    announce(`${state.camera} view`);
  },
  pause() { paused = !paused; },
  restart() { startSortie(state.sortieIndex); },
  mute() { announce(audio.toggleMute() ? 'sound off' : 'sound on'); },
  drop() { dropCargo(state); },
  sortie(index) { startSortie(index); },
  next() { startSortie((state.sortieIndex + 1) % 3); },
  phase: () => state.phase,
  wheel(delta) { state.throttle = clamp(state.throttle + delta, 0, 1); },
  click(x, y) {
    for (const b of BUTTONS) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (b.id === 'camera') hooks.camera();
        if (b.id === 'drop') hooks.drop();
        if (b.id === 'pause') hooks.pause();
        return;
      }
    }
    if (state.phase === 'debrief') hooks.next();
  },
};

const { input } = createInput(canvas, hooks);

// Screenshot staging: honest game states, reached by setting the same
// fields flight would have set, so every frame is the game's own render.
function stageShot(n) {
  const take = (count) => {
    state.rings.forEach((ring, i) => { ring.taken = i < count; });
    state.ringsTaken = count;
  };
  if (n === 1) {
    take(2);
    Object.assign(state, {
      x: 150, z: 884, alt: 318, heading: 0.1, bank: 0.2, pitch: 0.08,
      speed: 224, throttle: 0.78, score: 6850, combo: 4, comboTimer: 8,
      fuel: 82, hull: 96, time: 64, message: 'Through the ring. Next one is lit gold.', messageTimer: 5,
    });
    state.popups.push({ text: 'RING CLEAN +1,540', color: '#35f1ff', life: 1.5, y: 12 });
  } else if (n === 2) {
    take(5);
    Object.assign(state, {
      camera: 'cockpit', x: -120, z: 2070, alt: 398, heading: -0.1, bank: -0.18,
      pitch: 0.05, speed: 212, throttle: 0.7, score: 12480, combo: 5, comboTimer: 8,
      fuel: 71, hull: 92, time: 96, message: 'Instruments lit, ridge on the right. Hold her steady.', messageTimer: 5,
    });
  } else if (n === 3) {
    take(6);
    Object.assign(state, {
      x: -360, z: 1760, alt: 420, heading: -0.42, bank: -0.62, pitch: 0.12,
      speed: 268, throttle: 0.94, score: 15920, combo: 6, comboTimer: 8,
      fuel: 63, hull: 88, time: 112, message: 'Banking over Harbour City — combo ×6 and climbing.', messageTimer: 5,
    });
    state.popups.push({ text: 'DEAD CENTRE +2,310', color: '#ffc53d', life: 1.5, y: 10 });
  } else if (n === 4) {
    take(state.rings.length);
    Object.assign(state, {
      x: 228, z: 4420, alt: 272, heading: -0.13, bank: 0.34, pitch: -0.08,
      speed: 156, throttle: 0.36, score: 18940, combo: 3, comboTimer: 8,
      fuel: 44, hull: 90, time: 148, cargoDropped: true, cargoScore: 1640,
      gear: true, flaps: true,
      message: 'Final approach, runway 36. Gentle hands, courier.', messageTimer: 5,
    });
  }
  for (let i = 0; i < 42; i++) {
    state.trail.push({
      x: state.x - Math.sin(state.heading) * i * 13,
      z: state.z - Math.cos(state.heading) * i * 13,
      alt: state.alt - i * 0.7, life: 1.1 - i * 0.02,
    });
  }
}

const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) stageShot(shot);
const still = params.has('still');

let last = performance.now();
let carry = 0;
let clock = 2.4;

function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!still) clock += elapsed;
  if (!paused && !still) {
    carry += elapsed;
    let steps = Math.floor(carry / (1 / 120));
    carry -= steps * (1 / 120);
    steps = Math.min(steps, 14);
    while (steps-- > 0) stepFlight(state, input, 1 / 120);
    for (const name of state.events.splice(0)) audio.event(name);
    audio.update(state);
  }
  drawScene(ctx, state, clock);
  drawHud(ctx, state, clock, { paused, muted: audio.muted });
  requestAnimationFrame(frame);
}

announce('Duskline Courier. Mouse steers, W and S work the throttle, F drops the parcel.');
window.__duskline = { get state() { return state; }, startSortie, hooks };
requestAnimationFrame(frame);
