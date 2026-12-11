// Rendering: coloured ASCII map plus a panel that names seed, region,
// quest, clue and gear so the whole run reads at a glance.
import { W, H, REGION_NAMES, regionAt } from './world.js';
import { enemyAt, intentTiles, intentDamage, pineCover, windAt, INTENT } from './combat.js';

const COLOURS = {
  '#': '#5b7bab', '^': '#9db8dd', 'T': '#57b06b', '.': '#33415e', ',': '#4a5d80',
  '*': '#bfe9ff', '~': '#4db2e8', '+': '#ffd479', '%': '#ff9d5c', 'D': '#c792ff',
  '<': '#9be7a8', 'R': '#ffd479', 'S': '#ff8fd0', '@': '#ffffff',
  'w': '#ffb86b', 'g': '#d8c690', 'c': '#ff8f8f', 'W': '#c792ff', 'B': '#ff5252',
  'o': '#e8eef7', '!': '#ff5252',
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function renderMap(state) {
  const p = state.player;
  const itemAt = new Map(state.world.items.filter((i) => !i.taken).map((i) => [`${i.x},${i.y}`, i]));
  const itemGlyph = { crampons: 'C', rope: 'r', lantern: 'L', stones: 'o', food: 'f', potion: 'p' };
  const danger = new Set();
  for (const foe of state.world.enemies) {
    if (foe.alive) for (const t of intentTiles(state, foe)) danger.add(`${t.x},${t.y}`);
  }
  let html = '';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let glyph = state.world.tiles[y][x];
      if (glyph !== '#' && x % 18 === 1 && y % 9 === 1) glyph = String(regionAt(x, y));
      const item = itemAt.get(`${x},${y}`);
      if (item) glyph = itemGlyph[item.kind];
      const foe = enemyAt(state, x, y);
      if (foe) glyph = foe.glyph;
      const marked = danger.has(`${x},${y}`);
      if (marked && !foe && !(x === p.x && y === p.y)) glyph = '!';
      if (x === p.x && y === p.y) glyph = '@';
      const colour = /[1-9]/.test(glyph) ? '#ffd479' : (COLOURS[glyph] ?? '#e8eef7');
      const bold = glyph === '@' || glyph === '!' || (foe && foe.windup) ? 'font-weight:700;' : '';
      const bg = marked ? 'background:#5a1f2b;border-radius:2px;' : '';
      html += `<span style="color:${colour};${bold}${bg}">${esc(glyph)}</span>`;
    }
    html += '\n';
  }
  return html;
}

export function renderSide(state) {
  const p = state.player;
  const region = regionAt(p.x, p.y);
  const gear = [
    ['Crampons (C)', state.gear.crampons, 'cross icefall *'],
    ['Climbing Rope (r)', state.gear.rope, 'cross cliff %, goat-proof'],
    ['Storm Lantern (L)', state.gear.lantern, 'enter dark D, wraiths fear it'],
  ].map(([name, has, use]) =>
    `<div class="${has ? 'good' : ''}">${has ? '[x]' : '[ ]'} ${name} — ${use}</div>`).join('');
  const near = state.world.enemies.filter((e) => e.alive)
    .sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)))[0];
  const foeLine = near
    ? `${near.name} ${near.glyph} HP ${near.hp}/${near.maxHp}${near.windup ? ` — <span class="bad">${INTENT[near.kind].toUpperCase()} NEXT TURN on ! tiles</span>` : ''}${near.stunned ? ' — stunned' : ''}`
    : 'none left alive';
  const threat = state.world.enemies.find((e) => e.alive && e.windup
    && intentTiles(state, e).some((t) => t.x === p.x && t.y === p.y));
  const tactics = threat ? `
    <h2>TACTICAL CHOICE — ${threat.name} ${INTENT[threat.kind]}</h2>
    <div>Stay on ! : take <span class="bad">${intentDamage(state, threat)} damage</span>${pineCover(state) ? ' (pine cover already counts)' : ''}</div>
    <div>Move off ! : <span class="good">0 damage</span>, but give up position</div>
    <div><kbd>B</kbd> brace: ${Math.ceil(intentDamage(state, threat) / 2)} damage, 1 stamina, hold ground</div>
    <div><kbd>F</kbd> stone / <kbd>G</kbd> shove: cancel intent (1 stone / 2 stamina)</div>
    <div><kbd>Q</kbd> tonic: +8 HP, full stamina, hit still lands</div>`
    : `
    <h2>TACTICS</h2>
    <div>Intents mark ! tiles a turn ahead: wolf lunges, goat charges a line, cultist spits a row, wraith blinks.</div>
    <div>Pine cover -2 damage · scree , stone +1 · ice slides · ford drains stamina</div>`;
  return `
    ${state.over ? `<h2 class="${state.over.win ? 'good' : 'bad'}">${state.over.win ? 'RUN COMPLETE' : 'YOU DIED — RUN OVER'}</h2><div>${state.over.text}</div><div>Press R for a new seed.</div>` : ''}
    <h2>RUN</h2>
    <div>Seed <span class="gold">${esc(String(state.seed))}</span> · Turn ${state.turn}</div>
    <div>Region <span class="gold">${region}/9 ${REGION_NAMES[region - 1]}</span></div>
    <div>HP <span class="${p.hp <= 6 ? 'bad' : 'good'}">${Math.max(0, p.hp)}/${p.maxHp}</span> · Stamina ${p.stamina}/${p.maxStamina} · Stones ${p.stones} · Tonics ${p.tonics}</div>
    <div>Wind blows <span class="gold">${windAt(state)}</span> (stones fly farther downwind)</div>
    <h2>QUEST</h2>
    <div class="gold">${state.world.quest.title}</div>
    <div>${state.questDone ? 'Settled. Return through the changed pass to &lt;.' : state.world.quest.verb}</div>
    <div>${state.world.clue}</div>
    <h2>GEAR GATES DANGER</h2>
    ${gear}
    <h2>NEAREST ENEMY</h2>
    <div>${foeLine}</div>
    ${state.over ? '' : tactics}
    <h2>LEGEND</h2>
    <div>@ you · # rock · T pine cover · * ice · ~ ford · , scree<br>
    + gate · % cliff · D dark · &lt; trailhead · ! intent tiles<br>
    w wolf · g goat · c cultist · W wraith · B beast · o stones · f food · p tonic</div>
    <h2>ART CREDIT</h2>
    <div>Original ASCII art and code, no external assets. Drawn for this game; nothing borrowed.</div>`;
}

export function renderLog(state) {
  return state.log.map((line) => esc(line)).join('<br>');
}

export const HELP = `Move / bump-attack <kbd>WASD</kbd>/<kbd>arrows</kbd> · vs intent (!): move off, <kbd>B</kbd> brace, <kbd>F</kbd> stone, <kbd>G</kbd> shove, <kbd>Q</kbd> tonic, or trade · <kbd>.</kbd> wait (+stamina) · <kbd>R</kbd> new seed`;
