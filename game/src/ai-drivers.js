// ai-drivers.js — seven rival drivers with personalities: each holds a
// racing-line offset, brakes for curvature, drifts the long bends, grabs
// item boxes when close, and spends items with a little spite.

import { sampleAt } from './track-geometry.js';
import { angleWrap } from './kart-physics.js';

export const RIVALS = [
  { name: 'Milo',  color: '#19b8a6', dark: '#0d7a6e', skill: 1.015, offset: -30, temper: 0.7 },
  { name: 'Petra', color: '#8b5cf6', dark: '#5b34b8', skill: 1.005, offset: 26,  temper: 0.9 },
  { name: 'Juno',  color: '#f5a623', dark: '#b96f0e', skill: 0.995, offset: -12, temper: 0.5 },
  { name: 'Bram',  color: '#43b02a', dark: '#2a7418', skill: 0.985, offset: 38,  temper: 0.6 },
  { name: 'Sable', color: '#2f5fd0', dark: '#1b3c8c', skill: 0.975, offset: -44, temper: 0.8 },
  { name: 'Ivo',   color: '#ef5da8', dark: '#b83277', skill: 0.965, offset: 14,  temper: 0.4 },
  { name: 'Noor',  color: '#38b6e3', dark: '#1d7ba3', skill: 0.955, offset: -22, temper: 0.55 },
];

// Mild rubber-banding keeps the pack honest without feeling rigged: rivals
// far behind the player find a little pace, runaway leaders ease off.
export function rubberBand(kart, player) {
  const gap = (player.progress - kart.progress) / 1000;
  return Math.max(0.93, Math.min(1.06, 1 + gap * 0.012));
}

export function aiInput(kart, state, dt) {
  const lookAhead = 26 + Math.abs(kart.speed) * 0.16;
  const target = sampleAt(kart.sample + Math.round(lookAhead));
  // Wander the offset slowly so lines differ lap to lap.
  kart.aiOffset += Math.sin(state.time * 0.23 + kart.seed * 7) * dt * 9;
  kart.aiOffset = Math.max(-58, Math.min(58, kart.aiOffset));
  const tx = target.x + target.nx * kart.aiOffset;
  const ty = target.y + target.ny * kart.aiOffset;
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = angleWrap(want - kart.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.1));

  // Brake when the road bends hard ahead and we arrive too fast.
  const far = sampleAt(kart.sample + 64);
  const bend = Math.abs(angleWrap(
    Math.atan2(far.ty, far.tx) - Math.atan2(target.ty, target.tx)));
  let throttle = 1;
  if (bend > 0.85 && kart.speed > 235) throttle = 0.15;
  else if (bend > 0.55 && kart.speed > 285) throttle = 0.45;
  if (Math.abs(diff) > 1.9 && kart.speed < 40) throttle = -0.7; // unstick

  // Drift the sweeping bends, release on the straight.
  const drift = bend > 0.5 && bend < 1.25 && kart.speed > 215 &&
    Math.abs(steer) > 0.55;

  // Spend items: boost on straights, comet at a rival ahead, oil when chased.
  kart.aiItemTimer = Math.max(0, (kart.aiItemTimer || 0) - dt);
  let useItem = false;
  if (kart.item && kart.roulette === 0 && kart.aiItemTimer === 0) {
    const ahead = state.karts.some(o => o !== kart &&
      o.progress > kart.progress && o.progress - kart.progress < 520);
    const behind = state.karts.some(o => o !== kart &&
      o.progress < kart.progress && kart.progress - o.progress < 380);
    if (kart.item === 'ember' || kart.item === 'triple' || kart.item === 'star') {
      useItem = bend < 0.4 && !kart.offroad;
    } else if (kart.item === 'comet') useItem = ahead;
    else if (kart.item === 'oil') useItem = behind || Math.random() < 0.03;
    else if (kart.item === 'shield') useItem = true;
    if (useItem) kart.aiItemTimer = 2.5;
  }
  return { throttle, steer, drift, useItem };
}
