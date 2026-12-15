// Ring — miasto: UKŁAD ZABUDOWY WYCINKA HABITATU (demo `dema/ring-miasto.html`, etap 1 — niewpięte w grę).
// Moduł czysty (bez three, DOM, okna i Math.random): z wycinka podłogi, katalogu modeli city buildera (Terra Nova, umowa
// `tn-1`, `dema/budynki-miasta/tn2/`) i ziarna liczy listę budynków. Te same wejścia → ten sam wynik.
//
// Układ wycinka: u — wzdłuż ringu [j.], środek wycinka u = 0 (s podłogi = sŚrodka + u), v — w poprzek podłogi = t podłogi
// (od dolnej ściany). Budynek: { model, u, v, kat, ziarno, poziom, kwartal } — (u, v) środek rzutu, `kat` obrót rzutu modelu
// (x modelu → u, y modelu → v przy kat = 0; front modelu = −y). Skala `skala` mnoży rzut i wysokość (1 m modelu = skala j.).
//
// Zasady (pamięć projektu: osiedla, gęsto, poziomy zabudowy):
//  - KWARTAŁ 104 × 104 m (siatka 26 m city buildera), ulica 26 m, co drugi kwartał w obu kierunkach ALEJA 52 m — OSIEDLE to
//    2 × 2 kwartały między alejami, jeden RODZAJ zabudowy i jedna rodzina odmian (z1 / z2…) na osiedle;
//  - POZIOM (1 niska, 2 średnia, 3 wysoka, 4 MEGA — nazwy jak `POZIOMY_ZABUDOWY` city buildera) maleje od środka wycinka ku
//    jego końcom wzdłuż ringu (z szumem osiedla), więc wycinek wtapia się w dawne miasto ringu niską zabudową;
//  - fronty budynków stojących pojedynczo patrzą w stronę +v (ku górnej ścianie = ku kamerze gry z góry), pierzeje — na ulicę;
//  - bez pustych kwartałów: kwartał bez pasującego modelu dostaje zabudowę poziomu niżej (aż do 1).

import { zabudujStrefeBudowy } from '../../src/game/cityBuilder/zabudowaBudowy.js';
import { ZESTAWY_STREF, wariantBudynku } from '../../src/game/cityBuilder/katalogBudowy.js';
import { prostokat } from '../../src/game/cityPlan/ksztalty.js';

export const UKLAD_RING_MIASTO = Object.freeze({
  kwartal: 104,     // bok kwartału [m modelu]
  ulica: 18,        // ulica między kwartałami osiedla (gęsto: kwartały blisko siebie)
  aleja: 40,        // aleja między osiedlami (pas zieleni terenu ringu)
  osiedle: 2,       // kwartałów w osiedlu (w każdym kierunku)
  margines: 60,     // od ścian habitatu [m modelu]
  // promień poziomów (ułamek połowy długości wycinka): ≤ 0,22 MEGA, ≤ 0,5 wysoka, ≤ 0,78 średnia, dalej niska
  progi: Object.freeze([0.22, 0.5, 0.78])
});

// RODZAJE zabudowy kwartału na poziom (wagi). Rodzaj = szablon kwartału z typów modeli (`typ` w nazwie `tn-<typ>-…`).
export const RODZAJE_POZIOMU = Object.freeze({
  4: Object.freeze({ wieze: 0.38, centrum: 0.24, dw: 0.2, os: 0.18 }),
  3: Object.freeze({ os: 0.45, dw: 0.15, zg: 0.2, centrumW: 0.2 }),
  2: Object.freeze({ kw: 0.3, obwodW: 0.3, handel: 0.25, kw78: 0.15 }),
  1: Object.freeze({ obwodN: 0.5, szereg: 0.35, sklepy: 0.15 })
});

// rodzaje z otwartym środkiem kwartału — grunt dziedzińca to zieleń (reszta — bruk)
const DZIEDZINIEC = new Set(['obwodN', 'obwodW', 'zg', 'szereg', 'sklepy', 'wieze', 'dw', 'kw78']);
const ROD_ZAPAS = Object.freeze({ wieze: 'os', centrum: 'os', dw: 'os', os: 'kw', zg: 'obwodW', centrumW: 'kw', kw: 'obwodW', obwodW: 'obwodN', handel: 'obwodW', kw78: 'kw', obwodN: 'szereg', szereg: null, sklepy: 'obwodN' });

