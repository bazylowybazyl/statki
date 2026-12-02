// Generator statków 3D — ETAP 1: GNIAZDA systemów i uzbrojenia pancernika Terra Novy (czysty moduł).
//
// Gniazdo = miejsce pod system albo uzbrojenie w układzie okrętu (+X dziób, +Y lewa burta, +Z góra), PRZYPISANE DO MASY:
// wieża stoi na wierzchu swojej masy, system wewnętrzny leży w jej bryle, dysza siedzi na jej ścianie. Z gniazd korzystają
// dalsze etapy: szkielet (wzmocnione pola pod wieże, łoża silników), systemy (źródła i odbiorniki sieci), osprzęt.
//
// ŹRÓDŁA (`zrodlo`):
//  - 'gra'        — dane gry: preset kreatora `hullDesignPreset('bellator')` i markery (karta `.tmp/statki-3d/rozpoznanie/
//                   dane.md`). Preset ma y w dół i opisuje burtę y ≤ 0 → tu Y = −y. Pozycje w j. dla rzutu 612 × 377 —
//                   skalują się z spec.L / spec.W.
//  - 'wzor'       — system jest na obrazie-wzorze, a gra nie ma dla niego pozycji (kopuły = emitery tarcz, działo w osi).
//  - 'propozycja' — systemu nie ma ani w grze, ani na wzorze (kwatery, dysze manewrowe góra / dół, hamujące): miejsce
//                   według tabeli brakujących systemów z `rozpoznanie/wzor.md` § 11.2.
// Gdzie dane gry i obraz-wzór wskazują RÓŻNE miejsca tego samego systemu (reaktor, mostek), gniazdo stoi w miejscu
// z gry, a pole `wzor` niesie miejsce z obrazu — rozstrzygnięcie należy do użytkownika (lista w wyniku etapu).

import { poziomySpec } from '../kontrakt.js';
import { wRzucieMasy, wysokoscGory } from './masy.js';

const WZORZEC_L = 612, WZORZEC_W = 377;

/**
 * Tabela gniazd (j. wzorca 612 × 377, lewa burta: y > 0). Pola:
 *   para: true — gniazdo ma lustro na prawej burcie (id + '-p'); burta: 'P' — tylko prawa burta (pozycja podana dla lewej);
 *   bronTylko: 'P' — para gniazd, ale broń z gry stoi tylko na prawej burcie (lewe gniazdo puste);
 *   masa — id masy lewej burty albo masy w osi; z — 'gora' (wierzch masy), 'os' (z = 0, oś dysz MAIN), 'dol' (spód masy),
 *   'sciana' (środek odsłoniętej ściany nad pokładem) albo liczba poziomu.
 */
