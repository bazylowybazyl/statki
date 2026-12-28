// PALMA NOVA: MORZE. Składa grunt z wodą (`grunt.js`, `morzeWoda.js`), drzewa gruntu (`drzewaMorza.js`) i spadającą wodę (`wodospady.js`) w jedną część miasta.
// Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Kształt modułu obrazu” i „Morze”. Dane: `wypiek.py` w `miasto-b/morze/`.
import { czytajWarstwe, odczytajMorze, drzewoKafli, przytnijGrunt } from '../../game/miastoB/morzeDane.js';
import { malujPrzejscie, szerokoscSkarpy } from '../../game/miastoB/przejscie.js';
import { ludzieNaTarasach, spiszLudzi } from '../../game/miastoB/tlum.js';
import { maZrodloWelonu, welonBezMisy } from '../../game/miastoB/welon.js';
import { rozstawZycie } from '../../game/miastoB/zycie.js';
import { mapyGruntu, mipmapy, wzoryMorza } from './morzeTekstury.js';
import { renderGroup, uniform } from 'three/tsl';
import { utworzKolejke } from '../../game/miastoB/kolejka.js';
import { SREDNIE_PODLOG, mapaLuny, teksturyOdbic, utworzSwiatlaPowietrza } from './morzeOdbicia.js';
import { mapySylwet } from './morzeSylwety.js';
import { utworzGrunt } from './grunt.js';
import { utworzSlady } from './morzeSlady.js';
import { lampyDoMapy, punktyWzgorz, utworzSwiatlaWzgorz } from './morzeSwiatlaWzgorz.js';
import { utworzWodospady } from './wodospady.js';
import { utworzDrzewaMorza, zajeteMiejsca } from './drzewaMorza.js';
import { utworzParasole } from './parasole.js';
import { zwolnijSiatke, zwolnijTeksture } from './zwolnijPamiec.js';

const adres = (n) => ({ 'morze.json': new URL('../../../assets/terra-nova/miasto-b/morze.json', import.meta.url), 'morze-mapy.bin': new URL('../../../assets/terra-nova/miasto-b/morze-mapy.bin', import.meta.url), 'morze-siatki.bin': new URL('../../../assets/terra-nova/miasto-b/morze-siatki.bin', import.meta.url), 'kolejka.json': new URL('../../../assets/terra-nova/miasto-b/kolejka.json', import.meta.url), 'kolejka-tor.bin': new URL('../../../assets/terra-nova/miasto-b/kolejka-tor.bin', import.meta.url), 'ulice-granicy.json': new URL('../../../assets/terra-nova/miasto-b/ulice-granicy.json', import.meta.url), 'welon.json': new URL('../../../assets/terra-nova/miasto-b/welon.json', import.meta.url) })[n];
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
/**
 * Raster po przycięciu do granicy z dawnym miastem i z dzielnicą ogrodów przy niej (`przejscie.js`), raz na układ. Pyta o niego laguna i zestaw, bo
 * budynki tej dzielnicy to jego modele. → wynik `malujPrzejscie` albo null, gdy układ nie zna granicy.
 */
export async function przygotujGrunt(uklad) {
  if (!uklad.granica) return null; const w = await daneMorza(); if (w.uklad === uklad) return w.przejscie; w.uklad = uklad;
  return w.przejscie = (async () => {
    const r = await fetch(adres('ulice-granicy.json')).then((q) => (q.ok ? q.json() : {})).catch(() => ({})), ulice = Object.values(r).find((q) => Math.abs(q?.przesuniecie - uklad.przesuniecie) < 5)?.ulice ?? [];
    przytnijGrunt(w.D.mapy, uklad.granica.odleglosc, undefined, szerokoscSkarpy); await oddech(); return malujPrzejscie(w.D.mapy, uklad, ulice);
  })();
}
/** Zapomina pobrane dane (testy i sprzątanie): następna strona czyta pliki od nowa. */
export function zwolnijDaneMorza() { wspolne = null; }
const oddech = () => new Promise((ok) => { setTimeout(ok); });

