// Strażnik CZYSTEGO RDZENIA nowej gry (decyzja użytkownika 2026-12-13, `docs/PLAN-nowa-gra-3d.md` § 4; reguła `gra-3d`,
// „Granica rdzenia”): rdzeń symulacji okrętów (`src/okrety-szkielet/**` i cały graf jego importów — silnik belek, model
// lotu, tabele) bez three, DOM, okna, kanw i Core3D — da się go przenieść do kodu natywnego albo podmienić obraz bez
// pisania gry drugi raz. Strona i obraz rozmawiają z rdzeniem tylko rozkazami i migawką (lustrem): nie wołają metod
// liczących symulację na lustrze i nie piszą jego wejścia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';

const REPO = resolve(import.meta.dirname, '..');
const RDZEN = 'src/okrety-szkielet';
/** Czyste moduły strony nowej gry (bez three, DOM i okna — testowane w Node). */
const CZYSTE_STRONY = ['src/gra/uklad.js', 'src/gra/kamera.js', 'src/gra/akcje.js', 'src/gra/mapaUkladu.js', 'src/gra/hakiModulow.js',
  'src/gra/naped/akcje.js', 'src/gra/walka/akcje.js', 'src/gra/interfejs/akcje.js', 'src/gra/ai/akcje.js', 'src/gra/ai/stanAi.js'];
/**
 * Znane wyjątki w grafie rdzenia: plik → [słowo, DOKŁADNA liczba wystąpień w kodzie (bez komentarzy), powód]. Nowe
 * wystąpienie w tym pliku pada (liczba się nie zgadza); dopisanie wymaga powodu — lepiej usunąć odwołanie.
 */
const WYJATKI = {
  // wokselizacja z próbkowaniem tekstur — `typeof document === 'undefined'` i `document.createElement('canvas')` w jednej
  // gałęzi; rdzeń szkieletu jej nie woła (silnik belek gry)
  'src/game/voxelBody3D.js': ['document', 2, 'próbkowanie tekstur wokselizacji za typeof document — szkielet go nie woła']
};
const ZAKAZANE = ['window', 'document', 'Core3D', 'OffscreenCanvas', 'HTMLCanvasElement', 'requestAnimationFrame', 'localStorage', 'navigator'];

const rel = (p) => relative(REPO, p).replace(/\\/g, '/');
const bezKomentarzy = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
const plikiJs = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? plikiJs(p) : (p.endsWith('.js') ? [p] : []); });

