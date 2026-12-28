// Pomiar objętości przed dołożeniem barbet. Identyfikatory podpierających
// blach wyznaczamy z geometrii aktualnego eksportu, bo zależą od podziału płyt.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { daneModelu, ScenaSzkieletu } from '../../../src/okrety-szkielet/scena.js';
import { parsujGlb } from '../../../src/okrety-szkielet/obraz/glb.js';
import { promienWObiekty } from '../../../src/okrety-szkielet/plyty/bron.js';

const [katalog, lista, klucz = 'supercapital-mars'] = process.argv.slice(2);
const czytaj = plik => readFileSync(join(katalog, plik));
const pj = JSON.parse(czytaj('plyty.json')), sj = JSON.parse(czytaj('szkielet-fizyka.json'));
if (pj.objetoscDoMasy) throw new Error('Potrzebny model przed dodaniem dolnych baterii');
const b = czytaj(pj.plik);
const d = daneModelu(sj, pj, parsujGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), { klucz });
const sc = new ScenaSzkieletu({ [klucz]: d }, { gracz: klucz, kukly: [] });
// Wieża bywa na szwie dwóch płyt i promień z osi przelatuje szparą aż do pokładu, dlatego kolejne próby idą tuż obok osi.
const OBOK = [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [0, 2], [0, -2]];
const podpory = JSON.parse(lista).map(([x, y, z]) => {
  const [a, b, c] = d.com;
  for (const [dx, dy] of OBOK) {
    const traf = promienWObiekty(sc.gracz.stan, d.glb.trafienia, x + dx - a, y + dy - b, z - c,
      0, 0, 1, i => pj.obiekty[i].typ !== 'plyta');
    if (traf && traf.z + c <= 0) return pj.obiekty[traf.o].nazwa;
  }
  throw new Error('Brak płyty pod barbetą ' + [x, y]);
});
process.stdout.write(JSON.stringify({ objetosc: d.objetoscBryly, podpory }));
