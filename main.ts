// Pocket Pitch: 3-Minute Cup — the hand-in program (Node 22, standard
// library only). It copies this repository's game/ and screenshots/ into the
// output directory and writes /output/dossier.json with buildDossier from
// the kit's vendored library, vendor/makefun-game.ts (unchanged).
//
// Run it locally as:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output. Two runs
// must write byte-identical output: the program clears the output
// directory's entries first so no stale file from an earlier run can
// survive into the next one. The output directory itself is never removed:
// in the grader it is a mount point that cannot be deleted, renamed or
// chmod'ed.

import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// A clean output tree every run: stale files would break byte-identical
// repeat runs. Only the entries inside `out` are removed, one by one —
// `out` itself is the grader's mount point and must stay exactly as it is.
if (existsSync(out)) {
  for (const entry of readdirSync(out)) {
    rmSync(join(out, entry), { recursive: true, force: true });
  }
}
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The source tree is a read-only copy, so cpSync carries its 0444/0555
// modes over. The grader requires every output file to be 0644 and every
// output directory 0755 so anyone can read them. `out` itself is the mount
// point and is never chmod'ed — only what is inside it.
function fixModes(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      chmodSync(p, 0o755);
      fixModes(p);
    } else if (e.isFile()) {
      chmodSync(p, 0o644);
    }
  }
}
fixModes(out);

// The scorer's own caps: text capped at 160 KiB, at most 4 screenshots of at
// most 256 KiB each, game/ at most 993 entries and 48 MiB in all.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  chmodSync(join(out, 'dossier.json'), 0o644);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(checkEntry(out));
  process.exitCode = 1;
}

// A short pre-flight report of the entry's shape, printed only when
// buildDossier refuses, so the builder can see every problem at once
// instead of fixing them one run at a time.
function checkEntry(dir) {
  const lines = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir)) return '  game/ is missing';
  let entries = 0, bytes = 0;
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      entries++;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) bytes += statSync(p).size;
      else lines.push(`  game/${p.slice(gameDir.length + 1)} is not a plain file`);
    }
  };
  walk(gameDir);
  if (entries > 993) lines.push(`  game/ has ${entries} entries (max 993)`);
  if (bytes > 50331648) lines.push(`  game/ is ${bytes} bytes (max 48 MiB)`);
  const index = join(gameDir, 'index.html');
  if (!existsSync(index)) lines.push('  game/index.html is missing');
  else if (statSync(index).size > 1048576) lines.push('  game/index.html is over 1 MiB');
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    lines.push('  screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length < 3 || shots.length > 4) lines.push(`  screenshots/ has ${shots.length} images (need 3 or 4)`);
    for (const name of shots) {
      const p = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) lines.push(`  screenshots/${name}: bad name`);
      if (statSync(p).size > 262144) lines.push(`  screenshots/${name} is over 256 KiB`);
      const head = readFileSync(p).subarray(0, 3);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e;
      if (!isJpeg && !isPng) lines.push(`  screenshots/${name} is neither PNG nor JPEG`);
    }
  }
  return lines.length > 0 ? lines.join('\n') : '  (no further problems found by the pre-flight check)';
}
