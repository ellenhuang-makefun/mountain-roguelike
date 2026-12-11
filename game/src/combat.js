// Turn rules and the ordinary-encounter choice. Each species telegraphs a
// different intent on marked tiles (!): wolf lunges, goat charges a line,
// cultist spits, wraith blinks. Terrain, wind, stamina and gear change
// which answer (sidestep, brace, stone, shove, tonic, trade) is best.
import { buildWorld, changePass, regionAt, REGION_NAMES } from './world.js';

export const WINDS = ['east', 'north', 'west', 'south'];
export function windAt(state) {
  const base = Math.abs(Number(state.seed) || 0) % 4;
  return WINDS[(base + Math.floor(state.turn / 5)) % 4];
}

export function newGame(seed) {
  const world = buildWorld(seed);
  return {
    world,
    seed,
    turn: 0,
    player: { x: world.start.x, y: world.start.y, hp: 20, maxHp: 20, stones: 3, tonics: 1, stamina: 6, maxStamina: 6, braced: false },
    gear: { crampons: false, rope: false, lantern: false },
    questDone: false,
    over: null,
    log: [
      `Seed ${seed}. Quest: ${world.quest.title}.`,
      world.clue,
      'Reach region 9, settle the quest, then return to < at the trailhead.',
    ],
  };
}

const SOLID = new Set(['#', '^', 'T']);
export function tileAt(state, x, y) {
  return state.world.tiles[y]?.[x] ?? '#';
}
export function enemyAt(state, x, y) {
  return state.world.enemies.find((e) => e.alive && e.x === x && e.y === y);
}
function say(state, line) {
  state.log.push(line);
  if (state.log.length > 6) state.log.shift();
}
export const INTENT = {
  wolf: 'lunge', goat: 'charge', cultist: 'spit', wraith: 'blink', beast: 'charge',
};
// Tiles an enemy's telegraphed intent will hit next turn.
export function intentTiles(state, foe) {
  if (!foe.windup) return [];
  if (foe.kind === 'goat' || foe.kind === 'beast') {
    const dirX = foe.dirX ?? Math.sign(state.player.x - foe.x);
    const dirY = foe.dirY ?? (dirX === 0 ? Math.sign(state.player.y - foe.y) : 0);
    const tiles = [];
    for (let i = 1; i <= 3; i++) tiles.push({ x: foe.x + dirX * i, y: foe.y + dirY * i });
    return tiles;
  }
  const tx = foe.lungeX ?? state.player.x;
  const ty = foe.lungeY ?? state.player.y;
  if (foe.kind === 'cultist') {
    return [{ x: tx, y: ty }, { x: tx + 1, y: ty }, { x: tx - 1, y: ty }];
  }
  return [{ x: tx, y: ty }];
}
export function pineCover(state) {
  const p = state.player;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tileAt(state, p.x + dx, p.y + dy) === 'T');
}
export function intentDamage(state, foe) {
  let dmg = foe.atk + 1;
  if (state.player.braced) dmg = Math.ceil(dmg / 2);
  if (pineCover(state)) dmg = Math.max(1, dmg - 2);
  if (state.gear.rope && foe.kind === 'goat') dmg = Math.max(1, dmg - 2);
  if (state.gear.lantern && foe.kind === 'wraith') dmg = Math.max(1, dmg - 2);
  return dmg;
}

function gateBlock(state, tile, x, y) {
  const iceGate = state.world.gates.find((g) => g.from === 3);
  if (tile === '*' && x === iceGate.x && y === iceGate.y && !state.gear.crampons) return 'Icefall gate! Without Crampons (region 2) you cannot cross. Plain ice only slides you.';
  if (tile === '%' && !state.gear.rope) return 'A sheer cliff. You need the Climbing Rope (region 5).';
  if (tile === 'D' && !state.gear.lantern) return 'Pitch dark. You need the Storm Lantern (region 7).';
  return null;
}

