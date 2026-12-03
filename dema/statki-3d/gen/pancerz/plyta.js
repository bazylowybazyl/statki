// Generator statków 3D — pancerz: PŁYTA (czysty moduł: bez three, bez DOM, działa w Node).
//
// `zbudujPlyte(opis, spec)` robi z obrysu płyty GRUBĄ, warstwową płytę z prawdziwą rzeźbą (BRIEF § 9.2):
//
//   przekrój krawędzi ZEWNĘTRZNEJ (od góry):            warstwy w rzucie:
//     ┌───────────────╮ faza                              rama (pas przy krawędzi, szer. `rama`) ─ rowek obwódki ─
//     │ pola (warstwa) │ ← rowki i kieszenie               wnętrze: POLA rozdzielone rowkami (proste, Z, L ze skosem 45°)
//     │ korpus         │   mają dno na korpusie            na polach: POKRYWA i ŁATY drugiej warstwy (własna faza),
//     └──┬─────────────┘                                   KIESZENIE z osprzętem, klapy, bloki, listwa, wywietrznik,
//        │ podkładka (cofnięta: szczelina cienia)          uchwyty, zamki krawędzi, pary lampek na ścianie krawędzi
//      ┌─┴┐ listwa dolna
//
//  - Rowek jest GEOMETRIĄ: pola to osobne bryły odsunięte o pół rowka, z fazą; ściany rowka i dno są ciemne
//    (materiał `pancerzCiemny`), więc linia podziału czyta się z każdego kąta, a faza obok niej łapie światło.
//    Materiał nie rysuje na takiej płycie własnych linii (ziarno wzoru ≥ WZOR_BEZ_LINII — patrz obraz/materialy.js),
//    ale dalej zna jej oś i krawędź (dane2): brud brzegu, zacieki i odpryski jadą z płytą.
//  - Krawędź ma TYP: 'zewn' (okap, gruba faza, podkładka cofnięta, listwa), 'row' (prosta ściana, widać warstwy:
//    pola / cofnięty korpus / podkładka), 'styk' (połowa rowka styku z sąsiednią płytą).
//  - Główna krawędź zewnętrzna (bez połaci) ma ZĄB: wysunięty o 2,6 j. trapezowy odcinek grubej krawędzi ze szczelinami
//    (obrys płyty nie jest jedną prostą; `opis.uklad.zab = false` wyłącza). To jedyna rzecz poza obrysem z opisu.
//  - POŁAĆ: pas wzdłuż wybranej krawędzi opada pod kątem (ząb dziobu: 45°). Wszystko jest wytłaczane w pionie
//    z pochyłym wierzchem i spodem, więc podział rzutu, rowki i fazy działają na połaci tak samo jak na płaskim.
//  - Wynik jest deterministyczny (ten sam opis, spec i ziarno → te same bajty); płytę burty odbitej robi
//    `lustroPlyty` (geometria lustrzana, układ wzoru skopiowany — wzór lustrzany).
//
// Wymiary w j. dla L = 612 skalują się z spec.L; grubość, faza i okap idą wprost ze specyfikacji.

import { LICO, normalizujSpec } from '../kontrakt.js';
import { stworzLos, hashWielu } from '../geom/prng.js';
import { pole as pole2, srodek, czyWypukly, lustroY, przytnijPolplaszczyzna } from '../geom/wielokat.js';
import { pryzma, plaszczyznaSpadku, transformuj, podzielRame } from '../geom/bryla.js';
import { stworzPisarza, lustroYCzesci, liczTrojkaty, liczWierzcholki } from '../geom/siatka.js';
import { KR, kawalek, tnijProsta, ramaObrysu, odsunKawalek, odsunPole, paskiPola, brzegPola, pudloUV, poleKawalkow } from './pola.js';
import { stworzUV, ulozWnetrze } from './uklad.js';
import {
  bezSpodu, detalListwa, detalKlapa, detalBlok, detalWywietrznik, detalUchwyt, detalZamek, detalKieszeni, detalSruby, detalLampki, detalZabKrawedzi,
} from './detale.js';

/**
 * Ziarno wzoru (dane2.w) od tej liczby wzwyż znaczy „płyta z rowkami w geometrii”: materiał pancerza nie rysuje na
 * niej linii paneli, obwódki ani tonów pól (ta sama liczba w obraz/materialy.js — pilnuje test).
 */
export const WZOR_BEZ_LINII = 4096;

/**
 * Ton części w PASIE MALOWANYM. Umowa z materiałem pancerza (obraz/materialy.js): ton ≤ −0,95 na ciemnej barwie
 * płyty z rowkami w geometrii = farba pasa — materiał przeciera ją plamami do jasnej farby płyty.
 */
const TON_FARBY = -1;

const RAD = Math.PI / 180;
const TYPY = Object.freeze({ zewn: KR.ZEWN, row: KR.ROW, styk: KR.STYK });
const NAZWY_TYPOW = Object.freeze({ [KR.ZEWN]: 'zewn', [KR.ROW]: 'row', [KR.STYK]: 'styk' });

/**
 * Parametry płyty ze specyfikacji okrętu (j.). Ułamki L: wzor.md § 1.3, § 6, § 8.
 * @param {import('../kontrakt.js').Spec} spec
 * @param {object} [nadpisania]
 */
