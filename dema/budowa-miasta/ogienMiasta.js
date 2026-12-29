// POŻARY BUDYNKÓW — obraz. Kiedy i co się pali, liczy `src/game/cityBuilder/pozaryMiasta.js` (`G.pozary.lista`, reguła `pozary-miasta`),
// ten moduł tylko czyta listę. Płomienie, iskry i dym są wspólne z lasem po lądowaniu: `ogienObraz.js`, `ogienDym.js`.
//
// Ogień wychodzi z prawdziwych okien i dachu modelu (role w wierzchołkach budowli Terra Novy, a w modelach bez ról pionowe ściany).
// Zaczyna się w jednym oknie i idzie po budynku: w górę szybko, w bok wolniej, w dół najwolniej, a dach zajmuje się na końcu. Miejsca,
// które spłonęły pierwsze, pierwsze dogasają. Wszystkie pożary miasta to cztery rysunki: płomienie, iskry, dym i woda z wozów.
import * as THREE from 'three/webgpu';
import { wygnijKierunek, wygnijPunkt } from '../../src/game/cityPlan/giecieBudynkow.js';
import { ISKIER, REKORD, Z_OKNA, buforOgni, klasaTempa, kwady, materialIskier, materialPlomieni, uniformyOgnia } from './ogienObraz.js';
import { oswietlDym, uniformyDymu, utworzDymy } from './ogienDym.js';
import { utworzWode } from './ogienWoda.js';
import { drogaOgnia, kodOsmalenia, kodRuiny, odczytajKod } from './ogienNaScianie.tsl.js';
import { POZARY } from '../../src/game/cityBuilder/pozaryLiczby.js';
import { celujDzialko } from '../../src/game/cityBuilder/agenciPostoj.js';

/** Role ścian, przez które wychodzi ogień (`PALETA_TN` w `materialTn.js`): okna, drzwi, witryny, szkło hal, szyby. Dach ma 6. */
const OKNA = new Set([4, 5, 13, 22, 23, 28, 31]), DACH = 6;
/** Ognie bez budynku: [wysokość bryły, szerokość [m], iskry 0…1, wysokość słupa dymu [m]]. */
export const WOLNE = Object.freeze({ krzak: [4.6, 3.2, 0.3, 26], drzewo: [19, 10, 0.8, 95] });
const PLOMIENI = 3072, SLUPOW = 64, NA_KLATKE = 6000, HISTORIA = 40;
/** Promień słupa dymu u nasady [m]: `r` — pół krótszego boku budynku. */
const promienDymu = r => 3 + 0.19 * Math.min(r, 40);
const plynnie = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const los = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/**
 * Otwory i dach modelu, liczone po kawałku w klatkach (duża wieża ma ponad sto tysięcy trójkątów). Wynik: `okna` [x, y, z, nx, ny, szer, wys],
 * `dach` [x, y, z] w układzie modelu, `h` — wysokość.
 */
