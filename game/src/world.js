// World generation: nine connected regions in a snake, seeded terrain,
// one quest, gear placed before the danger it gates.
import { makeRng } from './rng.js';

export const W = 54;
export const H = 27;
export const REGION_NAMES = [
  'Trailhead Pines', 'Scree Shelf', 'Frozen Tarn',
  'Icefall Steps', 'Goat Hollow', 'Rope Bridge',
  'Lantern Cave', 'Wind Col', 'Summit Shrine',
];
// Snake order over the 3x3 grid: region number -> [col,row]
export const REGION_CELL = [
  [0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1], [0, 2], [1, 2], [2, 2],
];
export const QUESTS = [
  { kind: 'relic', title: 'Recover the Sun Relic', verb: 'Take the Sun Relic (R), then return to the trailhead (<).' },
  { kind: 'curse', title: 'Break the Bell Curse', verb: 'Ring the cursed shrine bell (S), then return to the trailhead (<).' },
  { kind: 'beast', title: 'Drive Out the Pass Beast', verb: 'Defeat the Pass Beast (B), then return to the trailhead (<).' },
];

export function regionAt(x, y) {
  const col = Math.min(2, Math.floor(x / 18));
  const row = Math.min(2, Math.floor(y / 9));
  return REGION_CELL.findIndex(([c, r]) => c === col && r === row) + 1;
}
export function regionCenter(region) {
  const [c, r] = REGION_CELL[region - 1];
  return { x: c * 18 + 9, y: r * 9 + 4 };
}
const key = (x, y) => `${x},${y}`;

function gateBetween(a, b) {
  const ca = regionCenter(a);
  const cb = regionCenter(b);
  return { x: Math.round((ca.x + cb.x) / 2), y: Math.round((ca.y + cb.y) / 2) };
}

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const tiles = Array.from({ length: H }, () => Array(W).fill('.'));
  // Region walls with one gate gap between consecutive regions.
  for (let y = 0; y < H; y++) { tiles[y][18] = '#'; tiles[y][36] = '#'; }
  for (let x = 0; x < W; x++) { tiles[9][x] = '#'; tiles[18][x] = '#'; }
  for (let x = 0; x < W; x++) { tiles[0][x] = '#'; tiles[H - 1][x] = '#'; }
  for (let y = 0; y < H; y++) { tiles[y][0] = '#'; tiles[y][W - 1] = '#'; }

  const gates = [];
  for (let r = 1; r < 9; r++) {
    const g = gateBetween(r, r + 1);
    gates.push({ ...g, from: r, to: r + 1 });
    tiles[g.y][g.x] = '+';
  }
  // Gear gates: icefall needs crampons, cliff needs rope, dark cave needs lantern.
  const gateTile = (from) => gates.find((g) => g.from === from);
  tiles[gateTile(3).y][gateTile(3).x] = '*';
  tiles[gateTile(6).y][gateTile(6).x] = '%';
  tiles[gateTile(8).y][gateTile(8).x] = 'D';

  const safe = new Set(gates.map((g) => key(g.x, g.y)));
  for (let r = 1; r <= 9; r++) {
    const c = regionCenter(r);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) safe.add(key(c.x + dx, c.y + dy));
  }
  // Seeded terrain flavour per region band.
  const scatter = ['T', 'T', '^', ',', ',', 'T'];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (tiles[y][x] !== '.' || safe.has(key(x, y))) continue;
      const region = regionAt(x, y);
      if (region >= 3 && rng.chance(0.09)) tiles[y][x] = '*';
      else if (region === 6 && rng.chance(0.06)) tiles[y][x] = '~';
      else if (rng.chance(0.24)) tiles[y][x] = rng.pick(scatter);
    }
  }

  // Carve guaranteed corridors centre -> gate -> centre so no seed walls
  // the player in, whatever the scatter did.
  const carve = (x0, y0, x1, y1) => {
    let x = x0;
    let y = y0;
    const clear = () => { if (!'+*%D'.includes(tiles[y][x])) tiles[y][x] = '.'; };
    while (x !== x1) { clear(); x += Math.sign(x1 - x); }
    while (y !== y1) { clear(); y += Math.sign(y1 - y); }
    clear();
  };
  for (const g of gates) {
    const a = regionCenter(g.from);
    const b = regionCenter(g.to);
    carve(a.x, a.y, g.x, g.y);
    carve(g.x, g.y, b.x, b.y);
  }
  for (let r = 1; r <= 9; r++) {
    const c = regionCenter(r);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -4; dx <= 4; dx++) {
      if (!'+*%D#'.includes(tiles[c.y + dy][c.x + dx])) tiles[c.y + dy][c.x + dx] = '.';
    }
  }

  const quest = QUESTS[Math.abs(Number(seed) || 0) % 3];
  const start = regionCenter(1);
  tiles[start.y][start.x - 3] = '<';
  const summit = regionCenter(9);
  tiles[summit.y][summit.x + 3] = quest.kind === 'relic' ? 'R' : quest.kind === 'curse' ? 'S' : '.';

  const items = [];
  const place = (region, kind, label, dx = 0, dy = 0) => {
    const c = regionCenter(region);
    items.push({ x: c.x + dx, y: c.y + dy, kind, label, taken: false });
  };
  place(2, 'crampons', 'Crampons', -3, -2);
  place(5, 'rope', 'Climbing Rope', 3, 2);
  place(7, 'lantern', 'Storm Lantern', -3, 2);
  place(1, 'stones', '3 throwing stones', 2, 2);
  place(4, 'stones', '3 throwing stones', -4, 2);
  place(6, 'food', 'Trail food (+6 HP)', 4, -2);
  place(8, 'food', 'Trail food (+6 HP)', -4, -2);
  place(3, 'potion', 'Warm tonic (Q: +8 HP, full stamina)', 4, 2);

  const enemies = [];
  const kinds = ['wolf', 'goat', 'cultist', 'wraith'];
  for (let r = 2; r <= 8; r++) {
    const c = regionCenter(r);
    const kind = kinds[(r + rng.int(0, 3)) % kinds.length];
    enemies.push(makeEnemy(kind, c.x + rng.int(-4, 4), c.y + rng.int(-2, 2), r));
    if (r >= 5) enemies.push(makeEnemy(kinds[(r + 1) % 4], c.x + rng.int(-6, 6), c.y + rng.int(-3, 3), r));
  }
  if (quest.kind === 'beast') enemies.push(makeEnemy('beast', summit.x + 3, summit.y, 9));

  const clue = quest.kind === 'relic'
    ? 'True clue: gold scratches on every gate point onward. The relic waits in region 9, Summit Shrine.'
    : quest.kind === 'curse'
      ? 'True clue: a bell tolls from region 9, Summit Shrine. No other shrine answers it.'
      : 'True clue: huge paw prints cross every gate toward region 9, Summit Shrine.';

  return { seed, tiles, gates, items, enemies, quest, clue, start, changed: false };
}