/** Hasz całkowity → [0, 1) (bez stanu). */
export function hasz(...a) {
  let h = 0x811c9dc5;
  for (const v of a) {
    h ^= Math.floor(v * 1000) | 0;
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
  }
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const wybierzWage = (wagi, x) => {
  const k = Object.keys(wagi);
  let s = 0;
  for (const n of k) s += wagi[n];
  let a = x * s;
  for (const n of k) { a -= wagi[n]; if (a < 0) return n; }
  return k[k.length - 1];
};

/**
 * Katalog z nazw modeli i raportów: [{ nazwa, typ, klasa, wariant, L, dl, gl, h }]. Nazwa `tn-<typ>-<wym>-<klasa>[-<odmiana>]-z<n>`.
 * Pole `rodzina` = nazwa bez numeru `-zN` (odmiany jednej rodziny różnią się szczegółem, nie kształtem).
 */
export function katalogZRaportow(raporty) {
  const out = [];
  for (const r of raporty) {
    const n = r.nazwa;
    const m = /^tn-([a-z]+)-([0-9x]+)-([a-z])(?:-([a-z-]+?))?-z(\d+)$/.exec(n);
    if (!m) continue;
    out.push({ nazwa: n, typ: m[1], wym: m[2], klasa: m[3], odmiana: m[4] || '', z: +m[5], rodzina: n.replace(/-z\d+$/, ''),
      dl: +r.rzut[0], gl: +r.rzut[1], h: +r.wysokosc });
  }
  return out;
}

// filtr katalogu: typ, wymiar (prefiks), klasa, bez odmian (tylko zwykłe) albo z wybraną odmianą
const filtr = (kat, typ, { wym = null, klasa = null, odmiana = '' } = {}) => kat.filter((e) => e.typ === typ
  && (wym === null || e.wym === wym) && (klasa === null || klasa.includes(e.klasa)) && (odmiana === null || e.odmiana === odmiana));

/** Rodziny modeli: { rodzina → [modele] } w kolejności nazw. */
function rodziny(lista) {
  const m = new Map();
  for (const e of lista) { if (!m.has(e.rodzina)) m.set(e.rodzina, []); m.get(e.rodzina).push(e); }
  return [...m.values()];
}

/**
 * SZABLONY KWARTAŁU (rzut 104 × 104, środek (0, 0), x → u, y → v): lista { e, x, y, kat }.
 * `wyb(lista, sól)` — model z listy (rodzina osiedla, potem hasz kwartału).
 */
function szablon(rodzaj, kat, wyb, Q) {
  const h = Q / 2;
  const out = [];
  const dodaj = (e, x, y, k) => { if (e) out.push({ e, x, y, kat: k }); };
  const PI = Math.PI;
  // pierzeja po obwodzie: rzędy N (front +v), S (front −v), E / W krótsze; elementy dobrane do długości boku
  const obwod = (lista, listaRogu = null) => {
    const dl = (e) => e.dl;
    const gl = lista[0]?.gl ?? 23.2;
    const bok = (len, sol) => {
      // najdłuższa para / trójka mieszcząca się w boku (bez nakładania), z haszu
      const pary = [];
      for (const a of lista) for (const b of lista) if (dl(a) + dl(b) <= len && dl(a) + dl(b) >= len - 14) pary.push([a, b]);
      if (!pary.length) {
        const jed = lista.filter((a) => dl(a) <= len).sort((a, b) => dl(b) - dl(a));
        return jed.length ? [wyb(jed.slice(0, 2), sol)] : [];
      }
      const p = pary[Math.floor(wyb.los(sol) * pary.length)];
      return p;
    };
    const rzad = (len, cy, k, sol, os) => {
      const els = bok(len, sol);
      let suma = 0;
      for (const e of els) suma += dl(e);
      let a = -suma / 2;
      for (const e of els) {
        const c = a + dl(e) / 2;
        a += dl(e);
        if (os === 'x') dodaj(e, k === 0 ? -c : c, cy, k);
        else dodaj(e, cy, k > 0 ? c : -c, k);
      }
    };
    rzad(Q - 4, h - gl / 2, PI, 1, 'x');        // N — front ku +v
    rzad(Q - 4, -h + gl / 2, 0, 2, 'x');        // S — front ku −v
    const bokEW = Q - 2 * gl - 2;
    const listaEW = listaRogu || lista;
    const eE = wyb(listaEW.filter((e) => e.dl <= bokEW), 3);
    const eW = wyb(listaEW.filter((e) => e.dl <= bokEW), 4);
    dodaj(eE, h - gl / 2, 0, PI / 2);            // E — front ku +u
    dodaj(eW, -h + gl / 2, 0, -PI / 2);          // W — front ku −u
  };
  switch (rodzaj) {
    case 'os': dodaj(wyb(filtr(kat, 'os', { wym: '104x104' }), 0), 0, 0, PI); break;
    case 'kw': dodaj(wyb(filtr(kat, 'kw', { wym: '104x104' }), 0), 0, 0, PI); break;
    case 'centrum': dodaj(wyb(filtr(kat, 'hc', { klasa: 'h' }), 0), 0, 0, PI); break;
    case 'centrumW': dodaj(wyb(filtr(kat, 'hc', { klasa: 'w' }), 0), 0, 0, PI); break;
    case 'kw78': {
      // kwartał 78 × 78 od strony kamery (+v) i pawilony 26 × 26 / 52 × 26 w pasie od −v
      const e = wyb(filtr(kat, 'kw', { wym: '78x78' }), 0);
      dodaj(e, 0, (Q - 78) / 2, PI);
      const pav = filtr(kat, 'hp', { wym: '52x26' });
      dodaj(wyb(pav, 5), -26, -h + 13, 0);
      dodaj(wyb(pav, 6), 26, -h + 13, 0);
      break;
    }
    case 'wieze': {
      const l = filtr(kat, 'wp').concat(filtr(kat, 'hw', { odmiana: '' }));
      for (let i = 0; i < 4; i++) dodaj(wyb(l, 10 + i), (i & 1 ? 1 : -1) * Q / 4, (i & 2 ? 1 : -1) * Q / 4, PI);
      break;
    }
    case 'dw': {
      const l = filtr(kat, 'dw');
      dodaj(wyb(l, 0), 0, Q / 4, PI);
      dodaj(wyb(l, 1), 0, -Q / 4, 0);
      break;
    }
    case 'zg': {
      // dwa rzędy wież-pierzei (front na ulice) i środek wolny (dziedziniec)
      const l = filtr(kat, 'zg');
      const lo = filtr(kat, 'pz', { klasa: 'w', odmiana: '' });
      obwod(l.length ? l : lo, lo);
      break;
    }
    case 'obwodW': obwod(filtr(kat, 'pz', { klasa: 'w', odmiana: null }).filter((e) => e.odmiana !== 'brama'), filtr(kat, 'pz', { klasa: 'w', odmiana: 'brama' })); break;
    case 'obwodN': obwod(filtr(kat, 'pz', { klasa: 'n', odmiana: null }).filter((e) => e.odmiana !== 'brama'), filtr(kat, 'pz', { klasa: 'n', odmiana: 'brama' })); break;
    case 'handel': {
      // galeria 104 × 78 od −v, rząd handlu przy ulicy od +v
      dodaj(wyb(filtr(kat, 'hg'), 0), 0, -h + 39, 0);
      const l = filtr(kat, 'hz', { odmiana: null }).filter((e) => e.dl <= 50);
      const a = wyb(l, 1), b = wyb(l, 2);
      if (a) dodaj(a, -h + a.dl / 2 + 2, h - a.gl / 2, PI);
      if (b) dodaj(b, h - b.dl / 2 - 2, h - b.gl / 2, PI);
      break;
    }
    case 'sklepy': {
      // sklepiki dookoła, w środku pawilony
      obwod(filtr(kat, 'hs'));
      const pav = filtr(kat, 'hp', { wym: '26x26' });
      dodaj(wyb(pav, 7), -14, 0, PI);
      dodaj(wyb(pav, 8), 14, 0, PI);
      break;
    }
    case 'szereg': {
      // cztery rzędy szeregowców, fronty parami do siebie (ogrody z tyłu)
      const l = filtr(kat, 'sz');
      const gl = l[0]?.gl ?? 23.2;
      const ys = [h - gl / 2, h - gl / 2 - gl - 4, -h + gl / 2 + gl + 4, -h + gl / 2];
      const ks = [PI, 0, PI, 0];
      for (let r = 0; r < 4; r++) {
        let x = -h + 2;
        for (let k = 0; k < 6 && l.length; k++) {
          const cand = l.filter((e) => x + e.dl <= h - 2);
          if (!cand.length) break;
          const e = wyb(cand, 20 + r * 8 + k);
          dodaj(e, x + e.dl / 2, ys[r], ks[r]);
          x += e.dl;
        }
      }
      break;
    }
    default: break;
  }
  return out;
}

/**
 * Układ wycinka. `wycinek` = { dl, vMin, vMax } [j.]; `katalog` — z `katalogZRaportow`; opcje: `ziarno`, `skala`
 * (j. na m modelu), `poziom` (null — z odległości od środka; liczba 1–4 — cały wycinek jednym poziomem), `maska(u, v, bok)`
 * — true: kwartał (środek u, v, bok [j.]) stoi na przeszkodzie i zostaje bez zabudowy.
 * Wynik: { budynki, kwartaly, osiedla, liczby }.
 */
export function ukladRingMiasto(wycinek, katalog, { ziarno = 1, skala = 1, poziom = null, maska = null } = {}) {
  const P = UKLAD_RING_MIASTO;
  const Q = P.kwartal * skala, U = P.ulica * skala, A = P.aleja * skala;
  const osW = P.osiedle * Q + (P.osiedle - 1) * U + A;      // krok osiedla (z aleją)
  const dl = Math.max(0, wycinek.dl);
  const v0 = wycinek.vMin + P.margines * skala;
  const v1 = wycinek.vMax - P.margines * skala;
  const nu = Math.floor((dl + A) / osW);
  const nv = Math.floor((v1 - v0 + A) / osW);
  const u0 = -(nu * osW - A) / 2;
  const vs = v0 + ((v1 - v0) - (nv * osW - A)) / 2;
  const budynki = [];
  const kwartaly = [];
  const osiedla = [];
  const liczby = { poziomy: { 1: 0, 2: 0, 3: 0, 4: 0 }, rodzaje: {}, budynki: 0, zablokowane: 0 };
  const polowa = Math.max(1, dl / 2);
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const ou = u0 + i * osW, ov = vs + j * osW;
      const cu = ou + (osW - A) / 2;
      // poziom: odległość środka osiedla od środka wycinka (wzdłuż) + szum osiedla
      let pz = poziom;
      if (!(pz >= 1 && pz <= 4)) {
        const rho = Math.abs(cu) / polowa + (hasz(ziarno, i, j, 7) - 0.5) * 0.16;
        pz = rho <= P.progi[0] ? 4 : rho <= P.progi[1] ? 3 : rho <= P.progi[2] ? 2 : 1;
      }
      let rodzaj = wybierzWage(RODZAJE_POZIOMU[pz], hasz(ziarno, i, j, 11));
      const osiedle = { i, j, u: cu, v: ov + (osW - A) / 2, poziom: pz, rodzaj, bok: osW - A };
      // rodzina odmian osiedla: model z listy wybiera hasz (osiedle, sól) — wszystkie kwartały osiedla z jednej rodziny
      for (let a = 0; a < P.osiedle; a++) {
        for (let b = 0; b < P.osiedle; b++) {
          const ku = ou + a * (Q + U) + Q / 2;
          const kv = ov + b * (Q + U) + Q / 2;
          // kwartał na przeszkodzie (woda, płyta tranzytu, plac megabudowli — `maska(u, v, bok)` strony) zostaje wolny
          if (maska && maska(ku, kv, Q)) { liczby.zablokowane++; continue; }
          const kId = kwartaly.length;
          const wyb = (lista, sol) => {
            if (!lista || !lista.length) return null;
            const rr = rodziny(lista);
            // rodzina — z osiedla (stała w osiedlu), odmiana w rodzinie — z kwartału
            const rod = rr[Math.floor(hasz(ziarno, i, j, sol, 31) * rr.length)];
            return rod[Math.floor(hasz(ziarno, i, j, a, b, sol, 37) * rod.length)];
          };
          wyb.los = (sol) => hasz(ziarno, i, j, a, b, sol, 41);
          let rod = rodzaj;
          let elem = [];
          for (let g = 0; g < 6 && rod; g++) {
            elem = szablon(rod, katalog, wyb, P.kwartal);
            if (elem.length) break;
            rod = ROD_ZAPAS[rod];
          }
          kwartaly.push({ u: ku, v: kv, bok: Q, ulica: U, poziom: pz, rodzaj: rod || 'pusty', osiedle: osiedla.length, dziedziniec: DZIEDZINIEC.has(rod) });
          liczby.rodzaje[rod || 'pusty'] = (liczby.rodzaje[rod || 'pusty'] || 0) + 1;
          // obrót całego kwartału o π (z haszu) — kwartały osiedla różnią się, styki ulic bez zmian
          const flip = 0;
          for (const el of elem) {
            const x = el.x * skala, y = el.y * skala;
            budynki.push({
              model: el.e.nazwa, u: ku + (flip ? -x : x), v: kv + (flip ? -y : y), kat: el.kat + (flip ? Math.PI : 0),
              dl: el.e.dl * skala, gl: el.e.gl * skala, h: el.e.h * skala,
              ziarno: hasz(ziarno, ku, kv, el.x, el.y, 53), poziom: pz, kwartal: kId
            });
            liczby.poziomy[pz]++;
          }
        }
      }
      osiedla.push(osiedle);
    }
  }
  liczby.budynki = budynki.length;
  liczby.kwartaly = kwartaly.length;
  liczby.osiedla = osiedla.length;
  return { budynki, kwartaly, osiedla, liczby, siatka: { Q, U, A, osW, u0, v0: vs, nu, nv, skala } };
}

