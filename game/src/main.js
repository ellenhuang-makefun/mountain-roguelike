// Entry point: keyboard turns, seed from the URL, render after every act.
import { newGame, act } from './combat.js';
import { renderMap, renderSide, renderLog, HELP } from './render.js';
import { shotState } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = params.get('seed') ?? String(Math.floor(Math.random() * 90000) + 10000);
const shot = params.get('shot');
let state = shot ? shotState(shot, seed) : newGame(seed);

const mapEl = document.getElementById('map');
const sideEl = document.getElementById('side');
const logEl = document.getElementById('log');
document.getElementById('help').innerHTML = HELP;

function draw() {
  mapEl.innerHTML = renderMap(state);
  sideEl.innerHTML = renderSide(state);
  logEl.innerHTML = renderLog(state);
}

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
};

addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'r' || key === 'R') {
    const next = String(Math.floor(Math.random() * 90000) + 10000);
    location.search = `?seed=${next}`;
    return;
  }
  if (MOVES[key]) {
    event.preventDefault();
    const [dx, dy] = MOVES[key];
    act(state, { type: 'move', dx, dy });
  } else if (key === 'b' || key === 'B') act(state, { type: 'brace' });
  else if (key === 'f' || key === 'F') act(state, { type: 'throw' });
  else if (key === 'g' || key === 'G') act(state, { type: 'shove' });
  else if (key === 'q' || key === 'Q') act(state, { type: 'tonic' });
  else if (key === '.') act(state, { type: 'wait' });
  else return;
  draw();
});

draw();
