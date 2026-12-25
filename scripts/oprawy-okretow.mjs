// Miejsca lamp na okrętach nowej gry (`src/data/oprawyOkretow.js`): para reflektorów na dziobie, reflektor za myszą, lampy nawigacyjne
// i podświetlenie kadłuba. Liczy je z prawdziwej siatki modelu, potem gra tylko czyta tabelę.
//
//   node scripts/oprawy-okretow.mjs [--modele a,b]            — policz i wypisz
//   node scripts/oprawy-okretow.mjs --zapisz [--modele a,b]   — i zapisz do tabeli (modele spoza listy zostają)
//   … --grupy nawigacyjne[,szukacz,…]                         — policz tylko te lampy, reszta zostaje z tabeli
//
// Po nowym eksporcie okrętu z Blendera trzeba je policzyć od nowa: `tests/swiatlaOprawy.test.mjs` porównuje podpis modelu.
// POPRAWKA RĘCZNA: w tabeli wpisz modelowi `reczna: ['reflektory']` (grupy: reflektory, szukacz, nawigacyjne, podswietlenie),
// a narzędzie zostawi te lampy w spokoju. Tak samo wskazuje się oprawę wymodelowaną w Blenderze.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

globalThis.window = globalThis.window || {};
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
process.chdir(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const { MODELE_SZKIELETU, plikiModelu } = await import('../src/okrety-szkielet/modele.js');
const { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js');
const { daneModelu } = await import('../src/okrety-szkielet/scena.js');
const { podpisModelu } = await import('../src/3d/okretySzkielet/lod.js');
const { dlugoscModelu, policzOprawy, zapisOpraw } = await import('../src/3d/swiatlaOkretow/oprawyModelu.js');
const { lampyWlasneModelu } = await import('../src/3d/swiatlaOkretow/lampyWlasne.js');

const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1] ?? ''; };
const PLIK = 'src/data/oprawyOkretow.js', zapisz = process.argv.includes('--zapisz');
const GRUPY = ['reflektory', 'szukacz', 'nawigacyjne', 'podswietlenie'], grupy = arg('--grupy')?.split(',') || GRUPY;
if (grupy.some((g) => !GRUPY.includes(g))) throw new Error(`--grupy: ${GRUPY.join(', ')}`);
const klucze = arg('--modele')?.split(',') || Object.keys(MODELE_SZKIELETU).filter((k) => !MODELE_SZKIELETU[k].probny);
const stara = existsSync(PLIK) ? (await import(`../${PLIK}`)).OPRAWY_OKRETOW : {}, tabela = { ...stara };

for (const k of klucze) {
  const p = plikiModelu(k), json = (u) => JSON.parse(readFileSync(`.${u}`, 'utf8')), b = readFileSync(`.${p.glb}`), t0 = performance.now();
  const d = daneModelu(json(p.szkielet), json(p.plyty), parsujGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa });
  const O = policzOprawy(d, lampyWlasneModelu(d), { grupy }), podpis = podpisModelu(d), W = zapisOpraw(O, podpis), reczna = stara[k]?.reczna;
  if (grupy.length < GRUPY.length) {
    if (stara[k]?.podpis !== podpis) throw new Error(`${k}: model się zmienił, policz wszystkie lampy (bez --grupy)`);
    for (const g of GRUPY) if (!grupy.includes(g)) W[g] = stara[k][g];
  }
  if (reczna) { for (const g of reczna) W[g] = stara[k][g]; W.reczna = reczna; }
  tabela[k] = W;
  const nazwa = (o) => d.M.nazwa[o], kl = {};
  for (const l of O.podswietlenie) kl[l.klasa] = (kl[l.klasa] || 0) + 1;
  console.log(`${k.padEnd(18)} ${dlugoscModelu(d).toFixed(0).padStart(5)} j.  reflektory ${O.reflektory.map((l) => `(${l.x.toFixed(0)}, ${l.y.toFixed(0)}, ${l.z.toFixed(0)}) ${nazwa(l.obj)}`).join(' ') || 'BRAK'}  za myszą ${O.szukacz ? `(${O.szukacz.x.toFixed(0)}, ${O.szukacz.y.toFixed(0)}, ${O.szukacz.z.toFixed(0)}) dół ${O.szukacz.dol.join(' ')}` : 'BRAK'}  nawigacyjne ${O.nawigacyjne.length} (z modelu ${O.nawigacyjne.filter((l) => l.wlasna).length})  podświetlenie ${O.podswietlenie.length} ${JSON.stringify(kl)}${reczna ? `  ręczne: ${reczna}` : ''}  ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}

if (zapisz) {
  const wiersze = (L) => (L.length ? `[\n${L.map((w) => `      ${JSON.stringify(w)}`).join(',\n')}\n    ]` : '[]');
  const wpis = (k) => { const t = tabela[k]; return `  ${/^\w+$/.test(k) ? k : `'${k}'`}: {\n    podpis: ${t.podpis},${t.reczna ? ` reczna: ${JSON.stringify(t.reczna)},` : ''}\n    reflektory: ${JSON.stringify(t.reflektory)},\n    szukacz: ${JSON.stringify(t.szukacz)},\n    nawigacyjne: ${wiersze(t.nawigacyjne)},\n    podswietlenie: ${wiersze(t.podswietlenie)}\n  }`; };
  writeFileSync(PLIK, `// MIEJSCA LAMP NA OKRĘTACH NOWEJ GRY. Plik z narzędzia: node scripts/oprawy-okretow.mjs --zapisz (nagłówek tam mówi, jak poprawić lampę
// ręcznie). Rama P0 (dziób +X, lewa burta +Y, góra +Z), jeden wiersz na lampę; znaczenie liczb: \`zapisOpraw\` w
// src/3d/swiatlaOkretow/oprawyModelu.js. \`podpis\` wiąże wpis z modelem: po nowym eksporcie okrętu miejsca trzeba policzyć od nowa.
export const OPRAWY_OKRETOW = Object.freeze({\n${Object.keys(tabela).map(wpis).join(',\n')}\n});\n`, 'utf8');
  console.log(`zapisane: ${PLIK} (${Object.keys(tabela).length} modeli)`);
}