const TABELA = [
  // ── systemy z gry
  { typ: 'reaktor', id: 'reaktor', x: -17, y: 0, r: 26, z: 'gora', masa: 'row-osi-1', kier: [0, 0, 1], zrodlo: 'gra',
    wzor: { x: -56, y: 0, masa: 'row-osi-1' },
    uwaga: 'marker gry (−17, 0) wypada w obudowie działa osiowego sprite\'a; na obrazie-wzorze reaktor to walec w klatce 39 j. bliżej rufy' },
  { typ: 'mostek', id: 'mostek', x: -217, y: 0, r: 39, z: 'gora', masa: 'nadb-grzbiet', kier: [0, 0, 1], zrodlo: 'gra',
    wymiar: [78, 40], wzor: { x: -175.5, y: 0, masa: 'nadb-wieza' },
    uwaga: 'strefa mostka gry (78 × 40 j.) leży na rufowym końcu grzbietu i bloku rufowym; wieża na obrazie-wzorze stoi 41 j. bliżej dziobu' },
  { typ: 'zbiornik', id: 'zbiornik', x: -162, y: 0, r: 22.6, z: 'os', masa: 'nadb-grzbiet', kier: [0, 0, 1], zrodlo: 'gra', wewnatrz: true },
  { typ: 'ladownia', id: 'ladownia', x: 95, y: 0, r: 42, z: 'gora', masa: 'row-osi-2', kier: [0, 0, 1], zrodlo: 'gra',
    wymiar: [84, 28], uwaga: 'gra: „rynna grzbietowa” 302 × 39 j. w rowie osi; wzor.md proponuje wrota w skrzydłach burtowych' },
  // ── silniki MAIN (wylot dyszy z markerów gry; kotwica = punkt na rufowej ścianie masy)
  { typ: 'main', id: 'main-wewn', x: -297, y: 58, r: 22, z: 'os', masa: 'rufa-listwa', kier: [-1, 0, 0], zrodlo: 'gra', para: true, kotwica: true },
  { typ: 'main', id: 'main-zewn', x: -266, y: 114, r: 22, z: 'os', masa: 'cwiartka', kier: [-1, 0, 0], zrodlo: 'gra', para: true, kotwica: true },
  // ── dysze manewrowe: boczne z presetu gry, reszta — propozycja (gra jest 2D)
  { typ: 'manewr', id: 'manewr-bok-rufa', x: -221.3, y: 157, r: 5.1, z: 'os', masa: 'cwiartka-polac', kier: [0, 1, 0], zrodlo: 'gra', para: true, kotwica: true },
  { typ: 'manewr', id: 'manewr-bok-dziob', x: 184.1, y: 130.7, r: 5.1, z: 'os', masa: 'zab-polac', kier: [0, 1, 0], zrodlo: 'gra', para: true, kotwica: true },
  { typ: 'manewr', id: 'manewr-gora-rufa', x: -218.8, y: 117, r: 6, z: 'gora', masa: 'cwiartka', kier: [0, 0, 1], zrodlo: 'propozycja', para: true },
  { typ: 'manewr', id: 'manewr-dol-rufa', x: -218.8, y: 117, r: 6, z: 'dol', masa: 'cwiartka', kier: [0, 0, -1], zrodlo: 'propozycja', para: true },
  { typ: 'manewr', id: 'manewr-gora-dziob', x: 288.6, y: 25.6, r: 6, z: 'gora', masa: 'zab-czolo', kier: [0, 0, 1], zrodlo: 'propozycja', para: true },
  { typ: 'manewr', id: 'manewr-dol-dziob', x: 288.6, y: 25.6, r: 6, z: 'dol', masa: 'zab-czolo', kier: [0, 0, -1], zrodlo: 'propozycja', para: true },
  { typ: 'manewr', id: 'manewr-hamulec', x: 303.6, y: 23.5, r: 6, z: 'os', masa: 'zab-czolo', kier: [1, 0, 0], zrodlo: 'propozycja', para: true, kotwica: true },
  // ── działa główne (13 gniazd gry, uzbrojonych 12 × railgun_mk2 — Tempest Ion Mk II)
  { typ: 'bron', id: 'bron-dziob-1', x: 257.2, y: 59.1, r: 8.05, z: 'gora', masa: 'zab-grzbiet', kier: [0, 0, 1], zrodlo: 'gra', para: true, bron: 'railgun_mk2' },
  { typ: 'bron', id: 'bron-dziob-2', x: 234.6, y: 68.8, r: 8.05, z: 'gora', masa: 'zab-grzbiet', kier: [0, 0, 1], zrodlo: 'gra', para: true, bron: 'railgun_mk2' },
  { typ: 'bron', id: 'bron-dziob-3', x: 207.3, y: 80.5, r: 8.05, z: 'gora', masa: 'zab-grzbiet', kier: [0, 0, 1], zrodlo: 'gra', para: true, bron: 'railgun_mk2' },
  { typ: 'bron', id: 'bron-klin', x: 193.7, y: 38.8, r: 8.05, z: 'gora', masa: 'zab-klin', kier: [0, 0, 1], zrodlo: 'gra', para: true, bron: 'railgun_mk2', bronTylko: 'P',
    uwaga: 'gniazdo lewej burty jest w grze puste (13 gniazd głównych, 12 uzbrojonych)' },
  { typ: 'bron', id: 'bron-skrzydlo-1', x: 12.1, y: 127.2, r: 8.05, z: 'gora', masa: 'skrzydlo', kier: [0, 0, 1], zrodlo: 'gra', para: true, bron: 'railgun_mk2' },
  { typ: 'bron', id: 'bron-skrzydlo-2', x: -68.9, y: 127.7, r: 8.05, z: 'gora', masa: 'skrzydlo', kier: [0, 0, 1], zrodlo: 'gra', para: true, bron: 'railgun_mk2' },
  { typ: 'bron', id: 'bron-skrzydlo-3', x: -34.1, y: 137.8, r: 8.05, z: 'gora', masa: 'skrzydlo', kier: [0, 0, 1], zrodlo: 'gra', bron: 'railgun_mk2' },
  // ── działo główne w osi (broń specjalna ramy; gra nie ma markera — miejsce z obudowy na sprite'cie)
  { typ: 'bron', id: 'dzialo-osi', x: -22.2, y: 0, r: 19, z: 'gora', masa: 'row-osi-1', kier: [1, 0, 0], zrodlo: 'wzor', rodzaj: 'special',
    uwaga: 'obudowa działa na wzorze zajmuje to samo miejsce co marker reaktora gry (−17, 0)' },
  // ── obrona punktowa (14 gniazd gry, uzbrojonych 6 × laser_pd_mk1)
  { typ: 'pd', id: 'pd-czolo', x: 288.4, y: 41.5, r: 4.76, z: 'gora', masa: 'zab-czolo', kier: [0, 0, 1], zrodlo: 'gra', para: true },
  { typ: 'pd', id: 'pd-klin', x: 217.8, y: 34.3, r: 4.76, z: 'gora', masa: 'zab-klin', kier: [0, 0, 1], zrodlo: 'gra', para: true },
  { typ: 'pd', id: 'pd-zab', x: 129, y: 135.4, r: 4.76, z: 'gora', masa: 'zab-polac-rufa', kier: [0, 0, 1], zrodlo: 'gra', para: true },
  { typ: 'pd', id: 'pd-nasada', x: 121.2, y: 44.2, r: 4.76, z: 'gora', masa: 'nasada-dziobu', kier: [0, 0, 1], zrodlo: 'gra', burta: 'P' },
  { typ: 'pd', id: 'pd-skrzydlo-1', x: 13.9, y: 171.4, r: 4.76, z: 'gora', masa: 'skrzydlo-polac', kier: [0, 0, 1], zrodlo: 'gra', para: true },
  { typ: 'pd', id: 'pd-skrzydlo-2', x: -104.4, y: 164.3, r: 4.76, z: 'gora', masa: 'skrzydlo-polac', kier: [0, 0, 1], zrodlo: 'gra', para: true },
  { typ: 'pd', id: 'pd-cwiartka', x: -173, y: 113.8, r: 4.76, z: 'gora', masa: 'cwiartka', kier: [0, 0, 1], zrodlo: 'gra', para: true },
  { typ: 'pd', id: 'pd-rufa', x: -271.9, y: 0, r: 4.76, z: 'gora', masa: 'blok-rufy-rufa', kier: [0, 0, 1], zrodlo: 'gra' },
  // ── wyrzutnie (4 gniazda gry: 2 × grad_launcher, 2 × missile_rack)
  { typ: 'rakiety', id: 'rakiety-grad', x: 32.8, y: 55.1, r: 5.49, z: 'gora', masa: 'pas-wewn', kier: [0, 0, 1], zrodlo: 'gra', para: true, bron: 'grad_launcher' },
  { typ: 'rakiety', id: 'rakiety-stojak', x: -100.5, y: 64, r: 5.49, z: 'gora', masa: 'pas-kopuly', kier: [0, 0, 1], zrodlo: 'gra', para: true, bron: 'missile_rack',
    uwaga: 'pozycja gry leży na dużej kopule (10,6 j. od jej środka), a kopuła to emiter tarcz' },
  // ── emitery tarcz: duże kopuły pasa (środek i promień czaszy ze sprite'a: 385 / 255 px, r 38 px)
  { typ: 'tarcza', id: 'tarcza', x: -102.5, y: 53.6, r: 20, z: 'gora', masa: 'pas-kopuly', kier: [0, 0, 1], zrodlo: 'wzor', para: true },
  // ── kwatery załogi: pierwsze piętro nadbudówki, okna na pionowej ścianie dziobowej nad pasem z kopułą (skos ku ćwiartce
  //    jest pochyły — okna na ścianie pionowej; drugi rząd okien wejdzie na skos przy pancerzu)
  { typ: 'kwatery', id: 'kwatery', x: -147.5, y: 40, r: 24, z: 'sciana', masa: 'nadb-bok', kier: [1, 0, 0], zrodlo: 'propozycja', para: true, kotwica: true },
];

