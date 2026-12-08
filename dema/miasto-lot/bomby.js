// Lot Bellatorem nad miastem — BOMBY: atomowa i plazmowa (zlecenie użytkownika 2026-12-06: „ogromny wybuch niszczący
// od środka z falą uderzeniową — coś jak wybuch atomowy”, „kompletnie nowa bomba nuklearna, a inna plazmowa”).
//
// DOSTARCZENIE: bomba spada z luku pod kadłubem (prędkość okrętu + opad), po chwili silnik ślizgu prowadzi ją łukiem
// do punktu pod kursorem (`torBomby`, krzywa Hermite'a, wejście z góry) — smuga dymu, światło pozycyjne (atom czerwone,
// plazma błękitne). Atomowa wybucha w powietrzu (170 m nad gruntem pod celem), plazmowa przy styku.
//
// FIZYKA (`bombyFala.js`, `zniszczenia.falaWybuchu` / `kulaWybuchu`): front fali r(t) idzie pierścieniami — co klatkę
// pierścień, który front przeszedł; atom: budynek, który kula ognia zakrywa CAŁY (od gruntu po dach, brzeg rzutu do
// `rPara`), wyparowuje — front dochodzi do środka szybciej niż kula rośnie, więc taki budynek czeka na kulę
// (`paraAtomu`, odłożenie w `falaWybuchu`); wysoka wieża, której kula nie zakryje, i reszta przewracają się NA
// ZEWNĄTRZ od epicentrum w całości (solver — budynki w kadrze od najbliższych, w budżecie puli węzłów; reszta bez
// solvera — `przewrotyDalekie.js`); plazma tnie kulą (krater w solverze rosnący z kulą — budynek na brzegu zostaje
// z wyciętym kawałkiem).
//
// OBRAZ (`efektyDymu.js`, `bombyObraz.js`) — dwa różne przebiegi:
//  - ATOM: błysk (cały kadr), kula ognia rośnie, wrze i unosi się, stygnie w dym — czapa grzyba (kłęby z żarem od
//    środka), trzon pyłu wciągany z gruntu, PYŁ FALI toczący się po gruncie za frontem, fala w powietrzu i na gruncie
//    jako SAMA REFRAKCJA, światło kuli na fasadach, pogorzelisko z tlącymi się plamami.
//  - PLAZMA: implozja (soczewka do środka, rosnący punkt), błękitny błysk, kula plazmy rośnie w ułamek sekundy, trzyma
//    się z wyładowaniami (łuki do gruntu i dachów), zapada się z drugim błyskiem; zostaje szklisty krater ze stopioną
//    skałą i para; fala krótsza i ostrzejsza (refrakcja).
// Bez alokacji w klatce (bomby i łuki w pulach), los z ziarna.
import * as THREE from 'three/webgpu';
import { BOMBY, promienFrontu, silaFali, wybierzDoSolvera, torBomby, punktToru, kulaZakrywa } from './bombyFala.js';
import { los } from './efektyDymu.js';

/** Dodatki obrazu bomb (strojenie po kadrach). Promienie [m], czasy [s]. */
export const OBRAZ_FALI = Object.freeze({
  atom: Object.freeze({
    kula: 290, rosnie: 0.12, wznoszenie: 230, ognia: 4.0,
    paraDo: 0.4,                          // kula rośnie do ~0,35 s, potem się unosi: niezakryty do tej chwili — przewrót
    swiatlo: Object.freeze({ moc: 1.6e6, zasieg: 6000 }),
    slad: Object.freeze({ R: 560 }),
    krater: Object.freeze({ r: 140, g: 0.16, w: 0.05, zar: 0.6 }),
    falaPow: Object.freeze({ v: 2600, wyk: 0.75, szer: 55, sila: 26, czas: 1.4 }),
    falaGrunt: Object.freeze({ szer: 70, sila: 15 }),
    pylFali: Object.freeze({ naKm: 7, maks: 22 }),
  }),
  plazma: Object.freeze({
    implozja: 0.16, rosnie: 0.28, trzyma: 0.6, zapada: 0.24,
    swiatlo: Object.freeze({ moc: 1.1e6, zasieg: 4500 }),
    slad: Object.freeze({ R: 430 }),
    krater: Object.freeze({ r: 205, g: 0.34, w: 0.09, zar: 1 }),
    falaGrunt: Object.freeze({ szer: 38, sila: 20 }),
    pylFali: Object.freeze({ naKm: 4, maks: 14 }),
    luki: Object.freeze({ co: 0.045, ile: [3, 7], od: 0.2, do: 2.6 }),
  }),
});

/** Przeładowanie bomby tego rodzaju [s]. */
export const PRZELADOWANIE_BOMBY = 1.2;
/**
 * Budżet węzłów pobudek solvera na klatkę (fala bomby budzi dziesiątki budynków; pobudka to zapis węzłów szablonu
 * w pulę — kilkanaście naraz dawało skok kilkudziesięciu ms CPU): wybrane ponad budżet czekają w kolejce bomby.
 */