export function* otworyModelu(geo) {
  const poz = geo.getAttribute('position'), nor = geo.getAttribute('normal'), rola = geo.getAttribute('_rola'), par = geo.getAttribute('_par'), ind = geo.index;
  if (!geo.boundingBox) geo.computeBoundingBox();
  // Część budowli ma dach z tej samej nawierzchni co taras, więc liczy się każda pozioma płyta w górnej połowie, byle nie podłoga loggii.
  const gorna = geo.boundingBox.max.z * 0.5;
  const n = ind ? ind.count : poz.count, okna = [], dach = [], byly = new Set(), wagi = new Float64Array(40).fill(-1);
  const i3 = [0, 0, 0], P = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  let h = 0;
  for (let t = 0; t + 2 < n; t += 3) {
    if (t && t % (NA_KLATKE * 3) === 0) yield null;
    for (let k = 0; k < 3; k++) { const i = i3[k] = ind ? ind.getX(t + k) : t + k; P[k][0] = poz.getX(i); P[k][1] = poz.getY(i); P[k][2] = poz.getZ(i); }
    const nz = nor.getZ(i3[0]), rr = rola ? Math.round(rola.getX(i3[0])) % 64 : -1, r = rr % 32;
    if (P[0][2] > h) h = P[0][2];
    if (rola ? OKNA.has(r) : Math.abs(nz) < 0.3) {
      // Okno to prostokąt z dwóch trójkątów, a środek najdłuższego boku każdego z nich jest środkiem okna.
      let naj = -1, a = 0;
      for (let k = 0; k < 3; k++) { const q = P[k], s = P[(k + 1) % 3], d = (q[0] - s[0]) ** 2 + (q[1] - s[1]) ** 2 + (q[2] - s[2]) ** 2; if (d > naj) { naj = d; a = k; } }
      const q = P[a], s = P[(a + 1) % 3], x = (q[0] + s[0]) / 2, y = (q[1] + s[1]) / 2, z = (q[2] + s[2]) / 2, klucz = Math.round(x * 4) * 67108864 + Math.round(y * 4) * 8192 + Math.round(z * 4);
      if (naj < 0.5 || byly.has(klucz)) continue;
      byly.add(klucz);
      const wys = Math.max(0.8, Math.abs(Math.max(P[0][2], P[1][2], P[2][2]) - Math.min(P[0][2], P[1][2], P[2][2]))), szer = Math.max(0.8, Math.sqrt(Math.max(0, naj - wys * wys)));
      if (!rola && los(t) > 0.25) continue;
      okna.push(x, y, z, nor.getX(i3[0]), nor.getY(i3[0]), Math.min(szer, 9), Math.min(wys, 6));
    } else if (nz > 0.8 && P[0][2] > 2 && (r === DACH || rr < 32 && P[0][2] > gorna)) {
      // Losowe miejsca na dachu, tym częściej, im większy trójkąt.
      const [A, B, C] = P, pole = Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])) / 2;
      if (pole < 0.6) continue;
      for (let k = 0; k < 40; k++) {
        const w = Math.pow(los(t * 7 + k * 31), 1 / pole);
        if (w <= wagi[k]) continue;
        let u = los(t + k * 3), v = los(t + k * 5 + 1);
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        wagi[k] = w;
        for (let o = 0; o < 3; o++) dach[3 * k + o] = A[o] + (B[o] - A[o]) * u + (C[o] - A[o]) * v;
      }
    }
  }
  return { okna: Float32Array.from(okna), dach: Float32Array.from(dach.filter(Number.isFinite)), h };
}

/**
 * Miejsca ognia budynku w metrach miasta: { n, dane, zrodlo (w modelu), zasieg } po 9 liczb [x, y, z, nx, ny, szer, wys, kiedy 0…1, dach 0/1], od miejsca zapłonu.
 * `b` — budynek (x, y, obrot, luk), `z0` — jego podłoga, `r` — pół krótszego boku, `ziarno` — numer pożaru.
 */
export function miejscaOgnia({ okna, dach, h }, b, z0, r, ziarno) {
  const O = okna.length / 7, D = dach.length / 3, kappa = b.luk?.kappa || 0, yF = b.luk?.yF || 0, c = Math.cos(b.obrot || 0), s = Math.sin(b.obrot || 0), q = [0, 0], kier = [0, 0];
  const lista = [], ileOkien = Math.round(Math.max(18, Math.min(130, 16 + O * 0.12))), ileDachu = Math.round(Math.max(7, Math.min(24, 7 + r * 0.45)));
  // Ognisko: okno w dolnych dwóch trzecich budynku.
  let zrodlo = [0, 0, h * 0.3];
  for (let k = 0; k < 40 && O; k++) { const i = 7 * Math.floor(los(ziarno * 17 + k) * O); zrodlo = [okna[i], okna[i + 1], okna[i + 2]]; if (okna[i + 2] < h * 0.66) break; }
  const droga = (x, y, z) => drogaOgnia(x - zrodlo[0], y - zrodlo[1], z - zrodlo[2]);
  for (let i = 0; i < O; i++) { const o = 7 * i; lista.push([droga(okna[o], okna[o + 1], okna[o + 2]), o, 0]); }
  lista.sort((a, b2) => a[0] - b2[0]);
  const naj = Math.max(1, lista.at(-1)?.[0] ?? h), wybrane = [];
  // Przy ognisku płonie okno przy oknie, dalej coraz rzadziej: pożar to zwarta grupa okien, a nie ogniska rozrzucone po ścianie.
  const N = Math.min(ileOkien, O), kawalek = k => Math.max(k, Math.floor(O * Math.pow(k / N, 1.9)));
  for (let k = 0; k < N; k++) {
    const od = kawalek(k), dok = Math.max(od + 1, kawalek(k + 1));
    wybrane.push(lista[k === 0 ? 0 : od + Math.floor(los(ziarno * 31 + k) * (dok - od))]);
  }
  for (let k = 0; k < Math.min(ileDachu, D); k++) wybrane.push([0, 3 * k, 1]);
  const dane = new Float32Array(wybrane.length * 9);
  wybrane.forEach(([d, o, naDachu], k) => {
    const T = naDachu ? dach : okna, x = T[o], y = T[o + 1], z = T[o + 2];
    wygnijPunkt(x, y, kappa, yF, q);
    if (naDachu) kier[0] = kier[1] = 0; else wygnijKierunek(okna[o + 3], okna[o + 4], kappa, x, kier);
    dane.set([b.x + q[0] * c - q[1] * s, b.y + q[0] * s + q[1] * c, z0 + z, kier[0] * c - kier[1] * s, kier[0] * s + kier[1] * c,
      naDachu ? 0 : okna[o + 5], naDachu ? 0 : okna[o + 6], naDachu ? Math.min(0.9, 0.3 + 0.5 * droga(x, y, z) / naj) : 0.86 * d / naj, naDachu], 9 * k);
  });
  return { n: wybrane.length, dane, zrodlo, zasieg: naj, h };
}

