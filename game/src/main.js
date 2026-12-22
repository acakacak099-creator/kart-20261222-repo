// main.js — Lantern Cove Grand Prix: race state, input, camera, the game
// loop, lap/position bookkeeping, particles, and screenshot staging.

import {
  WORLD, LAP_LENGTH, START_INDEX, gridSlot, itemBoxSpots, sampleAt,
} from './track-geometry.js';
import { makeKart, stepKart, collideKarts, angleWrap } from './kart-physics.js';
import { RIVALS, aiInput, rubberBand } from './ai-drivers.js';
import { useItem, stepBoxes, stepProjectiles, stepSlicks } from './items.js';
import { prerenderWorld, drawLiveLayer } from './render-scene.js';
import { VIEW, drawHud, drawResults } from './hud.js';
import { initAudio, engineSound, setMuted, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('startBtn');
const worldImage = prerenderWorld();

const state = {
  phase: 'title', // title | countdown | racing | finished
  time: 0, raceTime: 0, countdown: 0, lastCount: 4,
  totalLaps: 3, karts: [], boxes: [], projectiles: [], slicks: [],
  particles: [], banner: null, camera: { x: 900, y: 1100, zoom: 0.72 },
  shotZoom: null, paused: false,
};

function buildField() {
  const player = makeKart('You', '#e63b2e', '#9c1f14', true);
  player.seed = 0;
  const rivals = RIVALS.map((r, i) => {
    const kart = makeKart(r.name, r.color, r.dark, false);
    kart.aiSkill = r.skill; kart.aiOffset = r.offset; kart.seed = i + 1;
    kart.temper = r.temper;
    return kart;
  });
  state.karts = [player, ...rivals];
  // Player starts mid-grid; pole goes to the quickest rival.
  const gridOrder = [rivals[0], rivals[1], rivals[2], player,
    rivals[3], rivals[4], rivals[5], rivals[6]];
  gridOrder.forEach((kart, place) => {
    const slot = gridSlot(place);
    kart.x = slot.x; kart.y = slot.y; kart.angle = slot.angle;
    kart.sample = slot.sample; kart.prevSample = slot.sample;
    kart.progress = -60 - place * 34;
    kart.place = place + 1;
  });
  state.boxes = itemBoxSpots();
  state.projectiles = []; state.slicks = []; state.particles = [];
}

function resetRace() {
  buildField();
  state.phase = 'countdown';
  state.countdown = 3.6; state.lastCount = 4;
  state.raceTime = 0; state.banner = null; state.paused = false;
}

const keys = new Set();
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
    e.preventDefault();
  }
  keys.add(e.key.toLowerCase());
  if (e.key === ' ' && state.phase === 'racing') queueItemUse();
  if (e.key.toLowerCase() === 'p' && state.phase === 'racing') {
    state.paused = !state.paused;
    banner(state.paused ? 'PAUSED' : 'GO!', '', 0.7, false);
  }
  if (e.key.toLowerCase() === 'm') setMuted(!isMuted());
  if (e.key.toLowerCase() === 'r' &&
      (state.phase === 'finished' || state.phase === 'racing')) startRace();
  if (e.key === 'Enter' && state.phase !== 'racing') startRace();
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', () => {
  initAudio();
  if (state.phase === 'racing') queueItemUse();
});
startBtn.addEventListener('click', startRace);

let itemQueued = false;
function queueItemUse() { itemQueued = true; }
function startRace() {
  initAudio();
  overlay.classList.add('hidden');
  resetRace();
}

function playerInput() {
  const up = keys.has('w') || keys.has('arrowup');
  const down = keys.has('s') || keys.has('arrowdown');
  const left = keys.has('a') || keys.has('arrowleft');
  const right = keys.has('d') || keys.has('arrowright');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('shift'),
  };
}

function banner(text, sub, seconds, big = true, color = '#ffd97a') {
  state.banner = { text, sub, until: state.time + seconds, big, color };
}

