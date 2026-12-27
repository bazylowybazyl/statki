// NOWA GRA (krok 3) — GNIAZDA WIEŻ Z DANYCH SZKIELETU (moduł czysty: bez three, DOM i okna).
//
// Wieże stoją na OBIEKTACH płyt okrętu (`plyty.json` z Blendera; ta sama lista co `d.M`): wieża żyje, dopóki jej obiekt
// siedzi na kadłubie (stan 0) i jego węzły należą do ciała głównego — obiekt oderwany, rozbity albo na odciętej części
// (wrak) zabiera wieżę (przestaje strzelać, obraz leci z obiektem). Miejsce i rodzaj:
//  - `czesc__bron-<rodzaj>-NNN`: wieża JEST częścią modelu — czop w początku węzła GLB
//    (`transformacja.poczatek`), kurs spoczynkowy `transformacja.obrotZ`, rodzaj z nazwy (`RODZAJ_Z_NAZWY`). Skala modelu
//    jak w eksporcie (klasa wież z rejestru modelu). Obraz chowa trójkąty części (rysuje model wieży
//    z `weapons3D.js`, który się obraca). Iron Skull ma własne modele z tych samych części GLB.
//  - `czesc__gniazdo-NNN` (Atlas — w danych są same gniazda, bez rodzaju broni): rodzaj z rozmiaru pudła
//    (`ATLAS_GNIAZDA`, decyzja kroku 3 — do zmiany, gdy Blender dostanie rodzaje): duże 18 × 18 j. → Tempest Mk II albo
//    Yamato Capital (`YAMATO_ATLASA`), komory 34 × 14 j. → wyrzutnie rakiet (pionowe, bez modelu — rakieta wychodzi z komory),
//    pokrywy komór — bez broni. Spośród 76 małych gniazd tylko 19 ma `pd: true`, w tym sześć na dnie.
//    W eksporcie bez oznaczeń wybieramy po jednym z czwórki. Czop leży na zewnętrznej powierzchni gniazda.
//  - BRON_MODELU: broń dobrana do modelu okrętu, np. mniejsze emitery pancernika TN i CIWS Mk I Bellatora.
// GÓRA / DÓŁ: strona z eksportu płyt (gora = −1 obraca lokalne Y i Z). Bez oznaczenia
// rozstrzyga oś Z węzła, a w starszych eksportach bez macierzy — wysokość nad dnem.
import { bronOkretu, grupaBroni, skalaWiezy, RODZINY_WIEZ, GRUPY, WIENIEC_MARSA, WIENIEC_TN } from './bronie.js';
import { MODELE_SZKIELETU } from '../modele.js';

/** Podmiana broni z nazwy części dla modelu (klucz modelu → rodzaj z nazwy → broń). */
export const BRON_MODELU = Object.freeze({
  bellator: Object.freeze({ heliospd: 'ciws_mk1' }),
  'pancernik-tn': Object.freeze({ tnglowna: 'tn_orbis_l', tnvls: 'tn_fulmen_s' }),
  'niszczyciel-tn': Object.freeze({ tnvls: 'tn_fulmen_s' }),
  'fregata-tn': Object.freeze({ tnvls: 'tn_fulmen_s' })
});
/** Rodzaj z nazwy części `czesc__bron-<rodzaj>-NNN` → broń gry. */
export const RODZAJ_Z_NAZWY = Object.freeze({
  marsphobos: 'mars_phobos', marsvalkyrie: 'mars_valkyrie', marsvalkyrie4: 'mars_valkyrie4', marshydra: 'mars_hydra', marsflak: 'mars_flak', marspd: 'mars_pd',
  tempest2: 'railgun_mk2', tempest1: 'railgun_mk1', heliospd: 'laser_pd_mk1', cruise: 'missile_rack',
  wiezaciezka: 'pirate_ripper', wiezapiracka: 'pirate_fang',
  marsvls: 'mars_hydra', marstorpedy: 'torpedo_salvo', marstorpeda: 'mars_kerber',
  tnwielka: 'tn_orbis_g', tnglowna: 'tn_orbis', tnbateria: 'tn_orbis_m', tndzialko: 'ciws_mk1', tnvls: 'tn_fulmen', tntorpeda: 'tn_fulmen_t'
});
/**
 * Duże okręty Terra Novy strzelają bronią z listy wyżej, ale mają własne modele wież w jednostkach okrętu (kościany lakier,
 * kule laserowe zamiast wielkich wież). Eksport zostawia tylko podstawę wieży, mocowania na skosach są pochylone jak u Marsa.
 * Wielka kula superkapitału to model dużej w skali swojego wieńca.
 */