/** Graf importów od plików `start` (względne ścieżki), z listą naruszeń. */
function przejdz(start) {
  const kolejka = start.map((p) => resolve(REPO, p)), znane = new Set(kolejka), bledy = [];
  while (kolejka.length) {
    const f = kolejka.pop();
    if (!existsSync(f)) { bledy.push(`${rel(f)}: brak pliku`); continue; }
    const kod = bezKomentarzy(readFileSync(f, 'utf8'));
    // każda forma ładowania kodu: import / export … from, import 'x' (bez from), import(…) — także z wyrażeniem,
    // importScripts(…), new URL(…) (workery); dynamiczny import / importScripts bez dosłownego napisu = naruszenie
    if (/\bimportScripts\s*\(/.test(kod)) bledy.push(`${rel(f)}: importScripts (worker klasyczny — rdzeń tylko moduły ES)`);
    for (const m of kod.matchAll(/\bimport\s*\(\s*(?!['"`])/g)) bledy.push(`${rel(f)}: ${m[0].trim()}… bez dosłownej ścieżki`);
    for (const m of kod.matchAll(/(?:import|export)\s[^'"`;]*?from\s*['"`]([^'"`]+)['"`]|\bimport\s*['"`]([^'"`]+)['"`]|\bimport\s*\(\s*['"`]([^'"`]+)['"`]\s*\)|\bimportScripts\s*\(\s*['"`]([^'"`]+)['"`]|new\s+URL\(\s*['"`]([^'"`]+)['"`]/g)) {
      const s = m[1] || m[2] || m[3] || m[4] || m[5];
      if (!s.startsWith('.')) { bledy.push(`${rel(f)}: import „${s}” (rdzeń bez bibliotek, w tym three)`); continue; }
      const p = resolve(dirname(f), s);
      if (/[\\/](3d|vfx|render|ui|dema)[\\/]/.test(rel(p)) || rel(p).startsWith('dema/')) bledy.push(`${rel(f)}: import obrazu / dema ${rel(p)}`);
      if (!znane.has(p)) { znane.add(p); kolejka.push(p); }
    }
    const w = WYJATKI[rel(f)];
    for (const slowo of ZAKAZANE) {
      const ile = (kod.match(new RegExp(`\\b${slowo}\\b`, 'g')) || []).length;
      if (!ile) continue;
      if (w && w[0] === slowo && ile === w[1]) continue;
      bledy.push(`${rel(f)}: „${slowo}” × ${ile}${w && w[0] === slowo ? ` (wyjątek dopuszcza ${w[1]})` : ''}`);
    }
  }
  return { pliki: [...znane].map(rel), bledy };
}

test('rdzeń okrętów (src/okrety-szkielet i cały jego graf) bez three, DOM, okna, kanw i Core3D', () => {
  const { pliki, bledy } = przejdz(plikiJs(join(REPO, RDZEN)).map(rel));
  assert.ok(pliki.some((p) => p === 'src/game/destructorBeams3D.js'), 'graf obejmuje silnik belek');
  assert.deepEqual(bledy, []);
  // wyjątki muszą być aktualne (plik w grafie i słowo wciąż w nim jest)
  for (const [plik] of Object.entries(WYJATKI)) assert.ok(pliki.includes(plik), `wyjątek ${plik} poza grafem rdzenia — usuń go`);
});

test('wzorzec importów strażnika łapie każdą formę ładowania kodu', () => {
  const kody = {
    a: `import * as T from 'three/webgpu';`, b: `import 'three';`, c: `const m = await import('three/tsl');`,
    d: `importScripts('x.js');`, e: `export { x } from "three";`, f: `const p = import(nazwa);`, g: `new URL('../3d/core3d.js', import.meta.url);`
  };
  const re = /(?:import|export)\s[^'"`;]*?from\s*['"`]([^'"`]+)['"`]|\bimport\s*['"`]([^'"`]+)['"`]|\bimport\s*\(\s*['"`]([^'"`]+)['"`]\s*\)|\bimportScripts\s*\(\s*['"`]([^'"`]+)['"`]|new\s+URL\(\s*['"`]([^'"`]+)['"`]/g;
  const zlap = (k) => [...k.matchAll(re)].map((m) => m[1] || m[2] || m[3] || m[4] || m[5]);
  assert.deepEqual(zlap(kody.a), ['three/webgpu']); assert.deepEqual(zlap(kody.b), ['three']); assert.deepEqual(zlap(kody.c), ['three/tsl']);
  assert.deepEqual(zlap(kody.d), ['x.js']); assert.deepEqual(zlap(kody.e), ['three']); assert.deepEqual(zlap(kody.g), ['../3d/core3d.js']);
  assert.ok(/\bimport\s*\(\s*(?!['"`])/.test(kody.f), 'import(wyrażenie) wykryty');
});

test('czyste moduły strony nowej gry (układ, kamera, akcje, mapa) bez three, DOM i okna we własnym kodzie', () => {
  // tylko własne pliki: ciągną moduły wspólne (rig kamery, mapa układu, stałe), które nie są rdzeniem symulacji
  const zle = [];
  for (const p of CZYSTE_STRONY) {
    const kod = bezKomentarzy(readFileSync(join(REPO, p), 'utf8'));
    if (/from\s*['"]three/.test(kod)) zle.push(`${p}: three`);
    for (const slowo of ZAKAZANE) if (new RegExp(`\\b${slowo}\\b`).test(kod)) zle.push(`${p}: „${slowo}”`);
  }
  assert.deepEqual(zle, []);
});

test('strona i obraz nie liczą symulacji na lustrze i nie piszą jego wejścia (tylko rozkazy kanału)', () => {
  const pliki = [...plikiJs(join(REPO, 'src/gra')), ...plikiJs(join(REPO, 'src/3d/okretySzkielet'))];
  const zle = [];
  for (const f of pliki) {
    const kod = bezKomentarzy(readFileSync(f, 'utf8'));
    for (const m of kod.matchAll(/\bfiz\.(krok|taranuj|strzelSwiat|strzelM|ustawKukly|ustawZgniot|wejscie)\b/g)) zle.push(`${rel(f)}: fiz.${m[1]}`);
    for (const m of kod.matchAll(/\bfiz\.(trybTaranu|trybStabilizatorow|masy)\s*=/g)) zle.push(`${rel(f)}: fiz.${m[1]} =`);
  }
  assert.deepEqual(zle, []);
});