/** Punkt wejścia półprostej p + t · k (t > 0) w wielokąt wypukły; null — półprosta go mija. */
function wejscieWObrys(obrys, p, k) {
  let naj = Infinity, punkt = null;
  for (let i = 0, n = obrys.length; i < n; i++) {
    const a = obrys[i], b = obrys[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const m = k[0] * ey - k[1] * ex;
    if (Math.abs(m) < 1e-12) continue;
    const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / m;
    const u = ((a[0] - p[0]) * k[1] - (a[1] - p[1]) * k[0]) / m;
    if (t > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 && t < naj) { naj = t; punkt = [p[0] + k[0] * t, p[1] + k[1] * t]; }
  }
  return punkt;
}

/** Odległość punktu od brzegu wielokąta wypukłego (dodatnia w środku). */
function odBrzegu(obrys, x, y) {
  let d = Infinity;
  for (let i = 0, n = obrys.length; i < n; i++) {
    const a = obrys[i], b = obrys[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const dl = Math.sqrt(ex * ex + ey * ey);
    const v = (ex * (y - a[1]) - ey * (x - a[0])) / dl;
    if (v < d) d = v;
  }
  return d;
}

/**
 * Gniazda pancernika Terra Novy na masach.
 * @param {import('../kontrakt.js').Spec} spec   specyfikacja znormalizowana (ta sama, z której powstały masy)
 * @param {import('../kontrakt.js').Masa[]} masy wynik `masyPancernika(spec).masy`
 * @returns {{ gniazda: import('../kontrakt.js').Gniazdo[], uwagi: string[] }}
 */
export function gniazdaPancernika(spec, masy) {
  const poz = poziomySpec(spec);
  const sx = spec.L / WZORZEC_L, sy = spec.W / WZORZEC_W;
  const poId = new Map(masy.map((m) => [m.id, m]));
  const gniazda = [];
  const uwagi = [];

  function postaw(w, prawa) {
    const s = prawa ? -1 : 1;
    const idMasy = prawa && poId.has(w.masa + '-p') ? w.masa + '-p' : w.masa;
    const masa = poId.get(idMasy);
    if (!masa) throw new Error(`gniazdo „${w.id}”: nie ma masy „${idMasy}”`);
    const x = w.x * sx, y = w.y === 0 ? 0 : w.y * sy * s;
    const r = w.r * sx;
    const zG = wysokoscGory(masa, x, y);
    let z;
    if (w.z === 'gora') z = zG;
    else if (w.z === 'os') z = 0;
    else if (w.z === 'dol') z = masa.zDol;
    else if (w.z === 'sciana') z = (Math.max(poz.zPoklad, masa.zDol) + zG) / 2;
    else z = poz.z(w.z);
    const g = {
      typ: w.typ, id: w.id + (prawa ? '-p' : ''), x, y, z,
      kier: [w.kier[0], w.kier[1] === 0 ? 0 : w.kier[1] * s, w.kier[2]],
      r, masa: idMasy, zrodlo: w.zrodlo,
    };
    if (prawa) g.lustro = w.id;
    if (w.bron && (!w.bronTylko || (w.bronTylko === 'P') === prawa)) g.bron = w.bron;
    if (w.rodzaj) g.rodzaj = w.rodzaj;
    if (w.wewnatrz) g.wewnatrz = true;
    if (w.wymiar) g.wymiar = [w.wymiar[0] * sx, w.wymiar[1] * sy];
    if (w.uwaga) g.uwaga = w.uwaga;
    if (w.wzor) {
      const wm = poId.get(w.wzor.masa);
      const wx = w.wzor.x * sx, wy = w.wzor.y * sy * s;
      g.wzor = { x: wx, y: wy === 0 ? 0 : wy, z: wm ? wysokoscGory(wm, wx, wy) : z, masa: w.wzor.masa };
    }
    if (w.kotwica) {
      // punkt, w którym oś dyszy (od wylotu przeciwnie do kierunku wylotu) wchodzi w masę — nasada silnika / dyszy
      const daleko = 50 + 10 * r;                        // start poza masą: punkt z gry bywa tuż za ścianą albo tuż przed nią
      const p = wejscieWObrys(masa.obrys, [x + g.kier[0] * daleko, y + g.kier[1] * daleko], [-g.kier[0], -g.kier[1]]);
      if (!p) uwagi.push(`gniazdo „${g.id}”: oś dyszy mija masę „${idMasy}”`);
      else g.kotwica = [p[0], p[1], z];
    }
    // sprawdzenie: gniazdo (albo jego kotwica) leży w rzucie i w wysokości swojej masy
    const px = g.kotwica ? g.kotwica[0] : x, py = g.kotwica ? g.kotwica[1] : y;
    if (!wRzucieMasy(masa, px, py, 1e-6)) uwagi.push(`gniazdo „${g.id}”: punkt (${px.toFixed(1)}, ${py.toFixed(1)}) poza rzutem masy „${idMasy}”`);
    else if (z < masa.zDol - 1e-6 || z > wysokoscGory(masa, px, py) + 1e-6) uwagi.push(`gniazdo „${g.id}”: z = ${z.toFixed(1)} poza bryłą masy „${idMasy}”`);
    g.odKrawedzi = Math.round(odBrzegu(masa.obrys, px, py) * 100) / 100;
    gniazda.push(g);
  }

  for (const w of TABELA) {
    if (w.burta !== 'P') postaw(w, false);
    if (w.para || w.burta === 'P') postaw(w, true);
  }
  return { gniazda, uwagi };
}

/** Liczba gniazd według typu. */
export function statystykaGniazd(gniazda) {
  const st = {};
  for (const g of gniazda) st[g.typ] = (st[g.typ] || 0) + 1;
  return st;
}