export function act(state, action) {
  if (state.over) return state;
  const p = state.player;
  p.braced = false;
  let spent = true;

  if (action.type === 'move') {
    const nx = p.x + action.dx;
    const ny = p.y + action.dy;
    const foe = enemyAt(state, nx, ny);
    if (foe) {
      let dmg = state.gear.lantern && foe.kind === 'wraith' ? 5 : 3;
      if (state.gear.crampons && tileAt(state, p.x, p.y) === '*') dmg += 1;
      hitEnemy(state, foe, dmg);
    } else {
      const tile = tileAt(state, nx, ny);
      const blocked = gateBlock(state, tile, nx, ny);
      if (SOLID.has(tile)) { say(state, 'Blocked. Pine beside you is cover: intents hurt 2 less.'); spent = false; }
      else if (blocked) { say(state, blocked); spent = false; }
      else {
        p.x = nx; p.y = ny;
        if (tile === '*' && !state.gear.crampons) {
          const sx = p.x + action.dx;
          const sy = p.y + action.dy;
          if (!SOLID.has(tileAt(state, sx, sy)) && !enemyAt(state, sx, sy)) { p.x = sx; p.y = sy; }
          say(state, 'Ice! No crampons: you slide one extra tile. That can dodge, or overshoot.');
        }
        if (tile === '~' && !state.gear.rope) {
          p.stamina = Math.max(0, p.stamina - 2);
          say(state, 'Ford water drains 2 stamina. A rope would keep your footing.');
        }
        if (tile === ',') say(state, 'Scree: high ground. Stones thrown from here hit +1.');
        pickup(state);
        checkObjective(state, tileAt(state, p.x, p.y));
      }
    }
  } else if (action.type === 'brace') {
    if (p.stamina < 1) { say(state, 'Too winded to brace. Wait or drink a tonic (Q).'); spent = false; }
    else {
      p.stamina -= 1;
      p.braced = true;
      say(state, 'Brace (1 stamina): the telegraphed hit lands for half.');
    }
  } else if (action.type === 'throw') {
    spent = throwStone(state);
  } else if (action.type === 'shove') {
    spent = shove(state);
  } else if (action.type === 'tonic') {
    if (p.tonics < 1) { say(state, 'No tonic left.'); spent = false; }
    else {
      p.tonics -= 1;
      p.hp = Math.min(p.maxHp, p.hp + 8);
      p.stamina = p.maxStamina;
      say(state, `Warm tonic: +8 HP, stamina full. Tonics left ${p.tonics}. But the intent still lands.`);
    }
  } else if (action.type === 'wait') {
    p.stamina = Math.min(p.maxStamina, p.stamina + 2);
    say(state, `Wait: +2 stamina. Wind blows ${windAt(state)}; it turns every 5 turns.`);
  }
  if (!spent) return state;
  state.turn++;
  enemyTurn(state);
  if (p.hp <= 0 && !state.over) {
    state.over = { win: false, text: `Death ends the run in region ${regionAt(p.x, p.y)} (${REGION_NAMES[regionAt(p.x, p.y) - 1]}) on turn ${state.turn}. Quest failed: ${state.world.quest.title}.` };
  }
  return state;
}

function hitEnemy(state, foe, dmg) {
  foe.hp -= dmg;
  foe.windup = 0;
  if (foe.hp <= 0) {
    foe.alive = false;
    say(state, `${foe.name} is driven off.`);
    if (foe.kind === 'beast') settleQuest(state);
  } else {
    say(state, `You hit the ${foe.name} for ${dmg} (HP ${foe.hp}/${foe.maxHp}). Its lunge is interrupted.`);
  }
}

function throwStone(state) {
  const p = state.player;
  if (p.stones <= 0) { say(state, 'No stones left. Find more (o) in the pass.'); return false; }
  const foes = state.world.enemies.filter((e) => e.alive)
    .sort((a, b) => dist(p, a) - dist(p, b));
  const foe = foes[0];
  const wind = windAt(state);
  const downwind = foe && ((wind === 'east' && foe.x > p.x) || (wind === 'west' && foe.x < p.x)
    || (wind === 'south' && foe.y > p.y) || (wind === 'north' && foe.y < p.y));
  const range = downwind ? 7 : 4;
  if (!foe || dist(p, foe) > range) {
    say(state, `No enemy in stone range (${range}; wind ${wind} carries stones downwind).`);
    return false;
  }
  p.stones--;
  foe.stunned = 2;
  foe.windup = 0;
  const dmg = tileAt(state, p.x, p.y) === ',' ? 3 : 2;
  foe.hp -= dmg;
  say(state, `Stone (${dmg}) cracks the ${foe.name}: stunned 2 turns, intent cancelled. Stones ${p.stones}.`);
  if (foe.hp <= 0) { foe.alive = false; if (foe.kind === 'beast') settleQuest(state); }
  return true;
}

function shove(state) {
  const p = state.player;
  if (p.stamina < 2) { say(state, 'Shove needs 2 stamina. Wait or drink a tonic (Q).'); return false; }
  const foe = state.world.enemies.filter((e) => e.alive && dist(p, e) === 1)[0];
  if (!foe) { say(state, 'No enemy beside you to shove (G).'); return false; }
  p.stamina -= 2;
  const dx = Math.sign(foe.x - p.x);
  const dy = Math.sign(foe.y - p.y);
  let moved = 0;
  for (let i = 0; i < 2; i++) {
    const nx = foe.x + dx;
    const ny = foe.y + dy;
    if (SOLID.has(tileAt(state, nx, ny)) || enemyAt(state, nx, ny)) break;
    foe.x = nx; foe.y = ny; moved++;
  }
  foe.windup = 0;
  const landing = tileAt(state, foe.x, foe.y);
  let extra = '';
  if (moved < 2) { foe.hp -= 3; foe.stunned = 2; extra = ' It slams rock or pine: +3 damage, stunned.'; }
  else if (landing === '*') { foe.hp -= 2; foe.stunned = 2; extra = ' It skids on ice: +2 damage, stunned.'; }
  else if (landing === '~') { foe.stunned = 2; extra = ' It flounders in the ford: stunned.'; }
  say(state, `Shove: ${foe.name} pushed ${moved} tile(s), intent cancelled.${extra}`);
  if (foe.hp <= 0) { foe.alive = false; if (foe.kind === 'beast') settleQuest(state); }
  return true;
}
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

