// Heads-up display: title bar, compass ribbon, altitude and speed tapes,
// radar, objective checklist, gauges, popups and the debrief card.

import { VIEW, PALETTE, CONTROLS, clamp, headingDeg, pad, fmtTime, wrapAngle } from './config.js';
import { objectiveFor, RUNWAY, DROP_ZONE } from './world.js';

export const BUTTONS = [
  { id: 'camera', label: 'CAMERA C', x: 1046, y: 652, w: 100, h: 34 },
  { id: 'drop', label: 'DROP F', x: 938, y: 652, w: 100, h: 34 },
  { id: 'pause', label: 'PAUSE P', x: 1154, y: 652, w: 100, h: 34 },
];

function panel(ctx, x, y, w, h, edge = PALETTE.panelEdge) {
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = edge; ctx.globalAlpha = 0.75; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.globalAlpha = 1;
}

function bar(ctx, x, y, w, frac, colour, label, value) {
  ctx.font = '700 12px "Chakra Petch"'; ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.dim; ctx.fillText(label, x, y - 5);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff4df'; ctx.fillText(value, x + w, y - 5);
  ctx.fillStyle = 'rgba(90,107,176,.35)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 10, 5); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x, y, w * clamp(frac, 0, 1), 10, 5); ctx.fill(); }
}

function drawTopBar(ctx, state) {
  panel(ctx, 18, 14, 1244, 58);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = '27px Bungee';
  ctx.fillText('DUSKLINE COURIER', 36, 52);
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = '700 14px "Chakra Petch"';
  ctx.fillText('NEON ARCHIPELAGO RUN', 38, 68 - 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff4df'; ctx.font = '700 17px "Chakra Petch"';
  ctx.fillText(state.sortie.name, 640, 40);
  ctx.fillStyle = PALETTE.dim; ctx.font = '700 13px "Chakra Petch"';
  ctx.fillText(`TIME ${fmtTime(state.time)} / PAR ${fmtTime(state.sortie.par)}   ·   WIND ${Math.round(state.wind)} KT`, 640, 62);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.gold; ctx.font = '30px Bungee';
  ctx.fillText(state.score.toLocaleString('en-US'), 1242, 48);
  ctx.fillStyle = state.combo > 1 ? PALETTE.pink : PALETTE.dim;
  ctx.font = '700 14px "Chakra Petch"';
  ctx.fillText(state.combo > 1 ? `COMBO ×${state.combo}` : 'SCORE', 1242, 66);
}

function drawCompass(ctx, state) {
  const cx = 640, y = 92, w = 430;
  panel(ctx, cx - w / 2, y - 16, w, 34);
  const hdg = headingDeg(state.heading);
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - w / 2 + 6, y - 14, w - 12, 30); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (deg - hdg > 180 ? deg - hdg - 360 : deg - hdg < -180 ? deg - hdg + 360 : deg - hdg) * 3.4;
    const cardinal = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg];
    if (cardinal || deg % 30 === 0) {
      ctx.fillStyle = cardinal ? PALETTE.gold : PALETTE.dim;
      ctx.font = cardinal ? '700 15px "Chakra Petch"' : '700 11px "Chakra Petch"';
      ctx.fillText(cardinal || pad(deg / 10, 2), x, y + 5);
    }
    ctx.fillRect(x - 1, y + 9, 2, deg % 30 === 0 ? 7 : 4);
  }
  // Objective bug on the ribbon.
  const goal = objectiveFor(state);
  const bearing = Math.atan2(goal.x - state.x, goal.z - state.z);
  const rel = wrapAngle(bearing - state.heading) * 180 / Math.PI;
  if (Math.abs(rel) < 62) {
    ctx.fillStyle = PALETTE.mint;
    ctx.beginPath();
    ctx.moveTo(cx + rel * 3.4, y - 13); ctx.lineTo(cx + rel * 3.4 - 6, y - 22);
    ctx.lineTo(cx + rel * 3.4 + 6, y - 22); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.pink;
  ctx.beginPath(); ctx.moveTo(cx, y + 20); ctx.lineTo(cx - 7, y + 30); ctx.lineTo(cx + 7, y + 30); ctx.closePath(); ctx.fill();
  ctx.font = '700 15px "Chakra Petch"'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff4df';
  ctx.fillText(`HDG ${pad(hdg)}°`, cx, y + 48);
}

