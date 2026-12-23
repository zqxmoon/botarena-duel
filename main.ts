// BotArena entry program (Node 22, standard library only).
// Copies the static app in game/ and the screenshots in screenshots/ to
// /output, then writes /output/dossier.json with make.fun's vendored
// buildDossier, held to this bounty's gate caps. Locally, point
// MAKEFUN_OUTPUT_DIR at a scratch folder:  MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const repoRoot = fileURLToPath(new URL(".", import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Gate caps for this bounty: source text 160 KiB in the dossier, at most 4
// screenshots of at most 256 KiB, game/ at most 993 entries / 48 MiB.
const gateCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryTree(name: string): void {
  const from = join(repoRoot, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ beside main.ts`);
  cpSync(from, join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyEntryTree("game");
copyEntryTree("screenshots");
if (!existsSync(join(outputDir, "game", "index.html")))
  throw new Error("game/index.html missing: the app must open from game/ root");
const shotNames = readdirSync(join(outputDir, "screenshots")).filter((n) => !n.startsWith("."));
console.log(`BotArena: game/ + ${shotNames.length} screenshots (${shotNames.sort().join(", ")})`);

try {
  const dossier = buildDossier(outputDir, gateCaps);
  writeFileSync(join(outputDir, "dossier.json"), dossier);
  console.log(`BotArena dossier written: ${dossier.length} bytes`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused (${err.limit ?? "input"}): ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
