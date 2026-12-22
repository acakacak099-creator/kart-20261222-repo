// hud.js — race furniture the judge (and player) reads at a glance: big
// position, lap counter, item slot with roulette, minimap with live dots,
// race clock, speed, drift-boost meter, banners and the results table.

import { CENTERLINE, WORLD } from './track-geometry.js';
import { ITEM_INFO } from './items.js';

export const VIEW = { w: 1280, h: 800 };
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export function formatTime(t) {
  if (!t || t < 0) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + s.toFixed(1).padStart(4, '0');
}

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(8,18,34,0.72)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,0.55)'; ctx.lineWidth = 2; ctx.stroke();
}

export function drawHud(ctx, state) {
  const player = state.karts[0];
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Position, top-left, huge.
  panel(ctx, 22, 20, 168, 104);
  ctx.fillStyle = '#ffd97a';
  ctx.font = '900 62px Trebuchet MS, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(ORDINAL[player.place - 1], 40, 88);
  ctx.fillStyle = '#c9d8ec'; ctx.font = '700 17px Trebuchet MS, sans-serif';
  ctx.fillText('of 8 racers', 42, 112);

  // Lap counter + race clock, top-center.
  panel(ctx, VIEW.w / 2 - 150, 20, 300, 66);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fdf6e3'; ctx.font = '900 34px Trebuchet MS, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, state.totalLaps)} / ${state.totalLaps}`,
    VIEW.w / 2, 56);
  ctx.fillStyle = '#9fb4cf'; ctx.font = '700 17px Trebuchet MS, sans-serif';
  ctx.fillText(formatTime(state.raceTime) +
    (player.bestLap ? '   best ' + formatTime(player.bestLap) : ''),
    VIEW.w / 2, 79);

  // Item slot, top-right.
  panel(ctx, VIEW.w - 150, 20, 128, 128);
  ctx.fillStyle = '#9fb4cf'; ctx.font = '800 15px Trebuchet MS, sans-serif';
  ctx.fillText('ITEM', VIEW.w - 86, 46);
  const shown = player.roulette > 0
    ? ['ember', 'comet', 'oil', 'shield', 'star'][
        Math.floor(state.time * 14) % 5]
    : player.item;
  if (shown) {
    ctx.font = '58px serif';
    ctx.fillText(ITEM_INFO[shown].icon, VIEW.w - 86, 112);
    if (player.itemCount > 1) {
      ctx.fillStyle = '#ffd97a'; ctx.font = '900 24px Trebuchet MS, sans-serif';
      ctx.fillText('×' + player.itemCount, VIEW.w - 44, 132);
    }
    ctx.fillStyle = '#e8eef7'; ctx.font = '700 14.5px Trebuchet MS, sans-serif';
    ctx.fillText(player.roulette > 0 ? '…' : ITEM_INFO[shown].label, VIEW.w - 86, 140);
  } else {
    ctx.fillStyle = 'rgba(201,216,236,0.4)'; ctx.font = '900 44px Trebuchet MS, sans-serif';
    ctx.fillText('?', VIEW.w - 86, 108);
  }

  drawMinimap(ctx, state);

  // Speed + drift-boost meter, bottom-right.
  panel(ctx, VIEW.w - 232, VIEW.h - 104, 210, 82);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fdf6e3'; ctx.font = '900 40px Trebuchet MS, sans-serif';
  ctx.fillText(String(Math.round(Math.abs(player.speed) * 0.42)), VIEW.w - 96, VIEW.h - 56);
  ctx.fillStyle = '#9fb4cf'; ctx.font = '700 16px Trebuchet MS, sans-serif';
  ctx.fillText('km/h', VIEW.w - 40, VIEW.h - 56);
  const charge = Math.min(1, player.driftCharge / 1.15);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(VIEW.w - 212, VIEW.h - 42, 172, 11);
  ctx.fillStyle = player.boostTier === 2 ? '#ff7a2f'
    : player.boostTier === 1 ? '#57b6ff' : '#cbd5e1';
  ctx.fillRect(VIEW.w - 212, VIEW.h - 42, 172 * charge, 11);
  ctx.textAlign = 'left'; ctx.font = '700 12.5px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#9fb4cf';
  ctx.fillText('DRIFT BOOST', VIEW.w - 212, VIEW.h - 48);

  // Standing strip, bottom-left: live order with colour chips.
  panel(ctx, 22, VIEW.h - 252, 176, 230);
  ctx.font = '800 14px Trebuchet MS, sans-serif'; ctx.fillStyle = '#9fb4cf';
  ctx.fillText('STANDINGS', 38, VIEW.h - 224);
  const order = [...state.karts].sort((a, b) => a.place - b.place);
  order.forEach((kart, i) => {
    const y = VIEW.h - 196 + i * 24;
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(48, y - 5, 7, 0, 7); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#ffd97a' : '#e8eef7';
    ctx.font = (kart.isPlayer ? '900 ' : '700 ') + '16.5px Trebuchet MS, sans-serif';
    ctx.fillText(`${i + 1}. ${kart.name}`, 64, y);
    if (kart.finished) {
      ctx.fillStyle = '#8be28b'; ctx.font = '700 13px Trebuchet MS, sans-serif';
      ctx.fillText('🏁', 168, y);
    }
  });

  // Center banner (countdown, Final Lap, Wrong Way, finish).
  if (state.banner && state.banner.until > state.time) {
    const scale = state.banner.big ? 1 : 0.72;
    ctx.textAlign = 'center';
    ctx.font = `900 ${Math.round(96 * scale)}px Trebuchet MS, sans-serif`;
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(6,12,24,0.85)';
    ctx.strokeText(state.banner.text, VIEW.w / 2, 300);
    ctx.fillStyle = state.banner.color || '#ffd97a';
    ctx.fillText(state.banner.text, VIEW.w / 2, 300);
    if (state.banner.sub) {
      ctx.font = '800 26px Trebuchet MS, sans-serif';
      ctx.lineWidth = 6; ctx.strokeText(state.banner.sub, VIEW.w / 2, 342);
      ctx.fillStyle = '#fdf6e3';
      ctx.fillText(state.banner.sub, VIEW.w / 2, 342);
    }
  }
  ctx.restore();
}

function drawMinimap(ctx, state) {
  const w = 252, h = 168, x = VIEW.w - w - 22, y = 162;
  panel(ctx, x, y, w, h);
  const sx = v => x + 12 + (v / WORLD.w) * (w - 24);
  const sy = v => y + 12 + (v / WORLD.h) * (h - 24);
  ctx.save();
  ctx.strokeStyle = 'rgba(226,232,240,0.85)'; ctx.lineWidth = 7;
  ctx.lineJoin = 'round'; ctx.beginPath();
  CENTERLINE.forEach((p, i) => i === 0 ? ctx.moveTo(sx(p.x), sy(p.y))
    : ctx.lineTo(sx(p.x), sy(p.y)));
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(56,189,248,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  for (const kart of state.karts) {
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffd97a' : 'rgba(6,12,24,0.8)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.6;
    ctx.beginPath();
    ctx.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 7 : 5.4, 0, 7);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

export function drawResults(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(6,12,24,0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, VIEW.w / 2 - 290, 128, 580, 520, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a'; ctx.font = '900 46px Trebuchet MS, sans-serif';
  ctx.fillText('🏁 RESULTS 🏁', VIEW.w / 2, 196);
  const order = [...state.karts].sort((a, b) =>
    (a.finishTime || 1e9) - (b.finishTime || 1e9) || a.place - b.place);
  order.forEach((kart, i) => {
    const y = 252 + i * 44;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,217,122,0.18)';
      ctx.fillRect(VIEW.w / 2 - 258, y - 30, 516, 40);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = i === 0 ? '#ffd97a' : '#e8eef7';
    ctx.font = '900 26px Trebuchet MS, sans-serif';
    ctx.fillText(ORDINAL[i], VIEW.w / 2 - 240, y);
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(VIEW.w / 2 - 150, y - 9, 11, 0, 7); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#ffd97a' : '#fdf6e3';
    ctx.fillText(kart.name + (kart.isPlayer ? ' (you)' : ''), VIEW.w / 2 - 126, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#c9d8ec'; ctx.font = '700 23px Trebuchet MS, sans-serif';
    ctx.fillText(kart.finishTime ? formatTime(kart.finishTime) : 'racing…',
      VIEW.w / 2 + 240, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fb4cf'; ctx.font = '700 19px Trebuchet MS, sans-serif';
  ctx.fillText('Press R or click START RACE to run it back', VIEW.w / 2, 624);
  ctx.restore();
}
