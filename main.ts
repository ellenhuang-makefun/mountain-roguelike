// Hand-in program for When the Mountain Calls.
// It stages the static game and its screenshots, then asks the
// vendored library to describe exactly what was staged.
import {buildDossier} from "./vendor/makefun-game.ts";
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import {join} from "node:path";

const here = import.meta.dirname;
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Copy one tree across, visiting names in sorted order so the
// staged layout never depends on filesystem listing order.
function stageTree(from: string, to: string): void {
  mkdirSync(to, {recursive: true});
  const entries = readdirSync(from, {withFileTypes: true});
  entries.sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const entry of entries) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) stageTree(src, dst);
    else if (entry.isFile()) copyFileSync(src, dst);
  }
}

// The two staged trees are the whole entry the judge receives.
stageTree(join(here, "game"), join(out, "game"));
stageTree(join(here, "screenshots"), join(out, "screenshots"));

// Caps mirror the gate, so a local run refuses what it would.
const caps = {
  text_max_bytes: 163840,
  screenshots: {max: 4, max_bytes: 262144},
  game_max_files: 993,
  game_max_bytes: 50331648,
};
writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
