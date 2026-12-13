// LANTERN TIDE entrypoint: hands the static game/ build and its screenshots
// to the grader dossier. The game itself is plain static files a desktop
// browser loads offline (game/index.html + ES modules, no library, no
// network). This program copies game/ and screenshots/ beside itself into
// the output directory and writes dossier.json with the vendored make.fun
// library, refusing anything over the scorer caps with a readable report.
//
// Play locally:  node serve.ts            -> http://localhost:8080
// Dossier check: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const parsed = JSON.parse(new TextDecoder().decode(dossier)) as { images?: unknown[]; text?: string };
  console.log(`LANTERN TIDE dossier written: ${dossier.length} bytes, ${parsed.images?.length ?? '?'} screenshots, outline ${parsed.text?.length ?? '?'} chars`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
