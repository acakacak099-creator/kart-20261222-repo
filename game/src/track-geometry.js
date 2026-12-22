// track-geometry.js — the Lantern Cove circuit: a closed Catmull-Rom spline
// sampled into a centerline, plus surface queries (road, dock-plank shortcut,
// grass, boost pads) and the item-box / start-grid placement.

export const WORLD = { w: 2400, h: 1600 };
export const HALF_WIDTH = 96; // half the asphalt width, world units

// Control points, clockwise from the start straight (bottom of the cove).
const CONTROL = [
  [430, 1310], [900, 1345], [1400, 1310], [1820, 1190], [2040, 900],
  [1980, 560], [1700, 380], [1400, 430], [1210, 660], [980, 500],
  [700, 330], [420, 430], [300, 760], [320, 1100],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

const SAMPLES = 720;
export const CENTERLINE = [];
for (let i = 0; i < SAMPLES; i++) {
  const seg = Math.floor(i / SAMPLES * CONTROL.length);
  const t = (i / SAMPLES * CONTROL.length) - seg;
  const n = CONTROL.length;
  const [x, y] = catmull(
    CONTROL[(seg + n - 1) % n], CONTROL[seg],
    CONTROL[(seg + 1) % n], CONTROL[(seg + 2) % n], t);
  CENTERLINE.push({ x, y });
}
for (let i = 0; i < SAMPLES; i++) {
  const a = CENTERLINE[(i + SAMPLES - 1) % SAMPLES];
  const b = CENTERLINE[(i + 1) % SAMPLES];
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  CENTERLINE[i].tx = dx / len; CENTERLINE[i].ty = dy / len; // tangent
  CENTERLINE[i].nx = -dy / len; CENTERLINE[i].ny = dx / len; // normal
}
// Cumulative arc length, for race-progress ranking.
export const ARC = [0];
for (let i = 1; i <= SAMPLES; i++) {
  const a = CENTERLINE[i - 1], b = CENTERLINE[i % SAMPLES];
  ARC.push(ARC[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
}
export const LAP_LENGTH = ARC[SAMPLES];

export function sampleAt(index) {
  return CENTERLINE[((index % SAMPLES) + SAMPLES) % SAMPLES];
}

// Nearest centerline sample to a point, searched around a hint index so a
// kart on the shortcut still tracks the sector it is cutting across.
export function nearestSample(x, y, hint = 0, window = 90) {
  let best = hint, bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = ((hint + k) % SAMPLES + SAMPLES) % SAMPLES;
    const p = CENTERLINE[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// The dock-plank shortcut: a paved chord across the infield dip between the
// two upper bends. Cutting it saves the long way round — if you spot it.
export const SHORTCUT = { x1: 1005, y1: 470, x2: 1255, y2: 700, half: 52 };
function distToSegment(x, y, s) {
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
  const t = Math.max(0, Math.min(1,
    ((x - s.x1) * dx + (y - s.y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (s.x1 + dx * t), y - (s.y1 + dy * t));
}

// Boost pads: chevron strips on the fast lines (sample index + lateral offset).
export const BOOST_PADS = [
  { at: 96, side: -38 }, { at: 150, side: 40 }, { at: 330, side: 0 },
  { at: 470, side: -42 }, { at: 560, side: 38 }, { at: 665, side: 0 },
].map(p => {
  const c = sampleAt(p.at);
  return { x: c.x + c.nx * p.side, y: c.y + c.ny * p.side,
           angle: Math.atan2(c.ty, c.tx), r: 44 };
});

// Item-box rows across the road at three points of the lap.
export const ITEM_ROWS = [205, 415, 610];
export function itemBoxSpots() {
  const spots = [];
  for (const at of ITEM_ROWS) {
    const c = sampleAt(at);
    for (const side of [-56, -19, 19, 56]) {
      spots.push({ x: c.x + c.nx * side, y: c.y + c.ny * side, timer: 0 });
    }
  }
  return spots;
}

// 'road' | 'planks' | 'grass' — grass drags, planks roll like road.
export function surfaceAt(x, y, nearDist) {
  if (nearDist <= HALF_WIDTH) return 'road';
  if (distToSegment(x, y, SHORTCUT) <= SHORTCUT.half) return 'planks';
  return 'grass';
}

// Start grid: two columns behind the start line (sample 40), staggered.
export const START_INDEX = 40;
export function gridSlot(place) {
  const back = 46 + Math.floor(place / 2) * 74;
  const side = (place % 2 === 0 ? -1 : 1) * 42;
  const c = sampleAt(START_INDEX - Math.round(back / (LAP_LENGTH / SAMPLES)));
  return {
    x: c.x + c.nx * side, y: c.y + c.ny * side,
    angle: Math.atan2(c.ty, c.tx), sample: START_INDEX - 12,
  };
}