/** Narożniki obróconego rzutu budynku (u, v) — test nakładania i obrysu. */
export function naroznikiRzutu(b) {
  const c = Math.cos(b.kat), s = Math.sin(b.kat);
  const hx = b.dl / 2, hy = b.gl / 2;
  return [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => [b.u + x * c - y * s, b.v + x * s + y * c]);
}

/**
 * ZESTAW DEMA: najwyżej `naRodzine` odmian (z1, z2…) z każdej rodziny i bez odmian handlu poza zwykłymi — mniej plików do
 * wczytania i mniej partii (dwie na model: blisko, daleko). Rodzaje kwartałów działają dalej (każdy typ zostaje).
 */
export function katalogDemo(kat, { naRodzine = 2, odmiany = ['', 'brama', 'kluby'] } = {}) {
  const ile = new Map();
  return kat.filter((e) => {
    if (!odmiany.includes(e.odmiana)) return false;
    const n = ile.get(e.rodzina) || 0;
    if (n >= naRodzine) return false;
    ile.set(e.rodzina, n + 1);
    return true;
  });
}

// ============================================================================================================================
// UKŁAD JAK CITY BUILDER (2026-12-14, po uwadze użytkownika „te ładne chciałem” — wygląd strony `dema/budowa-miasta.html`):
// wycinek dzielony na OCZKA 224 × 154 m (siatka miasta city buildera, ulica 26 m), a każde oczko zabudowuje TA SAMA logika co
// strona budowy (`zabudujStrefeBudowy`, style „Terra Nova — nowe” / „Terra Nova — handel”, front na całym obwodzie — jak
// `ukladTerraNovy` w `src/game/cityBuilder/terraNovaMiasta.js`): rząd przy ulicy (pierzeje gięte w narożnikach, odmiany
// tarasowe, narożne, z bramą, cofnięte, ze skrzydłami), w środku elementy głębokie; wariant modelu — `wariantBudynku`
// (sąsiedzi różni), tylko modele ze spisu. Poziom (1–3, jak przekład Terra Novy) maleje od środka wycinka; co piąty rząd oczek
// wzdłuż ringu to ULICA HANDLOWA (oczka handlowe), w środku wycinka także część oczek handlowych z haszu.
export const OCZKA_RING_MIASTO = Object.freeze({ dl: 224, gl: 154, ulica: 26, margines: 50, odmiany: 6, rzadHandlu: 5, handelSrodek: 0.3,
  progi: Object.freeze([0.38, 0.72]) });