function spawnParticles(x, y, n, color, speed, life, r) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.35 + Math.random());
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life,
      color, r: r * (0.6 + Math.random() * 0.8),
    });
  }
}

function handleEvents(events) {
  for (const e of events) {
    const mine = e.kart && e.kart.isPlayer;
    if (e.type === 'pickup' && mine) {
      sfx.pickup();
      spawnParticles(e.kart.x, e.kart.y, 14, '#ffd97a', 130, 0.5, 4);
    } else if (e.type === 'itemReady' && mine) sfx.itemReady();
    else if (e.type === 'boost' || e.type === 'driftBoost' || e.type === 'pad') {
      if (mine) sfx.boost();
      spawnParticles(e.kart.x, e.kart.y, 10, '#ffb03a', 90, 0.4, 4.5);
    } else if (e.type === 'driftTier' && mine) sfx.driftTier(e.tier);
    else if (e.type === 'comet') { if (mine) sfx.comet(); }
    else if (e.type === 'spin') {
      if (mine) sfx.spin();
      spawnParticles(e.kart.x, e.kart.y, 16, '#fde047', 150, 0.7, 4);
    } else if (e.type === 'shield' && mine) sfx.shield();
    else if (e.type === 'shieldPop') {
      if (mine) sfx.shieldPop();
      spawnParticles(e.kart.x, e.kart.y, 12, '#ffd97a', 140, 0.45, 4);
    } else if (e.type === 'star' && mine) sfx.star();
  }
}

// Progress along the lap from centerline movement; the plank shortcut
// legitimately jumps a kart forward, so per-frame steps are clamped, not banned.
function updateProgress(kart) {
  let d = kart.sample - kart.prevSample;
  if (d > 360) d -= 720;
  if (d < -360) d += 720;
  d = Math.max(-14, Math.min(14, d));
  kart.progress += d * (LAP_LENGTH / 720);
  kart.prevSample = kart.sample;
  const lap = Math.floor(kart.progress / LAP_LENGTH) + 1;
  if (lap > kart.lap && !kart.finished) {
    kart.lap = lap;
    const lapTime = state.raceTime - kart.lapStart;
    if (kart.lapStart > 0 && lapTime > 20) {
      kart.bestLap = kart.bestLap ? Math.min(kart.bestLap, lapTime) : lapTime;
    }
    kart.lapStart = state.raceTime;
    if (kart.isPlayer) {
      if (lap === state.totalLaps) { banner('FINAL LAP!', 'Bring it home', 1.8); sfx.lap(); }
      else if (lap > 1) { banner('LAP ' + lap, '', 1.3, false); sfx.lap(); }
    }
  }
  if (!kart.finished && kart.progress >= state.totalLaps * LAP_LENGTH) {
    kart.finished = true;
    kart.finishTime = state.raceTime;
    if (kart.isPlayer) {
      state.phase = 'finished';
      const ord = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
      banner('FINISH ' + ord[kart.place - 1] + '!',
        kart.place === 1 ? 'Lantern Cove champion 🏆' : 'The lanterns salute you', 3.4);
      sfx.fanfare();
      overlay.classList.remove('hidden');
      startBtn.textContent = 'RACE AGAIN';
    }
  }
}

function updatePlaces() {
  const order = [...state.karts].sort((a, b) =>
    (b.finished - a.finished) ||
    (a.finishTime && b.finishTime ? a.finishTime - b.finishTime : 0) ||
    b.progress - a.progress);
  order.forEach((kart, i) => { kart.place = i + 1; });
}