export function makeEnemy(kind, x, y, region) {
  const stats = {
    wolf: { glyph: 'w', name: 'Pass Wolf', hp: 6, atk: 2 },
    goat: { glyph: 'g', name: 'Ridge Goat', hp: 8, atk: 2 },
    cultist: { glyph: 'c', name: 'Bell Cultist', hp: 7, atk: 3 },
    wraith: { glyph: 'W', name: 'Snow Wraith', hp: 6, atk: 3 },
    beast: { glyph: 'B', name: 'Pass Beast', hp: 16, atk: 4 },
  }[kind];
  return { kind, x, y, region, ...stats, maxHp: stats.hp, windup: 0, stunned: 0, alive: true };
}

// After the quest is settled the storm rewrites the pass for the walk home.
export function changePass(world) {
  if (world.changed) return;
  world.changed = true;
  const rng = makeRng(`${world.seed}-storm`);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (world.tiles[y][x] === '.' && rng.chance(0.18)) world.tiles[y][x] = '*';
      if (world.tiles[y][x] === 'T' && rng.chance(0.4)) world.tiles[y][x] = '^';
    }
  }
  // The rope bridge (region 6) collapses into a ford; the ice gate melts open.
  const c6 = regionCenter(6);
  for (let dx = -4; dx <= 4; dx++) if (world.tiles[c6.y][c6.x + dx] === '.') world.tiles[c6.y][c6.x + dx] = '~';
  const ice = world.gates.find((g) => g.from === 3);
  world.tiles[ice.y][ice.x] = '~';
  // Fresh dangers move into regions already cleared.
  world.enemies.push(makeEnemy('wolf', regionCenter(4).x, regionCenter(4).y - 2, 4));
  world.enemies.push(makeEnemy('wraith', regionCenter(2).x + 2, regionCenter(2).y, 2));
  world.enemies.push(makeEnemy('goat', regionCenter(7).x, regionCenter(7).y + 2, 7));
}
