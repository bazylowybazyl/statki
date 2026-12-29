// WGSL kerneli silnika wiązanych wokseli (solver + obraz) w konfiguracjach gry i dem — zrzut i porównanie z innym stanem
// repozytorium (domyślnie HEAD). Zasada silnika (reguła `woksele-zawalen`): nowa flaga albo kernel zostawia WGSL gry i dem
// bit w bit, gdy flaga jest wyłączona. Bez GPU: NodeBuilder w Node (`renderer.backend.createNodeBuilder`).
//
//   node scripts/webgpu/woksele-wgsl.mjs                  — drzewo robocze wobec HEAD; różnica → lista kerneli, kod wyjścia 1
//   node scripts/webgpu/woksele-wgsl.mjs --ref <commit>   — wobec innego commita
//   node scripts/webgpu/woksele-wgsl.mjs --out <katalog>  — zrzuty i źródła commita (domyślnie .tmp/woksele-wgsl)
//
// Źródła commita: zamknięcie importów względnych od `solver.js`, `obraz.js` i `scenaBazy.js` przez `git cat-file` (bez
// checkoutu i bez dotykania indeksu), w <out>/src-<ref>/; `three` rozwiązuje się z node_modules repozytorium. Każde drzewo
// w OSOBNYM procesie: liczniki węzłów TSL są globalne, więc dwa zrzuty w jednym procesie różniłyby się nazwami zmiennych.
import '../../tests/helpers/bezKarty.mjs';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const arg = (nazwa, dom) => { const i = argv.indexOf(`--${nazwa}`); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : dom; };

/** Konfiguracje: gra (misja 1, jak `wGrze.js`) i dema (`dema/woksele-zawalenia/glowny.js`, lot Bellatorem). */
async function konfiguracje(imp) {
  const { PARAMETRY } = await imp('src/3d/woksele/budowa.js');
  const { POJEMNOSC_BAZY } = await imp('src/3d/woksele/scenaBazy.js');
  const poj = POJEMNOSC_BAZY[40];
  return {
    gra: { solver: { maxNodes: poj.maxWez, par: { ...PARAMETRY, nKom: poj.nKom }, liny: 512 }, obraz: { wGrze: true } },
    domyslny: { solver: {}, obraz: {} },
    statek: { solver: { statek: true } },
    ciagl: { solver: { ciagliwe: true, limityF0: true, liny: 512 } },
    falaPion: { solver: { falaPion: true } },
  };
}

async function zrzut(root, out) {
  os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
  fs.mkdirSync(out, { recursive: true });
  const imp = (p) => import(pathToFileURL(path.join(root, p)).href);
  const THREE = await import('three/webgpu');
  const { createWokseleSolver } = await imp('src/3d/woksele/solver.js');
  const { createWokseleObraz } = await imp('src/3d/woksele/obraz.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const wgsl = (k) => { const b = renderer.backend.createNodeBuilder(k, renderer); b.build(); return b.computeShader; };
  let ile = 0;
  for (const [nazwa, konf] of Object.entries(await konfiguracje(imp))) {
    const s = createWokseleSolver(konf.solver);
    for (const [k, kern] of Object.entries(s.kernele)) { fs.writeFileSync(path.join(out, `solver-${nazwa}-${k}.wgsl`), wgsl(kern)); ile++; }
    if (!konf.obraz) continue;
    const o = createWokseleObraz({ solver: s, camera: new THREE.PerspectiveCamera(40, 1, 1, 1e6), ...konf.obraz });
    for (const [k, kern] of Object.entries(o.kernele)) { fs.writeFileSync(path.join(out, `obraz-${nazwa}-${k}.wgsl`), wgsl(kern)); ile++; }
  }
  console.log(`${ile} kerneli → ${out}`);
}

/** Pliki commita `ref` potrzebne do zrzutu: zamknięcie importów względnych od plików startowych. */
function zrodlaCommita(ref, cel) {
  const git = (a, input) => {
    const r = spawnSync('git', a, { cwd: REPO, input, maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(`git ${a.join(' ')}: ${r.stderr}`);
    return r.stdout;
  };
  const start = ['src/3d/woksele/solver.js', 'src/3d/woksele/obraz.js', 'src/3d/woksele/scenaBazy.js', 'src/3d/woksele/budowa.js'];
  const wzorzec = /(?:import|export)\s[^'"`;]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\s*\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)|import\s*['"](\.{1,2}\/[^'"]+)['"]/g;
  const byly = new Set();
  const stos = [...start];
  fs.rmSync(cel, { recursive: true, force: true });
  while (stos.length) {
    const p = stos.pop();
    if (byly.has(p)) continue;
    byly.add(p);
    const kod = git(['show', `${ref}:${p}`]);
    fs.mkdirSync(path.join(cel, path.posix.dirname(p)), { recursive: true });
    fs.writeFileSync(path.join(cel, p), kod);
    for (const m of kod.toString('utf8').matchAll(wzorzec)) {
      const rel = m[1] || m[2] || m[3];
      stos.push(path.posix.normalize(path.posix.join(path.posix.dirname(p), rel)));
    }
  }
  return byly.size;
}

function porownaj(a, b) {
  const pliki = new Set([...fs.readdirSync(a), ...fs.readdirSync(b)]);
  const rozne = [];
  for (const f of [...pliki].sort()) {
    const pa = path.join(a, f), pb = path.join(b, f);
    if (!fs.existsSync(pa)) rozne.push(`- ${f} (tylko w commicie)`);
    else if (!fs.existsSync(pb)) rozne.push(`+ ${f} (tylko w drzewie)`);
    else if (!fs.readFileSync(pa).equals(fs.readFileSync(pb))) rozne.push(`≠ ${f}`);
  }
  return { n: pliki.size, rozne };
}

if (argv[0] === '--zrzut') {
  await zrzut(path.resolve(argv[1]), path.resolve(argv[2]));
} else {
  const ref = arg('ref', 'HEAD');
  const out = path.resolve(REPO, arg('out', '.tmp/woksele-wgsl'));
  const bezpieczny = ref.replace(/[^\w.-]+/g, '_');
  const zrodla = path.join(out, `src-${bezpieczny}`);
  const ileZrodel = zrodlaCommita(ref, zrodla);
  console.log(`${ref}: ${ileZrodel} plików źródeł → ${zrodla}`);
  const dzieci = [[REPO, path.join(out, 'drzewo')], [zrodla, path.join(out, `wgsl-${bezpieczny}`)]];
  for (const [root, cel] of dzieci) {
    fs.rmSync(cel, { recursive: true, force: true });
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--zrzut', root, cel], { cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
    if (r.status !== 0) { console.error(r.stderr); process.exit(2); }
    process.stdout.write(r.stdout);
  }
  const { n, rozne } = porownaj(dzieci[0][1], dzieci[1][1]);
  if (!rozne.length) { console.log(`WGSL bit w bit jak ${ref}: ${n} kerneli`); process.exit(0); }
  console.log(`WGSL różny od ${ref} (${rozne.length} z ${n}):\n  ${rozne.join('\n  ')}`);
  process.exit(1);
}
