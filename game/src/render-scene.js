// render-scene.js — dusk at the cove: a pre-rendered island (water, grass,
// asphalt ribbon with curbs, dock-plank shortcut, lanterns, pines) and the
// live layer on top (item boxes, boost pads, slicks, comets, karts, sparks).

import {
  WORLD, HALF_WIDTH, CENTERLINE, BOOST_PADS, SHORTCUT, START_INDEX, sampleAt,
} from './track-geometry.js';

function seededRand(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function ribbonPath(ctx, width) {
  ctx.beginPath();
  CENTERLINE.forEach((p, i) => {
    const x = p.x + p.nx * width, y = p.y + p.ny * width;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  const rev = [...CENTERLINE].reverse();
  rev.forEach((p, i) => {
    const x = p.x - p.nx * width, y = p.y - p.ny * width;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

function strokeCenterline(ctx, width, style, dash = null) {
  ctx.save();
  ctx.lineWidth = width; ctx.strokeStyle = style;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  CENTERLINE.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.closePath(); ctx.stroke();
  ctx.restore();
}

export function prerenderWorld() {
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const ctx = c.getContext('2d');
  const rand = seededRand(20261222);

  // Cove water with dusk gradient and sparkle.
  const water = ctx.createLinearGradient(0, 0, 0, WORLD.h);
  water.addColorStop(0, '#164e63'); water.addColorStop(1, '#0c3550');
  ctx.fillStyle = water; ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let i = 0; i < 420; i++) {
    ctx.fillRect(rand() * WORLD.w, rand() * WORLD.h, 14 + rand() * 26, 2.4);
  }

  // Island: sandy shore, then grass.
  const island = (inset, style) => {
    ctx.fillStyle = style; ctx.beginPath();
    const pts = [];
    for (let i = 0; i < 40; i++) {
      const a = i / 40 * Math.PI * 2;
      const wob = 1 + Math.sin(a * 3 + 1.2) * 0.045 + Math.cos(a * 5) * 0.03;
      pts.push([WORLD.w / 2 + Math.cos(a) * (WORLD.w / 2 - inset) * wob,
                WORLD.h / 2 + Math.sin(a) * (WORLD.h / 2 - inset) * wob]);
    }
    pts.forEach(([x, y], i) => i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
    ctx.closePath(); ctx.fill();
  };
  island(26, '#e7cf9b');
  island(58, '#3f7d4e');
  island(86, '#478a55');
  // Grass mow stripes, clipped to the island so they never stripe the water.
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * Math.PI * 2;
    const wob = 1 + Math.sin(a * 3 + 1.2) * 0.045 + Math.cos(a * 5) * 0.03;
    const x = WORLD.w / 2 + Math.cos(a) * (WORLD.w / 2 - 58) * wob;
    const y = WORLD.h / 2 + Math.sin(a) * (WORLD.h / 2 - 58) * wob;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.clip();
  ctx.globalAlpha = 0.1; ctx.fillStyle = '#ffffff';
  for (let x = 0; x < WORLD.w; x += 190) ctx.fillRect(x, 0, 95, WORLD.h);
  ctx.restore();
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,60,20,0.13)';
    ctx.fillRect(90 + rand() * (WORLD.w - 180), 90 + rand() * (WORLD.h - 180), 5, 3);
  }

  // Dock-plank shortcut across the infield dip.
  ctx.save();
  ctx.strokeStyle = '#8a6238'; ctx.lineWidth = SHORTCUT.half * 2;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(SHORTCUT.x1, SHORTCUT.y1);
  ctx.lineTo(SHORTCUT.x2, SHORTCUT.y2); ctx.stroke();
  ctx.strokeStyle = 'rgba(60,38,16,0.55)'; ctx.lineWidth = 3;
  const ang = Math.atan2(SHORTCUT.y2 - SHORTCUT.y1, SHORTCUT.x2 - SHORTCUT.x1);
  for (let d = 14; d < 360; d += 30) {
    const x = SHORTCUT.x1 + Math.cos(ang) * d, y = SHORTCUT.y1 + Math.sin(ang) * d;
    ctx.beginPath();
    ctx.moveTo(x - Math.sin(ang) * SHORTCUT.half, y + Math.cos(ang) * SHORTCUT.half);
    ctx.lineTo(x + Math.sin(ang) * SHORTCUT.half, y - Math.cos(ang) * SHORTCUT.half);
    ctx.stroke();
  }
  ctx.restore();

  // Asphalt: curb underlay (red/white dashes), road, edge lines, center dashes.
  strokeCenterline(ctx, HALF_WIDTH * 2 + 26, '#c0392b');
  strokeCenterline(ctx, HALF_WIDTH * 2 + 26, '#f4f1e6', [46, 46]);
  strokeCenterline(ctx, HALF_WIDTH * 2, '#3c4450');
  strokeCenterline(ctx, HALF_WIDTH * 2 - 10, '#454f5c');
  ctx.save(); ctx.globalAlpha = 0.5;
  strokeCenterline(ctx, 5, '#f8fafc', [34, 40]);
  ctx.restore();
  // Tire-polish racing line.
  ctx.save(); ctx.globalAlpha = 0.13;
  strokeCenterline(ctx, 74, '#0f172a');
  ctx.restore();

  // Start/finish checker strip + banner poles.
  const s = sampleAt(START_INDEX);
  ctx.save();
  ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.ty, s.tx));
  for (let r = 0; r < 3; r++) for (let col = 0; col < 12; col++) {
    ctx.fillStyle = (r + col) % 2 ? '#111827' : '#f8fafc';
    ctx.fillRect(-18 + r * 13, -HALF_WIDTH + col * (HALF_WIDTH * 2 / 12),
      13, HALF_WIDTH * 2 / 12);
  }
  ctx.restore();

  // Pines, rocks and flowers scattered off the asphalt.
  const offRoad = (x, y, pad) => CENTERLINE.every((p, i) =>
    i % 6 !== 0 || Math.hypot(p.x - x, p.y - y) > HALF_WIDTH + pad);
  for (let i = 0; i < 150; i++) {
    const x = 120 + rand() * (WORLD.w - 240), y = 120 + rand() * (WORLD.h - 240);
    if (!offRoad(x, y, 42)) continue;
    const r = 17 + rand() * 17;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(x + 5, y + 8, r, r * 0.55, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#5b4028'; ctx.fillRect(x - 3.5, y, 7, 13);
    ctx.fillStyle = ['#1e5c3a', '#256b43', '#2c7a4b'][i % 3];
    ctx.beginPath(); ctx.arc(x, y - r * 0.35, r, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.arc(x - r * 0.32, y - r * 0.62, r * 0.42, 0, 7); ctx.fill();
  }
  for (let i = 0; i < 260; i++) {
    const x = 110 + rand() * (WORLD.w - 220), y = 110 + rand() * (WORLD.h - 220);
    if (!offRoad(x, y, 16)) continue;
    ctx.fillStyle = ['#ffd97a', '#f9a8d4', '#f8fafc', '#fca5a5'][i % 4];
    ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7); ctx.fill();
  }

  // Lanterns along the outer edge — the cove's namesake glow.
  for (let i = 0; i < CENTERLINE.length; i += 30) {
    const p = CENTERLINE[i];
    const side = (i / 30) % 2 === 0 ? 1 : -1;
    const x = p.x + p.nx * side * (HALF_WIDTH + 34);
    const y = p.y + p.ny * side * (HALF_WIDTH + 34);
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 46);
    glow.addColorStop(0, 'rgba(255,205,110,0.75)');
    glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, 46, 0, 7); ctx.fill();
    ctx.fillStyle = '#3f2d18'; ctx.fillRect(x - 2.5, y - 4, 5, 22);
    ctx.fillStyle = '#ffdf9e';
    ctx.beginPath(); ctx.arc(x, y - 9, 7.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#8a5a1e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y - 9, 7.5, 0, 7); ctx.stroke();
  }
  return c;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow + shield / star aura under the body.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(3, 7, 27, 15, 0, 0, 7); ctx.fill();
  if (kart.shield > 0) {
    ctx.strokeStyle = 'rgba(255,217,122,0.9)'; ctx.lineWidth = 3.5;
    ctx.fillStyle = 'rgba(255,217,122,0.16)';
    ctx.beginPath(); ctx.arc(0, 0, 36 + Math.sin(time * 6) * 2, 0, 7);
    ctx.fill(); ctx.stroke();
  }
  if (kart.star > 0) {
    ctx.fillStyle = `hsla(${(time * 320) % 360}, 95%, 72%, 0.4)`;
    ctx.beginPath(); ctx.arc(0, 0, 38, 0, 7); ctx.fill();
  }
  ctx.rotate(kart.angle);
  const squash = 1 - kart.squash * 0.12;
  ctx.scale(1 / squash, squash);

  // Drift / boost flames behind the kart.
  const flame = kart.boost > 0 ? 1 : kart.drift > 0 ? 0.55 : 0;
  if (flame > 0) {
    const tierColor = kart.boost > 0 ? '#ffb03a'
      : kart.boostTier === 2 ? '#ff7a2f' : kart.boostTier === 1 ? '#57b6ff' : '#cbd5e1';
    for (const side of [-11, 11]) {
      const len = (26 + Math.random() * 20) * flame;
      const grad = ctx.createLinearGradient(-24, side, -24 - len, side);
      grad.addColorStop(0, tierColor); grad.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-23, side - 6); ctx.lineTo(-24 - len, side);
      ctx.lineTo(-23, side + 6); ctx.closePath(); ctx.fill();
    }
  }
  // Wheels.
  ctx.fillStyle = '#14181f';
  for (const [wx, wy] of [[15, -17], [15, 17], [-16, -18], [-16, 18]]) {
    roundRect(ctx, wx - 8, wy - 5.5, 16, 11, 4); ctx.fill();
  }
  // Body: nose, cockpit tub, rear wing.
  ctx.fillStyle = kart.color;
  roundRect(ctx, -24, -16, 52, 32, 11); ctx.fill();
  ctx.fillStyle = kart.dark;
  roundRect(ctx, 12, -13, 17, 26, 8); ctx.fill();          // nose cone
  roundRect(ctx, -27, -19, 9, 38, 3); ctx.fill();          // rear wing
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, -6, -15, 20, 6, 3); ctx.fill();           // racing stripe
  roundRect(ctx, -6, 9, 20, 6, 3); ctx.fill();
  ctx.fillStyle = '#1f2937';
  roundRect(ctx, -14, -11, 22, 22, 7); ctx.fill();         // cockpit
  // Driver: suit shoulders + helmet with visor.
  ctx.fillStyle = kart.dark;
  ctx.beginPath(); ctx.arc(-4, 0, 10.5, 0, 7); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(-3, 0, 8.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#e0f2fe';
  roundRect(ctx, 1.5, -6.4, 5.5, 12.8, 2.6); ctx.fill();   // visor
  ctx.restore();

  // Name tag (player gets a bouncing marker instead).
  if (kart.isPlayer) {
    const bob = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffd97a';
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(kart.x - 9, kart.y - 46 + bob);
    ctx.lineTo(kart.x + 9, kart.y - 46 + bob);
    ctx.lineTo(kart.x, kart.y - 33 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.font = '700 13px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(6,12,24,0.55)';
    const w = ctx.measureText(kart.name).width + 12;
    roundRect(ctx, kart.x - w / 2, kart.y - 48, w, 18, 8); ctx.fill();
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText(kart.name, kart.x, kart.y - 35);
  }
}

export function drawLiveLayer(ctx, state) {
  const { time } = state;
  // Boost pads: pulsing chevrons.
  for (const pad of BOOST_PADS) {
    ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
    const pulse = 0.65 + Math.sin(time * 7) * 0.3;
    ctx.fillStyle = `rgba(56,189,248,${0.24 * pulse})`;
    roundRect(ctx, -34, -30, 68, 60, 10); ctx.fill();
    ctx.strokeStyle = `rgba(125,211,252,${pulse})`; ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const off of [-16, 4]) {
      ctx.beginPath();
      ctx.moveTo(off - 8, -18); ctx.lineTo(off + 10, 0); ctx.lineTo(off - 8, 18);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Oil slicks.
  for (const s of state.slicks) {
    ctx.fillStyle = 'rgba(15,18,28,0.82)';
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 27, 19, s.x % 3, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(147,197,253,0.35)';
    ctx.beginPath(); ctx.ellipse(s.x - 7, s.y - 5, 11, 6, -0.5, 0, 7); ctx.fill();
  }
  // Item boxes: floating lantern-crates with a spinning star.
  for (const box of state.boxes) {
    if (box.timer > 0) continue;
    const bob = Math.sin(time * 3.4 + box.x * 0.05) * 4;
    ctx.save(); ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(0, 20 - bob, 17, 7, 0, 0, 7); ctx.fill();
    const grad = ctx.createLinearGradient(-17, -17, 17, 17);
    grad.addColorStop(0, '#ffe9a8'); grad.addColorStop(1, '#f2a93b');
    ctx.fillStyle = grad;
    roundRect(ctx, -17, -17, 34, 34, 7); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.rotate(time * 2.2);
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 5 : 11.5, a = i / 10 * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Comets with a fiery tail.
  for (const p of state.projectiles) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    const grad = ctx.createLinearGradient(-52, 0, 6, 0);
    grad.addColorStop(0, 'rgba(125,211,252,0)');
    grad.addColorStop(1, 'rgba(186,230,253,0.95)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-52, 0); ctx.lineTo(4, -9); ctx.lineTo(4, 9);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f0f9ff';
    ctx.beginPath(); ctx.arc(2, 0, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(2, 0, 5.4, 0, 7); ctx.fill();
    ctx.restore();
  }
  // Particles (drift smoke, boost sparks, pickup bursts).
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife) * 0.75;
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Karts sorted so lower ones overlap naturally.
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time);
}