export function parametryPlyty(spec, nadpisania) {
  const s = spec.L / 612;
  const g = spec.gruboscPlyty;
  return {
    skala: s,
    grubosc: g,                       // widoczna krawędź płyty (0,015 L)
    faza: spec.faza,                  // faza krawędzi zewnętrznej
    okap: spec.okap,                  // o ile płyta wystaje poza podporę
    warstwa: Math.round(0.27 * g * 10) / 10,   // grubość warstwy pól = głębokość rowków i kieszeni (2,4 j.)
    rowek: 0.6 * s,                   // szerokość rowka linii podziału (0,001 L; na obrazach-wzorach linie mają 0,3–0,5 j. — szerszy rowek czyta się jak obrys z kreskówki)
    glebRowka: 0.7 * s,               // głębokość rowka (dno ciemne; płytkie — linia, nie szczelina)
    fazaPola: 0.2 * s,                // faza krawędzi pola przy rowku
    rama: 5.5 * s,                    // odległość rowka obwódki od krawędzi płyty (0,009 L)
    rowekStyku: 1.6 * s,              // rowek styku dwóch płyt (każda oddaje połowę)
    fazaRow: 0.6 * s,                 // faza krawędzi przy rowie i przy styku
    cofniecieRow: 0.75 * s,           // korpus cofnięty pod warstwą pól przy rowie (widać warstwy)
    grzbiet: 3.4 * s,                 // pas po obu stronach linii załamania połaci
    wysPokrywy: 3.6 * s,              // pokrywa: duża płyta drugiej warstwy
    wysFalcu: 1.0 * s,                // niski stopień (falc) wokół pokrywy…
    szerFalcu: 1.5 * s,               // …i jego szerokość
    fazaPokrywy: 1.0 * s,
    margPokrywy: 3.0 * s,             // odstęp pokrywy od rowka obwódki
    wysNakladki: 2.5 * s,             // łata drugiej warstwy (0,004 L)
    fazaNakladki: 0.7 * s,
    szczelina: 2.2 * s,               // wysokość podkładki pod płytą (szczelina cienia pod okapem)
    listwa: 2.2 * s,                  // listwa dolna pod krawędzią zewnętrzną: wysokość…
    szerListwy: 2.6 * s,              // …szerokość…
    cofListwy: 1.3 * s,               // …i cofnięcie względem krawędzi płyty
    tonLampek: -0.35,                 // lampki krawędzi przygaszone do ~65% mocy materiału: punkt z małą poświatą, nie plama
    ramaBrudu: 4.6 * s,               // pas przy krawędziach pola z dokładną odległością od krawędzi (brud brzegu w materiale gaśnie na 4,5 j.); 0 = bez
    podzial: 20,                      // oczko podziału siatkowego (punkty zaczepienia AO na dużych polach); 0 = bez
    ...(nadpisania || {}),
  };
}

/**
 * Buduje płytę pancerza.
 * @param {object} opis
 * @param {number} opis.id                 id płyty (liczba całkowita ≥ 1) — `dane.z` wierzchołków
 * @param {number[][]} opis.obrys          wielokąt WYPUKŁY XY płyty (obieg przeciwny do zegara), razem z okapem
 * @param {number} opis.zGora              z lica płyty (część płaska)
 * @param {('zewn' | 'row' | 'styk')[]} [opis.krawedzie]  typ każdej krawędzi obrysu (domyślnie 'zewn')
 * @param {number} [opis.krawedzGlowna]    indeks głównej krawędzi (domyślnie: krawędź połaci, potem najdłuższa zewnętrzna)
 * @param {number[]} [opis.os]             kierunek osi u układu płyty (domyślnie kierunek głównej krawędzi)
 * @param {{ krawedz: number, szer: number, kat?: number }} [opis.polac]  połać wzdłuż krawędzi: szerokość pasa w rzucie, kąt (45°)
 * @param {number | string} [opis.ziarno]  ziarno układu (domyślnie id)
 * @param {number} [opis.poziom]           poziom płyty do semantyki
 * @param {string} [opis.material]         materiał lica (domyślnie 'pancerz')
 * @param {object} [opis.uklad]            sterowanie kompozycją: { pokrywa?: boolean, napis?: boolean, godlo?: boolean,
 *                                         wieze?: number, gestosc?: number (1), laty?: number (dodatkowe), ciecZ?: number,
 *                                         naroznik?: boolean, zab?: boolean, lampki?: false | { wywietrznik?: string, naroze?: string },
 *                                         zamki?: number }
 * @param {{ nx: number, ny: number, d0: number, d1: number }[]} [opis.pasy]  pasy MALOWANE (układ okrętu: d0 ≤ n·p ≤ d1)
 *                                         — lico w barwie `opis.materialPasa` (domyślnie 'pancerzCiemny'); detale ich unikają
 * @param {object} [opis.parametry]        nadpisania `parametryPlyty`
 * @param {import('../kontrakt.js').Spec} [specWe]
 * @returns {{ czesci: object[], plyta: object, podpora: object, miary: object }}
 */