export const RODZINA_Z_NAZWY = Object.freeze({ tnwielka: 'tnGlowna', tnglowna: 'tnGlowna', tnbateria: 'tnBateria', tndzialko: 'tnDzialko' });

/**
 * Wyrzutnie bez wieży (rodzaj z nazwy części → kierunek wylotu). `pion` — wyrzutnia pionowa (Hydra z kaset M-07 i M-14,
 * porty wzdłuż osi przód, wylot w „górę” mocowania jak komory Atlasa), `przod` — wyloty torped M-14 w osi dziobu (`tuba`),
 * `rura` — to samo, ale w osi stanowiska: rury torped superkapitałów patrzą skosem (Terra Nova za burtę, Mars spod dziobu w dół).
 */
export const WYRZUTNIE_Z_NAZWY = Object.freeze({ marsvls: 'pion', marstorpedy: 'przod', marstorpeda: 'rura', tnvls: 'pion', tntorpeda: 'rura' });
/** Wieża Marsa na podstawie: wieniec = `WIENIEC_PODSTAWY` × promień podstawy (pół mniejszego boku pudła części). */
export const WIENIEC_PODSTAWY = 0.95;

/** Atlas: progi rozmiaru gniazd [j.] i bronie (decyzja kroku 3). */
export const ATLAS_GNIAZDA = Object.freeze({
  duze: Object.freeze({ min: 14, max: 22, minZ: 8, bron: 'railgun_mk2' }),
  komora: Object.freeze({ min: 30, bron: 'missile_rack' }),
  pd: Object.freeze({ max: 6, zestaw: 30, bron: 'ciws_mk1' }),
  // Skala pod pokład Atlasa. Środkowa lufa ma 58 j., najbliższy CIWS na dziobie jest 52,5 j. od osi wieży.
  bateria: Object.freeze({ bron: 'special_yamato_cannon', skala: 0.72 })
});
/** Gniazda Atlasa z baterią główną (Yamato Capital): dziób, śródokręcie i rufa. */
export const YAMATO_ATLASA = Object.freeze(['czesc__gniazdo-001', 'czesc__gniazdo-002', 'czesc__gniazdo-053', 'czesc__gniazdo-054',
  'czesc__gniazdo-087', 'czesc__gniazdo-088', 'czesc__gniazdo-113', 'czesc__gniazdo-114']);

/** Wieże okrętu z bronią, którą ma dziś: dok okrętu wymienia ją graczowi (`dok/uzbrojenie.js`), więc lista modelu nie wystarcza. Ta sama długość i kolejność. */
export const wiezeNaOkrecie = (ok) => ok.walka?.def ?? wiezeModelu(ok.d);

/**
 * Definicje wież modelu `d` (`daneModelu` / wariant — lista obiektów ta sama): tablica { o, nazwa, bron, grupa, rodzina
 * (geometria wylotu), rodzinaObrazu (model wieży w obrazie albo null),
 * skala, p: [x, y, z] (czop, rama P0 = model − com), gora (+1 / −1), osie (orientacja mocowania pochylonego albo null),
 * yaw0, wyrzutnia, tuba (wylot w osi przód), ukryjCzesc }. Liczone raz na
 * model (pamięć w `d._wieze`; warianty szkieletu dzielą listę obiektów i GLB).
 */