function pickup(state) {
  const p = state.player;
  for (const item of state.world.items) {
    if (item.taken || item.x !== p.x || item.y !== p.y) continue;
    item.taken = true;
    if (item.kind === 'stones') p.stones += 3;
    if (item.kind === 'food') p.hp = Math.min(p.maxHp, p.hp + 6);
    if (item.kind === 'potion') { p.tonics += 1; }
    if (state.gear[item.kind] !== undefined) state.gear[item.kind] = true;
    say(state, `Picked up: ${item.label}.`);
  }
}

function checkObjective(state, tile) {
  const p = state.player;
  if ((tile === 'R' || tile === 'S') && !state.questDone) settleQuest(state);
  if (tile === '<' && state.questDone && !state.over) {
    state.over = { win: true, text: `You return alive on turn ${state.turn} with ${p.hp} HP. Quest complete: ${state.world.quest.title}. The changed pass lets you go.` };
  } else if (tile === '<' && !state.questDone) {
    say(state, 'The trailhead. Leaving now would abandon the quest.');
  }
}

function settleQuest(state) {
  if (state.questDone) return;
  state.questDone = true;
  changePass(state.world);
  say(state, 'Quest settled! A storm hits: snow spreads, the rope bridge collapses into a ford, new beasts move in. Return to <.');
}

function enemyTurn(state) {
  const p = state.player;
  for (const foe of state.world.enemies) {
    if (!foe.alive || state.over) continue;
    if (foe.stunned > 0) { foe.stunned--; continue; }
    const d = dist(p, foe);
    if (d > 7) { foe.windup = 0; continue; }
    if (foe.windup === 1) {
      const tiles = intentTiles(state, foe);
      foe.windup = 0;
      // Intents land on marked tiles, so leaving them genuinely dodges.
      if (tiles.some((t) => t.x === p.x && t.y === p.y)) {
        const dmg = intentDamage(state, foe);
        p.hp -= dmg;
        say(state, `${foe.name} ${INTENT[foe.kind]} hits for ${dmg}. HP ${Math.max(0, p.hp)}/${p.maxHp}.`);
      } else {
        say(state, `${foe.name} ${INTENT[foe.kind]} misses: you left the marked tiles (!).`);
      }
      if (foe.kind === 'wraith') {
        const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy }))
          .filter((s) => !SOLID.has(tileAt(state, s.x, s.y)) && !enemyAt(state, s.x, s.y));
        if (spots.length) { foe.x = spots[0].x; foe.y = spots[0].y; }
      }
      if (foe.kind === 'goat' || foe.kind === 'beast') {
        const dirX = foe.dirX ?? Math.sign(p.x - foe.x);
        const dirY = foe.dirY ?? (dirX === 0 ? Math.sign(p.y - foe.y) : 0);
        for (let i = 0; i < 2; i++) {
          const nx = foe.x + dirX;
          const ny = foe.y + dirY;
          if (SOLID.has(tileAt(state, nx, ny)) || enemyAt(state, nx, ny) || (nx === p.x && ny === p.y)) break;
          foe.x = nx; foe.y = ny;
        }
      }
      continue;
    }
    const reach = foe.kind === 'cultist' ? 5 : foe.kind === 'wraith' ? 4 : 3;
    if (d <= reach) {
      foe.windup = 1;
      foe.lungeX = p.x;
      foe.lungeY = p.y;
      foe.dirX = Math.abs(p.x - foe.x) >= Math.abs(p.y - foe.y) ? Math.sign(p.x - foe.x) : 0;
      foe.dirY = foe.dirX === 0 ? Math.sign(p.y - foe.y) : 0;
      say(state, `${foe.name} telegraphs ${INTENT[foe.kind]} on ! tiles: leave them, brace (B), stone (F), shove (G) or trade.`);
      continue;
    }
    const dx = Math.sign(p.x - foe.x);
    const dy = Math.sign(p.y - foe.y);
    const tries = Math.abs(p.x - foe.x) > Math.abs(p.y - foe.y) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
    for (const [mx, my] of tries) {
      const nx = foe.x + mx;
      const ny = foe.y + my;
      if (!SOLID.has(tileAt(state, nx, ny)) && !enemyAt(state, nx, ny) && !(nx === p.x && ny === p.y)) {
        foe.x = nx; foe.y = ny; break;
      }
    }
  }
}