/** Bryły zestawu z części, którą klej wczytał wcześniej: { modele, egzemplarze, wierzcholki, indeksy } albo null. */
export function brylyZestawu(ctx) {
  const O = ctx?.miastoB?.czesci?.find((c) => c.id === 'zestaw')?.O, g = O?.siatki?.[0]?.geometry, v = g?.attributes.mbA?.data?.array; return v?.length && g.index ? { modele: O.modele, egzemplarze: O.egzemplarze, ekrany: O.ekrany, wierzcholki: new Uint8Array(v.buffer, v.byteOffset, v.byteLength), indeksy: g.index.array } : null;
}

/** Trasa kolejki do odbicia belki w wodzie; bez plików kolejki woda odbija resztę miasta. */
async function trasaKolejki() { try { const [o, t] = await Promise.all([fetch(adres('kolejka.json')), fetch(adres('kolejka-tor.bin'))]); return o.ok && t.ok ? utworzKolejke(await o.json(), await t.arrayBuffer()) : null; } catch { return null; } }

/** Źródło Welonu nad dużą Ziemią (tory wody i warga misy) albo null: wtedy woda spada z dachu miasta jak w projekcie. */
async function zrodloWelonu(uklad) { if (!maZrodloWelonu(uklad.orbita)) return null; try { const r = await fetch(adres('welon.json')); return r.ok ? await r.json() : null; } catch { return null; } }

/** Promenady, meble, trasy (`zycie.js`) i spis ludzi (`tlum.js`) dla części „zieleń”; po drodze maluje w teksturze plaży miejsca bez parasoli i placyki, zanim pójdzie na kartę. */
async function rozstaw(wsp, uklad, zajete, zestaw) {
  const { D, T } = wsp, p = T.plaza, g = T.grunt.image.data, gory = new Uint8Array(zajete.length); for (let k = 0; k < gory.length; k++) gory[k] = g[k * 4 + 2];      // z kępami na atolach
  const mapy = { ...D.mapy, gory }, plaza = p.image.data; wsp.zycie = rozstawZycie({ W: mapy, plaza, zajete, S: D.opis.stale, marina: uklad.dane.marina?.x, przejscie: await wsp.przejscie, G: uklad.granica, podlogi: D.podlogi }); await oddech();
  p.mipmaps = mipmapy(plaza, D.mapy.nx, D.mapy.ny, 2, 7); p.needsUpdate = true; await oddech(); const tarasy = ludzieNaTarasach(zestaw, uklad); await oddech(); wsp.ludzie = spiszLudzi({ W: mapy, plaza, zajete, Z: wsp.zycie, podlogi: D.podlogi, tarasy, marina: uklad.dane.marina?.x, X0: uklad.X0 }); await oddech();
}

