// main.ts — Castaway: Seven Nights entrypoint.
// Copies the static game and its screenshots beside this file into the
// output directory, then writes the dossier the judge reads.
import { copyFileSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const scriptDir = fileURLToPath(new URL(".", import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Copy in sorted order so both grader runs produce identical trees
// regardless of filesystem enumeration order.
function copySorted(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  const names = readdirSync(from).sort();
  for (const name of names) {
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) copySorted(src, dst);
    else copyFileSync(src, dst);
  }
}

function copyTreeIntoOutput(name: string): void {
  const from = join(scriptDir, name);
  const to = join(outputDir, name);
  rmSync(to, { recursive: true, force: true });
  copySorted(from, to);
}

mkdirSync(outputDir, { recursive: true });
copyTreeIntoOutput("game");
copyTreeIntoOutput("screenshots");

const dossier = buildDossier(outputDir, caps);
writeFileSync(join(outputDir, "dossier.json"), dossier);
console.log("castaway: game, screenshots and dossier written to " + outputDir);
