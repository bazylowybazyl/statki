// NOWA GRA (krok 3) — GNIAZDA WIEŻ Z DANYCH SZKIELETU (moduł czysty: bez three, DOM i okna).
//
// Wieże stoją na OBIEKTACH płyt okrętu (`plyty.json` z Blendera; ta sama lista co `d.M`): wieża żyje, dopóki jej obiekt
// siedzi na kadłubie (stan 0) i jego węzły należą do ciała głównego — obiekt oderwany, rozbity albo na odciętej części
// (wrak) zabiera wieżę (przestaje strzelać, obraz leci z obiektem). Miejsce i rodzaj:
//  - `czesc__bron-<rodzaj>-NNN` (Bellator, frachtowiec, Iron Skull): wieża JEST częścią modelu — czop w początku węzła GLB
//    (`transformacja.poczatek`), kurs spoczynkowy `transformacja.obrotZ`, rodzaj z nazwy (`RODZAJ_Z_NAZWY`). Skala modelu
//    jak w eksporcie (klasa kadłuba 'L' — barbety Bellatora są pod nią). Obraz chowa trójkąty części (rysuje model wieży
//    z `weapons3D.js`, który się obraca); bez rodziny modelu (wieże pirackie Iron Skulla) część zostaje, wieża bez modelu.
//  - `czesc__gniazdo-NNN` (Atlas — w danych są same gniazda, bez rodzaju broni): rodzaj z rozmiaru pudła
//    (`ATLAS_GNIAZDA`, decyzja kroku 3 — do zmiany, gdy Blender dostanie rodzaje): duże 18 × 18 j. → Tempest Mk II albo
//    Yamato L (`YAMATO_ATLASA`), komory 34 × 14 j. → wyrzutnie rakiet (pionowe, bez modelu — rakieta wychodzi z komory),
//    pokrywy komór — bez broni. Małe gniazda 5,2 j. (obrona punktowa, 76 = 19 zestawów po 4 w kratce 25 j.): JEDNA lufa CIWS
//    na zestaw (`ATLAS_GNIAZDA.pd`) — gniazdo zestawu najdalej od osi okrętu (burta), przy równych — najdalej od środka
//    długości; 19 luf: 7 na lewej burcie, 7 na prawej, 5 na osi (dziób, śródokręcie, rufa) — obrona dookólna od dziobu po
//    rufę, a cztery lufy na zestaw byłyby ~76 wież w każdym kroku i ~4× więcej pocisków przy tym samym pokryciu kątów.
//    Czop na wierzchu gniazda.
//  - BRON_MODELU: rodzaj z nazwy części podmieniony dla modelu (Bellator — piracki: Helios PD → CIWS Mk I, jak dawne
//    wyposażenie pirackich okrętów gry 2D; frachtowiec TN zostaje z laserem Helios PD).
// GÓRA / DÓŁ: gniazdo poniżej środka wysokości kadłuba w swoim miejscu (mapa wysokości) → wieża do góry nogami (`gora`
// −1). Dane szkieletu (12-13) mają wszystkie wieże na pokładzie — także Tempest 07–10 i Helios 15–16 Bellatora, które
// decyzja użytkownika D3 (2026-12-06) przeniosła pod kadłub: poprawka w eksporcie z Blendera, nie tutaj.
import { bronOkretu, grupaBroni, skalaWiezy, RODZINY_WIEZ, GRUPY } from './bronie.js';

/** Rodzaj z nazwy części `czesc__bron-<rodzaj>-NNN` → broń gry. */
/** Podmiana broni z nazwy części dla modelu (klucz modelu → rodzaj z nazwy → broń). */
export const BRON_MODELU = Object.freeze({ bellator: Object.freeze({ heliospd: 'ciws_mk1' }) });
export const RODZAJ_Z_NAZWY = Object.freeze({
  tempest2: 'railgun_mk2', tempest1: 'railgun_mk1', heliospd: 'laser_pd_mk1', cruise: 'missile_rack',
  wiezaciezka: 'special_yamato_cannon', wiezapiracka: 'railgun_mk1'
});

