// Scene renderer: sunset sky, projected island terrain, harbour city,
// ring course, runway, and the courier aircraft in chase or cockpit view.
// A hand-rolled perspective projection keeps the whole game dependency-free.

import { VIEW, PALETTE, clamp, headingDeg } from './config.js';
import { terrainHeight, RUNWAY, DROP_ZONE, CITY, BEACONS, CLOUDS, objectiveFor } from './world.js';

function cameraFor(state) {
  const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
  if (state.camera === 'cockpit') {
    return { x: state.x + fx * 6, z: state.z + fz * 6, alt: state.alt + 4, fx, fz };
  }
  // Chase camera lags the turn a little, so the world swings against the
  // bank and the strip stays readable beside the aircraft on final.
  const lag = state.bank * 74;
  return {
    x: state.x - fx * 46 + fz * lag,
    z: state.z - fz * 46 - fx * lag,
    alt: state.alt + 15, fx, fz,
  };
}

function projector(state, cam, shakeX, shakeY) {
  const rx = cam.fz, rz = -cam.fx;
  const horizon = VIEW.horizon - state.pitch * 120 - clamp(state.climb, -120, 120) * 0.12;
  const roll = -state.bank * (state.camera === 'cockpit' ? 0.72 : 0.42);
  const cosR = Math.cos(roll), sinR = Math.sin(roll);
  return (x, z, alt) => {
    const dx = x - cam.x, dz = z - cam.z;
    const depth = dx * cam.fx + dz * cam.fz;
    if (depth < 9) return null;
    const right = dx * rx + dz * rz;
    let sx = VIEW.w / 2 + (right / depth) * VIEW.focal;
    let sy = horizon - ((alt - cam.alt) / depth) * VIEW.focal;
    const ox = sx - VIEW.w / 2, oy = sy - VIEW.h / 2;
    sx = VIEW.w / 2 + ox * cosR - oy * sinR + shakeX;
    sy = VIEW.h / 2 + ox * sinR + oy * cosR + shakeY;
    return { x: sx, y: sy, depth, scale: VIEW.focal / depth };
  };
}

function drawSky(ctx, state, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#160a3d'); g.addColorStop(0.34, '#4b1160');
  g.addColorStop(0.55, '#c92a6d'); g.addColorStop(0.68, '#ff7a2f');
  g.addColorStop(0.78, '#2a1052'); g.addColorStop(1, '#0a1a3d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Stars fade in overhead; the sun sits low over the course.
  ctx.fillStyle = '#fff4df';
  for (let i = 0; i < 110; i++) {
    const sx = ((i * 173.3) % VIEW.w), sy = ((i * 97.7) % 240);
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.7 + i));
    ctx.fillRect(sx, sy, i % 7 === 0 ? 2.4 : 1.4, 1.4);
  }
  ctx.globalAlpha = 1;
  const sunX = VIEW.w / 2 - Math.sin(state.heading) * 260;
  const sunY = VIEW.horizon - 74 - state.pitch * 90;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 300);
  glow.addColorStop(0, 'rgba(255,197,61,.85)');
  glow.addColorStop(0.35, 'rgba(255,46,136,.34)');
  glow.addColorStop(1, 'rgba(255,46,136,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 310, sunY - 310, 620, 620);
  ctx.save();
  ctx.beginPath(); ctx.arc(sunX, sunY, 74, 0, Math.PI * 2); ctx.clip();
  const sg = ctx.createLinearGradient(0, sunY - 74, 0, sunY + 74);
  sg.addColorStop(0, '#ffe29a'); sg.addColorStop(0.55, '#ff9a3d'); sg.addColorStop(1, '#ff2e88');
  ctx.fillStyle = sg; ctx.fillRect(sunX - 74, sunY - 74, 148, 148);
  ctx.fillStyle = 'rgba(22,10,61,.55)';
  for (let i = 0; i < 5; i++) ctx.fillRect(sunX - 74, sunY + 18 + i * 13, 148, 3 + i * 1.6);
  ctx.restore();
  // Far ridge silhouettes, two parallax layers.
  for (const [base, amp, col, par] of [[352, 62, '#2c1454', 90], [378, 44, '#1c0d3d', 170]]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, VIEW.h);
    for (let x = 0; x <= VIEW.w; x += 32) {
      const y = base - Math.abs(Math.sin((x + state.heading * par) * 0.006)) * amp
        - Math.sin((x + state.heading * par) * 0.017) * 14;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW.w, VIEW.h); ctx.closePath(); ctx.fill();
  }
}

