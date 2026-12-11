// Deterministic screenshot states, built by playing the real rules:
// cover, an ordinary telegraphed encounter, the changed return pass, run end.
import { newGame, act } from './combat.js';
import { regionCenter } from './world.js';

function teleport(state, region, dx = 0, dy = 0) {
  const c = regionCenter(region);
  state.player.x = c.x + dx;
  state.player.y = c.y + dy;
}

export function shotState(name, seed) {
  const state = newGame(seed);
  if (name === 'cover') {
    state.gear.crampons = true;
    state.world.items.find((i) => i.kind === 'crampons').taken = true;
    teleport(state, 2, 0, 0);
    state.log = [
      `Seed ${seed}. Quest: ${state.world.quest.title}.`,
      state.world.clue,
      'Nine regions. Gear gates danger; terrain, wind and stamina price every fight.',
    ];
  } else if (name === 'encounter') {
    state.gear.crampons = true;
    teleport(state, 4);
    const p = state.player;
    p.hp = 11;
    p.stamina = 2;
    p.stones = 1;
    // Stage terrain the choice turns on: pine cover northwest, ice east, scree south.
    state.world.tiles[p.y - 1][p.x - 1] = 'T';
    state.world.tiles[p.y - 1][p.x] = '.';
    state.world.tiles[p.y][p.x + 1] = '*';
    state.world.tiles[p.y + 1][p.x] = ',';
    const wolf = state.world.enemies.find((e) => e.kind === 'wolf') ?? state.world.enemies[0];
    wolf.x = p.x - 2;
    wolf.y = p.y;
    wolf.windup = 1;
    wolf.lungeX = p.x;
    wolf.lungeY = p.y;
    const goat = state.world.enemies.find((e) => e.kind === 'goat' && e !== wolf);
    if (goat) {
      goat.x = p.x;
      goat.y = p.y + 3;
      goat.windup = 1;
      goat.dirX = 0;
      goat.dirY = -1;
      goat.lungeX = p.x;
      goat.lungeY = p.y;
    }
    state.log = [
      'Two intents marked ! : wolf lunges your tile, goat charges your column.',
      'Pine cover is northwest; ice east slides you on; scree south boosts stones.',
      'Move, brace, stone, shove, tonic, or trade: the panel prices every answer.',
    ];
  } else if (name === 'return') {
    state.gear = { crampons: true, rope: true, lantern: true };
    teleport(state, 9, 3, 0);
    act(state, { type: 'move', dx: 1, dy: 0 });
    act(state, { type: 'move', dx: -1, dy: 0 });
    teleport(state, 6);
    state.log = [
      'Quest settled. The storm changed the pass behind you.',
      'Snow spread, the rope bridge collapsed into a ford (~), new beasts moved in.',
      'Return through regions you already cleared to < at the trailhead.',
    ];
  } else if (name === 'end') {
    state.gear = { crampons: true, rope: true, lantern: true };
    state.questDone = true;
    state.world.changed = true;
    teleport(state, 1, -3, 0);
    state.turn = 214;
    state.player.hp = 9;
    state.over = {
      win: true,
      text: `You return alive on turn 214 with 9 HP. Quest complete: ${state.world.quest.title}. Death would have ended the run; the changed pass lets you go.`,
    };
    state.log = ['Run outcome: alive, quest complete.', 'Press R for a new seed, a new quest, a new pass.'];
  }
  return state;
}