/**
 * `atlasy` — z `wczytajOgien`, `partie` — `budynki.partie`, `podloga(b, P)` — wysokość podłogi budynku w partii `P`,
 * `osmal(id, kod)` — osmalenie w rekordzie budynku (`budynki.ustawPozar`), null po naprawie, `wysokosc(x, y)` — grunt miasta [m].
 * Zwraca { grupa, klatka(stan), rozgrzewka(), stats() }. Grupa jedzie razem z miastem.
 */
export function utworzOgienMiasta({ atlasy, partie, podloga, osmal = null, wysokosc = () => 0 }) {
  // Na ścianie nakłada się kilkadziesiąt płomieni, więc każdy świeci słabiej: przy pełnej sile pożar z bliska był białą plamą.
  const U = uniformyOgnia(); U.moc.value = 0.66;
  const D = uniformyDymu(), ognie = buforOgni(PLOMIENI, 'ognieMiasta'), F = ognie.atrybut.array, grupa = new THREE.Group();
  grupa.name = 'Pożary miasta';
  const dymy = utworzDymy(atlasy.dym, SLUPOW, U, D, 'dym miasta'), plomienie = kwady(materialPlomieni(atlasy.plomien, ognie.wezel, U, 'miasto', 1, dymy.przezDym)), iskry = kwady(materialIskier(ognie.wezel, U, 'iskry miasta')), woda = utworzWode(U, D);
  dymy.mesh.renderOrder = 20; plomienie.renderOrder = 21; iskry.renderOrder = 22; woda.mesh.renderOrder = 23;
  for (const o of [dymy.mesh, plomienie, iskry, woda.mesh]) { o.visible = false; grupa.add(o); }
  const modele = new Map(), pozary = new Map(), swiatla = [];
  let n = 0, rewizja = 0, zegar = null;

  const partiaBudynku = id => { for (const P of partie.values()) if (P.lista.has(id)) return P; return null; };
  /** Otwory modelu z pamięci albo kawałek liczenia. `null` — jeszcze nie gotowe. */
  function otwory(P) {
    let m = modele.get(P.nazwa);
    if (!m) modele.set(P.nazwa, m = { praca: otworyModelu((P.bliska ?? P).geo), wynik: null });
    if (!m.wynik) { const q = m.praca.next(); if (q.done) { m.wynik = q.value; m.praca = null; } }
    return m.wynik;
  }
  function nowy(p, t) {
    const historia = new Float32Array(HISTORIA).fill(p.sila);
    // Pożar wczytany z zapisu stoi od razu w swoim miejscu, świeży narasta od iskry.
    const trwa = t - p.od > 3;
    return { nr: p.nr, id: p.id, sila: trwa ? p.sila : 0, front: trwa ? czolo(p) : 0, miejsca: null, historia, krokHistorii: Math.floor(t), srodek: [p.x, p.y, 0], szczyt: 0, wozy: 0, gasza: [], zgasl: p.faza === 'slad' ? p.t : null, tli: 0 };
  }
  /** Jak daleko po budynku doszedł ogień 0…1. */
  const czolo = p => Math.min(1, 0.035 + Math.max(Math.pow(p.spalone, 0.8) * 1.1, Math.pow(p.sila, 1.4) * 0.5));

  function plomien(x, y, z, wys, szer, sila, ziarno, zar, px, py, sadza, ile) {
    if (n >= PLOMIENI) return;
    const o = n++ * REKORD * 4;
    F[o] = x; F[o + 1] = y; F[o + 2] = z; F[o + 3] = wys; F[o + 4] = szer; F[o + 5] = sila; F[o + 6] = ziarno; F[o + 7] = zar; F[o + 8] = px; F[o + 9] = py; F[o + 10] = sadza; F[o + 11] = ile;
  }

  function budynek(p, Q, t, dt, wiatr, r) {
    // Między krokami gospodarki siła dochodzi do nowej wartości, więc ogień nie skacze.
    Q.sila += (p.sila - Q.sila) * (1 - Math.exp(-dt * 1.4));
    if (p.sila > 0) { Q.front = Math.max(Q.front, Math.min(czolo(p), Q.front + dt * 0.06)); Q.zgasl = null; } else if (Q.zgasl === null) Q.zgasl = t;
    Q.wozy += ((p.wozy > 0 ? 1 : 0) - Q.wozy) * (1 - Math.exp(-dt * 0.8));
    while (Q.krokHistorii < t) { Q.krokHistorii++; Q.historia[Q.krokHistorii % HISTORIA] = Q.sila; }
    const { n: ile, dane } = Q.miejsca;
    (Q.moce ??= new Float32Array(ile)).fill(0);
    // Dym rusza znad najwyższego z mocnych płomieni (okno, które dopiero się zajmuje, jeszcze go nie podnosi) i przed ścianą, a nie w środku muru.
    const mocne = 0.6 * (Q.naj ?? 0), odSciany = 1.5 + 0.85 * promienDymu(r);
    let razem = 0, sx = 0, sy = 0, szczyt = 0, swieci = 0, naj = 0;
    if (Q.sila > 0.004) for (let k = 0; k < ile; k++) {
      const o = 9 * k, kiedy = dane[o + 7], naDachu = dane[o + 8] > 0.5;
      const zajete = k === 0 ? 1 : plynnie(kiedy - 0.02, kiedy + 0.12, Q.front), dopala = 1 - 0.8 * plynnie(kiedy + 0.4, kiedy + 0.95, p.spalone);
      const e = zajete * dopala * Math.min(1, Math.pow(Q.sila, 0.7) * 1.15) * (0.82 + 0.18 * Math.sin(t * 0.9 + k * 2.3));
      if (e < 0.02) continue;
      Q.moce[k] = e;
      const l = los(p.nr * 13 + k), l2 = los(p.nr * 29 + k * 7), nx = dane[o + 3], ny = dane[o + 4];
      // Płomień z okna trzyma proporcje zapisu (wysoki na dwie szerokości): rozciągnięty w pionie wygląda jak spadająca kropla.
      const wys = naDachu ? (7 + 9 * e) * (0.75 + 0.55 * l) * Math.min(1.4, 0.75 + r / 50) : (4.6 + 5.4 * e) * (0.75 + 0.55 * l) * (0.8 + 0.09 * dane[o + 6]), szer = naDachu ? wys * (0.5 + 0.16 * l2) : Math.min(9.5, Math.max(wys * (0.46 + 0.12 * l2), dane[o + 5] * 1.5));
      // Przy ścianie wiatr jest słabszy niż nad dachem, a każdy płomień bierze go trochę inaczej.
      const odWiatru = wys * (naDachu ? 0.04 : 0.008 + 0.022 * l2);
      const x = dane[o] + nx * 0.6, y = dane[o + 1] + ny * 0.6, z = dane[o + 2] - (naDachu ? 0.3 : dane[o + 6] * 0.5 + 0.08 * wys);
      // Z okna płomień wychodzi na zewnątrz i dopiero tam idzie w górę. Tempo z wysokości przy pełnej sile, więc nie zmienia się w trakcie.
      plomien(x, y, z, wys, szer, e, l * 0.999 + klasaTempa(naDachu ? 16 * (0.75 + 0.55 * l) : 10 * (0.75 + 0.55 * l)), 0.68 + 0.13 * l2, nx * (1.3 + 0.16 * wys) + wiatr.x * odWiatru, ny * (1.3 + 0.16 * wys) + wiatr.y * odWiatru, naDachu ? 0.9 : Z_OKNA + 0.9, (naDachu ? 0.75 : 0.3) * e);
      razem += e; sx += (dane[o] + nx * odSciany) * e; sy += (dane[o + 1] + ny * odSciany) * e; naj = Math.max(naj, e); if (e >= mocne) szczyt = Math.max(szczyt, z + wys * 0.35); swieci += e * (naDachu ? 2.2 : 1);
    }
    Q.naj = naj;
    // Pierwszy płomień stawia dym od razu na swoim miejscu, potem środek ognia przesuwa się powoli.
    if (razem > 0) { const w = Q.ruszyl ? 1 - Math.exp(-dt * 1.2) : 1; Q.ruszyl = true; Q.srodek[0] += (sx / razem - Q.srodek[0]) * w; Q.srodek[1] += (sy / razem - Q.srodek[1]) * w; Q.szczyt += (szczyt - Q.szczyt) * w; }
    if (swieci > 0.05) swiatla.push({ x: Q.srodek[0], y: Q.srodek[1], z: Q.szczyt, r: Math.min(98, 28 + 6.5 * Math.sqrt(swieci) + 0.8 * r), moc: Math.min(26, 1.6 * swieci) * (0.88 + 0.12 * Math.sin(t * 7.1 + p.nr) * Math.sin(t * 4.3 + p.nr * 2)) });
    dym(p, Q, t, wiatr, r);
    if (osmal) osmal(p.id, sciany(p, Q, t));
  }
  /**
   * Woda: każdy wóz przy tym pożarze leje w płonące okno po swojej stronie, najsilniejsze w zasięgu. Cel zmienia się dopiero, gdy okno
   * zgaśnie, a strumień przechodzi do nowego płynnie, jak kierowane działko.
   */
  function gaszenie(p, Q, dt, wozy) {
    for (const w of wozy) {
      if (w.pozar !== p.nr) continue;
      let G = Q.gasza.find(g => g.klucz === w.numer);
      if (!G) Q.gasza.push(G = { klucz: w.numer, ziarno: los(w.numer), k: -1, x: 0, y: 0, z: 0, sila: 0, jest: 0, leci: false });
      G.jest = rewizja; G.wx = w.dysza[0]; G.wy = w.dysza[1]; G.wz = (Number.isFinite(w.z) ? w.z : wysokosc(w.x, w.y)) + w.dysza[2];
      if (G.k < 0 || !(Q.moce[G.k] > 0.05)) {
        let naj = 0; G.k = -1;
        for (let k = 0; k < Q.miejsca.n; k++) {
          const o = 9 * k, D9 = Q.miejsca.dane, dx = D9[o] - G.wx, dy = D9[o + 1] - G.wy, l = Math.sqrt(dx * dx + dy * dy) + 1, przodem = D9[o + 8] > 0.5 ? 0.35 : -(D9[o + 3] * dx + D9[o + 4] * dy) / l;
          const ocena = Q.moce[k] * Math.max(0, przodem + 0.15) / (1 + Math.max(0, D9[o + 2] - G.wz - 38) * 0.06);
          if (ocena > naj) { naj = ocena; G.k = k; }
        }
      }
      const jest = G.k >= 0 && Q.sila > 0.01, o = 9 * Math.max(0, G.k), D9 = Q.miejsca.dane, u = G.sila ? 1 - Math.exp(-dt * 0.9) : 1;
      let trafia = false;
      if (jest) {
        G.x += (D9[o] - G.x) * u; G.y += (D9[o + 1] - G.y) * u; G.z += (Math.min(D9[o + 2], G.wz + 46) - G.z) * u;
        // Lufa obraca się ku oknu już wtedy, gdy załoga wysiada. Woda idzie z jej wylotu, więc miejsce działka czytam dopiero po obrocie.
        trafia = !w.os || celujDzialko(w, dt, G.x, G.y); G.wx = w.dysza[0]; G.wy = w.dysza[1];
      }
      // Woda rusza, gdy lufa patrzy w okno. Potem nie przerywa: przy zmianie okna strumień przesuwa się razem z lufą.
      G.leci = w.leje && jest && (G.leci || trafia);
      G.sila = Math.max(G.leci ? 0.02 : 0, G.sila + ((G.leci ? 1 : 0) - G.sila) * (1 - Math.exp(-dt * (G.leci ? 1.6 : 3)))); if (!G.leci && G.sila < 0.02) G.sila = 0;
    }
    for (let i = Q.gasza.length - 1; i >= 0; i--) {
      const G = Q.gasza[i];
      // Wóz odjechał: strumień opada w chwilę.
      if (G.jest !== rewizja) { G.sila *= Math.exp(-dt * 3); if (G.sila < 0.03) { Q.gasza.splice(i, 1); continue; } }
      woda.strumien(G.wx, G.wy, G.wz, G.x, G.y, G.z, G.sila, G.ziarno);
    }
  }
  /** Osmalenie ścian: idzie za czołem ognia, w naprawie schodzi pod jej koniec, a ruina to szkielet, który drukarki odbudowują od dołu. */
  function sciany(p, Q, t) {
    if (p.ruina && p.faza !== 'dogaszanie') return kodRuiny(p.faza === 'odbudowa' ? p.postep : 0, Q.miejsca.h);
    const naprawa = p.faza === 'slad' ? plynnie(0.4, 1, (t - p.t) / (POZARY.po.naprawa + POZARY.po.naprawaSpalone * p.spalone)) : 0;
    return kodOsmalenia({ zrodlo: Q.miejsca.zrodlo, zasieg: Q.miejsca.zasieg, front: Q.front * (1 - naprawa), pali: Q.sila > 0.02 });
  }

  /** Płonący krzak albo drzewo: jeden płomień i cienki dym. `o` — { x, y, z, rodzaj, sila 0…1, nr }. */
  function wolny(o, t, wiatr) {
    const [wys, szer, ile, slup] = WOLNE[o.rodzaj], nr = o.nr ?? Math.round(o.x * 7 + o.y * 13), l = los(nr), s = o.sila;
    if (!(s > 0.02)) return;
    plomien(o.x, o.y, o.z, wys * (0.8 + 0.4 * l), szer * (0.85 + 0.3 * los(nr + 5)), s, l * 0.999 + klasaTempa(wys), 0.86, wiatr.x * 0.035 * wys, wiatr.y * 0.035 * wys, 0.7, ile);
    swiatla.push({ x: o.x, y: o.y, z: o.z + wys * 0.25, r: 8 + wys * 2.4, moc: 0.32 * wys * s * (0.88 + 0.12 * Math.sin(t * 7.3 + nr)) });
    dymy.slup({ x: o.x, y: o.y, z: o.z + wys * 0.35, r0: szer * 0.3, wzlot: slup * (0.8 + 0.4 * l), zycie: 7 + 0.06 * slup, wznosi: 5, rosnie: 0.18, wiatr, t, nr, sila: () => s, gestosc: 0.55, jasny: u01 => 0.12 + 0.4 * u01, blask: s, faluje: 0.08 });
  }
  /** Słup nad budynkiem: gęsty i ciemny przy pełnym ogniu, z wozem jaśnieje od pary, po ugaszeniu snuje się coraz słabiej. */
  function dym(p, Q, t, wiatr, r) {
    const tli = Q.zgasl === null || p.faza === 'odbudowa' ? 0 : 0.3 * Math.min(1, p.spalone * 2.5) * Math.exp(-(t - Q.zgasl) / 55), mocny = Math.max(Q.najsilniej = Math.max(Q.sila, (Q.najsilniej ?? 0)), 0.15);
    const dawniej = wiek => { const i = Math.min(HISTORIA - 2, Math.max(0, wiek + Q.krokHistorii - t)), k = Math.floor(i), h = n => Q.historia[((Q.krokHistorii - n) % HISTORIA + HISTORIA) % HISTORIA]; return Math.max(h(k) + (h(k + 1) - h(k)) * (i - k), tli); };
    // Mały dom dymi niżej niż wieżowiec.
    const r0 = promienDymu(r), wzlot = (90 + 220 * mocny) * (0.6 + 0.4 * Math.min(1, r / 25));
    dymy.slup({ x: Q.srodek[0], y: Q.srodek[1], z: Q.szczyt + 0.5, r0, bieg: 25 / r0, wzlot, zycie: 30, wznosi: 12.5, rosnie: 0.17, wiatr, t, nr: p.nr,
      sila: dawniej, gestosc: 1.15, jasny: (u01, S) => 0.04 + 0.34 * plynnie(0, 0.9, u01) + 0.42 * Q.wozy + (tli > S * 0.99 ? 0.3 : 0), blask: Math.min(1, Q.sila * 1.5) });
  }

  /**
   * Co klatkę. `lista` — `G.pozary.lista`, `wolne` — ognie bez budynku (`WOLNE`), `wozy` — gaszące
   * wozy ruchu ulic (`agenci.gasza`, opis w `agenciPostoj.js`), `t` — czas gospodarki [s], `dt` — krok czasu gry (0 w pauzie), `oko` — kamera w metrach miasta, `slonce` — kierunek
   * światła w osiach miasta, `noc` — mnożnik nocy, `dzien` 0…1, `mgla` — [r, g, b, gęstość], `wiatr` — { x, y } [m/s].
   */
  function klatka({ lista, wolne = null, wozy = null, t: krokowy, dt, oko, slonce, noc, dzien, mgla, wiatr }) {
    // Gospodarka liczy co pełną sekundę, więc jej zegar stoi i skacze. Ogień ma własny, płynny, który trzyma się jej z dokładnością do sekundy.
    const t = zegar = zegar === null || Math.abs(zegar + dt - krokowy) > 1.5 ? krokowy : zegar + dt;
    n = 0; swiatla.length = 0; rewizja++;
    if (!lista?.length && !wolne?.length && !pozary.size) { if (plomienie.visible || dymy.mesh.visible) zgas(); return; }
    // Godzina gry mieści się w dokładności liczby na karcie, a przeskok pętli raz na godzinę ginie w ogniu.
    U.czas.value = t % 4096; U.dzien.value = dzien * noc.y; D.slonce.value.copy(slonce); oswietlDym(D, U, slonce.z, noc, mgla);
    dymy.zacznij(); woda.zacznij();
    for (const p of lista ?? []) {
      let Q = pozary.get(p.nr);
      if (!Q) pozary.set(p.nr, Q = nowy(p, t));
      Q.rewizja = rewizja;
      // Dom, który w trakcie pożaru dostał inny model (rezydencja), ma inne okna.
      if (Q.miejsca && !Q.partia.lista.has(p.id)) Q.miejsca = Q.moce = null;
      if (!Q.miejsca) {
        const P = partiaBudynku(p.id), m = P && otwory(P);
        if (!m) continue;
        Q.partia = P;
        const b = P.lista.get(p.id), z0 = podloga(b, P);
        Q.miejsca = miejscaOgnia(m, b, z0, p.r, p.nr); Q.srodek = [p.x, p.y, z0 + m.h * 0.6]; Q.szczyt = Q.miejsca.n ? Q.miejsca.dane[2] : z0 + m.h * 0.5;
      }
      budynek(p, Q, t, dt, wiatr, p.r);
      if (wozy?.length || Q.gasza.length) gaszenie(p, Q, dt, wozy ?? []);
    }
    for (const [nr, Q] of pozary) if (Q.rewizja !== rewizja) { pozary.delete(nr); osmal?.(Q.id, null); }
    if (wolne) for (const o of wolne) wolny(o, t, wiatr);
    dymy.zakoncz(oko.x, oko.y, oko.z); woda.zakoncz();
    plomienie.geometry.instanceCount = n; iskry.geometry.instanceCount = n * ISKIER; plomienie.visible = iskry.visible = n > 0;
    if (n) { ognie.atrybut.clearUpdateRanges(); ognie.atrybut.addUpdateRange(0, n * REKORD * 4); ognie.atrybut.needsUpdate = true; }
  }
  function zgas() { n = 0; swiatla.length = 0; plomienie.visible = iskry.visible = woda.mesh.visible = false; dymy.zgas(); if (osmal) for (const Q of pozary.values()) osmal(Q.id, null); pozary.clear(); }
  /** Na czas kompilacji strony. */
  function rozgrzewka() {
    for (const o of [plomienie, iskry, dymy.mesh, woda.mesh]) { o.visible = true; o.geometry.instanceCount = 2; }
    return () => { plomienie.geometry.instanceCount = iskry.geometry.instanceCount = woda.mesh.geometry.instanceCount = 0; zgas(); };
  }
  /** Do testów i narzędzi: rekordy płomieni, cele strumieni wody i odczyt osmalenia. */
  const rekordy = () => F;
  const cele = () => [...pozary.values()].flatMap(Q => Q.gasza.map(({ x, y, z, sila }) => ({ x, y, z, sila })));
  return { grupa, klatka, zgas, rozgrzewka, swiatla, rekordy, cele, dymy, kody: { odczytajKod }, U, D, stats: () => ({ pozarow: pozary.size, plomieni: n, dymow: dymy.liczba, strumieni: woda.liczba, modeli: modele.size, swiatel: swiatla.length }) };
}