/** `zestaw`, `obrazki` — dla podglądu i testów: bryły miasta i obrazki drzew podane z zewnątrz. */
export async function wczytajLagune({ uklad, W, ctx = null, zestaw = brylyZestawu(ctx), obrazki = null }) {
  const wsp = await daneMorza(), { D, wzory } = wsp; await oddech(); await przygotujGrunt(uklad); await oddech();
  const poziomy = drzewoKafli(D.mapy); await oddech();
  const mapy = mapyGruntu(D.mapy, uklad.dane?.atole), T = wsp.T = { ...mapy, ...wzory }; await oddech();
  // ── Odbicia miasta w wodzie, łuna podłóg i światła wzgórz ──
  const kolejka = await trasaKolejki(), punkty = punktyWzgorz(D, uklad, czytajWarstwe), praca = mapySylwet({ zestaw, ekrany: zestaw?.ekrany ?? [], kolejka, morze: D.mapy, podlogi: D.podlogi.map((q) => ({ V: q.V, T: q.T, swiatlo: SREDNIE_PODLOG[q.obraz] })), lampy: lampyDoMapy(punkty), r: uklad.r, X0: uklad.X0 });
  let sylwety = praca.next(); while (!sylwety.done) { await oddech(); sylwety = praca.next(); }
  const welon = await zrodloWelonu(uklad), mapyO = teksturyOdbic(sylwety.value), luna = mapaLuny(), O = { T: mapyO, S: utworzSwiatlaPowietrza(uklad, welon), faza: uniform(0).setName('mbOdbicieFaza').setGroup(renderGroup) }, okresSkladow = kolejka ? kolejka.obieg / kolejka.skladow : 1; luna.wypelnij(sylwety.value.luna); await oddech();
  const wzgorza = utworzSwiatlaWzgorz({ P: punkty, uklad, W }), slady = utworzSlady({ zestaw, W, T });
  const grunt = utworzGrunt({ D, poziomy, uklad, W, T, O }), spad = utworzWodospady({ D, uklad, W, T, welon }), parasole = utworzParasole({ D, uklad, W, T }), stan = { trojkaty: 0, rysunki: 0, instancje: 0, kafli: 0, drzewa: 0 };
  let drzewa = null; try { const zajete = await zajeteMiejsca(D, uklad, zestaw, oddech); await rozstaw(wsp, uklad, zajete, zestaw); drzewa = await utworzDrzewaMorza({ D, uklad, W, T, zajete, obrazki }); } catch (e) { ctx?.zglos?.('Palma Nova, drzewa: ' + (e?.message ?? e)); }
  // część „hologramy” powstaje po morzu: jej świateł szukamy, dopóki się nie pojawi (umowa w grze, „Woda i światło”)
  let hologramy = null, klatek = 0; const toHologramy = (c) => c.id === 'hologramy', odbiciaHologramow = () => { const q = ctx?.miastoB?.czesci?.find?.(toHologramy); if (!q) return null; if (q.O.odbicia?.length) O.S.hologramy(q.O.odbicia); return q.O.odbicia ?? []; };
  // warstwy rastra są już w teksturach; zostają te, które czyta procesor
  for (const n of ['piasek', 'plac', 'gory', 'zaslona']) delete D.mapy[n];
  return {
    // dalej niż 60 km też: dopiero za przęsłami ringu wraca dawna płyta tarasu
    siatki: [...grunt.siatki, ...parasole.siatki, ...drzewa?.siatki ?? [], ...slady.siatki, ...spad.siatki, ...wzgorza.siatki], ekrany: [], kroki: [], stan, zasieg: Infinity,
    klatka(oko, czas, widok) {
      if (!widok.gotowe) { grunt.ukryj(); spad.ukryj(); parasole.ukryj(); drzewa?.ukryj(); slady.ukryj(); wzgorza.ukryj(); stan.rysunki = 0; return; }
      if (hologramy === null && ++klatek % 30 === 1) hologramy = odbiciaHologramow(); O.S.klatka(); O.faza.value = czas / okresSkladow % 1;
      grunt.klatka(oko, widok); if (welon && welonBezMisy(widok.odleglosc)) spad.ukryj(); else spad.klatka(oko, widok); slady.klatka(oko, czas, widok); wzgorza.klatka(oko, widok); parasole.klatka(oko, widok); drzewa?.klatka(oko, widok); stan.drzewa = drzewa?.stan.trojkaty ?? 0;
      stan.trojkaty = grunt.stan.trojkaty + spad.stan.trojkaty + parasole.stan.trojkaty + stan.drzewa + (slady.stan.rysunki ? slady.stan.trojkaty : 0) + (wzgorza.stan.rysunki ? wzgorza.stan.trojkaty : 0); stan.rysunki = grunt.stan.rysunki + spad.stan.rysunki + parasole.stan.rysunki + slady.stan.rysunki + wzgorza.stan.rysunki + (drzewa?.stan.rysunki ?? 0); stan.instancje = grunt.stan.instancje; stan.kafli = grunt.stan.kafli;
    },
    /** Po rozgrzewce: mapy, wzory i siatki o stałym kształcie zostają tylko na karcie. Procesor czyta dalej samą odległość od brzegu. → bajty. */
    zwolnij(renderer) { let n = 0; for (const t of [...Object.values(mapy), ...Object.values(wzory), ...Object.values(mapyO), luna.tekstura, drzewa?.zajete]) n += zwolnijTeksture(renderer, t); for (const m of [...grunt.stale, ...spad.siatki, ...slady.siatki, ...wzgorza.siatki]) n += zwolnijSiatke(renderer, m); if (n) { n += D.mapy.grunt?.byteLength ?? 0; delete D.mapy.grunt; } return n; },
    dispose() { grunt.dispose(); spad.dispose(); parasole.dispose(); drzewa?.dispose(); slady.dispose(); wzgorza.dispose(); luna.dispose(); for (const t of [...Object.values(mapy), ...Object.values(mapyO)]) t.dispose(); }
  };
}