/** Atlas: progi rozmiaru gniazd [j.] i bronie (decyzja kroku 3). */
export const ATLAS_GNIAZDA = Object.freeze({
  duze: Object.freeze({ min: 14, max: 22, minZ: 8, bron: 'railgun_mk2' }),
  komora: Object.freeze({ min: 30, bron: 'missile_rack' }),
  pd: Object.freeze({ max: 6, zestaw: 30, bron: 'ciws_mk1' }),
  skalaYamato: 0.62
});
/** Gniazda Atlasa z baterią główną (Yamato L): dziób, śródokręcie i rufa — po parze z obu burt. */
export const YAMATO_ATLASA = Object.freeze(['czesc__gniazdo-001', 'czesc__gniazdo-002', 'czesc__gniazdo-053', 'czesc__gniazdo-054',
  'czesc__gniazdo-087', 'czesc__gniazdo-088', 'czesc__gniazdo-113', 'czesc__gniazdo-114']);

/**
 * Definicje wież modelu `d` (`daneModelu` / wariant — lista obiektów ta sama): tablica { o, nazwa, bron, grupa, rodzina
 * (geometria wylotu), rodzinaObrazu (model wieży w obrazie albo null),
 * skala, p: [x, y, z] (czop, rama P0 = model − com), gora (+1 / −1), yaw0, wyrzutnia, ukryjCzesc }. Liczone raz na
 * model (pamięć w `d._wieze`; warianty szkieletu dzielą listę obiektów i GLB).
 */
export function wiezeModelu(d) {
  if (d._wieze) return d._wieze;
  const pj = d.pj, ob = pj?.obiekty || [], us = d.uklad?.s || 1, ud = [d.uklad?.dx || 0, d.uklad?.dy || 0, 0], com = d.com;
  const klasaKadluba = d.klucz === 'atlas' ? 'Capital' : 'L';
  const out = [];
  const naP0 = (x, y, z) => [us * x + ud[0] - com[0], us * y + ud[1] - com[1], us * z - com[2]];
  const pdAtlasa = d.klucz === 'atlas' ? gniazdaPdAtlasa(ob) : null;
  for (let o = 0; o < ob.length; o++) {
    const e = ob[o], n = e.nazwa || '';
    let bron = null, p = null, yaw0 = 0, ukryj = false, skala = 0;
    const mb = /^czesc__bron-([a-z0-9]+)-\d+/i.exec(n);
    if (mb) {
      const rn = mb[1].toLowerCase();
      bron = BRON_MODELU[d.klucz]?.[rn] || RODZAJ_Z_NAZWY[rn] || null;
      if (!bron) continue;
      const t = e.transformacja;
      p = t?.poczatek ? naP0(t.poczatek[0], t.poczatek[1], t.poczatek[2]) : naP0((e.pudlo.min[0] + e.pudlo.max[0]) / 2, (e.pudlo.min[1] + e.pudlo.max[1]) / 2, e.pudlo.min[2]);
      yaw0 = Number(t?.obrotZ) || 0;
      const fam = bronOkretu(bron)?.rodzina;
      ukryj = !!fam && d.klucz !== 'iron-skull';       // wieże pirackie Iron Skulla nie mają modelu 3D — zostaje część GLB
      skala = skalaWiezy(bron, klasaKadluba) * us;
    } else if (/^czesc__gniazdo-\d+/.test(n) && d.klucz === 'atlas') {
      const sx = e.pudlo.max[0] - e.pudlo.min[0], sz = e.pudlo.max[2] - e.pudlo.min[2];
      const A = ATLAS_GNIAZDA;
      if (sx >= A.komora.min) { bron = A.komora.bron; }
      else if (sx >= A.duze.min && sx <= A.duze.max && sz >= A.duze.minZ) bron = YAMATO_ATLASA.includes(n) ? 'special_yamato_l' : A.duze.bron;
      else if (pdAtlasa.has(o)) bron = A.pd.bron;
      else continue;
      // komora: wylot nad pokrywą (osobny obiekt 3,6 j. nad komorą — rakieta nie startuje w niej)
      p = naP0((e.pudlo.min[0] + e.pudlo.max[0]) / 2, (e.pudlo.min[1] + e.pudlo.max[1]) / 2, e.pudlo.max[2] + (bron === A.komora.bron ? 4 : 0));
      skala = bron === 'special_yamato_l' ? A.skalaYamato : skalaWiezy(bron, klasaKadluba);
    } else continue;
    const B = bronOkretu(bron);
    if (!B) continue;
    // góra / dół: czop poniżej połowy wysokości kadłuba w tym miejscu → wieża pod kadłubem
    let gora = 1;
    const m = d.mapa;
    if (m) {
      const ix = Math.round((p[0] - m.x0) / m.cell), iy = Math.round((p[1] - m.y0) / m.cell);
      if (ix >= 0 && iy >= 0 && ix < m.W && iy < m.H) { const c = iy * m.W + ix; if (Number.isFinite(m.top[c]) && p[2] < (m.top[c] + m.bot[c]) / 2) gora = -1; }
    }
    const R = B.rodzina ? RODZINY_WIEZ[B.rodzina] : null;
    // komora pionowa Atlasa (gniazdo-komora) — wyrzutnia bez modelu; wyrzutnia z modelem (Bellator cruise) — z rodziną
    const komora = d.klucz === 'atlas' && B.rodzaj === 1;
    out.push(Object.freeze({
      o, nazwa: n, bron, grupa: grupaBroni(bron), rodzina: komora ? null : (R ? B.rodzina : null),
      // model wieży w obrazie: tylko tam, gdzie część GLB znika (`ukryjCzesc`) albo jej nie ma (gniazdo Atlasa); wieże
      // pirackie Iron Skulla rysuje SAMO GLB (decyzja sesji prowadzącej 12-14 — bez zastępczego modelu, bez dwóch wież
      // w jednym miejscu); `rodzina` zostaje dla geometrii wylotu w rdzeniu
      rodzinaObrazu: komora || !R ? null : (mb && !ukryj ? null : B.rodzina),
      skala: skala || 1, p: Object.freeze(p), gora, yaw0, wyrzutnia: !!(R?.wyrzutnia) || komora, ukryjCzesc: ukryj
    }));
  }
  d._wieze = Object.freeze(out);
  return d._wieze;
}

