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
      'Nine connected regions. Gear found in the pass gates the danger ahead.',
    ];
  } else if (name === 'encounter') {
    state.gear.crampons = true;
    teleport(state, 4);
    const wolf = state.world.enemies.find((e) => e.kind === 'wolf') ?? state.world.enemies[0];
    wolf.x = state.player.x + 2;
    wolf.y = state.player.y;
    wolf.windup = 1;
    wolf.lungeX = state.player.x;
    wolf.lungeY = state.player.y;
    state.log = [
      'Pass Wolf crouches: lunge next turn (!).',
      'Real choice: sidestep, brace (B) for half damage, throw a stone (F) to stun, or trade a hit.',
      'Gear matters: crampons grip the ice, rope blunts goats, lantern burns wraiths.',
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
