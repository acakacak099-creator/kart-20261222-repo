// kart-physics.js — arcade kart handling: throttle, steering that tightens
// with speed, a drift you hold to charge and release for boost, grass drag,
// boost pads, and the one-spin hit reaction.

import { BOOST_PADS, nearestSample, surfaceAt } from './track-geometry.js';

export const TUNING = {
  topSpeed: 335,        // world units per second on road
  reverseSpeed: 120,
  accel: 265,
  brake: 420,
  grip: 7.5,            // how fast velocity aligns to heading
  driftGrip: 2.1,
  steerRate: 2.55,      // radians per second at full lock
  grassTop: 150,
  boostTop: 470,
  driftBoostTop: 445,
};

export function makeKart(name, color, dark, isPlayer) {
  return {
    name, color, dark, isPlayer,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, speed: 0,
    sample: 0, lap: 1, progress: 0, finished: false, finishTime: 0,
    drift: 0, driftDir: 0, driftCharge: 0, boost: 0, boostTier: 0,
    spin: 0, invuln: 0, shield: 0, star: 0, squash: 0,
    item: null, itemCount: 0, roulette: 0, aiSkill: 1, aiOffset: 0,
    lapStart: 0, bestLap: 0, place: 8, offroad: false, padCool: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// input: { throttle -1..1, steer -1..1, drift bool }
export function stepKart(kart, input, dt, events) {
  const near = nearestSample(kart.x, kart.y, kart.sample);
  kart.sample = near.index;
  const surface = surfaceAt(kart.x, kart.y, near.dist);
  kart.offroad = surface === 'grass';

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 11 * (kart.spin > 0.55 ? 1 : 0.45);
    kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
    kart.x += kart.vx * dt; kart.y += kart.vy * dt;
    kart.speed = Math.hypot(kart.vx, kart.vy);
    return;
  }

  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  const fwdSpeed = kart.vx * fx + kart.vy * fy;
  kart.speed = fwdSpeed;

  // Steering: full lock at racing speed, gentle at a crawl, reversed in reverse.
  const speedFactor = clamp(Math.abs(fwdSpeed) / 130, 0, 1) *
    (1 - clamp(Math.abs(fwdSpeed) / 900, 0, 0.35));
  const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && fwdSpeed > 150;
  if (wantDrift && kart.drift === 0) {
    kart.driftDir = Math.sign(input.steer);
    events.push({ type: 'driftStart', kart });
  }
  if (wantDrift) {
    kart.drift = Math.min(1, kart.drift + dt * 5);
    kart.driftCharge += dt;
    const tier = kart.driftCharge > 1.15 ? 2 : kart.driftCharge > 0.5 ? 1 : 0;
    if (tier > kart.boostTier) { kart.boostTier = tier; events.push({ type: 'driftTier', kart, tier }); }
  } else if (kart.drift > 0) {
    // Release: cash the charge in as boost.
    if (kart.boostTier === 2) kart.boost = Math.max(kart.boost, 1.15);
    else if (kart.boostTier === 1) kart.boost = Math.max(kart.boost, 0.62);
    if (kart.boostTier > 0) events.push({ type: 'driftBoost', kart, tier: kart.boostTier });
    kart.drift = 0; kart.driftCharge = 0; kart.boostTier = 0;
  }

  const steerPower = TUNING.steerRate * speedFactor *
    (kart.drift > 0 ? 1.32 : 1) * (fwdSpeed < 0 ? -1 : 1);
  kart.angle += input.steer * steerPower * dt;
  if (kart.drift > 0) kart.angle += kart.driftDir * 0.55 * dt * kart.drift;

  // Longitudinal forces.
  let top = TUNING.topSpeed * kart.aiSkill;
  if (kart.offroad) top = Math.min(top, TUNING.grassTop);
  if (kart.boost > 0) top = Math.max(top, TUNING.driftBoostTop);
  if (kart.star > 0) top = Math.max(top, TUNING.boostTop);
  if (input.throttle > 0) {
    const push = TUNING.accel * input.throttle *
      clamp(1 - fwdSpeed / (top * 1.12), 0, 1);
    kart.vx += fx * push * dt; kart.vy += fy * push * dt;
  } else if (input.throttle < 0) {
    if (fwdSpeed > 24) { kart.vx -= fx * TUNING.brake * dt; kart.vy -= fy * TUNING.brake * dt; }
    else if (fwdSpeed > -TUNING.reverseSpeed) {
      kart.vx += fx * TUNING.accel * 0.55 * input.throttle * dt;
      kart.vy += fy * TUNING.accel * 0.55 * input.throttle * dt;
    }
  }
  if (kart.boost > 0 || kart.star > 0) {
    kart.vx += fx * 520 * dt; kart.vy += fy * 520 * dt;
  }

  // Grip: bleed sideways velocity; drifting keeps the slide alive.
  const grip = kart.drift > 0 ? TUNING.driftGrip : TUNING.grip;
  const along = kart.vx * fx + kart.vy * fy;
  const sideX = kart.vx - fx * along, sideY = kart.vy - fy * along;
  const keep = Math.exp(-grip * dt);
  kart.vx = fx * along + sideX * keep;
  kart.vy = fy * along + sideY * keep;

  // Drag toward the surface top speed.
  const drag = kart.offroad ? 1.15 : 0.32;
  const damp = Math.exp(-drag * dt);
  kart.vx *= damp; kart.vy *= damp;
  const spd = Math.hypot(kart.vx, kart.vy);
  const cap = Math.max(top, 1);
  if (spd > cap && input.throttle >= 0) {
    const s = Math.max(cap / spd, Math.exp(-2.2 * dt));
    kart.vx *= s; kart.vy *= s;
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  // Boost pads.
  kart.padCool = Math.max(0, kart.padCool - dt);
  if (kart.padCool === 0) {
    for (const pad of BOOST_PADS) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < pad.r) {
        kart.boost = Math.max(kart.boost, 0.85);
        kart.padCool = 1.2;
        events.push({ type: 'pad', kart });
        break;
      }
    }
  }

  kart.boost = Math.max(0, kart.boost - dt);
  kart.invuln = Math.max(0, kart.invuln - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.star = Math.max(0, kart.star - dt);
  kart.squash = Math.max(0, kart.squash - dt * 3);
}

// A hit spins the kart exactly once; shield and starlight shrug it off.
export function hitKart(kart, events, source) {
  if (kart.invuln > 0 || kart.spin > 0 || kart.finished) return false;
  if (kart.star > 0) return false;
  if (kart.shield > 0) {
    kart.shield = 0; kart.invuln = 1.2;
    events.push({ type: 'shieldPop', kart });
    return false;
  }
  kart.spin = 1.05;
  kart.invuln = 2.0;
  kart.drift = 0; kart.driftCharge = 0; kart.boostTier = 0;
  kart.item = null; kart.itemCount = 0;
  events.push({ type: 'spin', kart, source });
  return true;
}

// Soft kart-on-kart shoving; a starlit kart bowls others over.
export function collideKarts(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d === 0 || d > 46) continue;
      const push = (46 - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
        b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
      }
      if (a.star > 0 && b.star === 0) hitKart(b, events, a);
      if (b.star > 0 && a.star === 0) hitKart(a, events, b);
    }
  }
}