function step(dt) {
  state.time += dt;
  const events = [];
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const count = Math.ceil(state.countdown - 0.6);
    if (count !== state.lastCount && count >= 0) {
      state.lastCount = count;
      if (count > 0) { banner(String(count), 'Get ready…', 0.95); sfx.countBeep(); }
    }
    if (state.countdown <= 0.6) {
      state.phase = 'racing';
      banner('GO!', '', 0.9, true, '#8be28b');
      sfx.goBeep();
      for (const kart of state.karts) kart.lapStart = 0;
    }
  }
  if (state.phase === 'racing' || state.phase === 'finished') {
    if (!state.paused) {
      state.raceTime += dt;
      const player = state.karts[0];
      for (const kart of state.karts) {
        let input;
        if (kart.isPlayer && state.phase === 'racing') {
          input = playerInput();
          if (itemQueued) { useItem(kart, state, events); itemQueued = false; }
        } else {
          kart.aiSkill = (RIVALS[kart.seed - 1]?.skill || 1) *
            rubberBand(kart, player);
          input = aiInput(kart, state, dt);
          if (input.useItem) useItem(kart, state, events);
        }
        stepKart(kart, input, dt, events);
        updateProgress(kart);
        // Drift smoke + boost sparks.
        if (kart.drift > 0 && Math.random() < 0.75) {
          spawnParticles(kart.x - Math.cos(kart.angle) * 18,
            kart.y - Math.sin(kart.angle) * 18, 1, '#e2e8f0', 26, 0.55, 6);
        }
        if ((kart.boost > 0 || kart.star > 0) && Math.random() < 0.9) {
          spawnParticles(kart.x - Math.cos(kart.angle) * 26,
            kart.y - Math.sin(kart.angle) * 26, 2,
            kart.star > 0 ? '#fde047' : '#ffb03a', 60, 0.35, 4);
        }
      }
      collideKarts(state.karts, events);
      stepBoxes(state, dt, events);
      stepProjectiles(state, dt, events);
      stepSlicks(state, dt, events);
      updatePlaces();
      // Wrong-way nudge for the player.
      const tangent = sampleAt(player.sample);
      const headingDiff = Math.abs(angleWrap(player.angle -
        Math.atan2(tangent.ty, tangent.tx)));
      if (headingDiff > 2.45 && player.speed > 90 && state.phase === 'racing' &&
          (!state.banner || state.banner.until < state.time)) {
        banner('WRONG WAY!', 'Turn around', 0.8, false, '#fca5a5');
      }
    }
  }
  for (const pt of state.particles) {
    pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vx *= 0.92; pt.vy *= 0.92;
  }
  state.particles = state.particles.filter(p => p.life > 0);
  handleEvents(events);
  engineSound(Math.min(1, Math.abs(state.karts[0].speed) / 380),
    state.phase === 'racing' && !state.paused);
}