export const POBUDKI_NA_KLATKE = 24000;

/**
 * o: { zn (zniszczenia — opcjonalnie), efekty (`efektyDymu.js`), obraz (`bombyObraz.js`), dalekie (`przewrotyDalekie.js`
 * — opcjonalnie), kratery (`krateryGruntu.js` — krater w epicentrum; opcjonalnie) }. Wynik: { zrzuc(rodzaj, cel, okret), klatka(dt, kamera, renderer), odbuduj(), aktywne, stats() }.
 */
export function utworzBomby({ zn = null, efekty, obraz, dalekie = null, kratery = null }) {
  const losuj = los(20261206);
  const bomby = [];
  const stat = { zrzucone: 0, wybuchy: 0, para: 0, solver: 0, dalekie: 0, wyciete: 0, kleby: 0, kolejka: 0, zamrozone: 0 };
  const gotowa = { atom: 0, plazma: 0 };
  let id = 0, zegar = 0, zamrozT = 0;
  const strefy = [];               // świeże wybuchy: { x, y, r (zasięg przewrotów + zapas), t } — zamrażanie gruzu
  const out = { para: [], solver: [], dalekie: [], wyciecie: [], kolejka: [] };
  const outQ = { para: [], solver: [], dalekie: [], wyciecie: [] };
  const _p = [0, 0, 0, 0, 0, 0];
  const wybranych = new Set();

  /**
   * Zrzut bomby `rodzaj` ('atom' | 'plazma') w punkt `cel` [x, y, z] z okrętu `okret` { x, y, z, vx, vy, vz }.
   * Zwraca bombę albo null (przeładowanie).
   */
  function zrzuc(rodzaj, cel, okret) {
    const B = BOMBY[rodzaj];
    if (!B || !cel || zegar < gotowa[rodzaj]) return null;
    gotowa[rodzaj] = zegar + PRZELADOWANIE_BOMBY;
    // punkt wybuchu: atom w powietrzu nad gruntem pod celem (wyżej, gdy cel wyżej), plazma przy styku
    const cz = Math.max(0, cel[2]);
    const punkt = rodzaj === 'atom' ? [cel[0], cel[1], Math.max(B.wysokosc, cz + 60)] : [cel[0], cel[1], cz];
    const tor = torBomby([okret.x, okret.y, okret.z], [okret.vx || 0, okret.vy || 0, okret.vz || 0], punkt, B);
    const b = {
      id: ++id, rodzaj, B, F: OBRAZ_FALI[rodzaj], tor, t: 0, faza: 'lot', tw: 0, punkt, g: [punkt[0], punkt[1], 0],
      slad: efekty.slad(1.4, 9, 3.2, 0.42, 0.78, 0.78, 0.8, 0.5, 9), rDone: 0, kula: null, slad3: null, luki: [], lukiT: 0, kolejka: [],
      kulaR: 0, ciecieR: 0, x: tor.p0[0], y: tor.p0[1], z: tor.p0[2], kier: [0, 0, -1], ziarno: losuj(),
    };
    bomby.push(b);
    stat.zrzucone++;
    return b;
  }

  /** Wybuch: wybór budynków do solvera (w kadrze, od najbliższych, w budżecie puli), obiekty obrazu. */
  function wybuch(b, kamera) {
    b.faza = 'wybuch';
    b.tw = 0;
    stat.wybuchy++;
    // kula ognia teraz (promień, środek nad gruntem — `klatkaAtomu`) i w pełnym rozmiarze (wzór promienia: F.kula + 15)
    b.kR = 0; b.kZ = b.punkt[2]; b.kRMaks = b.F.kula + 15; b.czekaPara = false;
    strefy.push({ x: b.g[0], y: b.g[1], r: b.B.rPrzewrot + 400, t: zegar });
    efekty.koniecSladu(b.slad);
    if (zn) {
      const C = zn.ZNISZCZENIA.pojemnosc;
      const kand = [];
      const v = new THREE.Vector3();
      for (const k of zn.katalog) {
        const d = Math.hypot(k.x - b.g[0], k.y - b.g[1]);
        if (d > b.B.rPrzewrot + k.r || k.stan !== 'spi') continue;
        if (b.rodzaj === 'atom' && paraAtomu(b, k, d) > 0) continue;     // wyparuje pod kulą — bez miejsca w solverze
        const sz = zn.szablony.get(k.plik);
        v.set(k.x, k.y, k.h * 0.4).project(kamera);
        kand.push({ id: k.id, d, n: sz ? sz.w.n : 0, wKadrze: Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.05 });
      }
      wybierzDoSolvera(kand, Math.max(0, b.B.zapasSolver * C - zn.stats().wezly * 0.5), wybranych);
      b.solver = new Set(wybranych);
      // argumenty fali raz na wybuch (pierścień [rOd, rDo) zmienia się co klatkę)
      const solver = b.solver;
      b.argsFali = {
        id: b.id, x: b.g[0], y: b.g[1], z: b.punkt[2], rOd: 0, rDo: 0, rPara: 0, kula: b.B.kula, kulaTeraz: 0,
        sila: (d) => silaFali(d, b.B), doSolvera: (k) => solver.has(k.id), maxKlasa: 2,
        paraStan: b.rodzaj === 'atom' ? (k, d) => paraAtomu(b, k, d) : null, rCzeka: b.rodzaj === 'atom' ? b.B.rPara : 0,
      };
    }
    const ob = obraz;
    if (b.rodzaj === 'atom') {
      b.kula = ob.kulaOgnia();
      if (b.kula) { b.kula.userData.ziarno = b.ziarno; b.kula.userData.t = 0; }
    } else {
      b.kula = ob.kulaPlazmy();
      if (b.kula) { b.kula.userData.ziarno = b.ziarno; b.kula.userData.t = 0; b.kula.scale.setScalar(1e-3); }
    }
  }

  const _kat = (x) => x * Math.PI * 2;
  /**
   * Pył toczony przez front fali: kłęby na okręgu r przy gruncie, lecą na zewnątrz i zwalniają. Liczba: `naKm` kłębów na
   * km obwodu na każde 100 m drogi frontu (atom 7: ~450 kłębów na całą falę).
   */
  function pylFrontu(b, r, dr, sila) {
    const F = b.F.pylFali;
    const n = Math.min(F.maks, Math.floor(F.naKm * (2 * Math.PI * r / 1000) * (dr / 100) + losuj()));
    for (let i = 0; i < n; i++) {
      const a = _kat(losuj()), c = Math.cos(a), s = Math.sin(a);
      const rr = r - losuj() * dr;
      const v = (60 + 140 * sila) * (0.6 + 0.6 * losuj());
      const atom = b.rodzaj === 'atom';
      efekty.kleb(b.g[0] + c * rr, b.g[1] + s * rr, 10 + losuj() * 30, c * v, s * v, 8 + losuj() * 24,
        24 + 18 * losuj(), (atom ? 110 : 80) + 70 * losuj(), (atom ? 5.5 : 4) + 2.5 * losuj(), atom ? 0.27 : 0.22,
        0.44, 0.39, 0.33, 0, 1, 0.45, 0.12, 0.85, 3, losuj() * 0.12, 1, 0.5);
      stat.kleby++;
    }
  }

  /** Pył u podstawy budynku przewróconego falą (solver) — spod ścian, na zewnątrz od epicentrum. */
  function pylBudynku(b, k, fx, fy, sila) {
    if (budzetPylu <= 0) return;
    const n = Math.min(budzetPylu, 2 + Math.floor(3 * sila));
    budzetPylu -= n;
    for (let i = 0; i < n; i++) {
      const a = _kat(losuj()), c = Math.cos(a), s = Math.sin(a);
      const v = 40 + 60 * losuj();
      efekty.kleb(k.x + c * k.r * 0.6, k.y + s * k.r * 0.6, 8 + 20 * losuj(), fx * v + c * 20, fy * v + s * 20, 6 + 10 * losuj(),
        20 + 10 * losuj(), 60 + 40 * losuj(), 4.5 + 2.5 * losuj(), 0.32, 0.45, 0.41, 0.36, 0, 1, 0.45, 0.12, 0.9, 2, losuj() * 0.3, 1, 0.6);
    }
  }

  // budżet kłębów pyłu na klatkę z uderzeń i przewrotów (setki budynków naraz — pula kłębów i wypełnienie ekranu)
  let budzetPylu = 0;
  /** Uderzenie wieży przewróconej bez solvera w grunt: pył wzdłuż leżącej wieży (wołane przez `przewrotyDalekie`). */
  function uderzenieDalekie(k, x, y, z, fx, fy, dl, szer) {
    if (budzetPylu <= 0) return;
    const n = Math.min(budzetPylu, 2 + Math.min(3, Math.floor(dl / 80)));
    budzetPylu -= n;
    for (let i = 0; i < n; i++) {
      const u = (i + losuj()) / n - 0.5;
      const v = 30 + 40 * losuj();
      const a = _kat(losuj());
      efekty.kleb(x + fx * u * dl, y + fy * u * dl, 6 + 10 * losuj(), Math.cos(a) * v * 0.6 + fx * 15, Math.sin(a) * v * 0.6 + fy * 15, 5 + 10 * losuj(),
        szer * 0.3 + 12, szer * 0.8 + 40 + 30 * losuj(), 4.5 + 2.5 * losuj(), 0.34, 0.44, 0.4, 0.35, 0, 1, 0.45, 0.12, 0.8, 2, 0, 1, 0.6);
    }
  }
  if (dalekie) dalekie.naUderzenie = uderzenieDalekie;

  // ── ATOM: obraz klatki
  function klatkaAtomu(b, dt, kamera) {
    const F = b.F, t = b.tw, post = obraz.post;
    // błysk całego kadru (krótki — nie zalewa kadru na stałe)
    const bl = Math.exp(-t / 0.06) * 1.3 + Math.exp(-t / 0.45) * 0.1;
    post.blysk(bl * 1.0, bl * 0.93, bl * 0.82, Math.exp(-t / 0.08) * 1.1);
    // kula ognia: rośnie (szybko, potem wolno), unosi się, stygnie w dym
    const R = F.kula * Math.pow(1 - Math.exp(-t / F.rosnie), 0.55) + 15;
    const wz = F.wznoszenie * Math.pow(Math.max(0, t - 0.35), 0.8);
    const kx = b.punkt[0], ky = b.punkt[1], kz = b.punkt[2] + wz;
    // zasięg kuli na gruncie (spód rozlany po gruncie) i kula teraz — wyparowanie budynków (`paraAtomu`)
    b.rGrunt = R > kz ? Math.sqrt(R * R - kz * kz) : 0;
    b.kR = R; b.kZ = kz;
    const cieplo = Math.max(0.1, 1 - 0.4 * t);
    const jasn = 10 * Math.exp(-t / 0.1) + 1.8 * Math.exp(-t / 1.2) + 0.45;
    const dym = Math.min(1, Math.max(0, (t - 0.9) / (F.ognia - 0.9)));
    if (b.kula) {
      const u = b.kula.userData;
      u.t = t; u.jasn = jasn; u.cieplo = cieplo; u.dym = dym;
      b.kula.position.set(kx, ky, kz);
      const Rz = R * (1 - 0.12 * Math.min(1, t / 2.5));
      b.kula.scale.set(R, R, Rz);
      u.dno = (1.5 - kz) / Rz;                 // spód na gruncie (jednostki sfery)
      b.kula.updateMatrixWorld();
      if (dym >= 1) { obraz.oddaj(b.kula); b.kula = null; }
    }
    // światło kuli ognia na fasadach i dymie
    const mocSw = (Math.exp(-t / 0.25) + 0.3 * Math.exp(-t / 2.4)) * F.swiatlo.moc;
    swiatloWybuchu(kx, ky, kz, mocSw, 1.0, 0.62 + 0.3 * cieplo, 0.32 + 0.45 * cieplo * cieplo, F.swiatlo.zasieg, R * 2.2);
    // fala w powietrzu (koło wokół kuli) i na gruncie (elipsa) — sama refrakcja
    const fp = F.falaPow;
    if (t < fp.czas) post.fala(b.punkt[0], b.punkt[1], b.punkt[2], fp.v * Math.pow(t, fp.wyk) + R, fp.szer, fp.sila * (1 - t / fp.czas), 0, false, kamera);
    const rF = promienFrontu(t, b.B.front);
    if (rF < b.B.front.R * 1.2) post.fala(b.g[0], b.g[1], 0, rF, F.falaGrunt.szer, F.falaGrunt.sila * Math.max(0, 1 - rF / (b.B.front.R * 1.2)), 0, true, kamera);
    // czapa grzyba: kłęby z żarem rodzą się w kuli i unoszą z nią (gorące krótkie + dym długi)
    if (t > 0.55 && t < 2.6) {
      b.czapaAkum = (b.czapaAkum || 0) + dt * 70;
      const vz = F.wznoszenie * 0.8 * Math.pow(Math.max(0.05, t - 0.35), -0.2);
      while (b.czapaAkum >= 1) {
        b.czapaAkum -= 1;
        const a = _kat(losuj()), rr = R * (0.35 + 0.55 * Math.sqrt(losuj())), c = Math.cos(a), s = Math.sin(a);
        const zz = kz + (losuj() - 0.4) * R * 0.5;
        const vo = 25 + 45 * losuj();
        const goracy = losuj() < 0.45;
        efekty.kleb(kx + c * rr, ky + s * rr, zz, c * vo, s * vo, vz * (0.75 + 0.4 * losuj()),
          R * (0.3 + 0.15 * losuj()), R * (0.62 + 0.3 * losuj()), goracy ? 3.2 + 1.5 * losuj() : 20 + 8 * losuj(), goracy ? 0.5 : 0.62,
          goracy ? 0.16 : 0.3, goracy ? 0.12 : 0.26, goracy ? 0.1 : 0.23, goracy ? 3.5 + 2 * losuj() : 0.12, 1.0, 0.42, 0.1, 0.32, 22 - 10 * Math.min(1, t / 2.5), 0, 1, 0.25);
        stat.kleby++;
      }
    }
    // trzon: pył wciągany z gruntu pod kulą
    if (t > 0.9 && t < 6.5) {
      b.trzonAkum = (b.trzonAkum || 0) + dt * 26;
      while (b.trzonAkum >= 1) {
        b.trzonAkum -= 1;
        const a = _kat(losuj()), rr = 70 * Math.sqrt(losuj());
        efekty.kleb(b.g[0] + Math.cos(a) * rr, b.g[1] + Math.sin(a) * rr, 30 + losuj() * 60, -Math.cos(a) * 10, -Math.sin(a) * 10, 150 + 90 * losuj(),
          38 + 18 * losuj(), 95 + 45 * losuj(), 11 + 4 * losuj(), 0.5, 0.34, 0.28, 0.23, 1.0 * Math.max(0, 1 - t / 3), 1, 0.4, 0.1, 0.28, 24, 0, 1, 0.4);
        stat.kleby++;
      }
    }
  }

  // ── PLAZMA: obraz klatki
  function klatkaPlazmy(b, dt, kamera) {
    const F = b.F, t = b.tw, post = obraz.post, K = b.B.kula;
    const t0 = F.implozja, t1 = t0 + F.rosnie, t2 = t1 + F.trzyma, t3 = t2 + F.zapada;
    const [x, y, z] = b.punkt;
    let R = 0, jasn = 0;
    if (t < t0) {
      // IMPLOZJA: soczewka do środka i rosnący punkt
      const u = t / t0;
      post.fala(x, y, z, 420 * (1 - 0.35 * u), 1, 30 * u * u, 1, false, kamera);
      efekty.swiatlo(x, y, z, x, y, z, 4 + 26 * u * u, 0.6, 0.86, 1.0, 10 + 30 * u, 2);
      swiatloWybuchu(x, y, z, F.swiatlo.moc * 0.15 * u, 0.55, 0.8, 1.0, F.swiatlo.zasieg, 10);
    } else {
      // BŁYSK (błękitna biel), kula rośnie, trzyma się z drganiem, zapada z drugim błyskiem
      const tb = t - t0;
      const bl = Math.exp(-tb / 0.04) * 0.6 + (t > t3 ? Math.exp(-(t - t3) / 0.05) * 0.25 : 0);
      post.blysk(bl * 0.62, bl * 0.86, bl * 1.0, Math.exp(-tb / 0.05) * 0.45);
      if (t < t1) { const u = tb / F.rosnie; R = K * (1 - Math.pow(1 - u, 3)); jasn = 2.4 - 0.9 * u; }
      else if (t < t2) { R = K * (1 + 0.018 * Math.sin(t * 47) + 0.012 * Math.sin(t * 83)); jasn = 1.5 - 0.35 * (t - t1) / F.trzyma; }
      else if (t < t3) { const u = (t - t2) / F.zapada; R = K * (1 - u * u * u); jasn = 1.15 + 3.0 * u * u; }
      if (b.kula) {
        const u = b.kula.userData;
        u.t = t; u.jasn = jasn;
        if (R > 0.5) { b.kula.position.set(x, y, z); b.kula.scale.setScalar(R); b.kula.updateMatrixWorld(); }
        if (t >= t3) { obraz.oddaj(b.kula); b.kula = null; }
      }
      b.kulaR = R;
      // światło: błękitne przy kuli, potem pomarańczowe od stopionej skały
      if (t < t3) swiatloWybuchu(x, y, z, F.swiatlo.moc * (0.35 + 0.65 * Math.exp(-tb / 0.18)) * Math.min(1, R / (K * 0.3) + 0.2), 0.55, 0.82, 1.0, F.swiatlo.zasieg, R);
      else swiatloWybuchu(x, y, Math.max(z, 20), F.swiatlo.moc * 0.06 * Math.exp(-(t - t3) / 4), 1.0, 0.45, 0.15, F.swiatlo.zasieg * 0.4, 40);
      // FIZYKA kuli: krater w solverze rośnie z kulą (czyste cięcie budynków na brzegu)
      if (zn && t < t2 && R > b.ciecieR + 14) { b.ciecieR = R; zn.kulaWybuchu?.({ x, y, z, r: R }); stat.wyciete++; }
      // fala na gruncie: krótsza, ostrzejsza
      const rF = promienFrontu(tb, b.B.front);
      if (rF < b.B.front.R * 1.15) post.fala(b.g[0], b.g[1], 0, rF, F.falaGrunt.szer, F.falaGrunt.sila * Math.max(0, 1 - rF / (b.B.front.R * 1.15)), 0, true, kamera);
      // łuki wyładowań: od kuli (potem od brzegu krateru) do gruntu i dachów, migoczą
      if (t > F.luki.od && t < F.luki.do) lukiPlazmy(b, dt, R);
      // para ze stopionej skały po zapadnięciu
      if (t > t3 - 0.1 && t < t3 + 3.5) {
        b.paraAkum = (b.paraAkum || 0) + dt * 22;
        while (b.paraAkum >= 1) {
          b.paraAkum -= 1;
          const a = _kat(losuj()), rr = K * 0.75 * Math.sqrt(losuj());
          efekty.kleb(b.g[0] + Math.cos(a) * rr, b.g[1] + Math.sin(a) * rr, z * 0.3 + 10 + losuj() * 30, Math.cos(a) * 12, Math.sin(a) * 12, 90 + 70 * losuj(),
            18 + 14 * losuj(), 60 + 40 * losuj(), 4 + 2 * losuj(), 0.24, 0.62, 0.66, 0.72, 1.2 * Math.max(0, 1 - (t - t3) / 2), 1.0, 0.5, 0.2, 0.45, 30, 0, 1, 0.5);
          stat.kleby++;
        }
      }
    }
  }

  /** Łuki wyładowań: odnawiane co `co` s (losowa łamana), rysowane co klatkę jako poświaty-łuki. */
  function lukiPlazmy(b, dt, R) {
    const L = b.F.luki, K = b.B.kula;
    b.lukiT -= dt;
    if (b.lukiT <= 0) {
      b.lukiT = L.co * (0.6 + 0.8 * losuj());
      const n = L.ile[0] + Math.floor(losuj() * (L.ile[1] - L.ile[0] + 1));
      b.luki.length = 0;
      const [x, y, z] = b.punkt;
      const r0 = R > 1 ? R : K * 0.8;
      for (let k = 0; k < n; k++) {
        const a = _kat(losuj()), c = Math.cos(a), s = Math.sin(a);
        // start: na kuli (górna półkula) albo na brzegu krateru; koniec: grunt / dach 1,1–2,2 promienia dalej
        const el = R > 1 ? losuj() * 1.2 : 0;
        const sx = x + c * r0 * Math.cos(el), sy = y + s * r0 * Math.cos(el), sz = (R > 1 ? z : 4) + r0 * Math.sin(el) * (R > 1 ? 1 : 0);
        const dd = r0 * (1.1 + 1.1 * losuj());
        const ex = x + c * (dd + r0 * 0.2), ey = y + s * (dd + r0 * 0.2);
        const ez = 2 + losuj() * 30;
        const seg = 9 + Math.floor(losuj() * 6);
        const pts = [];
        for (let q = 0; q <= seg; q++) {
          const u = q / seg, odch = Math.sin(u * Math.PI) * dd * 0.16;
          pts.push(sx + (ex - sx) * u + (losuj() - 0.5) * odch, sy + (ey - sy) * u + (losuj() - 0.5) * odch, sz + (ez - sz) * u + (losuj() - 0.3) * odch * 0.8);
        }
        b.luki.push({ pts, jasn: 5 + 9 * losuj(), szer: 1.2 + 1.8 * losuj() });
      }
    }
    for (const l of b.luki) {
      const p = l.pts, mig = 0.55 + 0.45 * losuj();
      for (let q = 0; q + 5 < p.length; q += 3) efekty.swiatlo(p[q], p[q + 1], p[q + 2], p[q + 3], p[q + 4], p[q + 5], l.szer, 0.5, 0.8, 1.0, l.jasn * mig, 1);
    }
  }

  /** Wynik pierścienia albo kolejki fali: liczniki, przewroty bez solvera (strona), pył u podstaw budynków w solverze. */
  /**
   * Atom — wyparowanie budynku k (d — odległość środka od epicentrum): 1 — kula ognia zakrywa go teraz CAŁEGO (dalszy
   * brzeg rzutu d + 0,6 r, od gruntu do dachu; `kulaZakrywa`), 2 — zakryje (kula jeszcze rośnie, a w pełnym rozmiarze
   * go mieści), 0 — nie (przewrót falą).
   */
  function paraAtomu(b, k, d) {
    const e = d + 0.6 * k.r;
    if (e > b.B.rPara) return 0;
    if (b.kR > 0 && kulaZakrywa(e, k.h, b.kR, b.kZ)) return 1;
    return b.tw < b.F.paraDo && kulaZakrywa(e, k.h, b.kRMaks, b.punkt[2]) ? 2 : 0;
  }

  function wynikFali(b, o) {
    stat.para += o.para.length; stat.solver += o.solver.length; stat.dalekie += o.dalekie.length;
    for (const k of o.dalekie) {
      const fx = k.x - b.g[0], fy = k.y - b.g[1], l = Math.hypot(fx, fy) || 1;
      if (dalekie) dalekie.dodaj(k, fx / l, fy / l, silaFali(l, b.B), b.B);
    }
    for (const k of o.solver) {
      const fx = k.x - b.g[0], fy = k.y - b.g[1], l = Math.hypot(fx, fy) || 1;
      pylBudynku(b, k, fx / l, fy / l, silaFali(l, b.B));
    }
  }

  // światło wybuchu: najjaśniejsze z bomb tej klatki
  let swMoc = 0;
  const swPoz = new THREE.Vector3(), swKol = new THREE.Color();
  let swZasieg = 1000, swR = 100;
  function swiatloWybuchu(x, y, z, moc, r, g, bb, zasieg, promien) {
    if (moc <= swMoc) return;
    swMoc = moc; swPoz.set(x, y, z); swKol.setRGB(r, g, bb); swZasieg = zasieg; swR = promien;
  }

  /** Klatka: lot bomb, wybuchy, fala w fizyce i obraz; post (źródła fali, błysk), światło. */
  function klatka(dt, kamera, renderer) {
    zegar += dt;
    budzetPylu = 48;
    obraz.post.poczatek(renderer);
    obraz.klatka(zegar);
    swMoc = 0;
    for (let i = bomby.length - 1; i >= 0; i--) {
      const b = bomby[i];
      if (b.faza === 'lot') {
        b.t += dt;
        punktToru(b.tor, b.t, _p);
        b.x = _p[0]; b.y = _p[1]; b.z = _p[2];
        const v = Math.hypot(_p[3], _p[4], _p[5]) || 1;
        b.kier[0] = _p[3] / v; b.kier[1] = _p[4] / v; b.kier[2] = _p[5] / v;
        // kadłub bomby, światło pozycyjne (miga), płomień ślizgu po zwolnieniu z luku, smuga
        const atom = b.rodzaj === 'atom';
        efekty.kadlubek(b.x, b.y, b.z, b.kier[0], b.kier[1], b.kier[2], 15, 1.5, atom ? 0.2 : 0.16, atom ? 0.2 : 0.2, atom ? 0.17 : 0.26, atom ? 0 : 0.25);
        const mig = (Math.sin(b.t * 18) > 0.2 ? 1 : 0.25);
        efekty.swiatlo(b.x, b.y, b.z + 2, b.x, b.y, b.z + 2, 3.2, atom ? 1.0 : 0.45, atom ? 0.18 : 0.85, atom ? 0.1 : 1.0, 9 * mig, 2);
        if (b.t > 0.35) {
          const k = Math.min(1, (b.t - 0.35) / 0.2);
          efekty.swiatlo(b.x - b.kier[0] * 8, b.y - b.kier[1] * 8, b.z - b.kier[2] * 8, b.x - b.kier[0] * (8 + 26 * k), b.y - b.kier[1] * (8 + 26 * k), b.z - b.kier[2] * (8 + 26 * k),
            2.6 * k, 1.0, 0.55, 0.2, 12 * k, 0);
          efekty.punktSladu(b.slad, b.x - b.kier[0] * 9, b.y - b.kier[1] * 9, b.z - b.kier[2] * 9, false, Math.max(12, v * 0.032));
          efekty.glowaSladu(b.slad, b.x - b.kier[0] * 9, b.y - b.kier[1] * 9, b.z - b.kier[2] * 9);
        }
        if (b.t >= b.tor.T) { efekty.punktSladu(b.slad, b.x, b.y, b.z, true); wybuch(b, kamera); }
        continue;
      }
      b.tw += dt;
      const t = b.tw;
      // ślad na gruncie (pod kulą — zakryty w chwili pojawienia)
      if (!b.slad3 && t > (b.rodzaj === 'atom' ? 0.08 : b.F.implozja + 0.12)) {
        b.slad3 = obraz.slad();
        if (b.slad3) {
          const S = b.F.slad;
          b.slad3.position.set(b.g[0], b.g[1], 0.32);
          b.slad3.scale.set(S.R, S.R, 1);
          b.slad3.updateMatrixWorld();
          const u = b.slad3.userData;
          u.rodzaj = b.rodzaj === 'atom' ? 0 : 1; u.misa = b.F.krater.r / S.R; u.ziarno = b.ziarno; u.t0 = zegar; u.t = 0;
        }
        // krater w epicentrum (`krateryGruntu.js`: misa z wałem, żar dna) — ślad bomby leży wokół niego
        if (kratery) { const Kr = b.F.krater; kratery.dodaj({ x: b.g[0], y: b.g[1], r: Kr.r, g: Kr.g, w: Kr.w, zar: Kr.zar }); }
      }
      if (b.rodzaj === 'atom') klatkaAtomu(b, dt, kamera); else klatkaPlazmy(b, dt, kamera);
      // FALA W FIZYCE: najpierw kolejka pobudek z poprzednich klatek (budżet węzłów), potem pierścień, który front
      // przeszedł od ostatniej klatki
      const tf = b.rodzaj === 'atom' ? t : Math.max(0, t - b.F.implozja);
      const rF = Math.min(promienFrontu(tf, b.B.front), b.B.rPrzewrot + 250);
      if (zn?.falaWybuchu && b.argsFali) {
        // stary zamrożony gruz pod kulą wyparowuje razem z resztą (funkcja sesji etapu 2 — gdy jest)
        const rKuli = b.rodzaj === 'atom' ? Math.min(b.B.rPara, b.rGrunt || 0) : Math.min(b.B.kula, b.kulaR || 0);
        if (rKuli > 20 && zn.zgasZamrozone) zn.zgasZamrozone({ x: b.g[0], y: b.g[1], r: rKuli });
        let budzet = POBUDKI_NA_KLATKE;
        while (b.kolejka.length && budzet > 0) {
          const k = b.kolejka.shift();
          budzet -= zn.szablony.get(k.plik)?.w.n ?? 0;
          outQ.para.length = 0; outQ.solver.length = 0; outQ.dalekie.length = 0; outQ.wyciecie.length = 0;
          zn.falaBudynku(k, b.argsFali, outQ);
          wynikFali(b, outQ);
        }
        // także bez nowego pierścienia, gdy budynki pod kulą czekają, aż kula je zakryje (`out.czeka`)
        if (rF > b.rDone || b.czekaPara) {
          b.argsFali.rOd = b.rDone; b.argsFali.rDo = Math.max(rF, b.rDone); b.argsFali.maxWezly = Math.max(0, budzet);
          // wyparowanie tylko pod tym, co kula zakrywa teraz: atom — spód kuli ognia na gruncie (do `rPara`), plazma —
          // bieżąca kula (budynki, do których kula dopiero dojdzie, budzą się i kula wycina je kraterem)
          if (b.rodzaj === 'atom') b.argsFali.rPara = Math.min(b.B.rPara, b.rGrunt || 0);
          else { b.argsFali.rPara = Math.min(b.B.rPara, b.kulaR || 0); b.argsFali.kulaTeraz = b.kulaR || 0; }
          zn.falaWybuchu(b.argsFali, out);
          b.czekaPara = out.czeka > 0;
          for (const k of out.kolejka) b.kolejka.push(k);
          stat.kolejka += out.kolejka.length;
          wynikFali(b, out);
        }
      }
      if (rF > b.rDone) {
        if (rF > (b.rodzaj === 'atom' ? 200 : b.B.kula * 0.8) && rF < b.B.rPrzewrot) pylFrontu(b, rF, rF - b.rDone, silaFali(rF, b.B));
        b.rDone = rF;
      }
      // koniec: efekty bomby wygasły (kula, grzyb, łuki, para), fala przeszła, kolejka pobudek pusta; ślad na gruncie
      // zostaje i stygnie dalej (zegar śladów w `obraz.klatka`) — do odbudowy
      if (t > 14 && !b.kula && !b.kolejka.length && b.rDone >= b.B.rPrzewrot) bomby.splice(i, 1);
    }
    // osiadły gruz po falach (bez zdarzeń od 10 s — najwyższa wieża leży po ~6 s) zamarza — solver przestaje go liczyć (co pół sekundy, po kilka); strefy
    // wybuchów z ostatniej minuty obejmują też sąsiadów obudzonych przez domino
    if (zn?.zamrozGruzFali && zegar >= zamrozT) {
      zamrozT = zegar + 0.5;
      for (let i = strefy.length - 1; i >= 0; i--) if (zegar - strefy[i].t > 60) strefy.splice(i, 1);
      stat.zamrozone += zn.zamrozGruzFali(600, 4, strefy.length ? strefy : null);
    }
    // światło wybuchu (jedno w scenie — najjaśniejsze)
    const L = obraz.swiatlo;
    if (swMoc > 0) {
      L.intensity = swMoc;
      L.position.copy(swPoz);
      L.color.copy(swKol);
      L.distance = swZasieg;
      efekty.uniformy.uZarPoz.value.copy(swPoz);
      efekty.uniformy.uZarKol.value.set(swKol.r, swKol.g, swKol.b).multiplyScalar(Math.min(3, swMoc / 6e5));
      efekty.uniformy.uZarR.value = Math.max(200, swR * 2.5);
    } else {
      L.intensity = 0;
      efekty.uniformy.uZarKol.value.set(0, 0, 0);
    }
    obraz.post.koniec();
  }

  /** Odbudowa (O): bomby, ślady i przewroty bez solvera znikają. */
  function odbuduj() {
    bomby.length = 0;
    // znaczniki fal w katalogu (zamrażanie osiadłego gruzu dotyczy tylko budynków ruszonych falą)
    if (zn) for (const k of zn.katalog) k.fala = undefined;
    strefy.length = 0;
    obraz.wyczysc();
    if (dalekie) dalekie.odbuduj();
  }

  return {
    zrzuc, klatka, odbuduj, uderzenieDalekie,
    get aktywne() { return bomby.length; },
    gotowaZa: (rodzaj) => Math.max(0, (gotowa[rodzaj] ?? 0) - zegar),
    stats: () => ({ ...stat, aktywne: bomby.length, fazy: bomby.map((b) => `${b.rodzaj}:${b.faza}:${(b.faza === 'lot' ? b.t : b.tw).toFixed(2)}`) }),
  };
}
