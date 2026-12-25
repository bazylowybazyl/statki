#!/usr/bin/env node
// MIARA KADRU W RINGU: jaki jest kadr w locie po ringu Terra Novy, bez karty i bez Chrome (umowa: docs/nowa-gra/KONTRAKT-rezyser-kadru-ringu.md).
//   node scripts/ring-kadr-miara.mjs                                   wszystkie sceny, dzisiejsza kamera
//   node scripts/ring-kadr-miara.mjs --wariant wylaczony,filmowy       porównanie: ten sam lot, dwa warianty reżysera
//   node scripts/ring-kadr-miara.mjs --sceny centralny,palma           tylko te sceny (--sceny lista: spis)
//   --planeta 21          ring nad Planetą 21 zamiast Ziemi        --okno 3440x1440    rozmiar okna
//   --miejsca wlasne      krótka lista miejsc przyrządu zamiast listy gry ()
//   --katalog <ścieżka>   wynik (domyślnie .tmp/rezyser/miara)     --bezRysunkow 1     same liczby
//   --scisle 1            kod wyjścia 1, gdy scena przekracza próg (`scripts/ring-kadr/progi.mjs`)
//
// Każda scena to tor lotu z granicami prawdziwego okrętu, przepuszczony przez `krokKamery` w krokach 1/60 i 1/240 s. Wynik: tabela, <scena>.json i <scena>.png
// (z góry, z boku, sześć kadrów, przebiegi w czasie; rysuje `scripts/ring-kadr/rysunek.py`, potrzebny Python z Pillow).
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ringMiary } from './ring-kadr/ring.mjs';
import { utworzMury } from './ring-kadr/mury.mjs';
import { SCENY } from './ring-kadr/sceny.mjs';
import { miejscaZGry, wlasneMiejsca } from './ring-kadr/miejsca.mjs';
import { WARIANTY, przeswitZGry, sterownikWariantu } from './ring-kadr/warianty.mjs';
import { podsumuj, przebieg } from './ring-kadr/miara.mjs';
import { daneSceny, tabela, uwagi } from './ring-kadr/opis.mjs';

const TU = dirname(fileURLToPath(import.meta.url)), arg = {}; for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) { const n = process.argv[i].slice(2), v = process.argv[i + 1]; arg[n] = v === undefined || v.startsWith('--') ? '1' : (i++, v); }
if (arg.sceny === 'lista') { for (const [n, s] of Object.entries(SCENY)) console.log(n.padEnd(15), s.opis); process.exit(0); }
const lista = (v, d) => (v ? v.split(',').filter(Boolean) : d), sceny = lista(arg.sceny, Object.keys(SCENY)), warianty = lista(arg.wariant ?? arg.warianty, ['wylaczony']), [W, H] = (arg.okno ?? '1920x1080').split('x').map(Number), OUT = resolve(TU, '..', arg.katalog ?? '.tmp/rezyser/miara');
for (const s of sceny) if (!SCENY[s]) { console.error(`Nie ma sceny „${s}”. Spis: --sceny lista`); process.exit(2); }
for (const w of warianty) if (!WARIANTY.includes(w)) { console.error(`Nie ma wariantu „${w}”. Są: ${WARIANTY.join(', ')}`); process.exit(2); }

const R = ringMiary(arg.planeta === '21' ? '21' : 'ziemia'), mury = utworzMury(R), przeswitGry = await przeswitZGry(R), zGry = arg.miejsca === 'wlasne' ? null : await miejscaZGry(R), miejsca = zGry ?? wlasneMiejsca(R);
const sterowniki = {}; for (const w of new Set(['wylaczony', ...warianty])) sterowniki[w] = await sterownikWariantu(R, w);
console.log(`Ring: ${R.planeta === '21' ? 'Planeta 21' : 'Ziemia'}, okno ${W} × ${H}. Miejsca: ${zGry ? `lista gry (${zGry.length})` : `własna lista z planu (${miejsca.length})`}. Prześwit: własny przekrój${przeswitGry ? ' i dla porównania `przeswitOka` z gry' : ''}.`);
for (const w of warianty) if (!sterowniki[w].jest) console.log(`UWAGA: reżysera kadru nie ma jeszcze w kodzie, więc wariant „${w}” liczy się jak „wyłączony”.`);
mkdirSync(OUT, { recursive: true });

const wiersze = [], pliki = [];
for (const id of sceny) {
  const biegi = [], baza = przebieg(R, id, { W, H, mury, miejsca, przeswitGry, sterownik: sterowniki.wylaczony });
  for (const wariant of warianty) {
    const sterownik = sterowniki[wariant], B = wariant === 'wylaczony' ? baza : przebieg(R, id, { W, H, mury, miejsca, przeswitGry, sterownik, wariant }), B240 = przebieg(R, id, { W, H, mury, sterownik, wariant, fps: 240, lekko: true });
    const w = { scena: id, wariant, ...podsumuj(B, { B240, baza: wariant === 'wylaczony' ? null : baza }) }; wiersze.push(w); biegi.push({ wariant, B, W: w });
  }
  const plik = join(OUT, `${id}.json`); writeFileSync(plik, JSON.stringify(daneSceny(R, mury, id, biegi))); pliki.push(plik);
}
writeFileSync(join(OUT, 'tabela.json'), JSON.stringify({ planeta: R.planeta, okno: [W, H], warianty, wiersze }, null, 1));
console.log('\n' + tabela(wiersze) + '\n\nKolumny z ukośnikiem: połowa czasu / najmniej; zmiany kierunku obrotu: kamera / okręt. „ponad”: obrót szybszy niż skręt okrętu [°/s]. „oko”: najmniejszy odstęp oka i bliskiej płaszczyzny\nod ścian. „pokazane”: część czasu z ważnym miejscem obok, w której jest ono w kadrze; „do wzięcia”: sekundy, w których nie widać niczego, a wystarczyłby obrót do 25°.\n');
for (const w of wiersze) { const u = uwagi(w); if (u) console.log(`${w.scena} · ${w.wariant}${w.dodane ? ` · reżyser: do ${w.dodane.wychylenie}°, ${w.dodane.tempo}°/s, czynny ${w.dodane.czynny}% czasu` : ''}\n${u}`); }
if (!arg.bezRysunkow) {
  const r = spawnSync(process.env.PYTHON ?? 'python', [join(TU, 'ring-kadr', 'rysunek.py'), ...pliki], { stdio: 'inherit' });
  if (r.error || r.status) console.log('Rysunków nie ma: potrzebny jest Python z Pillow (`pip install pillow`). Liczby są w plikach JSON.');
}
console.log(`\nWynik: ${OUT}`);
if (arg.scisle && wiersze.some((w) => w.ocena.length)) process.exitCode = 1;