export function zbudujPlyte(opis, specWe) {
  const spec = specWe && Object.isFrozen(specWe) && Number.isFinite(specWe.zPoklad) ? specWe : normalizujSpec(specWe || {});
  const par = parametryPlyty(spec, opis.parametry);
  const s = par.skala;
  const id = opis.id;
  if (!(Number.isInteger(id) && id >= 1)) throw new Error(`zbudujPlyte: opis.id musi być liczbą całkowitą ≥ 1, jest ${id}`);
  const obrys = opis.obrys;
  if (!Array.isArray(obrys) || obrys.length < 3 || !czyWypukly(obrys)) throw new Error(`zbudujPlyte(${id}): obrys musi być wielokątem wypukłym w obiegu przeciwnym do zegara`);
  if (!Number.isFinite(opis.zGora)) throw new Error(`zbudujPlyte(${id}): brak opis.zGora`);
  const n = obrys.length;
  const zG = opis.zGora;
  const g = par.grubosc, tW = par.warstwa;
  const opcje = opis.uklad || {};
  const material = opis.material || 'pancerz';
  const flagi0 = obrys.map((_, i) => {
    const t = (opis.krawedzie && opis.krawedzie[i]) || 'zewn';
    if (TYPY[t] == null) throw new Error(`zbudujPlyte(${id}): nieznany typ krawędzi „${t}”`);
    return TYPY[t];
  });
  const los = stworzLos(hashWielu(spec.ziarno, 'plyta', opis.ziarno == null ? id : opis.ziarno));
  // pasy malowane: [{ nx, ny, d0, d1 }] w układzie okrętu (pas = d0 ≤ n·p ≤ d1)
  const pasy = (opis.pasy || []).map((q) => {
    const dl = Math.hypot(q.nx, q.ny);
    if (!(dl > 0) || !(q.d1 > q.d0)) throw new Error(`zbudujPlyte(${id}): zły pas malowany`);
    return { nx: q.nx / dl, ny: q.ny / dl, d0: q.d0 / dl, d1: q.d1 / dl };
  });
  const materialPasa = opis.materialPasa || 'pancerzCiemny';

  // ── obrys rzeczywisty (krawędź styku oddaje pół rowka) i główna krawędź ─────────────────────────────────────
  const baza = odsunKawalek(kawalek(obrys, flagi0), (f) => (f === KR.STYK ? par.rowekStyku / 2 : 0));
  if (!baza) throw new Error(`zbudujPlyte(${id}): obrys za mały`);
  const dlKr = (i) => Math.hypot(obrys[(i + 1) % n][0] - obrys[i][0], obrys[(i + 1) % n][1] - obrys[i][1]);
  let ig = opis.krawedzGlowna;
  if (ig == null && opis.polac) ig = opis.polac.krawedz;
  if (ig == null) {
    let naj = -1;
    for (let i = 0; i < n; i++) if (flagi0[i] === KR.ZEWN && (naj < 0 || dlKr(i) > dlKr(naj) * (1 + 1e-9))) naj = i;
    if (naj < 0) for (let i = 0; i < n; i++) if (naj < 0 || dlKr(i) > dlKr(naj) * (1 + 1e-9)) naj = i;
    ig = naj;
  }
  const gA = obrys[ig], gB = obrys[(ig + 1) % n];
  const kierG = [(gB[0] - gA[0]) / dlKr(ig), (gB[1] - gA[1]) / dlKr(ig)];
  const uv = stworzUV(opis.os || kierG);
  const [ox, oy] = uv.os;

  // ── połać ───────────────────────────────────────────────────────────────────────────────────────────────
  let fold = null;
  if (opis.polac) {
    const k = opis.polac.krawedz;
    const a = obrys[k], b = obrys[(k + 1) % n];
    const dl = dlKr(k);
    const nx = (b[1] - a[1]) / dl, ny = -(b[0] - a[0]) / dl;              // normalna krawędzi na zewnątrz
    const kat = opis.polac.kat == null ? 45 : opis.polac.kat;
    const szer = opis.polac.szer;
    if (!(szer > par.rama + 2 * par.grzbiet)) throw new Error(`zbudujPlyte(${id}): połać węższa niż rama i grzbiet`);
    fold = {
      krawedz: k, nx, ny, d: nx * a[0] + ny * a[1] - szer, kat, szer, cos: Math.cos(kat * RAD),
      pl: plaszczyznaSpadku(a[0] - nx * szer, a[1] - ny * szer, zG, nx, ny, kat),
    };
  }
  const rozdziel = (k) => {
    if (!fold) return [k];
    const [pl, po] = tnijProsta([k], fold.nx, fold.ny, fold.d, KR.SZEW);
    for (const q of po) q.strona = 1;
    return pl.concat(po);
  };
  const stronaPunktu = (x, y) => (fold && fold.nx * x + fold.ny * y > fold.d ? 1 : 0);
  /** z powierzchni płyty (lica bazowego) w punkcie. */
  const zPow = (x, y) => (stronaPunktu(x, y) ? (fold.pl[3] - fold.pl[0] * x - fold.pl[1] * y) / fold.pl[2] : zG);

  /** Bryła kawałka między powierzchnią + dz0 a powierzchnią + dz1 (na połaci wierzch i spód pochyłe). */
  function wytlocz(k, dz0, dz1, o) {
    if (!(fold && k.strona === 1)) return pryzma(k.w, zG + dz0, zG + dz1, o);
    const pl = fold.pl;
    let zmin = Infinity, zmax = -Infinity;
    for (const p of k.w) {
      const z = (pl[3] - pl[0] * p[0] - pl[1] * p[1]) / pl[2];
      if (z < zmin) zmin = z; if (z > zmax) zmax = z;
    }
    return pryzma(k.w, zmin + dz0 - 1, zmax + dz1 + 1, {
      ...o, gora: [pl[0], pl[1], pl[2], pl[3] + pl[2] * dz1], dol: [pl[0], pl[1], pl[2], pl[3] + pl[2] * dz0],
    });
  }

  // ── pisarz i opisy ściany ───────────────────────────────────────────────────────────────────────────────
  const pisarz = stworzPisarza({ podzial: 0 });
  const uklad = { os: uv.os, obrys: baza.w, rama: 0, wzor: WZOR_BEZ_LINII + id };
  const ukladBezBrzegu = { os: uv.os, wzor: WZOR_BEZ_LINII + id };          // kawałek w środku pola: daleko od każdej krawędzi
  const tonPlyty = los.zakres(-0.35, 0.35);
  const O = (warstwa, mat, ton, extra) => ({ warstwa, material: mat, ton: ton || 0, idPlyty: id, podzial: par.podzial, uklad, ...(extra || {}) });
  const oCiemny = O('pancerz', 'pancerzCiemny', -0.2);
  const oDno = O('pancerz', 'pancerzCiemny', -0.5, { lico: LICO.DNO });
  const naPlycie = { nosnik: 'pancerz' };                          // nakładki i detale jadą w rozbiorze z płytą
  const oCiemnyN = O('detal', 'pancerzCiemny', -0.2, naPlycie);
  const oDnoN = O('detal', 'pancerzCiemny', -0.5, { ...naPlycie, lico: LICO.DNO });
  const oDnoRowka = O('pancerz', 'pancerzCiemny', 0, { lico: LICO.DNO, podzial: 0 });
  const oDnoRowkaN = O('detal', 'pancerzCiemny', 0, { ...naPlycie, lico: LICO.DNO, podzial: 0 });

  /** Zapis bryły kawałka: wierzch i fazy — `st.gora`, ściany — `st.bok(rodzaj krawędzi)`, spód — `st.dol` (null = pomiń). */
  function pisz(b, flagi, st) {
    for (const sc of b.sciany) {
      let o = null;
      if (sc.rola === 'gora' || sc.rola === 'faza') o = st.gora;
      else if (sc.rola === 'bok') o = st.bok(flagi[sc.kr]);
      else o = st.dol || null;
      if (o) pisarz.dodajSciane(sc, o);
    }
  }
  const jestRowek = (f) => f === KR.ROWEK || f === KR.OBWODKA;
  /**
   * Pasy malowane: kawałki dzielone szwami na granicach pasa; część w pasie dostaje znacznik `malowany` (wierzch
   * i fazy w barwie pasa). Szew nie ma odsunięcia ani fazy, więc granica farby jest ostrą linią na gładkim licu.
   */
  function dzielPasami(kawalki) {
    let lista = kawalki;
    for (const q of pasy) {
      const nowa = [];
      for (const k of lista) {
        const [przed, reszta] = tnijProsta([k], q.nx, q.ny, q.d0, KR.SZEW);
        const [wPasie, za] = tnijProsta(reszta, q.nx, q.ny, q.d1, KR.SZEW);
        for (const c of przed) nowa.push(c === k ? k : { ...c, malowany: k.malowany });
        for (const c of wPasie) nowa.push({ ...c, malowany: true });
        for (const c of za) nowa.push(c === k ? k : { ...c, malowany: k.malowany });
      }
      lista = nowa;
    }
    return lista;
  }
  /**
   * Pole: każdy kawałek odsunięty i sfazowany według rodzaju krawędzi. Kawałek z rowkiem dostaje pod sobą DNO ROWKA:
   * ciemną ścianę na głębokości `st.glebRowka` w obrysie kawałka PRZED odsunięciem — widać ją tylko w szczelinie
   * rowka. Dno jest płytkie (nie cała grubość warstwy): rowek ma być ciemną linią, nie czarną szczeliną.
   */
  function wypiszPole(kawalki0, dz0, dz1, st) {
    const kawalki = pasy.length ? dzielPasami(kawalki0) : kawalki0;
    const odsuniete = odsunPole(kawalki, st.odsun);
    // dno rowka: poza rowkami nie wystaje spod pola — także spod jego fazy (gruba faza krawędzi płyty sięga głębiej niż rowek)
    const cofDna = (f) => (jestRowek(f) || f === KR.SZEW ? 0 : st.odsun(f) + (st.faza(f) > st.glebRowka * 0.8 ? st.faza(f) + 0.2 * s : 0));
    const dna = st.dno && kawalki.some((k) => k.f.some(jestRowek)) ? odsunPole(kawalki, cofDna) : null;
    // brzeg pola dla materiału (odległość od krawędzi pola w wierzchołkach): brud i przetarcia przy KAŻDEJ linii podziału
    const zywe = odsuniete.filter(Boolean);
    const brzegi = par.ramaBrudu > 0 ? brzegPola(zywe, par.ramaBrudu) : null;
    for (let ki = 0; ki < kawalki.length; ki++) {
      const k = kawalki[ki], k2 = odsuniete[ki];
      // dno rowka: pod każdym kawałkiem, który ma rowek albo został przycięty rowkiem sąsiada (także gdy sam zniknął)
      if (dna && dna[ki] && (k.f.some(jestRowek) || !k2 || k2.f.some(jestRowek))) {
        const dz = dz1 - st.glebRowka;
        const naPolaci = fold && k.strona === 1;
        const w = dna[ki].w.map((p) => [p[0], p[1], (naPolaci ? (fold.pl[3] - fold.pl[0] * p[0] - fold.pl[1] * p[1]) / fold.pl[2] : zG) + dz]);
        pisarz.dodajSciane({ w, n: naPolaci ? [fold.pl[0], fold.pl[1], fold.pl[2]] : [0, 0, 1], lico: LICO.DNO, rola: 'gora' }, st.dno);
      }
      if (!k2) continue;
      const b = wytlocz(k2, dz0, dz1, { fazaGora: k2.f.map(st.faza), fazaDol: st.fazaDol ? k2.f.map(st.fazaDol) : undefined });
      if (b.sciany.length) {
        // część w pasie malowanym: farba idzie przez lico, fazę i ścianę krawędzi płyty
        let st2 = k.malowany && st.malowane
          ? { ...st, gora: st.malowane, bok: (f) => (f === KR.ZEWN || f === KR.ROW ? st.malowane : st.bok(f)) } : st;
        let b2 = b;
        const proste = brzegi ? brzegi[zywe.indexOf(k2)] : null;
        if (proste && proste.length) {
          // obrys brzegu: duże pudło przycięte prostymi brzegu pola (wypukły, zawiera kawałek); lico dzielone na pasy
          // przy krawędziach (`podzielRame`), żeby odległość od krawędzi była w wierzchołkach dokładna
          let cx = 0, cy = 0;
          for (const p of k2.w) { cx += p[0]; cy += p[1]; }
          cx /= k2.w.length; cy /= k2.w.length;
          let ob = [[cx - 2e3, cy - 2e3], [cx + 2e3, cy - 2e3], [cx + 2e3, cy + 2e3], [cx - 2e3, cy + 2e3]];
          for (const l of proste) ob = przytnijPolplaszczyzna(ob, l[0], l[1], l[2]);
          if (ob.length >= 3) {
            b2 = podzielRame(b, ob, par.ramaBrudu);
            st2 = { ...st2, gora: { ...st2.gora, uklad: { os: uv.os, obrys: ob, rama: 0, wzor: WZOR_BEZ_LINII + id } } };
          }
        } else if (brzegi) st2 = { ...st2, gora: { ...st2.gora, uklad: ukladBezBrzegu } };
        pisz(b2, k2.f, st2);
      }
    }
  }

  // styl pól warstwy bazowej
  const stylPola = (ton) => {
    const oG = O('pancerz', material, ton);
    const oJ = O('pancerz', material, ton);
    return {
      malowane: pasy.length ? O('pancerz', materialPasa, TON_FARBY) : null,
      odsun: (f) => (jestRowek(f) ? par.rowek / 2 : 0),
      faza: (f) => (f === KR.SZEW ? 0 : jestRowek(f) ? par.fazaPola : f === KR.KIESZEN ? 0.36 * s : f === KR.ZEWN ? par.faza : par.fazaRow),
      gora: oG,
      bok: (f) => (f === KR.SZEW ? null : f === KR.ZEWN || f === KR.ROW ? oJ : oCiemny),
      dno: oDnoRowka, glebRowka: par.glebRowka,
    };
  };
  // styl pól nakładki (pokrywa, łata)
  const stylNakladki = (ton, faza, cofniecie) => {
    const oG = O('detal', material, ton, naPlycie);
    return {
      malowane: pasy.length ? O('detal', materialPasa, TON_FARBY, naPlycie) : null,
      odsun: (f) => (jestRowek(f) ? par.rowek * 0.45 : f === KR.NAKLADKA ? cofniecie : 0),
      faza: (f) => (f === KR.SZEW ? 0 : jestRowek(f) ? par.fazaPola : f === KR.KIESZEN ? 0.36 * s : faza),
      gora: oG,
      bok: (f) => (f === KR.SZEW ? null : f === KR.NAKLADKA ? oG : oCiemnyN),
      dno: oDnoRowkaN, glebRowka: par.glebRowka,
    };
  };

  const miary = { pola: 0, polaRamy: 0, nakladki: 0, kieszenie: 0, detale: {}, lampki: 0 };

  // ── 1. korpus: od spodu płyty do dna rowków; wierzch ciemny (dno rowków i kieszeni) ─────────────────────────
  {
    const oJ = O('pancerz', material, tonPlyty);
    const oSpod = O('pancerz', material, tonPlyty, { podzial: 0 });
    const oMal = pasy.length ? O('pancerz', materialPasa, TON_FARBY) : null;
    const oJ2 = O('pancerz', material, tonPlyty - 0.3);
    // Przy rowie ściana jest PROSTA i widać WARSTWY: warstwa pól, pod nią dwie warstwy korpusu, między warstwami wąskie
    // ciemne przekładki cofnięte o `cofniecieRow` (pozioma linia cienia). Przy krawędzi zewnętrznej i przy styku przekładki
    // są w licu ściany i w jej barwie, więc gruba krawędź zostaje jedną czystą ścianą.
    const maRow = baza.f.includes(KR.ROW);
    const hP = 0.55 * s, zSr = -tW - (g - tW) * 0.52;
    const warstwy = maRow
      ? [[-tW - hP, -tW, true, oJ], [zSr, -tW - hP, false, oJ], [zSr - hP, zSr, true, oJ2], [-g, zSr - hP, false, oJ2]]
      : [[-g, -tW, false, oJ]];
    for (let wi = 0; wi < warstwy.length; wi++) {
      const [zA, zB, przekladka, oWarstwy] = warstwy[wi];
      const zarys = przekladka ? odsunKawalek(baza, (f) => (f === KR.ROW ? par.cofniecieRow : 0)) : baza;
      if (!zarys) continue;
      const kawalkiKorpusu = pasy.length ? dzielPasami(rozdziel(zarys)) : rozdziel(zarys);
      const ostatnia = wi === warstwy.length - 1;
      for (const k of kawalkiKorpusu) {
        const b = wytlocz(k, zA, zB, { fazaDol: ostatnia ? k.f.map((f) => (f === KR.ZEWN ? 0.4 * par.faza : 0)) : undefined, lica: { gora: wi === 0 ? LICO.DNO : LICO.BOK } });
        const oSciany = k.malowany ? oMal : oWarstwy;
        pisz(b, k.f, {
          // wierzch: pierwsza warstwa — ciemne dno kieszeni; warstwa pod przekładką — wąska półka przy rowie
          gora: wi === 0 ? oDno : warstwy[wi - 1][2] ? oWarstwy : null,
          bok: (f) => (f === KR.SZEW ? null : f === KR.STYK || (przekladka && f === KR.ROW) ? oCiemny : oSciany),
          dol: ostatnia ? oSpod : null,
        });
      }
    }
  }

  // ── 2. pod płytą: podkładka (cofnięta — szczelina cienia) i listwa dolna pod krawędziami zewnętrznymi ─────────
  const cofPodkladki = (f) => (f === KR.ZEWN ? par.okap * 0.8 : f === KR.ROW ? 1.7 * s : 0.5 * s);
  const podkladka = odsunKawalek(baza, cofPodkladki);
  if (podkladka) {
    const oP = { warstwa: 'pancerz', material: 'maszynownia', podzial: par.podzial };
    const oPs = { warstwa: 'pancerz', material: 'maszynownia' };
    for (const k of rozdziel(podkladka)) {
      const b = wytlocz(k, -g - par.szczelina, -g + 0.05, { lica: { gora: LICO.WNETRZE } });
      pisz(b, k.f, { gora: null, bok: (f) => (f === KR.SZEW ? null : oP), dol: oPs });
    }
  }
  {
    const zarys = odsunKawalek(baza, (f) => (f === KR.ZEWN ? par.cofListwy : cofPodkladki(f)));
    if (zarys && par.listwa > 0) {
      const oL = O('pancerz', material, tonPlyty - 0.25);
      const { paski } = ramaObrysu(zarys.w, zarys.f, par.szerListwy, KR.NAKLADKA);
      for (let i = 0; i < paski.length; i++) {
        if (!paski[i] || zarys.f[i] !== KR.ZEWN) continue;
        for (const k of rozdziel(paski[i])) {
          const fz = k.f.map((f) => (f === KR.ZEWN ? 0.4 * s : 0));
          const b = wytlocz(k, -g - par.szczelina - par.listwa, -g - par.szczelina, { fazaGora: fz, fazaDol: fz });
          pisz(b, k.f, { gora: oL, bok: () => oL, dol: oL });
        }
      }
    }
  }

  // ── 3. rama: pasy przy krawędziach (zewnętrzna krawędź pasa = krawędź płyty) i wnętrze za rowkiem obwódki ─────
  const { paski, wnetrze } = ramaObrysu(baza.w, baza.f, par.rama);
  for (let i = 0; i < paski.length; i++) {
    if (!paski[i]) continue;
    wypiszPole(rozdziel(paski[i]), -tW, 0, stylPola(tonPlyty + los.zakres(-0.12, 0.12)));
    miary.polaRamy++;
  }

  // ── 4. wnętrze: część płaska, pas grzbietu przy załamaniu, połać ────────────────────────────────────────────
  let plaskie = wnetrze, polacWn = null;
  if (fold && wnetrze) {
    const [a, reszta] = tnijProsta([wnetrze], fold.nx, fold.ny, fold.d - par.grzbiet, KR.ROWEK);
    const [grzbiet, b] = tnijProsta(reszta, fold.nx, fold.ny, fold.d + par.grzbiet, KR.ROWEK);
    plaskie = a[0] || null;
    polacWn = b[0] || null;
    if (polacWn) polacWn.strona = 1;
    if (grzbiet.length) {
      wypiszPole(rozdziel(grzbiet[0]), -tW, 0, stylPola(tonPlyty + 0.2));
      miary.polaRamy++;
    }
  }
  const ukl = ulozWnetrze({ plaskie, polac: polacWn, cosPolaci: fold ? fold.cos : 1, uv, los: los.galaz('uklad'), par, opcje, pasy });

  // pola warstwy bazowej
  for (const p of ukl.pola) {
    wypiszPole(p.k, -tW, 0, stylPola(tonPlyty + p.ton));
    miary.pola++;
  }

  // nakładki: pokrywa i łaty (warstwa 'detal' na nośniku pancerza — AO płyty pod nimi liczy się bez nich)
  const zPoziomu = [0, 0];
  for (const nk of ukl.nakladki) if (nk.rodzaj === 'pokrywa') zPoziomu[1] = nk.wys;
  for (const nk of ukl.nakladki) {
    const z0 = zPoziomu[nk.poziom] || 0;
    const faza = nk.rodzaj === 'pokrywa' ? par.fazaPokrywy : par.fazaNakladki;
    const zFalcem = nk.rodzaj === 'pokrywa' && par.wysFalcu > 0;
    for (const p of nk.pola) {
      if (zFalcem) {
        // pokrywa ma dwa stopnie: niski falc w pełnym obrysie i właściwą płytę cofniętą o szerokość falcu
        // (falc to pasy przy krawędzi, nie cała płyta pod spodem: AO w wierzchołkach nie ciemnieje od przykrycia)
        const stF = stylNakladki(tonPlyty + p.ton - 0.25, 0.3 * s, 0);
        wypiszPole(paskiPola(p.k, (f) => f === KR.NAKLADKA, par.szerFalcu + 0.6 * s), z0, z0 + par.wysFalcu, stF);
        wypiszPole(p.k, z0 + par.wysFalcu - 0.05, z0 + nk.wys, stylNakladki(tonPlyty + p.ton, faza, par.szerFalcu));
      } else wypiszPole(p.k, z0, z0 + nk.wys, stylNakladki(tonPlyty + p.ton, faza, 0));
    }
    miary.nakladki++;
  }

  // ── 5. detale ───────────────────────────────────────────────────────────────────────────────────────────
  /** Układ lokalny detalu w punkcie (u, v): x wzdłuż u (obrot 90: wzdłuż v), z po normalnej powierzchni. */
  function ukladDetalu(u, v, obrot, dz) {
    const [x, y] = uv.naXY(u, v);
    let ex = obrot === 90 ? [-oy, ox, 0] : [ox, oy, 0];
    let ez = [0, 0, 1];
    if (stronaPunktu(x, y)) {
      ez = [fold.pl[0], fold.pl[1], fold.pl[2]];
      const t = ex[0] * ez[0] + ex[1] * ez[1] + ex[2] * ez[2];
      const px = ex[0] - ez[0] * t, py = ex[1] - ez[1] * t, pz = ex[2] - ez[2] * t;
      const dl = Math.sqrt(px * px + py * py + pz * pz);
      ex = [px / dl, py / dl, pz / dl];
    }
    const ey = [ez[1] * ex[2] - ez[2] * ex[1], ez[2] * ex[0] - ez[0] * ex[2], ez[0] * ex[1] - ez[1] * ex[0]];
    return { o: [x, y, zPow(x, y) + dz], x: ex, y: ey, z: ez };
  }
  const opisyDetali = new Map();
  function opisDetalu(e) {
    const klucz = e.m + '|' + (e.ton || 0) + '|' + (e.emisja ? 1 : 0) + '|' + (e.bezBrzegu ? 1 : 0);
    let o = opisyDetali.get(klucz);
    if (!o) {
      if (e.emisja) o = { warstwa: 'emisja', material: e.m, nosnik: 'pancerz', ton: par.tonLampek };   // ton emisji: −1 zgaszona … 0 moc materiału
      else if (e.m === 'pancerz' || e.m === 'pancerzCiemny') o = O('detal', e.m === 'pancerz' ? material : e.m, tonPlyty + (e.ton || 0), { ...naPlycie, podzial: 0, ...(e.bezBrzegu ? { uklad: ukladBezBrzegu } : {}) });
      else o = { warstwa: 'detal', material: e.m, nosnik: 'pancerz' };
      opisyDetali.set(klucz, o);
    }
    return o;
  }
  function wstaw(lista, baza3, typ) {
    for (const e of lista) pisarz.dodajBryle(transformuj(e.b, baza3), opisDetalu(e));
    miary.detale[typ] = (miary.detale[typ] || 0) + 1;
  }

  let wywietrznik = null;
  for (const d of ukl.detale) {
    const dz = zPoziomu[d.poziom] || 0;
    if (d.typ === 'listwa') wstaw(detalListwa(d.du, d.dv, s), ukladDetalu(d.u, d.v, d.obrot, dz), d.typ);
    else if (d.typ === 'klapa') wstaw(detalKlapa(d.du, d.dv, s), ukladDetalu(d.u, d.v, d.obrot, dz), d.typ);
    else if (d.typ === 'blok') {
      const zapas = d.zapas || 0;
      wstaw(detalBlok(d.du - zapas, d.dv, d.h, s, zapas > 0), ukladDetalu(d.u - zapas / 2, d.v, d.obrot, dz), d.typ);
    } else if (d.typ === 'wywietrznik') { wstaw(detalWywietrznik(d.du, d.dv, s), ukladDetalu(d.u, d.v, d.obrot, dz), d.typ); if (d.poziom === 0) wywietrznik = d; }
    else if (d.typ === 'sruby') wstaw(detalSruby(d.du, d.dv, 0, s, 0.36).filter((_, i) => !(d.sciecia && d.sciecia[i] > 0)), ukladDetalu(d.u, d.v, d.obrot, dz), 'luk');
    else if (d.typ === 'uchwyty') {
      const krok = d.du / d.ile;
      for (let i = 0; i < d.ile; i++) wstaw(detalUchwyt(3.4 * s, s), ukladDetalu(d.u - d.du / 2 + krok * (i + 0.5), d.v, d.obrot, dz), 'uchwyt');
    }
  }
  // kieszenie: osprzęt na dnie (dno = korpus; w pokrywie — ciemna płytka na polu pod spodem)
  for (const k of ukl.kieszenie) {
    const du = k.u1 - k.u0, dv = k.v1 - k.v0;
    const naPokrywie = k.poziom === 1;
    const gleb = naPokrywie ? zPoziomu[1] : tW;
    const b3 = ukladDetalu((k.u0 + k.u1) / 2, (k.v0 + k.v1) / 2, 0, naPokrywie ? 0.12 * s : -tW);
    if (naPokrywie) {
      pisarz.dodajBryle(bezSpodu(pryzma(uv.prostokat(k.u0, k.v0, k.u1, k.v1), zG - 0.1, zG + 0.12 * s, { lica: { gora: LICO.DNO } })), oDnoN);
    }
    wstaw(detalKieszeni(du, dv, gleb - (naPokrywie ? 0.12 * s : 0), s, k.wariant), b3, 'kieszen');
    miary.kieszenie++;
  }
  // śruby w narożach łat
  for (const nk of ukl.nakladki) {
    if (nk.rodzaj !== 'lata' || !nk.sruby) continue;
    const r = nk.pudlo, m = 1.8 * s;
    const z = (zPoziomu[nk.poziom] || 0) + nk.wys;
    const cu = (r.u0 + r.u1) / 2, cv = (r.v0 + r.v1) / 2;
    const lista = detalSruby(r.u1 - r.u0 - 2 * m, r.v1 - r.v0 - 2 * m, 0, s).filter((_, i) => !(nk.sciecia && nk.sciecia[i] > 0));
    wstaw(lista, ukladDetalu(cu, cv, 0, z), 'sruby');
  }

  // ── 6. główna krawędź: zamki na ramie i pary lampek na ścianie ───────────────────────────────────────────────
  const lampki = [];
  {
    // punkt na głównej krawędzi (t = 0…1) odsunięty do środka płyty o `wglab`
    const nxG = kierG[1], nyG = -kierG[0];                            // normalna głównej krawędzi na zewnątrz
    const dlG = dlKr(ig);
    const naKrawedzi = (t, wglab) => [gA[0] + (gB[0] - gA[0]) * t - nxG * wglab, gA[1] + (gB[1] - gA[1]) * t - nyG * wglab];
    let tWyw = null;                                                  // wywietrznik w parametrze krawędzi
    if (wywietrznik) {
      const [x, y] = uv.naXY(wywietrznik.u, wywietrznik.v);
      tWyw = ((x - gA[0]) * kierG[0] + (y - gA[1]) * kierG[1]) / dlG;
    }
    // lampki: para pod wywietrznikiem i para przy drugim końcu krawędzi (miejsca znane przed zębem i zamkami)
    const tL = ogr(tWyw == null ? 0.14 : tWyw, 7 * s / dlG, 1 - 7 * s / dlG);
    const tL2 = tL < 0.5 ? 1 - 9 * s / dlG : 9 * s / dlG;
    // zamki krawędzi: klamry na pasie ramy, w równych odstępach głównej krawędzi (odsunięte od wywietrznika)
    const ileZamkow = opcje.zamki == null ? (dlG >= 60 * s ? 2 : dlG >= 34 * s ? 1 : 0) : opcje.zamki;
    const tZamkow = [];
    for (let i = 0; i < ileZamkow; i++) {
      let t = (i + 1) / (ileZamkow + 1) + los.zakres(-0.04, 0.04);
      if (tWyw != null && Math.abs(t - tWyw) * dlG < 13 * s) t = tWyw + (15 * s / dlG) * (t >= tWyw ? 1 : -1);
      tZamkow.push(t);
    }
    // ząb krawędzi: wysunięty odcinek grubej krawędzi (tylko prosta krawędź zewnętrzna bez połaci), z dala od lampek;
    // losowania zęba idą z osobnej gałęzi strumienia (reszta układu płyty się nie zmienia), zamki go omijają
    let zab = null;
    if (opcje.zab !== false && flagi0[ig] === KR.ZEWN && !(fold && fold.krawedz === ig) && dlG >= 80 * s) {
      const losZ = los.galaz('zab');
      const du = ogr(0.22 * dlG, 22 * s, 36 * s) * losZ.zakres(0.9, 1.1);
      for (const t of losZ.tasuj([0.5, 0.4, 0.6]).concat([0.32, 0.68])) {
        if (Math.abs(t - tL) * dlG < du / 2 + 9 * s || (dlG >= 70 * s && Math.abs(t - tL2) * dlG < du / 2 + 9 * s)) continue;
        zab = { t, du };
        break;
      }
      if (zab) {
        const [x, y] = naKrawedzi(zab.t, 0);
        wstaw(detalZabKrawedzi(zab.du, 2.6 * s, g, s), { o: [x, y, zG], x: [kierG[0], kierG[1], 0], y: [nxG, nyG, 0], z: [0, 0, 1] }, 'zab');
      }
    }
    for (let i = 0; i < ileZamkow; i++) {
      let t = tZamkow[i];
      if (zab && Math.abs(t - zab.t) * dlG < zab.du / 2 + 6 * s) t = zab.t + ((zab.du / 2 + 7 * s) / dlG) * (t >= zab.t ? 1 : -1);
      if (t * dlG < 9 * s || (1 - t) * dlG < 9 * s) continue;
      const [u, v] = uv.naUV(naKrawedzi(t, par.rama * 0.5));
      const [xz, yz] = uv.naXY(u, v);
      const zLapa = flagi0[ig] === KR.ZEWN && !stronaPunktu(xz, yz) && !opis.os;       // łapa na ścianę: tylko na płaskim
      wstaw(detalZamek(6.4 * s, 3.5 * s, s, zLapa ? par.rama * 0.5 : 0), ukladDetalu(u, v, 0, 0), 'zamek');
    }
    // lampki: para pod wywietrznikiem i para przy drugim końcu krawędzi (punkty, nie plamy)
    if (opcje.lampki !== false && flagi0[ig] === KR.ZEWN && dlG >= 30 * s) {
      const mat = opcje.lampki || {};
      const miejsca = [];
      miejsca.push([tL, mat.wywietrznik || 'lampaZielona']);
      if (dlG >= 70 * s) miejsca.push([tL2, mat.naroze || 'lampaBiala']);
      for (const [t, m] of miejsca) {
        const [x, y] = naKrawedzi(t, 0);
        const [xi, yi] = naKrawedzi(t, 0.01);
        const z = zPow(xi, yi) - tW - (g - tW) * 0.45;
        const b3 = { o: [x, y, z], x: [kierG[0], kierG[1], 0], y: [nxG, nyG, 0], z: [0, 0, 1] };
        wstaw(detalLampki(s, m), b3, 'lampki');
        lampki.push({ srodek: [x, y, z], normalna: [nxG, nyG, 0], material: m });
        miary.lampki++;
      }
    }
  }

  // ── wynik ───────────────────────────────────────────────────────────────────────────────────────────────
  const czesci = pisarz.czesci();
  const c = srodek(baza.w);
  const naSwiat = (r, poziom) => {
    const cu = (r.u0 + r.u1) / 2, cv = (r.v0 + r.v1) / 2;
    const [x, y] = uv.naXY(cu, cv);
    return { srodek: [x, y, zPow(x, y) + (zPoziomu[poziom] || 0)], os: [ox, oy], wymiary: [r.u1 - r.u0, r.v1 - r.v0], obrys: uv.prostokat(r.u0, r.v0, r.u1, r.v1), poziom };
  };
  const plyta = {
    id, poziom: opis.poziom == null ? 1 : opis.poziom, srodek: [c[0], c[1], zG], normalna: [0, 0, 1], pole: pole2(baza.w),
    obrys: baza.w.map((p) => [p[0], p[1]]), z: zG, grubosc: g, material, os: [ox, oy], wzor: WZOR_BEZ_LINII + id,
    krawedzie: baza.f.map((f) => NAZWY_TYPOW[f]),
    krawedzGlowna: ig,
    wolne: ukl.wolne.map((w) => ({ typ: w.typ, ...naSwiat(w, w.poziom) })),
    nakladki: ukl.nakladki.map((nk) => ({ rodzaj: nk.rodzaj, wys: nk.wys, poziom: nk.poziom, pole: nk.pola.reduce((a, p) => a + poleKawalkow(p.k), 0), pudlo: { ...nk.pudlo } })),
    kieszenie: ukl.kieszenie.map((k) => naSwiat(k, k.poziom)),
    lampki,
  };
  if (fold) plyta.polac = { krawedz: fold.krawedz, szer: fold.szer, kat: fold.kat, px: fold.pl ? obrys[fold.krawedz][0] - fold.nx * fold.szer : 0, py: obrys[fold.krawedz][1] - fold.ny * fold.szer, nx: fold.nx, ny: fold.ny };
  const podpora = {
    obrys: podkladka ? podkladka.w.map((p) => [p[0], p[1]]) : [],
    z: zG - g - par.szczelina,
    polac: fold ? { nx: fold.nx, ny: fold.ny, d: fold.d, kat: fold.kat, plaszczyzna: [fold.pl[0], fold.pl[1], fold.pl[2], fold.pl[3] - fold.pl[2] * (g + par.szczelina)] } : null,
    pudloUV: pudloUV([baza], uv.os),
  };
  miary.trojkaty = liczTrojkaty(czesci);
  miary.wierzcholki = liczWierzcholki(czesci);
  miary.grubosc = g; miary.warstwa = tW; miary.faza = par.faza; miary.okap = par.okap;
  miary.pole = plyta.pole;
  return { czesci, plyta, podpora, miary, parametry: par };
}