/**
 * Małe gniazda Atlasa (obrona punktowa) z lufą: zestawy gniazd bliżej niż `pd.zestaw` j. w obu osiach (kratka 2 × 2 co 25 j.), w każdym jedno —
 * najdalej od osi okrętu (|y|), przy równych najdalej od środka długości (|x|). → Set indeksów obiektów.
 */
function gniazdaPdAtlasa(ob) {
  const A = ATLAS_GNIAZDA.pd, male = [];
  for (let o = 0; o < ob.length; o++) {
    const e = ob[o];
    if (!/^czesc__gniazdo-\d+/.test(e.nazwa || '')) continue;
    if (e.pudlo.max[0] - e.pudlo.min[0] > A.max) continue;
    male.push({ o, x: (e.pudlo.min[0] + e.pudlo.max[0]) / 2, y: (e.pudlo.min[1] + e.pudlo.max[1]) / 2 });
  }
  const zestaw = new Int32Array(male.length).fill(-1);
  let nz = 0;
  for (let i = 0; i < male.length; i++) {
    if (zestaw[i] >= 0) continue;
    zestaw[i] = nz;
    // rozrost zestawu (sąsiedzi sąsiadów — kratka 2 × 2)
    for (let zm = true; zm;) {
      zm = false;
      for (let j = 0; j < male.length; j++) {
        if (zestaw[j] >= 0) continue;
        for (let k = 0; k < male.length; k++) {
          if (zestaw[k] !== nz) continue;
          if (Math.abs(male[j].x - male[k].x) < A.zestaw && Math.abs(male[j].y - male[k].y) < A.zestaw) { zestaw[j] = nz; zm = true; break; }
        }
      }
    }
    nz++;
  }
  const wybrane = new Set();
  for (let z = 0; z < nz; z++) {
    let best = null;
    for (let i = 0; i < male.length; i++) {
      if (zestaw[i] !== z) continue;
      const g = male[i];
      if (!best || Math.abs(g.y) > Math.abs(best.y) + 1e-6 || (Math.abs(Math.abs(g.y) - Math.abs(best.y)) <= 1e-6 && Math.abs(g.x) > Math.abs(best.x))) best = g;
    }
    if (best) wybrane.add(best.o);
  }
  return wybrane;
}

/** Liczba wież w grupach (opis, HUD). */
export function liczbyGrup(wieze) {
  const g = { [GRUPY.DZIALA]: 0, [GRUPY.BATERIA]: 0, [GRUPY.RAKIETY]: 0, [GRUPY.OBRONA]: 0 };
  for (const w of wieze) g[w.grupa] = (g[w.grupa] || 0) + 1;
  return g;
}