const RAMP = [
  [-14, [16, 34, 84]], [1, [22, 52, 102]], [9, [112, 76, 62]],
  [55, [24, 82, 72]], [140, [20, 66, 70]], [240, [58, 44, 96]],
  [340, [96, 58, 112]], [460, [196, 106, 138]],
];
function groundColour(h, depth, sparkle) {
  let lo = RAMP[0], hi = RAMP[RAMP.length - 1];
  for (let i = 1; i < RAMP.length; i++) {
    if (h <= RAMP[i][0]) { lo = RAMP[i - 1]; hi = RAMP[i]; break; }
  }
  const t = Math.max(0, Math.min(1, (h - lo[0]) / Math.max(1, hi[0] - lo[0])));
  const fog = Math.max(0, Math.min(0.62, depth / 5200));
  const rgb = lo[1].map((v, i) => {
    let c = v + (hi[1][i] - v) * t;
    if (sparkle) c += 26;
    return Math.round(c + (74 - c) * fog);
  });
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

function drawTerrain(ctx, state, cam, project) {
  const rows = [];
  for (let d = 30; d < 3600; d *= 1.105) rows.push(d);
  const cols = 43;
  const grid = rows.map((depth) => {
    const row = [];
    for (let c = 0; c < cols; c++) {
      const right = ((c / (cols - 1)) * 2 - 1) * depth * 1.22;
      const wx = cam.x + cam.fx * depth + cam.fz * right;
      const wz = cam.z + cam.fz * depth - cam.fx * right;
      const h = terrainHeight(wx, wz);
      row.push({ p: project(wx, wz, h), h, wx, wz });
    }
    return row;
  });
  for (let r = grid.length - 2; r >= 0; r--) {
    for (let c = 0; c < cols - 1; c++) {
      const a = grid[r][c], b = grid[r][c + 1], d = grid[r + 1][c + 1], e = grid[r + 1][c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const h = (a.h + b.h + d.h + e.h) / 4;
      const sparkle = h < 1 && ((Math.floor(a.wx / 90) + Math.floor(a.wz / 90)) % 7 === 0);
      ctx.fillStyle = groundColour(h, rows[r], sparkle);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(d.p.x, d.p.y); ctx.lineTo(e.p.x, e.p.y);
      ctx.closePath(); ctx.fill();
      if (r % 4 === 0 && c % 2 === 0) {
        ctx.strokeStyle = h < 1 ? 'rgba(53,241,255,.07)' : 'rgba(255,197,61,.05)';
        ctx.lineWidth = 1; ctx.stroke();
      }
    }
  }
}

function poly(ctx, points, fill, stroke) {
  if (points.some((p) => !p)) return false;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  return true;
}

function drawRunway(ctx, project, t) {
  const a = project(RUNWAY.x - RUNWAY.halfWidth, RUNWAY.z0, RUNWAY.alt);
  const b = project(RUNWAY.x + RUNWAY.halfWidth, RUNWAY.z0, RUNWAY.alt);
  const c = project(RUNWAY.x + RUNWAY.halfWidth, RUNWAY.z1, RUNWAY.alt);
  const d = project(RUNWAY.x - RUNWAY.halfWidth, RUNWAY.z1, RUNWAY.alt);
  if (!poly(ctx, [a, b, c, d], '#262b4d', PALETTE.cyan)) return;
  // Threshold stripes, centreline dashes and edge lights.
  for (let i = -3; i <= 3; i++) {
    const p1 = project(RUNWAY.x + i * 11, RUNWAY.z0 + 14, RUNWAY.alt + 1);
    const p2 = project(RUNWAY.x + i * 11, RUNWAY.z0 + 92, RUNWAY.alt + 1);
    if (p1 && p2) {
      ctx.strokeStyle = '#fff4df'; ctx.lineWidth = Math.max(1, p1.scale * 5);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
  }
  for (let z = RUNWAY.z0 + 150; z < RUNWAY.z1 - 60; z += 92) {
    const p1 = project(RUNWAY.x, z, RUNWAY.alt + 1);
    const p2 = project(RUNWAY.x, z + 46, RUNWAY.alt + 1);
    if (p1 && p2) {
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = Math.max(1, p1.scale * 4);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
  }
  for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 74) {
    for (const side of [-1, 1]) {
      const p = project(RUNWAY.x + side * (RUNWAY.halfWidth + 9), z, RUNWAY.alt + 3);
      if (!p) continue;
      const pulse = 0.65 + 0.35 * Math.sin(t * 4 + z * 0.02);
      ctx.fillStyle = side < 0 ? PALETTE.cyan : PALETTE.pink;
      ctx.globalAlpha = pulse;
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 5, 1.2, 6), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  // Approach light system: a sequenced centreline reaching toward the
  // pilot, with cross bars, so final approach reads from far out.
  for (let z = RUNWAY.z0 - 620; z < RUNWAY.z0; z += 78) {
    const seq = 0.45 + 0.55 * Math.max(0, Math.sin(t * 5 - (RUNWAY.z0 - z) * 0.012));
    const p = project(RUNWAY.x, z, RUNWAY.alt + 2);
    if (!p) continue;
    ctx.fillStyle = PALETTE.gold; ctx.globalAlpha = seq;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 6, 1.6, 7), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    if ((RUNWAY.z0 - z) % 234 < 78) {
      for (const side of [-1, 1]) {
        const q = project(RUNWAY.x + side * 42, z, RUNWAY.alt + 2);
        if (!q) continue;
        ctx.fillStyle = '#fff4df';
        ctx.beginPath(); ctx.arc(q.x, q.y, clamp(q.scale * 4.4, 1.2, 5), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  const label = project(RUNWAY.x, RUNWAY.z0 + 210, RUNWAY.alt + 2);
  if (label && label.depth < 2400) {
    ctx.fillStyle = '#fff4df';
    ctx.font = `700 ${clamp(label.scale * 44, 8, 44)}px "Chakra Petch"`;
    ctx.textAlign = 'center'; ctx.fillText('36', label.x, label.y);
  }
}

function drawDropZone(ctx, state, project, t) {
  if (state.cargoDropped) return;
  const pts = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    pts.push(project(DROP_ZONE.x + Math.cos(a) * DROP_ZONE.r, DROP_ZONE.z + Math.sin(a) * DROP_ZONE.r, 16));
  }
  poly(ctx, pts, 'rgba(67,255,176,.13)', PALETTE.mint);
  const centre = project(DROP_ZONE.x, DROP_ZONE.z, 60 + Math.sin(t * 3) * 10);
  if (centre && centre.depth < 1900) {
    ctx.fillStyle = PALETTE.mint;
    ctx.font = '700 15px "Chakra Petch"'; ctx.textAlign = 'center';
    ctx.fillText('▼ DROP ZONE', centre.x, centre.y);
  }
}

function drawCityAndBeacons(ctx, project, t) {
  const sorted = [...CITY].sort((a, b) => 0);
  for (const b of sorted) {
    const base = project(b.x, b.z, b.ground);
    const top = project(b.x, b.z, b.ground + b.h);
    if (!base || !top || base.depth > 3300) continue;
    const w = clamp(base.scale * b.w, 1, 26);
    const hue = b.hue < 0.4 ? '#241247' : b.hue < 0.75 ? '#31155e' : '#1b2a5e';
    ctx.fillStyle = hue;
    ctx.fillRect(top.x - w / 2, top.y, w, base.y - top.y);
    ctx.fillStyle = b.hue < 0.5 ? PALETTE.gold : PALETTE.cyan;
    const floors = Math.min(9, Math.floor(b.h / 26));
    for (let f = 0; f < floors; f++) {
      if ((f * 7 + Math.floor(b.x)) % 3 === 0) continue;
      const y = top.y + 6 + f * ((base.y - top.y - 10) / Math.max(1, floors));
      ctx.globalAlpha = 0.75;
      ctx.fillRect(top.x - w * 0.28, y, Math.max(1, w * 0.16), 2);
      ctx.fillRect(top.x + w * 0.12, y, Math.max(1, w * 0.16), 2);
    }
    ctx.globalAlpha = 1;
    if (b.h > 170) {
      ctx.fillStyle = Math.sin(t * 3 + b.x) > 0 ? PALETTE.pink : '#5e1030';
      ctx.beginPath(); ctx.arc(top.x, top.y - 3, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const beacon of BEACONS) {
    const p = project(beacon.x, beacon.z, beacon.alt);
    if (!p || p.depth > 3200) continue;
    const on = Math.sin(t * 2.4 + beacon.phase) > 0.25;
    ctx.fillStyle = on ? PALETTE.gold : 'rgba(255,197,61,.25)';
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 6, 1.4, 5), 0, Math.PI * 2); ctx.fill();
  }
}

function drawClouds(ctx, state, project, t) {
  for (const cloud of CLOUDS) {
    const x = cloud.x + Math.sin(t * 0.02 + cloud.z) * 30;
    const p = project(x, cloud.z, cloud.alt);
    if (!p || p.depth > 3600 || p.depth < 120) continue;
    const w = clamp(p.scale * cloud.size, 24, 340);
    ctx.fillStyle = 'rgba(255,170,190,.20)';
    for (const [ox, oy, s] of [[-0.32, 0.05, 0.55], [0, -0.08, 0.8], [0.34, 0.04, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.3, w * s * 0.5, w * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,220,190,.16)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y - w * 0.05, w * 0.34, w * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawRings(ctx, state, project, t) {
  const next = state.rings.find((r) => !r.taken && !r.missed);
  const ordered = [...state.rings].sort((a, b) => b.z - a.z);
  for (const ring of ordered) {
    const p = project(ring.x, ring.z, ring.alt);
    if (!p || p.depth > 3400) continue;
    const r = clamp(p.scale * ring.r, 4, 430);
    const isNext = ring === next;
    const colour = ring.taken ? PALETTE.mint : ring.missed ? '#5a4a6a' : isNext ? PALETTE.gold : PALETTE.cyan;
    ctx.save();
    ctx.shadowColor = colour; ctx.shadowBlur = isNext ? 26 : 12;
    ctx.strokeStyle = colour;
    ctx.globalAlpha = ring.taken || ring.missed ? 0.4 : isNext ? 1 : 0.72;
    ctx.lineWidth = clamp(p.scale * 7, 2, 15);
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = clamp(p.scale * 2.6, 1, 6);
    ctx.strokeStyle = '#fff4df';
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.9, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    if (isNext && p.depth > 130 && r < 210) {
      const pulse = 1 + Math.sin(t * 5) * 0.05;
      ctx.strokeStyle = 'rgba(255,197,61,.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.13 * pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.font = '700 16px "Chakra Petch"'; ctx.textAlign = 'center';
      ctx.fillText(`▼ ${Math.round(p.depth / 10) * 10} m`, p.x, p.y - r - 14);
    }
  }
}

function drawTrailAndSparks(ctx, state, project) {
  for (const p of state.trail) {
    const s = project(p.x, p.z, p.alt);
    if (!s) continue;
    ctx.fillStyle = `rgba(255,244,223,${0.20 * p.life})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, clamp(s.scale * 9 * (1.2 - p.life), 1, 15), 0, Math.PI * 2); ctx.fill();
  }
  for (const p of state.particles) {
    const s = project(p.x, p.z, p.alt);
    if (!s) continue;
    ctx.fillStyle = p.color; ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.beginPath(); ctx.arc(s.x, s.y, clamp(s.scale * 6, 1.5, 7), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawPlaneChase(ctx, state, t) {
  const cx = VIEW.w / 2 - state.bank * 46;
  const cy = 478 - state.pitch * 54 + Math.sin(t * 2.1) * 3;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.bank * 0.78);
  // Engine glow and exhaust.
  for (const side of [-1, 1]) {
    const glow = ctx.createRadialGradient(side * 58, 26, 2, side * 58, 26, 44);
    glow.addColorStop(0, 'rgba(53,241,255,.9)');
    glow.addColorStop(0.4, 'rgba(255,122,47,.45)');
    glow.addColorStop(1, 'rgba(255,122,47,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(side * 58, 26, 44, 0, Math.PI * 2); ctx.fill();
  }
  // Swept wings with neon tips.
  for (const side of [-1, 1]) {
    const wg = ctx.createLinearGradient(0, 0, side * 190, 40);
    wg.addColorStop(0, '#3b2a7a'); wg.addColorStop(0.7, '#241247'); wg.addColorStop(1, '#160a33');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(side * 18, 2); ctx.lineTo(side * 196, 44);
    ctx.lineTo(side * 206, 58); ctx.lineTo(side * 34, 34);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = side < 0 ? PALETTE.pink : PALETTE.mint;
    ctx.lineWidth = 4; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.moveTo(side * 150, 34); ctx.lineTo(side * 204, 56); ctx.stroke();
    ctx.shadowBlur = 0;
    // Engine nacelles.
    ctx.fillStyle = '#2c1a5e';
    ctx.beginPath(); ctx.ellipse(side * 58, 20, 17, 27, side * 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0a0618';
    ctx.beginPath(); ctx.ellipse(side * 58, 38, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.cyan;
    ctx.beginPath(); ctx.arc(side * 58, 38, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  // Tailplane and fin.
  ctx.fillStyle = '#2c1a5e';
  ctx.beginPath();
  ctx.moveTo(-72, 52); ctx.lineTo(72, 52); ctx.lineTo(48, 68); ctx.lineTo(-48, 68);
  ctx.closePath(); ctx.fill();
  const fin = ctx.createLinearGradient(0, -78, 0, 30);
  fin.addColorStop(0, PALETTE.pink); fin.addColorStop(1, '#7a1c5e');
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-7, 34); ctx.lineTo(3, -82); ctx.lineTo(20, -76); ctx.lineTo(15, 34);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fff4df'; ctx.lineWidth = 2;
  ctx.strokeRect(-2, -48, 18, 13);
  ctx.beginPath(); ctx.moveTo(-2, -48); ctx.lineTo(7, -40); ctx.lineTo(16, -48); ctx.stroke();
  // Fuselage, spine stripe and canopy.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#241247'); body.addColorStop(0.42, '#6a4fd0');
  body.addColorStop(0.58, '#a98bff'); body.addColorStop(1, '#1c0d3d');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, 6, 35, 76, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, -66); ctx.lineTo(0, 58); ctx.stroke();
  const canopy = ctx.createRadialGradient(-7, -46, 3, 0, -38, 34);
  canopy.addColorStop(0, '#d9fbff'); canopy.addColorStop(0.45, '#35b6d9'); canopy.addColorStop(1, '#123a6e');
  ctx.fillStyle = canopy;
  ctx.beginPath(); ctx.ellipse(0, -38, 19, 34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  ctx.beginPath(); ctx.ellipse(-7, -52, 5, 13, -0.3, 0, Math.PI * 2); ctx.fill();
  // Parcel pod and landing gear.
  if (!state.cargoDropped) {
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(-13, 30, 26, 18);
    ctx.strokeStyle = '#7a4a12'; ctx.lineWidth = 2; ctx.strokeRect(-13, 30, 26, 18);
    ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(0, 48); ctx.stroke();
  }
  if (state.gear) {
    ctx.strokeStyle = '#a9b7ff'; ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 22, 34); ctx.lineTo(side * 30, 66); ctx.stroke();
      ctx.fillStyle = '#0a0618';
      ctx.beginPath(); ctx.arc(side * 31, 70, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PALETTE.cyan; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(side * 31, 70, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#a9b7ff'; ctx.lineWidth = 4;
    }
  }
  // Navigation strobes.
  if (Math.sin(t * 7) > 0.72) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-204, 56, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(204, 56, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function gauge(ctx, x, y, r, label, value, frac, colour) {
  ctx.fillStyle = '#0d0a26';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = colour; ctx.lineWidth = 2.4; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i % 5 === 0 ? '#fff4df' : '#5a6bb0'; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78);
    ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); ctx.stroke();
  ctx.fillStyle = '#fff4df'; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
  ctx.font = '700 11px "Chakra Petch"'; ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.dim; ctx.fillText(label, x, y + r * 0.58);
  ctx.fillStyle = '#fff4df'; ctx.font = '700 15px "Chakra Petch"';
  ctx.fillText(value, x, y + r * 0.86);
}

function drawCockpit(ctx, state, t) {
  // Window frame and glareshield.
  ctx.fillStyle = '#0a0618';
  ctx.beginPath();
  ctx.moveTo(0, 720); ctx.lineTo(0, 250); ctx.lineTo(150, 470); ctx.lineTo(210, 720);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1280, 720); ctx.lineTo(1280, 250); ctx.lineTo(1130, 470); ctx.lineTo(1070, 720);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, 1280, 54);
  const panel = ctx.createLinearGradient(0, 520, 0, 720);
  panel.addColorStop(0, '#1c1440'); panel.addColorStop(1, '#08051a');
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(120, 720); ctx.lineTo(220, 528); ctx.quadraticCurveTo(640, 486, 1060, 528);
  ctx.lineTo(1160, 720); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PALETTE.cyan; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(220, 528); ctx.quadraticCurveTo(640, 486, 1060, 528); ctx.stroke();
  gauge(ctx, 332, 612, 60, 'ALT FT', String(Math.round(state.alt * 3.28)), state.alt / 1100, PALETTE.cyan);
  gauge(ctx, 492, 600, 64, 'SPEED KT', String(Math.round(state.speed)), state.speed / 340, PALETTE.pink);
  gauge(ctx, 748, 600, 64, 'HDG', `${String(Math.round(headingDeg(state.heading))).padStart(3, '0')}°`, headingDeg(state.heading) / 360, PALETTE.gold);
  gauge(ctx, 884, 612, 60, 'FUEL', `${Math.round(state.fuel)}%`, state.fuel / 100, PALETTE.mint);
  // Centre MFD: course line, rings and the aircraft.
  ctx.fillStyle = '#06182e'; ctx.fillRect(606, 548, 68, 104);
  ctx.strokeStyle = PALETTE.cyan; ctx.lineWidth = 1.6; ctx.strokeRect(606, 548, 68, 104);
  ctx.strokeStyle = 'rgba(53,241,255,.4)';
  ctx.beginPath(); ctx.moveTo(640, 646); ctx.lineTo(640, 556); ctx.stroke();
  state.rings.forEach((ring, i) => {
    ctx.fillStyle = ring.taken ? PALETTE.mint : PALETTE.gold;
    ctx.beginPath(); ctx.arc(640 + ring.x / 26, 640 - i * 7, 2.6, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = '#fff4df';
  ctx.beginPath(); ctx.moveTo(640, 632); ctx.lineTo(633, 646); ctx.lineTo(647, 646); ctx.closePath(); ctx.fill();
  // Yoke that answers the stick.
  ctx.save();
  ctx.translate(640, 700); ctx.rotate(state.bank * 0.7);
  ctx.strokeStyle = '#3b2a7a'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-74, -34); ctx.quadraticCurveTo(0, 6, 74, -34); ctx.stroke();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-74, -34); ctx.lineTo(-58, -27); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(74, -34); ctx.lineTo(58, -27); ctx.stroke();
  ctx.restore();
  // Warning lamps.
  const lamps = [
    ['GEAR', state.gear, PALETTE.mint], ['FLAP', state.flaps, PALETTE.cyan],
    ['STALL', state.stall, PALETTE.danger], ['FUEL', state.fuel < 16, PALETTE.gold],
  ];
  lamps.forEach(([label, on, colour], i) => {
    const x = 268 + i * 0; // lamps live in a column on the left pillar
    const y = 548 + i * 40;
    ctx.fillStyle = on ? colour : 'rgba(90,107,176,.35)';
    ctx.beginPath(); ctx.arc(238, y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = on ? '#fff4df' : PALETTE.dim;
    ctx.font = '700 12px "Chakra Petch"'; ctx.textAlign = 'left';
    ctx.fillText(label, 254, y + 4);
    void x;
  });
  void t;
}

export function drawScene(ctx, state, t) {
  const shake = state.shake * 9;
  const shakeX = shake ? (Math.random() - 0.5) * shake : 0;
  const shakeY = shake ? (Math.random() - 0.5) * shake : 0;
  const cam = cameraFor(state);
  const project = projector(state, cam, shakeX, shakeY);
  drawSky(ctx, state, t);
  drawTerrain(ctx, state, cam, project);
  drawDropZone(ctx, state, project, t);
  drawRunway(ctx, project, t);
  drawCityAndBeacons(ctx, project, t);
  drawRings(ctx, state, project, t);
  drawClouds(ctx, state, project, t);
  drawTrailAndSparks(ctx, state, project);
  // Objective diamond, so the next goal is never ambiguous.
  const goal = objectiveFor(state);
  const gp = project(goal.x, goal.z, goal.alt);
  if (gp && gp.depth > 160) {
    ctx.save();
    ctx.translate(clamp(gp.x, 70, 1210), clamp(gp.y, 110, 610));
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 3;
    ctx.shadowColor = PALETTE.gold; ctx.shadowBlur = 14;
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.restore();
  }
  if (state.camera === 'cockpit') drawCockpit(ctx, state, t);
  else drawPlaneChase(ctx, state, t);
  // Speed streaks at boost pace, then a soft vignette.
  if (state.speed > 258 && state.phase === 'flying') {
    ctx.strokeStyle = 'rgba(255,244,223,.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + t * 0.4;
      const r0 = 330 + ((i * 53) % 90), r1 = r0 + 54;
      ctx.beginPath();
      ctx.moveTo(640 + Math.cos(a) * r0, 360 + Math.sin(a) * r0 * 0.62);
      ctx.lineTo(640 + Math.cos(a) * r1, 360 + Math.sin(a) * r1 * 0.62);
      ctx.stroke();
    }
  }
  const vig = ctx.createRadialGradient(640, 360, 330, 640, 360, 780);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(4,2,16,.52)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}