const ogr = (x, a, b) => (x < a ? a : x > b ? b : x);

/**
 * Płyta burty odbitej: geometria lustrzana (y → −y, odwrócona kolejność trójkątów), układ wzoru skopiowany
 * (wzór lustrzany), semantyka odbita. `id` — id płyty odbitej (domyślnie id + 1000).
 * @param {ReturnType<typeof zbudujPlyte>} wynik
 * @param {{ id?: number }} [o]
 */
export function lustroPlyty(wynik, o = {}) {
  const p = wynik.plyta;
  const id = o.id == null ? p.id + 1000 : o.id;
  const neg = (y) => (y === 0 ? 0 : -y);
  const pkt = (q) => [q[0], neg(q[1]), q[2]];
  const czesci = wynik.czesci.map((c) => lustroYCzesci(c, { idPlus: id - p.id }));
  const odbijPole = (w) => ({ ...w, srodek: pkt(w.srodek), os: [w.os[0], neg(w.os[1])], obrys: lustroY(w.obrys) });
  const n = p.obrys.length;
  const plyta = {
    ...p, id, lustro: true, srodek: pkt(p.srodek), obrys: lustroY(p.obrys), os: [p.os[0], neg(p.os[1])],
    // lustroY odwraca kolejność punktów: krawędź i' odbicia to krawędź (n − 2 − i) wzorca
    krawedzie: p.krawedzie.map((_, i) => p.krawedzie[(((n - 2 - i) % n) + n) % n]),
    krawedzGlowna: (((n - 2 - p.krawedzGlowna) % n) + n) % n,
    wolne: p.wolne.map(odbijPole), kieszenie: p.kieszenie.map(odbijPole),
    lampki: p.lampki.map((l) => ({ ...l, srodek: pkt(l.srodek), normalna: pkt(l.normalna) })),
  };
  if (p.polac) plyta.polac = { ...p.polac, krawedz: (((n - 2 - p.polac.krawedz) % n) + n) % n, py: neg(p.polac.py), ny: neg(p.polac.ny) };
  const podpora = {
    ...wynik.podpora, obrys: lustroY(wynik.podpora.obrys),
    polac: wynik.podpora.polac ? { ...wynik.podpora.polac, ny: neg(wynik.podpora.polac.ny), plaszczyzna: [wynik.podpora.polac.plaszczyzna[0], neg(wynik.podpora.polac.plaszczyzna[1]), wynik.podpora.polac.plaszczyzna[2], wynik.podpora.polac.plaszczyzna[3]] } : null,
  };
  return { czesci, plyta, podpora, miary: wynik.miary, parametry: wynik.parametry };
}
