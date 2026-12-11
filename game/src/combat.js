// Turn rules and the ordinary-encounter choice: every enemy telegraphs a
// lunge (shown as !), so the player can sidestep, brace, throw a stone to
// interrupt, or trade a hit. Gear changes which answer is best.
import { buildWorld, changePass, regionAt, REGION_NAMES } from './world.js';

export function newGame(seed) {
  const world = buildWorld(seed);
  return {
    world,
    seed,
    turn: 0,
    player: { x: world.start.x, y: world.start.y, hp: 20, maxHp: 20, stones: 3, braced: false },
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

function gateBlock(state, tile) {
  if (tile === '*' && !state.gear.crampons) return 'Icefall! Without Crampons (region 2) you would slide to your death.';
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
      hitEnemy(state, foe, state.gear.lantern && foe.kind === 'wraith' ? 5 : 3);
    } else {
      const tile = tileAt(state, nx, ny);
      const blocked = gateBlock(state, tile);
      if (SOLID.has(tile)) { say(state, 'Blocked by rock and pine.'); spent = false; }
      else if (blocked) { say(state, blocked); spent = false; }
      else {
        p.x = nx; p.y = ny;
        if (tile === '*' && !state.gear.crampons) say(state, 'You skid on the ice. Crampons would grip here.');
        if (tile === '~') say(state, 'Cold ford water soaks your boots.');
        pickup(state);
        checkObjective(state, tile);
      }
    }
  } else if (action.type === 'brace') {
    p.braced = true;
    say(state, 'You brace behind your pack. The next lunge will hurt half as much.');
  } else if (action.type === 'throw') {
    spent = throwStone(state);
  } else if (action.type === 'wait') {
    say(state, 'You wait, watching the wind for a telegraphed lunge (!).');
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
  if (!foe || dist(p, foe) > 5) { say(state, 'No enemy within stone range (5).'); return false; }
  p.stones--;
  foe.stunned = 2;
  foe.windup = 0;
  foe.hp -= 2;
  say(state, `Stone cracks the ${foe.name}: stunned 2 turns, lunge cancelled. Stones left ${p.stones}.`);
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
    if (item.kind === 'potion') p.hp = Math.min(p.maxHp, p.hp + 10);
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
      foe.windup = 0;
      // The lunge lands on the tile the player stood on when it was
      // telegraphed, so one sidestep genuinely dodges it.
      if (foe.lungeX === undefined || (p.x === foe.lungeX && p.y === foe.lungeY)) {
        let dmg = foe.atk + 1;
        if (p.braced) dmg = Math.ceil(dmg / 2);
        if (state.gear.rope && foe.kind === 'goat') dmg = Math.max(1, dmg - 2);
        p.hp -= dmg;
        say(state, `${foe.name} lunges for ${dmg}. HP ${Math.max(0, p.hp)}/${p.maxHp}.`);
      } else {
        say(state, `${foe.name} lunges at empty snow. Sidestepping worked.`);
      }
      continue;
    }
    if (d <= 3) {
      foe.windup = 1;
      foe.lungeX = p.x;
      foe.lungeY = p.y;
      say(state, `${foe.name} crouches: lunge next turn (!). Sidestep, brace (B), stone (F) or trade a hit.`);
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