function tape(ctx, x, y, h, label, value, unit, frac, colour) {
  panel(ctx, x, y, 104, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.dim; ctx.font = '700 12px "Chakra Petch"';
  ctx.fillText(label, x + 52, y + 22);
  ctx.fillStyle = colour; ctx.font = '31px Bungee';
  ctx.fillText(value, x + 52, y + 58);
  ctx.fillStyle = PALETTE.dim; ctx.font = '700 12px "Chakra Petch"';
  ctx.fillText(unit, x + 52, y + 76);
  const trackY = y + 92, trackH = h - 112;
  ctx.fillStyle = 'rgba(90,107,176,.35)';
  ctx.beginPath(); ctx.roundRect(x + 44, trackY, 16, trackH, 8); ctx.fill();
  const fillH = trackH * clamp(frac, 0, 1);
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x + 44, trackY + trackH - fillH, 16, Math.max(6, fillH), 8); ctx.fill();
  for (let i = 0; i <= 4; i++) {
    const ty = trackY + (trackH / 4) * i;
    ctx.fillStyle = PALETTE.dim; ctx.fillRect(x + 24, ty, 12, 2); ctx.fillRect(x + 68, ty, 12, 2);
  }
}

function drawRadar(ctx, state) {
  const cx = 1152, cy = 238, r = 86;
  panel(ctx, cx - 104, cy - 112, 208, 224);
  ctx.textAlign = 'center'; ctx.fillStyle = PALETTE.dim;
  ctx.font = '700 12px "Chakra Petch"'; ctx.fillText('ARCHIPELAGO RADAR', cx, cy - 92);
  ctx.fillStyle = 'rgba(6,24,46,.9)';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(53,241,255,.5)'; ctx.lineWidth = 1.4;
  for (const rr of [r, r * 0.66, r * 0.33]) { ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
  const plot = (x, z, colour, size) => {
    const dx = x - state.x, dz = z - state.z;
    const fwd = dx * Math.sin(state.heading) + dz * Math.cos(state.heading);
    const right = dx * Math.cos(state.heading) - dz * Math.sin(state.heading);
    const scale = r / 2600;
    const px = cx + clamp(right * scale, -r + 5, r - 5);
    const py = cy - clamp(fwd * scale, -r + 5, r - 5);
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(px, py, size, 0, Math.PI * 2); ctx.fill();
  };
  for (const ring of state.rings) if (!ring.taken) plot(ring.x, ring.z, ring.missed ? '#5a4a6a' : PALETTE.gold, 3.4);
  if (!state.cargoDropped) plot(DROP_ZONE.x, DROP_ZONE.z, PALETTE.mint, 4.4);
  plot(RUNWAY.x, (RUNWAY.z0 + RUNWAY.z1) / 2, PALETTE.cyan, 5);
  ctx.fillStyle = '#fff4df';
  ctx.beginPath(); ctx.moveTo(cx, cy - 10); ctx.lineTo(cx - 7, cy + 8); ctx.lineTo(cx + 7, cy + 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.dim; ctx.font = '700 11px "Chakra Petch"';
  ctx.fillText('N ↑ COURSE', cx, cy + r + 18);
}

function drawObjectives(ctx, state) {
  const x = 1048, y = 372, w = 214;
  panel(ctx, x, y, w, 158, PALETTE.gold);
  ctx.textAlign = 'left'; ctx.fillStyle = PALETTE.gold;
  ctx.font = '700 14px "Chakra Petch"'; ctx.fillText('DELIVERY PLAN', x + 14, y + 24);
  const goal = objectiveFor(state);
  const dist = Math.round(Math.hypot(goal.x - state.x, goal.z - state.z));
  const rows = [
    [`MAIL RINGS ${state.ringsTaken}/${state.rings.length}`, state.ringsTaken === state.rings.length],
    ['PARCEL DROP', state.cargoDropped],
    ['LAND RWY 36', state.landed],
  ];
  rows.forEach(([label, done], i) => {
    const ry = y + 52 + i * 28;
    ctx.strokeStyle = done ? PALETTE.mint : PALETTE.dim; ctx.lineWidth = 2;
    ctx.strokeRect(x + 14, ry - 13, 15, 15);
    if (done) {
      ctx.strokeStyle = PALETTE.mint;
      ctx.beginPath(); ctx.moveTo(x + 16, ry - 6); ctx.lineTo(x + 20, ry - 1); ctx.lineTo(x + 28, ry - 12); ctx.stroke();
    }
    ctx.fillStyle = done ? PALETTE.mint : '#fff4df';
    ctx.font = '700 14px "Chakra Petch"'; ctx.fillText(label, x + 38, ry);
  });
  ctx.fillStyle = PALETTE.cyan; ctx.font = '700 15px "Chakra Petch"';
  ctx.fillText(`NEXT: ${goal.label}`, x + 14, y + 140);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff4df';
  ctx.fillText(`${dist} m`, x + w - 14, y + 140);
}

function drawLeftStack(ctx, state) {
  tape(ctx, 18, 150, 252, 'ALTITUDE', String(Math.round(state.alt * 3.28)), 'FEET', state.alt / 1100, PALETTE.cyan);
  tape(ctx, 134, 150, 252, 'AIRSPEED', String(Math.round(state.speed)), 'KNOTS', state.speed / 340, PALETTE.pink);
  panel(ctx, 18, 416, 220, 150);
  bar(ctx, 34, 448, 188, state.throttle, PALETTE.orange, 'THROTTLE', `${Math.round(state.throttle * 100)}%`);
  bar(ctx, 34, 486, 188, state.fuel / 100, state.fuel < 16 ? PALETTE.danger : PALETTE.mint, 'FUEL', `${Math.round(state.fuel)}%`);
  bar(ctx, 34, 524, 188, state.hull / 100, state.hull < 35 ? PALETTE.danger : PALETTE.cyan, 'HULL', `${Math.round(state.hull)}%`);
  ctx.textAlign = 'left'; ctx.font = '700 13px "Chakra Petch"';
  ctx.fillStyle = state.gear ? PALETTE.mint : PALETTE.dim;
  ctx.fillText(state.gear ? '● GEAR DOWN' : '○ GEAR UP', 34, 556);
  ctx.fillStyle = state.flaps ? PALETTE.cyan : PALETTE.dim;
  ctx.fillText(state.flaps ? '● FLAPS' : '○ FLAPS', 138, 556);
}

function drawBriefAndControls(ctx, state) {
  panel(ctx, 18, 580, 520, 122);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold; ctx.font = '700 13px "Chakra Petch"';
  ctx.fillText('COURIER BRIEF', 34, 604);
  ctx.fillStyle = '#fff4df'; ctx.font = '700 16px "Chakra Petch"';
  const msg = state.messageTimer > 0 ? state.message : state.sortie.brief;
  ctx.fillText(msg.length > 58 ? `${msg.slice(0, 57)}…` : msg, 34, 628);
  ctx.font = '700 12.5px "Chakra Petch"';
  CONTROLS.forEach(([key, action], i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 34 + col * 128, y = 654 + row * 22;
    ctx.fillStyle = PALETTE.cyan; ctx.fillText(key, x, y);
    ctx.fillStyle = PALETTE.dim; ctx.fillText(action, x + ctx.measureText(key).width + 6, y);
  });
}

function drawReticle(ctx, state) {
  const cx = 640, cy = 356;
  ctx.strokeStyle = 'rgba(53,241,255,.85)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 52, cy); ctx.lineTo(cx - 32, cy);
  ctx.moveTo(cx + 32, cy); ctx.lineTo(cx + 52, cy);
  ctx.moveTo(cx, cy - 52); ctx.lineTo(cx, cy - 32);
  ctx.stroke();
  // Flight-path marker drifts with bank and climb.
  const fx = cx - state.bank * 90, fy = cy - clamp(state.climb, -140, 140) * 0.42;
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(fx, fy, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(fx - 24, fy); ctx.lineTo(fx - 10, fy);
  ctx.moveTo(fx + 10, fy); ctx.lineTo(fx + 24, fy); ctx.stroke();
  // Artificial horizon ticks.
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(-state.bank * 0.8);
  ctx.strokeStyle = 'rgba(255,244,223,.55)'; ctx.lineWidth = 2;
  for (const off of [-44, 44]) {
    ctx.beginPath(); ctx.moveTo(-58, off); ctx.lineTo(-30, off);
    ctx.moveTo(30, off); ctx.lineTo(58, off); ctx.stroke();
  }
  ctx.restore();
}

function drawPopupsAndWarning(ctx, state, t) {
  ctx.textAlign = 'center';
  state.popups.forEach((p, i) => {
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.font = '30px Bungee';
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color; ctx.shadowBlur = 16;
    ctx.fillText(p.text, 640, 202 - p.y - i * 6);
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  });
  if (state.warning && state.phase === 'flying') {
    const blink = Math.sin(t * 8) > -0.2;
    if (blink) {
      panel(ctx, 470, 150, 340, 42, PALETTE.danger);
      ctx.fillStyle = PALETTE.danger; ctx.font = '700 18px "Chakra Petch"';
      ctx.fillText(`⚠ ${state.warning}`, 640, 178);
    }
  }
}

function drawButtons(ctx, muted) {
  for (const b of BUTTONS) {
    panel(ctx, b.x, b.y, b.w, b.h, b.id === 'drop' ? PALETTE.mint : PALETTE.panelEdge);
    ctx.fillStyle = '#fff4df'; ctx.font = '700 14px "Chakra Petch"'; ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 22);
  }
  ctx.fillStyle = PALETTE.dim; ctx.font = '700 12px "Chakra Petch"'; ctx.textAlign = 'right';
  ctx.fillText(muted ? 'SOUND OFF · M' : 'SOUND ON · M', 1254, 640);
}

function drawDebrief(ctx, state) {
  ctx.fillStyle = 'rgba(6,3,22,.62)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 340, 150, 600, 420, PALETTE.gold);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold; ctx.font = '40px Bungee';
  ctx.fillText('DELIVERY LOGGED', 640, 218);
  ctx.fillStyle = '#fff4df'; ctx.font = '700 24px "Chakra Petch"';
  ctx.fillText(state.grade, 640, 262);
  const rows = [
    ['RINGS', `${state.ringsTaken} / ${state.rings.length}`],
    ['PARCEL', state.cargoScore ? `+${state.cargoScore}` : state.cargoDropped ? 'LOST AT SEA' : 'STILL ABOARD'],
    ['BEST COMBO', `×${state.bestCombo}`],
    ['TIME', `${fmtTime(state.time)}  (par ${fmtTime(state.sortie.par)})`],
    ['FUEL / HULL', `${Math.round(state.fuel)}% / ${Math.round(state.hull)}%`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 312 + i * 38;
    ctx.textAlign = 'left'; ctx.fillStyle = PALETTE.dim; ctx.font = '700 16px "Chakra Petch"';
    ctx.fillText(k, 440, y);
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff4df';
    ctx.fillText(v, 840, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.cyan; ctx.font = '34px Bungee';
  ctx.fillText(state.score.toLocaleString('en-US'), 640, 532);
  ctx.fillStyle = PALETTE.dim; ctx.font = '700 15px "Chakra Petch"';
  ctx.fillText('ENTER next sortie · R fly it again · 1–3 choose sortie', 640, 558);
}

export function drawHud(ctx, state, t, opts = {}) {
  drawTopBar(ctx, state);
  drawCompass(ctx, state);
  if (state.camera !== 'cockpit') drawLeftStack(ctx, state);
  else {
    panel(ctx, 18, 150, 220, 118);
    bar(ctx, 34, 184, 188, state.throttle, PALETTE.orange, 'THROTTLE', `${Math.round(state.throttle * 100)}%`);
    bar(ctx, 34, 222, 188, state.hull / 100, PALETTE.cyan, 'HULL', `${Math.round(state.hull)}%`);
    ctx.textAlign = 'left'; ctx.font = '700 13px "Chakra Petch"'; ctx.fillStyle = PALETTE.dim;
    ctx.fillText(`CLIMB ${Math.round(state.climb * 10)} FT/MIN`, 34, 254);
  }
  drawRadar(ctx, state);
  drawObjectives(ctx, state);
  drawReticle(ctx, state);
  if (state.camera !== 'cockpit') drawBriefAndControls(ctx, state);
  drawButtons(ctx, opts.muted);
  drawPopupsAndWarning(ctx, state, t);
  if (opts.paused) {
    ctx.fillStyle = 'rgba(6,3,22,.55)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.textAlign = 'center'; ctx.fillStyle = PALETTE.gold; ctx.font = '52px Bungee';
    ctx.fillText('PAUSED', 640, 360);
    ctx.fillStyle = '#fff4df'; ctx.font = '700 18px "Chakra Petch"';
    ctx.fillText('P to resume · the mail can wait a moment', 640, 398);
  }
  if (state.phase === 'debrief') drawDebrief(ctx, state);
}