function draw() {
  const player = state.karts[0];
  const cam = state.camera;
  if (state.phase === 'title') {
    // Slow pan over the cove behind the title panel.
    cam.x = WORLD.w / 2 + Math.sin(state.time * 0.07) * 420;
    cam.y = WORLD.h / 2 + Math.cos(state.time * 0.05) * 240;
    cam.zoom = 0.66;
  } else if (!state.shotZoom) {
    const lookX = player.x + player.vx * 0.42;
    const lookY = player.y + player.vy * 0.42;
    cam.x += (lookX - cam.x) * 0.09;
    cam.y += (lookY - cam.y) * 0.09;
    cam.zoom += (1.04 - cam.zoom) * 0.04;
  }
  const halfW = VIEW.w / 2 / cam.zoom, halfH = VIEW.h / 2 / cam.zoom;
  cam.x = Math.max(halfW - 60, Math.min(WORLD.w - halfW + 60, cam.x));
  cam.y = Math.max(halfH - 60, Math.min(WORLD.h - halfH + 60, cam.y));

  ctx.fillStyle = '#0c3550';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.save();
  ctx.translate(VIEW.w / 2, VIEW.h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(worldImage, 0, 0);
  drawLiveLayer(ctx, state);
  ctx.restore();

  if (state.phase !== 'title') drawHud(ctx, state);
  if (state.phase === 'finished') drawResults(ctx, state);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  step(dt);
  draw();
  requestAnimationFrame(frame);
}

// Screenshot staging: ?shot=grid|race|item|finish poses a real race moment
// (same code paths, deterministic placement) for the maker's screenshots.
function placeAt(kart, sampleIndex, side, speed = 0) {
  const c = sampleAt(sampleIndex);
  kart.x = c.x + c.nx * side; kart.y = c.y + c.ny * side;
  kart.angle = Math.atan2(c.ty, c.tx);
  kart.sample = sampleIndex; kart.prevSample = sampleIndex;
  kart.vx = c.tx * speed; kart.vy = c.ty * speed; kart.speed = speed;
}
function stageShot(kind) {
  overlay.classList.add('hidden');
  resetRace();
  const [player, milo, petra, juno, bram, sable, ivo, noor] = state.karts;
  state.shotZoom = true;
  if (kind === 'grid') {
    state.phase = 'countdown'; state.countdown = 3.4;
    banner('3', 'Get ready…', 99);
    state.camera = { x: 760, y: 1180, zoom: 0.78 };
  } else if (kind === 'race') {
    state.phase = 'racing'; state.raceTime = 24.2;
    placeAt(milo, 238, -30, 320); placeAt(petra, 232, 34, 315);
    placeAt(player, 226, -8, 330); placeAt(juno, 220, 44, 305);
    placeAt(bram, 214, -48, 300); placeAt(sable, 208, 10, 295);
    placeAt(ivo, 202, -26, 290); placeAt(noor, 196, 38, 285);
    state.karts.forEach((k, i) => {
      k.lap = 2; k.progress = LAP_LENGTH + (238 - [226, 238, 232, 220, 214, 208, 202, 196][i]) * -8 + 900;
    });
    player.drift = 1; player.driftDir = 1; player.boostTier = 2;
    player.driftCharge = 1.0; player.item = 'comet'; player.itemCount = 1;
    player.angle += 0.34;
    updatePlaces();
    state.camera = { x: player.x + 60, y: player.y - 30, zoom: 1.02 };
  } else if (kind === 'item') {
    state.phase = 'racing'; state.raceTime = 41.6;
    placeAt(petra, 448, -24, 318); placeAt(player, 440, 18, 322);
    placeAt(milo, 434, -52, 310); placeAt(juno, 428, 46, 302);
    placeAt(bram, 422, -6, 298); placeAt(sable, 416, 30, 292);
    placeAt(ivo, 410, -40, 288); placeAt(noor, 404, 8, 284);
    state.karts.forEach(k => { k.lap = 3; });
    player.shield = 9; player.item = 'triple'; player.itemCount = 3;
    juno.star = 5;
    state.projectiles.push({
      x: player.x + 235, y: player.y - 88, angle: player.angle - 0.12,
      speed: 560, owner: milo, life: 3,
    });
    state.slicks.push({ x: player.x - 130, y: player.y + 58, owner: bram, life: 20, born: -9 });
    banner('FINAL LAP!', 'Bring it home', 99);
    updatePlaces();
    state.camera = { x: player.x + 40, y: player.y - 150, zoom: 1.02 };
  } else if (kind === 'finish') {
    state.phase = 'finished'; state.raceTime = 64.4;
    placeAt(player, START_INDEX + 16, -14, 300);
    placeAt(milo, START_INDEX + 6, 34, 295);
    placeAt(petra, START_INDEX - 4, -40, 290);
    placeAt(juno, START_INDEX - 16, 16, 284);
    placeAt(bram, START_INDEX - 28, -22, 280);
    placeAt(sable, START_INDEX - 40, 44, 276);
    placeAt(ivo, START_INDEX - 52, -48, 272);
    placeAt(noor, START_INDEX - 64, 4, 268);
    const times = [64.4, 65.1, 65.8, 66.9, 67.8, 68.9, 69.7, 70.6];
    state.karts.forEach((k, i) => {
      k.lap = 3; k.finished = i < 3; k.finishTime = i < 3 ? times[i] : 0;
      k.progress = 3 * LAP_LENGTH - i * 260;
    });
    player.bestLap = 20.4;
    updatePlaces();
    state.camera = { x: player.x + 30, y: player.y - 40, zoom: 0.94 };
  }
}

buildField();
const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);
requestAnimationFrame(frame);
