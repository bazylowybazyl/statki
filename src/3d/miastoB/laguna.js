// PALMA NOVA: MORZE. Składa grunt z wodą (`grunt.js`, `morzeWoda.js`), drzewa gruntu (`drzewaMorza.js`) i spadającą wodę (`wodospady.js`) w jedną część miasta.
// Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Kształt modułu obrazu” i „Morze”. Dane: `wypiek.py` w `miasto-b/morze/`.
import { odczytajMorze, drzewoKafli, przytnijGrunt } from '../../game/miastoB/morzeDane.js';
import { mapyGruntu, wzoryMorza } from './morzeTekstury.js';
import { utworzOdbicia } from './morzeWoda.js';
import { utworzGrunt } from './grunt.js';
import { utworzWodospady } from './wodospady.js';
import { utworzDrzewaMorza, zajeteMiejsca } from './drzewaMorza.js';
import { utworzParasole } from './parasole.js';
import { zwolnijSiatke, zwolnijTeksture } from './zwolnijPamiec.js';

const adres = (n) => ({ 'morze.json': new URL('../../../assets/terra-nova/miasto-b/morze.json', import.meta.url), 'morze-mapy.bin': new URL('../../../assets/terra-nova/miasto-b/morze-mapy.bin', import.meta.url), 'morze-siatki.bin': new URL('../../../assets/terra-nova/miasto-b/morze-siatki.bin', import.meta.url) })[n];
async function bajty(n) {
  const r = await fetch(adres(n)); if (!r.ok) throw new Error(`morze: ${n} ${r.status}`); const b = new Uint8Array(await r.arrayBuffer());
  // serwer potrafi rozpakować gzip po drodze, więc poznajemy go po nagłówku
  return b[0] === 0x1f && b[1] === 0x8b ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b;
}
let wspolne = null;
/** Dane i wzory morza, wspólne dla laguny i podłóg świetlnych: pliki czyta ten, kto przyjdzie pierwszy. → { D, wzory } */
export function daneMorza() {
  wspolne ??= (async () => { const [o, m, s] = await Promise.all([fetch(adres('morze.json')).then((r) => { if (!r.ok) throw new Error('morze: morze.json ' + r.status); return r.json(); }), bajty('morze-mapy.bin'), bajty('morze-siatki.bin')]); return { D: odczytajMorze(o, m, s), wzory: wzoryMorza() }; })();
  wspolne.catch(() => { wspolne = null; }); return wspolne;
}
/** Zapomina pobrane dane (testy i sprzątanie): następna strona czyta pliki od nowa. */
export function zwolnijDaneMorza() { wspolne = null; }
const oddech = () => new Promise((ok) => setTimeout(ok));

/** Bryły zestawu z części, którą klej wczytał wcześniej: { modele, egzemplarze, wierzcholki, indeksy } albo null. */
export function brylyZestawu(ctx) {
  const O = ctx?.miastoB?.czesci?.find((c) => c.id === 'zestaw')?.O, g = O?.siatki?.[0]?.geometry, v = g?.attributes.mbA?.data?.array; return v && g.index ? { modele: O.modele, egzemplarze: O.egzemplarze, wierzcholki: new Uint8Array(v.buffer, v.byteOffset, v.byteLength), indeksy: g.index.array } : null;
}

/** `zestaw`, `obrazki` — dla podglądu i testów: bryły miasta i obrazki drzew podane z zewnątrz. */
export async function wczytajLagune({ uklad, W, ctx = null, zestaw = brylyZestawu(ctx), obrazki = null }) {
  const { D, wzory } = await daneMorza(); await oddech();
  if (uklad.granica) przytnijGrunt(D.mapy, uklad.granica.odleglosc); await oddech();
  const poziomy = drzewoKafli(D.mapy); await oddech();
  const mapy = mapyGruntu(D.mapy, uklad.dane?.atole), T = { ...mapy, ...wzory }; await oddech();
  const grunt = utworzGrunt({ D, poziomy, uklad, W, T, O: utworzOdbicia(uklad) }), spad = utworzWodospady({ D, uklad, W, T }), parasole = utworzParasole({ D, uklad, W, T }), stan = { trojkaty: 0, rysunki: 0, instancje: 0, kafli: 0, drzewa: 0 };
  let drzewa = null; try { drzewa = await utworzDrzewaMorza({ D, uklad, W, T, zajete: await zajeteMiejsca(D, uklad, zestaw, oddech), obrazki }); } catch (e) { ctx?.zglos?.('Palma Nova, drzewa: ' + (e?.message ?? e)); }
  // warstwy rastra są już w teksturach; zostają te, które czyta procesor
  for (const n of ['piasek', 'plac', 'gory', 'zaslona']) delete D.mapy[n];
  return {
    // dalej niż 60 km też: dopiero za przęsłami ringu wraca dawna płyta tarasu
    siatki: [...grunt.siatki, ...parasole.siatki, ...drzewa?.siatki ?? [], ...spad.siatki], ekrany: [], kroki: [], stan, zasieg: Infinity,
    klatka(oko, czas, widok) {
      if (!widok.gotowe) { grunt.ukryj(); spad.ukryj(); parasole.ukryj(); drzewa?.ukryj(); stan.rysunki = 0; return; }
      grunt.klatka(oko, widok); spad.klatka(oko, widok); parasole.klatka(oko, widok); drzewa?.klatka(oko, widok); stan.drzewa = drzewa?.stan.trojkaty ?? 0;
      stan.trojkaty = grunt.stan.trojkaty + spad.stan.trojkaty + parasole.stan.trojkaty + stan.drzewa; stan.rysunki = grunt.stan.rysunki + spad.stan.rysunki + parasole.stan.rysunki + (drzewa?.stan.rysunki ?? 0); stan.instancje = grunt.stan.instancje; stan.kafli = grunt.stan.kafli;
    },
    /** Po rozgrzewce: mapy, wzory i siatki o stałym kształcie zostają tylko na karcie. Procesor czyta dalej samą odległość od brzegu. → bajty. */
    zwolnij(renderer) { let n = 0; for (const t of [...Object.values(mapy), ...Object.values(wzory), drzewa?.zajete]) n += zwolnijTeksture(renderer, t); for (const m of [...grunt.stale, ...spad.siatki]) n += zwolnijSiatke(renderer, m); if (n) { n += D.mapy.grunt?.byteLength ?? 0; delete D.mapy.grunt; } return n; },
    dispose() { grunt.dispose(); spad.dispose(); parasole.dispose(); drzewa?.dispose(); for (const t of Object.values(mapy)) t.dispose(); }
  };
}