export function wiezeModelu(d) {
  if (d._wieze) return d._wieze;
  const pj = d.pj, ob = pj?.obiekty || [], us = d.uklad?.s || 1, ud = [d.uklad?.dx || 0, d.uklad?.dy || 0, 0], com = d.com;
  const rej = MODELE_SZKIELETU[d.klucz], klasaKadluba = rej?.klasaWiez || 'L';
  const out = [];
  const naP0 = (x, y, z) => [us * x + ud[0] - com[0], us * y + ud[1] - com[1], us * z - com[2]];
  const pdAtlasa = d.klucz === 'atlas' ? gniazdaPdAtlasa(ob) : null;
  for (let o = 0; o < ob.length; o++) {
    const e = ob[o], n = e.nazwa || '';
    let bron = null, p = null, yaw0 = 0, ukryj = false, skala = 0, wyrz = null, osie = null, wlasna = null;
    const mb = /^czesc__bron-([a-z0-9]+)-\d+/i.exec(n);
    if (mb) {
      const rn = mb[1].toLowerCase();
      bron = BRON_MODELU[d.klucz]?.[rn] || RODZAJ_Z_NAZWY[rn] || null;
      if (!bron) continue;
      const t = e.transformacja;
      p = t?.poczatek ? naP0(t.poczatek[0], t.poczatek[1], t.poczatek[2]) : naP0((e.pudlo.min[0] + e.pudlo.max[0]) / 2, (e.pudlo.min[1] + e.pudlo.max[1]) / 2, e.pudlo.min[2]);
      yaw0 = Number(e.kursSpoczynkowy ?? t?.obrotZ) || 0;
      wlasna = RODZINA_Z_NAZWY[rn] || null;
      osie = rej?.mars || wlasna ? osieMocowania(t?.macierz) : null;
      wyrz = WYRZUTNIE_Z_NAZWY[rn] || null;
      if (wyrz === 'rura') osie = osieMocowania(t?.macierz, true);
      if (osie) yaw0 = Number(e.kursSpoczynkowy) || 0;    // kurs spoczynkowy w płaszczyźnie mocowania
      const fam = bronOkretu(bron)?.rodzina;
      ukryj = !!fam && !rej?.mars && !wlasna && !wyrz; // Mars i supercapital TN eksportują samą podstawę pod wieżę.
      // Te wieże są w jednostkach kadłuba. Dotyczy też dwóch niższych barbet na burtach,
      // które mają lokalne +Z do góry mimo położenia pod środkiem obrysu.
      skala = d.klucz === 'iron-skull' ? us : skalaWiezy(bron, klasaKadluba) * us;
      if (wyrz || wlasna) skala = us * (wlasna && rej?.wiezeZPodstawy && e.wieniec > 0 ? e.wieniec / WIENIEC_TN[wlasna] : e.skala ?? 1);   // `skala` — rozstaw portów wyrzutni z eksportu
      else if (rej?.wiezeZPodstawy && WIENIEC_MARSA[fam]) {
        // `wieniec` z eksportu (promień obrotnicy, mocowania pochylone) albo z pudła podstawy
        const r = e.wieniec > 0 ? e.wieniec / WIENIEC_PODSTAWY : 0.5 * Math.min(e.pudlo.max[0] - e.pudlo.min[0], e.pudlo.max[1] - e.pudlo.min[1]);
        skala = WIENIEC_PODSTAWY * r * us / WIENIEC_MARSA[fam];
      }
    } else if (/^czesc__gniazdo-\d+/.test(n) && d.klucz === 'atlas') {
      const sx = e.pudlo.max[0] - e.pudlo.min[0], sz = e.pudlo.max[2] - e.pudlo.min[2];
      const A = ATLAS_GNIAZDA;
      if (pdAtlasa.has(o)) bron = A.pd.bron;
      else if (YAMATO_ATLASA.includes(n)) bron = A.bateria.bron;
      else if (sx >= A.komora.min) { bron = A.komora.bron; }
      else if (sx >= A.duze.min && sx <= A.duze.max && sz >= A.duze.minZ) bron = A.duze.bron;
      else continue;
      // komora: wylot nad pokrywą (osobny obiekt 3,6 j. nad komorą — rakieta nie startuje w niej)
      const z = e.gora === -1 ? e.pudlo.min[2] : e.pudlo.max[2];
      p = naP0((e.pudlo.min[0] + e.pudlo.max[0]) / 2, (e.pudlo.min[1] + e.pudlo.max[1]) / 2, z + (bron === A.komora.bron ? 4 : 0));
      skala = bron === A.bateria.bron ? A.bateria.skala : skalaWiezy(bron, klasaKadluba);
    } else continue;
    const B = bronOkretu(bron);
    if (!B) continue;
    const osZ = osie ? osie[8] : e.gora ?? e.transformacja?.macierz?.[2]?.[2];
    let gora = osZ < 0 ? -1 : 1;
    const m = d.mapa;
    if (m && osZ == null) {
      const ix = Math.round((p[0] - m.x0) / m.cell), iy = Math.round((p[1] - m.y0) / m.cell);
      if (ix >= 0 && iy >= 0 && ix < m.W && iy < m.H) { const c = iy * m.W + ix; if (Number.isFinite(m.top[c]) && p[2] < (m.top[c] + m.bot[c]) / 2) gora = -1; }
    }
    const rodzina = wlasna || B.rodzina, R = rodzina ? RODZINY_WIEZ[rodzina] : null;
    // komora pionowa Atlasa (gniazdo-komora) i wyrzutnie Marsa bez wieży — bez modelu; wyrzutnia z modelem (Bellator cruise)
    // — z rodziną
    const komora = (d.klucz === 'atlas' && B.rodzaj === 1) || !!wyrz;
    out.push(Object.freeze({
      o, nazwa: n, bron, grupa: grupaBroni(bron), rodzina: komora || !R ? null : rodzina,
      rodzinaObrazu: komora || !R ? null : rodzina,
      skala: skala || 1, p: Object.freeze(p), gora, osie, yaw0, wyrzutnia: !!(R?.wyrzutnia) || komora, tuba: wyrz === 'przod' || wyrz === 'rura', ukryjCzesc: ukryj,
      // Kaseta Veloksa ma dwie pary rur na z = −5,4 i 0,4 względem kadłuba (fg_kadlub.py, wyrzutnia).
      rozstawRzedow: d.klucz === 'fregata-tn' && wyrz === 'rura' ? 5.8 : 0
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
  // Po rozdzieleniu zestawów między pokłady nie da się już odtworzyć ich z sąsiedztwa XY.
  const czynne = new Set();
  for (let o = 0; o < ob.length; o++) if (ob[o].pd) czynne.add(o);
  if (czynne.size) return czynne;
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

/**
 * Orientacja POCHYLONEGO mocowania (wieże Marsa na skosach burt, oś obrotu prostopadła do płyty — decyzja użytkownika
 * 2026-12-20: „Pochyl jak w modelu”): obrót z macierzy węzła GLB (`transformacja.macierz`, układ modelu) jako 3×3 wierszami
 * (kolumny: przód, lewo, oś obrotu), ortonormalne. Eksport zaokrągla macierz do trzech miejsc, więc kolumny mocowania pochylonego
 * w dwóch kierunkach nie są prostopadłe: zostaje oś obrotu, przód prostuje się względem niej (inaczej kierunek lufy nie miał
 * długości 1). Mocowanie z osią w pionie (w górę albo w dół, |oś z| ≥ `PROG_PIONU`) zostaje na dawnej ścieżce znaku `gora`
 * (null) — wynik bit w bit jak przed pochylonymi mocowaniami. `zawsze` — także wtedy pełna orientacja (rura patrząca w bok).
 */
export const PROG_PIONU = 0.9995;
export function osieMocowania(m, zawsze = false) {
  if (!m) return null;
  const lz = Math.sqrt(m[0][2] * m[0][2] + m[1][2] * m[1][2] + m[2][2] * m[2][2]) || 1;
  const zx = m[0][2] / lz, zy = m[1][2] / lz, zz = m[2][2] / lz;
  if (!zawsze && Math.abs(zz) >= PROG_PIONU) return null;
  const s = m[0][0] * zx + m[1][0] * zy + m[2][0] * zz;
  let xx = m[0][0] - s * zx, xy = m[1][0] - s * zy, xz = m[2][0] - s * zz;
  const lx = Math.sqrt(xx * xx + xy * xy + xz * xz) || 1;
  xx /= lx; xy /= lx; xz /= lx;
  return Object.freeze([xx, zy * xz - zz * xy, zx, xy, zz * xx - zx * xz, zy, xz, zx * xy - zy * xx, zz]);
}

/** Liczba wież w grupach (opis, HUD). */
export function liczbyGrup(wieze) {
  const g = { [GRUPY.DZIALA]: 0, [GRUPY.BATERIA]: 0, [GRUPY.RAKIETY]: 0, [GRUPY.OBRONA]: 0 };
  for (const w of wieze) g[w.grupa] = (g[w.grupa] || 0) + 1;
  return g;
}