/**
 * Układ wycinka z logiki city buildera. `wycinek` = { dl, vMin, vMax } [j.]; opcje: `ziarno`, `skala` (j. na m modelu),
 * `maska(u, v, bok)` (true — oczko na przeszkodzie), `dostepne` (Set nazw modeli), `wysokosci` (Map nazwa → wysokość [m]).
 * Wynik jak `ukladRingMiasto`: { budynki (z `luk` { kappa, yF, xMin, xMax } w metrach modelu dla elementów giętych), kwartaly
 * (oczka: u, v, dl, gl, typ, poziom), osiedla (= oczka), liczby, siatka }.
 */
export function ukladRingCityBuilder(wycinek, { ziarno = 1, skala = 1, maska = null, dostepne = null, wysokosci = null } = {}) {
  const P = OCZKA_RING_MIASTO;
  const zs = ziarno | 0;
  const krokU = (P.dl + P.ulica) * skala, krokV = (P.gl + P.ulica) * skala;
  const dl = Math.max(0, wycinek.dl);
  const v0 = wycinek.vMin + P.margines * skala, v1 = wycinek.vMax - P.margines * skala;
  const nu = Math.floor((dl + P.ulica * skala) / krokU), nv = Math.floor((v1 - v0 + P.ulica * skala) / krokV);
  const u0 = -(nu * krokU - P.ulica * skala) / 2 + (P.dl * skala) / 2;
  const vS = v0 + ((v1 - v0) - (nv * krokV - P.ulica * skala)) / 2 + (P.gl * skala) / 2;
  const elM = ZESTAWY_STREF.mieszkaniowa['terranova-nowe'].elementy, elH = ZESTAWY_STREF.handlowa['terranova-handel'].elementy;
  const lista = (mapa, klocek) => (mapa[klocek] || []).filter((n) => !dostepne || dostepne.has(n));
  const wzorce = new Map();
  const wzorzec = (typ, lv, k) => {
    const klucz = `ring|${typ}|${lv}|${k}`;
    let w = wzorce.get(klucz);
    if (!w) {
      w = zabudujStrefeBudowy({ klucz, typ, poziom: lv, ksztalt: prostokat(0, 0, 0, P.dl, P.gl), front: null, os: [1, 0] },
        { ziarno: zs, styl: typ === 'handlowa' ? 'terranova-handel' : 'terranova-nowe' });
      wzorce.set(klucz, w);
    }
    return w;
  };
  const budynki = [], kwartaly = [];
  const liczby = { poziomy: { 1: 0, 2: 0, 3: 0 }, rodzaje: {}, budynki: 0, zablokowane: 0, bezModelu: 0, oczkaHandlowe: 0, wzorce: 0, modele: 0 };
  const modele = new Set();
  const polowa = Math.max(1, dl / 2);
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const u = u0 + i * krokU, v = vS + j * krokV;
      if (maska && maska(u, v, Math.max(P.dl, P.gl) * skala)) { liczby.zablokowane++; continue; }
      const rho = Math.abs(u) / polowa + (hasz(zs, i, j, 7) - 0.5) * 0.14;
      const lv = rho <= P.progi[0] ? 3 : rho <= P.progi[1] ? 2 : 1;
      const handel = j % P.rzadHandlu === 2 || (lv === 3 && hasz(zs, i, j, 17) < P.handelSrodek);
      const typ = handel ? 'handlowa' : 'mieszkaniowa';
      const k = Math.floor(hasz(zs, i, j, 13) * P.odmiany) % P.odmiany;
      const w = wzorzec(typ, lv, k);
      const kId = kwartaly.length;
      kwartaly.push({ u, v, dl: P.dl * skala, gl: P.gl * skala, bok: P.dl * skala, ulica: P.ulica * skala, poziom: lv, typ, rodzaj: typ, osiedle: kId, dziedziniec: typ === 'mieszkaniowa' });
      liczby.poziomy[lv]++;
      liczby.rodzaje[typ] = (liczby.rodzaje[typ] || 0) + 1;
      if (handel) liczby.oczkaHandlowe++;
      const mapa = handel ? elH : elM;
      w.forEach((q, n) => {
        let war = lista(mapa, q.klocek);
        if (!war.length) war = lista(elM, q.klocek);
        if (!war.length) { liczby.bezModelu++; return; }
        const model = war[wariantBudynku(`o${i},${j}/${n}`, war.length)];
        modele.add(model);
        budynki.push({
          model, u: u + q.x * skala, v: v + q.y * skala, kat: q.obrot,
          dl: q.dl * skala, gl: q.gl * skala, h: (wysokosci?.get(model) ?? 40) * skala,
          ziarno: hasz(zs, i, j, n, 53), poziom: lv, kwartal: kId,
          ...(q.luk && Math.abs(q.luk.kappa) > 1e-7 ? { luk: { kappa: q.luk.kappa, yF: q.luk.yF, xMin: q.luk.xMin, xMax: q.luk.xMax } } : {})
        });
      });
    }
  }
  liczby.budynki = budynki.length;
  liczby.kwartaly = kwartaly.length;
  liczby.osiedla = kwartaly.length;
  liczby.wzorce = wzorce.size;
  liczby.modele = modele.size;
  return { budynki, kwartaly, osiedla: kwartaly, liczby, siatka: { Q: P.dl * skala, U: P.ulica * skala, nu, nv, skala, krokU, krokV } };
}
