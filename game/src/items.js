// items.js — the comeback economy: glowing item boxes, a position-weighted
// draw (leaders get scraps, trailers get fireworks), and the projectiles
// and slicks those items leave behind.

import { hitKart } from './kart-physics.js';

export const ITEM_INFO = {
  ember:  { label: 'Ember Boost',  icon: '🔥', color: '#ff8a3d' },
  triple: { label: 'Triple Ember', icon: '🔥', color: '#ff8a3d' },
  comet:  { label: 'Comet',        icon: '☄️', color: '#7dd3fc' },
  oil:    { label: 'Oil Slick',    icon: '🛢️', color: '#475569' },
  shield: { label: 'Lantern Shield', icon: '🏮', color: '#ffd97a' },
  star:   { label: 'Starlight',    icon: '⭐', color: '#fde047' },
};

// place 1..8 → weighted table. First place mostly defends; eighth hunts.
const TABLES = [
  [['oil', 4], ['ember', 3], ['shield', 3]],
  [['oil', 3], ['ember', 3], ['comet', 2], ['shield', 2]],
  [['ember', 3], ['comet', 3], ['oil', 2], ['shield', 2]],
  [['ember', 3], ['comet', 3], ['triple', 2], ['oil', 2]],
  [['comet', 3], ['triple', 3], ['ember', 2], ['shield', 2]],
  [['triple', 4], ['comet', 3], ['star', 1], ['ember', 2]],
  [['triple', 4], ['star', 2], ['comet', 3], ['ember', 1]],
  [['star', 3], ['triple', 4], ['comet', 3]],
];
export function rollItem(place) {
  const table = TABLES[Math.max(0, Math.min(7, place - 1))];
  let total = 0;
  for (const [, w] of table) total += w;
  let r = Math.random() * total;
  for (const [item, w] of table) { r -= w; if (r <= 0) return item; }
  return 'ember';
}

export function grantItem(kart) {
  kart.roulette = 0.85; // slot-machine spin before the item lands
  kart.pendingItem = rollItem(kart.place);
}

export function useItem(kart, state, events) {
  if (!kart.item || kart.roulette > 0 || kart.spin > 0) return;
  const item = kart.item;
  if (item === 'ember' || item === 'triple') {
    kart.boost = Math.max(kart.boost, 1.05);
    kart.itemCount -= 1;
    if (kart.itemCount <= 0) kart.item = null;
    events.push({ type: 'boost', kart });
  } else if (item === 'comet') {
    kart.item = null; kart.itemCount = 0;
    state.projectiles.push({
      x: kart.x + Math.cos(kart.angle) * 34,
      y: kart.y + Math.sin(kart.angle) * 34,
      angle: kart.angle, speed: 560, owner: kart, life: 4.5,
    });
    events.push({ type: 'comet', kart });
  } else if (item === 'oil') {
    kart.item = null; kart.itemCount = 0;
    state.slicks.push({
      x: kart.x - Math.cos(kart.angle) * 36,
      y: kart.y - Math.sin(kart.angle) * 36,
      owner: kart, life: 26, born: state.time,
    });
    events.push({ type: 'oil', kart });
  } else if (item === 'shield') {
    kart.item = null; kart.itemCount = 0;
    kart.shield = 12;
    events.push({ type: 'shield', kart });
  } else if (item === 'star') {
    kart.item = null; kart.itemCount = 0;
    kart.star = 6.5;
    events.push({ type: 'star', kart });
  }
}

// Item boxes: pickup radius, respawn timer, roulette resolution.
export function stepBoxes(state, dt, events) {
  for (const box of state.boxes) {
    if (box.timer > 0) { box.timer -= dt; continue; }
    for (const kart of state.karts) {
      if (kart.item || kart.roulette > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 48) {
        box.timer = 6;
        grantItem(kart);
        events.push({ type: 'pickup', kart });
        break;
      }
    }
  }
  for (const kart of state.karts) {
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      if (kart.roulette <= 0) {
        kart.item = kart.pendingItem;
        kart.itemCount = kart.item === 'triple' ? 3 : 1;
        kart.pendingItem = null;
        events.push({ type: 'itemReady', kart });
      }
    }
  }
}

// Comets home gently on the nearest rival ahead of their owner.
export function stepProjectiles(state, dt, events) {
  for (const p of state.projectiles) {
    p.life -= dt;
    let target = null, best = 900;
    for (const kart of state.karts) {
      if (kart === p.owner || kart.finished) continue;
      const d = Math.hypot(kart.x - p.x, kart.y - p.y);
      if (d < best) { best = d; target = kart; }
    }
    if (target && best < 620) {
      const want = Math.atan2(target.y - p.y, target.x - p.x);
      let diff = want - p.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
    }
    p.x += Math.cos(p.angle) * p.speed * dt;
    p.y += Math.sin(p.angle) * p.speed * dt;
    for (const kart of state.karts) {
      if (kart === p.owner) continue;
      if (Math.hypot(kart.x - p.x, kart.y - p.y) < 34) {
        if (hitKart(kart, events, p.owner)) p.life = 0;
        else if (kart.shield === 0 && kart.star === 0) p.life = 0;
        break;
      }
    }
  }
  state.projectiles = state.projectiles.filter(p => p.life > 0);
}

export function stepSlicks(state, dt, events) {
  for (const s of state.slicks) {
    s.life -= dt;
    if (state.time - s.born < 0.8) continue; // owner escapes their own oil
    for (const kart of state.karts) {
      if (Math.hypot(kart.x - s.x, kart.y - s.y) < 30) {
        if (hitKart(kart, events, s.owner)) { s.life = 0; break; }
      }
    }
  }
  state.slicks = state.slicks.filter(s => s.life > 0);
}
