// Generator statków 3D — wariant „zero”: OKRĘT PRÓBNY (czysty moduł: bez three, bez DOM, działa w Node).
//
// To nie jest okręt docelowy — to stanowisko do strojenia światła, materiałów i AO, zbudowane w prawdziwej skali
// pancernika Terra Novy (612 × 377 j., kadłub 74 j. = 0,12 L, z nadbudówką ~0,18 L) wszystkimi narzędziami geometrii
// generatora:
//  - kadłub wewnętrzny z brył wypukłych (maszynownia): kadłub główny, zęby dziobu, most między zębami, cokoły płyt;
//  - 13 grubych płyt pancerza na pięciu poziomach (stopień dolny, pokład, płyty podniesione, dwa piętra nadbudówki)
//    ze ścięciami rogów i fazami krawędzi; skrzydła i zęby dziobu mają połać opadającą ku burcie; fartuchy burt;
//    każda płyta niesie UKŁAD WZORU (oś u = jej główna krawędź, obrys pod obwódkę) — linie paneli idą z płytą,
//    burta odbita ma wzór lustrzany, płyty w osi okrętu wzór symetryczny;
//  - rowy z dnem: rów osi (spec.szerRowuOsi = 0,054 L), rowy boczne (spec.szerRowu), szczelina poprzeczna za
//    nadbudówką, rozwidlenie dziobu; głębokość spec.glebokoscRowu (proporcja głębokość / szerokość ≈ 1,2);
//  - w rowach: walec reaktora z kołnierzami, rury z kolanami 45° i 90° (każda ma dwa prawdziwe końce — skrzynka,
//    reaktor albo zejście w dno), obejmy ze stopkami, kable;
//  - cztery beczki silników z obręczami i żarem, kopuły z kołnierzem, pas okien, trzy lampy pozycyjne;
//  - lustro burty (geometria z odwróconą kolejnością trójkątów) i wypełniona semantyka.
// Układ mas jest uproszczonym pancernikiem TN (rozwidlony dziób, trzy pasy śródokręcia, ciężka rufa).
//
// Wymiary rzutu skalują się z spec.L i spec.W (wzorzec 612 × 377), szerokości rowów i wysokości idą ze specyfikacji.
// Średnice rur z ułamków L wzoru: miedź 0,007 L, gruba stal 0,011 L, kabel 0,002 L.

import { LICO, normalizujSpec, poziomySpec } from '../../gen/kontrakt.js';
import { stworzLos } from '../../gen/geom/prng.js';
import {
  pole, srodek, odsun, zetnijRogi, prostokat, prostokatSciety, przytnijWielokatem, przytnijPolplaszczyzna, lustroY, skaluj,
  glownaKrawedz,
} from '../../gen/geom/wielokat.js';
import {
  pryzma, skrzynia, walec, beczka, kopula, pierscien, rura, obejma, punktNaOsi, plaszczyznaSpadku, plaszczyznyBryly,
} from '../../gen/geom/bryla.js';
import { stworzPisarza, pudloCzesci } from '../../gen/geom/siatka.js';

const WZORZEC_L = 612, WZORZEC_W = 377;
const PODZIAL = 12;             // oczko podziału siatkowego dużych ścian (punkty zaczepienia AO)
const ID_LUSTRA = 1000;         // płyty burty odbitej: id + 1000 (ziarno wzoru zostaje — wzór lustrzany)

/**
 * @param {Partial<import('../../gen/kontrakt.js').Spec>} [specWe]
 * @returns {import('../../gen/kontrakt.js').OkretDane}
 */
export function zbudujOkret(specWe = {}) {
  const spec = normalizujSpec({ klucz: 'zero', ...specWe });
  const poz = poziomySpec(spec);
  const los = stworzLos(spec.ziarno);
  const sx = spec.L / WZORZEC_L, sy = spec.W / WZORZEC_W;
  const S = (w) => skaluj(w, sx, sy);                     // wielokąt wzorca → wymiary specyfikacji
  const X = (x) => x * sx, Y = (y) => y * sy;
  const P = (x, y, z) => [x * sx, y * sy, z];

  const zK = poz.zKil, zD = poz.zDno;
  const zL0 = poz.z(0), zL1 = poz.z(1), zL2 = poz.z(2), zL3 = poz.z(3), zL5 = poz.z(5);
  const grub = spec.gruboscPlyty, faza = spec.faza, okap = spec.okap;

  // rzut w jednostkach wzorca: krawędzie płyt przy rowach wynikają ze specyfikacji
  const yA = spec.szerRowuOsi / 2 / sy;                   // krawędź płyt przy rowie osi
  const yB = 82;                                          // zewnętrzna krawędź pasa wewnętrznego
  const yC = yB + spec.szerRowu / sy;                     // wewnętrzna krawędź skrzydła (rów boczny yB…yC)
  const szczelina = Math.max(12, 0.5 * spec.szerRowu) / sx;   // szczelina poprzeczna za nadbudówką (w cieniu — wąska)
  const xNad = -96;                                       // czoło nadbudówki
  const xPas = xNad + szczelina;                          // rufowa krawędź pasa wewnętrznego
  const yDna = yA + okap / sy;                            // ściana rowu osi przy dnie (płyta wystaje o okap)

  const pisarz = stworzPisarza({ podzial: 0 });
  const sem = {
    masy: [], plyty: [],
    rowy: { wezly: [], odcinki: [] },
    wregi: [], gniazda: [],
  };
  const losPlyt = los.galaz('plyty');
  let nastId = 1;

  // ── narzędzia okrętu ────────────────────────────────────────────────────────────────────────────────────

  /** Bryła wypukła kadłuba wewnętrznego: do siatki (rdzeń, maszynownia) i do semantyki. */
  function masa(id, obrys, z0, z1, opcje = {}) {
    const b = pryzma(obrys, z0, z1, { lica: { gora: LICO.DNO, bok: LICO.BOK, dol: LICO.WNETRZE }, ...opcje });
    pisarz.dodajBryle(b, { warstwa: 'rdzen', material: 'maszynownia', podzial: PODZIAL });
    sem.masy.push({ id, obrys, z0, z1, plaszczyzny: plaszczyznyBryly(b) });
    return b;
  }

  /**
   * Płyta pancerza z cokołem maszynowni pod spodem (płyta wystaje poza cokół o okap — pod krawędzią jest cień).
   * Z połacią: płyta łamie się na linii (px, py) i dalej opada pod kątem `kat` w kierunku (nx, ny) — dwie bryły
   * wypukłe o tej samej grubości (część płaska i część pochyła), bez fazy na linii załamania.
   * Układ wzoru: oś u = główna krawędź obrysu (albo `os`), obrys całej płyty pod obwódkę; `osiowa` — płyta w osi
   * okrętu (wzór symetryczny względem osi).
   * @param {object} o  { obrys, zGora, poziom, material?, grubosc?, polac?: { px, py, nx, ny, kat }, cokol? (domyślnie tak),
   *                      os?: [ux, uy], osiowa?: boolean }
   */
  function plyta(o) {
    const material = o.material || 'pancerz';
    const g = o.grubosc || grub;
    const id = nastId++;
    const ton = losPlyt.zakres(-1, 1);
    const os = o.osiowa ? [1, 0] : (o.os || glownaKrawedz(o.obrys));
    const uklad = { os, obrys: o.obrys, osiowa: o.osiowa === true };
    const opis = { warstwa: 'pancerz', material, ton, idPlyty: id, podzial: PODZIAL, uklad };
    const opisCokolu = { warstwa: 'rdzen', material: 'maszynownia', podzial: PODZIAL };
    const licaCokolu = { gora: LICO.WNETRZE, bok: LICO.BOK, dol: LICO.WNETRZE };
    const kawalki = [];
    if (o.polac) {
      const q = o.polac;
      const d = q.nx * q.px + q.ny * q.py;
      const naLinii = (p) => Math.abs(q.nx * p[0] + q.ny * p[1] - d) < 1e-6;
      const zLinia = (w) => w.map((p, i) => (naLinii(p) && naLinii(w[(i + 1) % w.length]) ? 0 : 1));
      const plaska = przytnijPolplaszczyzna(o.obrys, q.nx, q.ny, d);
      const pochyla = przytnijPolplaszczyzna(o.obrys, -q.nx, -q.ny, -d);
      if (plaska.length) kawalki.push({ obrys: plaska, krawedzie: zLinia(plaska) });
      if (pochyla.length) kawalki.push({ obrys: pochyla, krawedzie: zLinia(pochyla), q });
    } else {
      kawalki.push({ obrys: o.obrys, krawedzie: o.obrys.map(() => 1) });
    }
    for (const k of kawalki) {
      const fG = k.krawedzie.map((e) => e * faza), fD = k.krawedzie.map((e) => e * faza * 0.4);
      const pod = o.cokol === false ? [] : odsun(k.obrys, k.krawedzie.map((e) => e * okap));
      if (k.q) {
        const gora = plaszczyznaSpadku(k.q.px, k.q.py, o.zGora, k.q.nx, k.q.ny, k.q.kat);
        const dol = plaszczyznaSpadku(k.q.px, k.q.py, o.zGora - g, k.q.nx, k.q.ny, k.q.kat);
        let zMin = Infinity;
        for (const p of k.obrys) zMin = Math.min(zMin, (dol[3] - dol[0] * p[0] - dol[1] * p[1]) / dol[2]);
        pisarz.dodajBryle(pryzma(k.obrys, zMin - 1, o.zGora + 1, { gora, dol, fazaGora: fG, fazaDol: fD }), opis);
        if (pod.length && zMin > zD + 0.5) {
          const wierzch = plaszczyznaSpadku(k.q.px, k.q.py, o.zGora - g + 1, k.q.nx, k.q.ny, k.q.kat);
          pisarz.dodajBryle(pryzma(pod, zD - 0.5, o.zGora + 1, { gora: wierzch, lica: licaCokolu }), opisCokolu);
        }
      } else {
        const zDol = o.zGora - g;
        pisarz.dodajBryle(pryzma(k.obrys, zDol, o.zGora, { fazaGora: fG, fazaDol: fD }), opis);
        if (pod.length && zDol > zD + 0.5) pisarz.dodajBryle(pryzma(pod, zD - 0.5, zDol + 1, { lica: licaCokolu }), opisCokolu);
      }
    }
    const c = srodek(o.obrys);
    const wpis = {
      id, poziom: o.poziom, srodek: [c[0], c[1], o.zGora], normalna: [0, 0, 1], pole: pole(o.obrys),
      obrys: o.obrys, z: o.zGora, grubosc: g, material, os, wzor: id,
    };
    if (o.polac) wpis.polac = { ...o.polac };
    sem.plyty.push(wpis);
    return id;
  }

  /** Skrzynka maszyn na dnie rowu (rury mają w niej swoje końce). */
  function skrzynka(x0, y0, x1, y1, wys, material = 'stalCiemna') {
    pisarz.dodajBryle(pryzma(S(prostokatSciety(x0, y0, x1, y1, 1.5)), zD - 0.5, zD + wys, { fazaGora: 1.2, lica: { gora: LICO.LICO } }),
      { warstwa: 'systemy', material });
  }

  /** Rura (systemy) z obejmami na stopkach: obejmy tylko na odcinkach poziomych, stopka sięga dna rowu. */
  function ruraZObejmami(punkty, r, n, material, co, opcjeRury) {
    const b = rura(punkty, r, n, opcjeRury);
    pisarz.dodajBryle(b, { warstwa: 'systemy', material });
    for (let s = co / 2; co > 0 && s < b.dlugosc - co * 0.25; s += co) {
      const q = punktNaOsi(b.os, s);
      if (q.luk || Math.abs(q.t[2]) > 0.05) continue;
      pisarz.dodajBryle(obejma(q.p, q.t, r, 10, { stopka: { kier: [0, 0, -1], dl: q.p[2] - zD + 0.5 } }),
        { warstwa: 'systemy', material: 'stal' });
    }
    return b;
  }

  // ── obrys kadłuba (wypukły) i obrys, do którego przycinane są płyty (kadłub + okap) ───────────────────────

  // Płyty sięgają pełnej szerokości rzutu (W / 2), kadłub wewnętrzny jest od nich węższy o okap.
  const obrysPlyt = S(odsun([
    [110, -150], [110, 150], [40, 184.5], [-70, 184.5], [-252, 165], [-272, 142],
    [-272, -142], [-252, -165], [-70, -184.5], [40, -184.5],
  ], -4));
  const obrysKadluba = odsun(obrysPlyt, okap);
  const doKadluba = (w) => przytnijWielokatem(w, obrysPlyt);
  const yBurty = Math.max(...obrysKadluba.map((p) => p[1]));     // ściana burty na skrzydle
  const xRufy = Math.min(...obrysKadluba.map((p) => p[0]));      // ściana rufy

  // ══ OŚ: elementy na całą szerokość (nie odbijane) ════════════════════════════════════════════════════════

  // kadłub główny: spód zwężony dużą fazą (kil), wierzch = dno rowów
  masa('kadlub', obrysKadluba, zK, zD, { fazaDol: { szer: 22 * sy, wys: 0.2 * spec.H } });
  // most między zębami dziobu: dno rowu osi aż do rozwidlenia
  masa('most-dziobu', S(prostokatSciety(106, -(yA + 6), 205, yA + 6, { pm: 6, pp: 6 })), zK + 0.2 * spec.H, zD, { fazaDol: 6 });

  // blok rufowy (poziom 2) i dwa piętra nadbudówki (piętro ~0,03 L; całość okrętu ~0,18 L)
  plyta({ obrys: doKadluba(S(prostokatSciety(-296, -36, -236, 36, { mm: 10, mp: 10 }))), zGora: zL2, poziom: 2, osiowa: true });
  {
    const n1 = S(prostokatSciety(-236, -62, xNad, 62, { pp: 18, pm: 18, mm: 6, mp: 6 }));
    const id1 = nastId++;
    const skos1 = 4;                                                   // górą ściany pochylone ~64° (skos łapie światło)
    const licaPietra = { faza: LICO.BOK };                             // skos piętra to ściana, nie przetarta krawędź
    const b1 = pryzma(n1, zL1 - grub, zL3, { fazaGora: { szer: skos1, wys: 0.45 * (zL3 - zL1) }, fazaDol: faza * 0.4, lica: licaPietra });
    pisarz.dodajBryle(b1, { warstwa: 'pancerz', material: 'pancerzNadbudowka', ton: losPlyt.zakres(-1, 1), idPlyty: id1, podzial: PODZIAL,
      uklad: { obrys: odsun(n1, skos1), osiowa: true } });
    pisarz.dodajBryle(pryzma(odsun(n1, okap), zD - 0.5, zL1 - grub + 1, { lica: { gora: LICO.WNETRZE } }),
      { warstwa: 'rdzen', material: 'maszynownia', podzial: PODZIAL });
    const c1 = srodek(n1);
    sem.plyty.push({ id: id1, poziom: 3, srodek: [c1[0], c1[1], zL3], normalna: [0, 0, 1], pole: pole(n1), obrys: n1, z: zL3, grubosc: zL3 - zL1 + grub, material: 'pancerzNadbudowka', os: [1, 0], wzor: id1 });

    const n2 = S(prostokatSciety(-222, -40, -128, 40, 10));
    const id2 = nastId++;
    const skos2 = 3.5;
    pisarz.dodajBryle(pryzma(n2, zL3 - 1, zL5, { fazaGora: { szer: skos2, wys: 0.4 * (zL5 - zL3) }, lica: licaPietra }),
      { warstwa: 'pancerz', material: 'pancerzNadbudowka', ton: losPlyt.zakres(-1, 1), idPlyty: id2, podzial: PODZIAL,
        uklad: { obrys: odsun(n2, skos2), osiowa: true } });
    const c2 = srodek(n2);
    sem.plyty.push({ id: id2, poziom: 5, srodek: [c2[0], c2[1], zL5], normalna: [0, 0, 1], pole: pole(n2), obrys: n2, z: zL5, grubosc: zL5 - zL3, material: 'pancerzNadbudowka', os: [1, 0], wzor: id2 });
  }

  // reaktor w rowie osi: walec na łożu, kołnierze na końcach (rdzeń 0,033 L średnicy)
  const zR = zD + 12, rR = 10;
  {
    pisarz.dodajBryle(walec(P(-36, 0, zR), P(2, 0, zR), rR, 20), { warstwa: 'systemy', material: 'stalCiemna' });
    pisarz.dodajBryle([
      pierscien(P(-34, 0, zR), [1, 0, 0], rR - 0.6, rR + 2.5, 3, 20),
      pierscien(P(-1, 0, zR), [1, 0, 0], rR - 0.6, rR + 2.5, 3, 20),
      pierscien(P(-17, 0, zR), [1, 0, 0], rR - 0.6, rR + 1.4, 2, 20),
    ], { warstwa: 'systemy', material: 'stal' });
    pisarz.dodajBryle(pryzma(S(prostokatSciety(-31, -8, -3, 8, 1.5)), zD - 0.5, zD + 4, { fazaGora: 0.8 }), { warstwa: 'systemy', material: 'stalCiemna' });
    skrzynka(170, -10, 188, 10, 11);                         // rozdzielnia dziobowa: końce rur miedzianych i kabli
    // żółte poręcze rozdzielni
    pisarz.dodajBryle([
      skrzynia(X(171), Y(-9.4), zD + 11, X(187), Y(-8.4), zD + 12),
      skrzynia(X(171), Y(8.4), zD + 11, X(187), Y(9.4), zD + 12),
    ], { warstwa: 'detal', material: 'zolty' });
  }

  // belki szkieletu w rozwidleniu dziobu (łączą zęby)
  pisarz.dodajBryle([
    pryzma(S(prostokat(228, -(yA + 4), 237, yA + 4)), zD - 14, zD - 4, { fazaGora: 1.5, fazaDol: 1.5 }),
    pryzma(S(prostokat(266, -(yA + 4), 275, yA + 4)), zD - 14, zD - 4, { fazaGora: 1.5, fazaDol: 1.5 }),
    rura([P(232.5, 0, zD - 9), P(270.5, 0, zD - 9)], 2.2, 8),
  ], { warstwa: 'szkielet', material: 'stalCiemna' });

  // ══ BURTA +Y (lewa) — potem lustro ══════════════════════════════════════════════════════════════════════
  const znak = pisarz.znacznik();
  const plytyPrzed = sem.plyty.length, masyPrzed = sem.masy.length;

  // ząb dziobu: bryła wewnętrzna
  const obrysZeba = S(zetnijRogi([[106, yA], [306, yA], [306, 96], [106, 152]], [0, 6, 12, 8]));
  masa('zab-dziobu', odsun(obrysZeba, okap), zK + 0.12 * spec.H, zD, { fazaDol: 8 });

  // P1 pas wewnętrzny (pokład), P2 skrzydło (podniesione, z połacią ku burcie), P3 ćwiartka rufowa (pokład),
  // P4 ramię (stopień dolny), P5 ząb dziobu (podniesiony, z połacią ku burcie)
  plyta({ obrys: S(prostokatSciety(xPas, yA, 110, yB, { pp: 22, mp: 8, mm: 5, pm: 0 })), zGora: zL1, poziom: 1 });
  {
    // skrzydło: od y = 158 połać opada ku burcie pod 20°
    const skrzydlo = zetnijRogi(doKadluba(S([[-110, yC], [80, yC], [36, 200], [-110, 200]])), 6);
    plyta({ obrys: skrzydlo, zGora: zL2, poziom: 2, os: [1, 0], polac: { px: 0, py: Y(158), nx: 0, ny: 1, kat: 20 } });
  }
  plyta({ obrys: zetnijRogi(doKadluba(S(prostokat(-300, 62, -150, 200))), 5), zGora: zL1, poziom: 1, os: [1, 0] });
  plyta({ obrys: zetnijRogi(doKadluba(S(prostokat(-150, 62, -110, 200))), 5), zGora: zL0, poziom: 0, os: [1, 0] });
  {
    // połać zęba: pas 0,07 L przy krawędzi zewnętrznej opada ku burcie pod 28°; linie paneli idą równolegle
    // do tej skośnej krawędzi (główna krawędź płyty), nie do osi okrętu
    const a = [X(306), Y(96)], b = [X(106), Y(152)];
    let nx = b[1] - a[1], ny = -(b[0] - a[0]);
    const dl = Math.sqrt(nx * nx + ny * ny);
    nx /= dl; ny /= dl;
    const pas = 42;
    plyta({ obrys: obrysZeba, zGora: zL2, poziom: 2, os: [ny, -nx],
      polac: { px: (a[0] + b[0]) / 2 - nx * pas, py: (a[1] + b[1]) / 2 - ny * pas, nx, ny, kat: 28 } });
  }

  // fartuch burty skrzydła: pionowa płyta pod ciemnym pasem (lico = ściana zewnętrzna)
  {
    const id = nastId++;
    const zF0 = zK + 0.22 * spec.H + 1, zF1 = zK + 0.5 * spec.H;
    const obrys = prostokat(X(-62), yBurty, X(32), Y(188.5));
    pisarz.dodajBryle(pryzma(obrys, zF0, zF1, { fazaGora: 1.2, fazaDol: 1.2, lica: { bok: LICO.LICO, gora: LICO.BOK, dol: LICO.BOK } }),
      { warstwa: 'pancerz', material: 'pancerz', ton: losPlyt.zakres(-1, 1), idPlyty: id, podzial: PODZIAL });
    sem.plyty.push({ id, poziom: -1, srodek: [X(-15), Y(188.5), (zF0 + zF1) / 2], normalna: [0, 1, 0], pole: (X(32) - X(-62)) * (zF1 - zF0), obrys, z: zF1, grubosc: Y(188.5) - yBurty, material: 'pancerz', os: [1, 0], wzor: id });
  }

  // łaty na płytach (detal): podniesione prostokąty z fazą (0,004 L nad płytą)
  for (const [x0, y0, x1, y1, z] of [[150, 44, 196, 66, zL2], [222, 40, 250, 56, zL2], [-52, yC + 14, -8, yC + 36, zL2], [-230, 96, -196, 124, zL1]]) {
    pisarz.dodajBryle(pryzma(S(prostokatSciety(x0, y0, x1, y1, 2)), z - 0.5, z + 2.4, { fazaGora: 0.8 }),
      { warstwa: 'detal', material: 'pancerz', ton: losPlyt.zakres(-1, 1), idPlyty: nastId++, podzial: PODZIAL });
  }

  // kopuła z kołnierzem na pasie wewnętrznym (miejsce emitera tarcz; 0,065 L z kołnierzem)
  const yKop = (yA + yB) / 2;
  pisarz.dodajBryle([
    pierscien(P(-20, yKop, zL1 + 1), [0, 0, 1], 0, 20, 2.4, 24),
    kopula(P(-20, yKop, zL1 + 2.1), 15.5, 9.5, 24, { pierscienie: 4, plaski: 0.35 }),
  ], { warstwa: 'detal', material: 'pancerzCiemny' });

  // rury w rowie osi: miedź z reaktora do rozdzielni dziobowej (kolana 45° w pionie i w poziomie)
  ruraZObejmami([P(1.5, 5.5, zD + 10.5), P(34, 5.5, zD + 10.5), [X(34) + 6.5, Y(5.5), zD + 4], P(92, 5.5, zD + 4), [X(92) + 3, Y(5.5) - 3, zD + 4], [X(172), Y(5.5) - 3, zD + 4]],
    2.2, 10, 'miedz', 26, { rGiecia: 5.5 });
  // gruba rura stalowa wzdłuż ściany rowu: ze skrzynki rufowej, kolanem 90° w dno
  skrzynka(-74, 9, -60, yDna + 0.5, 10);
  ruraZObejmami([P(-62, 14.2, zD + 4.5), P(130, 14.2, zD + 4.5), P(130, 14.2, zD - 3)], 3.4, 12, 'stalCiemna', 30, { rGiecia: 5 });
  pisarz.dodajBryle(pierscien(P(130, 14.2, zD + 0.6), [0, 0, 1], 3, 5.6, 1.2, 12), { warstwa: 'systemy', material: 'stal' });
  // kable przy ścianie rowu: ze skrzynki rufowej do rozdzielni dziobowej (kolano 45° do środka)
  for (const [y, xK, yK] of [[yDna - 1.9, 142, 7.4], [yDna - 0.7, 144, 8.8]]) {
    const zKab = zD + 1, skok = Y(y) - Y(yK);                 // skok w bok = droga wzdłuż → kolano 45°
    pisarz.dodajBryle(rura([
      P(-61, y, zKab + 3), P(-52, y, zKab + 3), [X(-52) + 3, Y(y), zKab],
      P(xK, y, zKab), [X(xK) + skok, Y(yK), zKab], [X(172), Y(yK), zKab],
    ], 0.55, 6, { rGiecia: 2 }), { warstwa: 'systemy', material: 'kabel' });
  }
  // rów boczny: jasna rura stalowa między dwiema skrzynkami, dwa kolana 45°
  {
    const yR0 = yB + 0.3 * (yC - yB), yR1 = yB + 0.7 * (yC - yB);
    skrzynka(-76, yR0 - 6, -62, yR0 + 6, 10);
    skrzynka(64, yR1 - 6, 78, yR1 + 6, 10);
    ruraZObejmami([P(-64, yR0, zD + 5), P(-10, yR0, zD + 5), [X(-10) + (Y(yR1) - Y(yR0)), Y(yR1), zD + 5], P(66, yR1, zD + 5)], 3, 10, 'stal', 28, { rGiecia: 7 });
  }

  // silniki MAIN: beczki z obręczami, żar w wylocie (średnica 0,069 L, pod okapem płyt rufy)
  const silniki = [{ y: 58, x0: -256, x1: -305.5 }, { y: 116, x0: -250, x1: -299 }];
  for (const s of silniki) {
    const r = 21;
    const a = P(s.x0, s.y, 0), b = P(s.x1, s.y, 0);
    pisarz.dodajBryle(beczka(a, b, r, 24, { segmenty: 7 }), { warstwa: 'systemy', material: 'stalCiemna' });
    const dl = a[0] - b[0];
    for (const t of [0.42, 0.62, 0.82]) {
      const rr = r * (t < 0.45 ? 1 : 0.85 + 0.15 * Math.cos((Math.PI / 2) * (t - 0.4) / 0.6));
      pisarz.dodajBryle(pierscien([a[0] - dl * t, a[1], 0], [1, 0, 0], rr - 1, rr + 1.1, 2.6, 24), { warstwa: 'systemy', material: 'stal' });
    }
    pisarz.dodajBryle(walec([b[0] + 0.2, b[1], 0], [b[0] - 0.3, b[1], 0], r * 0.85 * 0.8, 24, { licoDenka: LICO.LICO }), { warstwa: 'emisja', material: 'zar', nosnik: 'systemy' });
    sem.gniazda.push({ typ: 'main', id: `main-${sem.gniazda.length}`, x: b[0], y: b[1], z: 0, kier: [-1, 0, 0], r });
  }

  // pas okien na pionowej ścianie nadbudówki (część zgaszona — z ziarna)
  {
    const losOkien = los.galaz('okna');
    const yS = Y(62);
    for (let x = -226; x <= -120; x += 6) {
      if (!losOkien.szansa(0.65)) continue;
      pisarz.dodajBryle(skrzynia(X(x), yS - 0.2, zL1 + 3.6, X(x) + 2.2, yS + 0.35, zL1 + 5.4, { lica: { bok: LICO.LICO, dol: LICO.LICO } }),
        { warstwa: 'emisja', material: 'okno' });
    }
  }

  // ── lustro burty ────────────────────────────────────────────────────────────────────────────────────────
  pisarz.dodajLustroY(znak, { idPlus: ID_LUSTRA });
  for (let i = plytyPrzed, n = sem.plyty.length; i < n; i++) {
    const p = sem.plyty[i];
    sem.plyty.push({
      ...p, id: p.id + ID_LUSTRA, srodek: [p.srodek[0], -p.srodek[1], p.srodek[2]],
      normalna: [p.normalna[0], p.normalna[1] === 0 ? 0 : -p.normalna[1], p.normalna[2]], obrys: lustroY(p.obrys),
      os: [p.os[0], p.os[1] === 0 ? 0 : -p.os[1]], wzor: p.wzor, lustro: true,
      ...(p.polac ? { polac: { ...p.polac, py: -p.polac.py, ny: -p.polac.ny } } : {}),
    });
  }
  for (let i = masyPrzed, n = sem.masy.length; i < n; i++) {
    const m = sem.masy[i];
    sem.masy.push({ ...m, id: m.id + '-p', obrys: lustroY(m.obrys), plaszczyzny: m.plaszczyzny.map((q) => [q[0], q[1] === 0 ? 0 : -q[1], q[2], q[3]]) });
  }
  for (let i = 0, n = sem.gniazda.length; i < n; i++) {
    const g = sem.gniazda[i];
    if (g.y !== 0) sem.gniazda.push({ ...g, id: g.id + '-p', y: -g.y, kier: [g.kier[0], g.kier[1] === 0 ? 0 : -g.kier[1], g.kier[2]] });
  }

  // ══ po lustrze: lampy pozycyjne (czerwona — lewa burta, zielona — prawa, biała — rufa), podwójne kreski ════
  {
    const lampa = (material, x, y, z, wzdluzX, zwrot) => {
      for (const d of [-1.9, 1.9]) {
        const b = wzdluzX
          ? skrzynia(x + d - 1.3, zwrot > 0 ? y : y - 0.45, z, x + d + 1.3, zwrot > 0 ? y + 0.45 : y, z + 1, { lica: { bok: LICO.LICO } })
          : skrzynia(zwrot > 0 ? x : x - 0.45, y + d - 1.3, z, zwrot > 0 ? x + 0.45 : x, y + d + 1.3, z + 1, { lica: { bok: LICO.LICO } });
        pisarz.dodajBryle(b, { warstwa: 'emisja', material, nosnik: 'rdzen' });   // lampy siedzą na ścianie kadłuba
      }
    };
    lampa('lampaCzerwona', X(-15), yBurty, 6, true, 1);
    lampa('lampaZielona', X(-15), -yBurty, 6, true, -1);
    lampa('lampaBiala', xRufy, 0, zD + 8, false, -1);
  }

  // ══ semantyka ════════════════════════════════════════════════════════════════════════════════════════════
  {
    const w = sem.rowy.wezly, o = sem.rowy.odcinki;
    const szerOsi = spec.szerRowuOsi, szerBoczny = spec.szerRowu, szerSzczeliny = X(szczelina);
    const xS = X(xNad + szczelina / 2), yRB = Y((yB + yC) / 2);
    w.push({ x: xS, y: 0, z: zD, szer: szerSzczeliny });           // 0: szczelina za nadbudówką × oś
    w.push({ x: X(205), y: 0, z: zD, szer: szerOsi });             // 1: koniec dna rowu osi
    w.push({ x: X(306), y: 0, z: zD, szer: szerOsi });             // 2: wylot rozwidlenia dziobu
    w.push({ x: xS, y: yRB, z: zD, szer: szerBoczny });            // 3: szczelina × rów boczny (lewy)
    w.push({ x: X(80), y: yRB, z: zD, szer: szerBoczny });         // 4: wylot rowu bocznego (lewy)
    w.push({ x: xS, y: -yRB, z: zD, szer: szerBoczny });           // 5, 6: prawy
    w.push({ x: X(80), y: -yRB, z: zD, szer: szerBoczny });
    o.push({ a: 0, b: 1, szer: szerOsi, dno: zD, gora: zL1 });
    o.push({ a: 1, b: 2, szer: szerOsi, dno: zK, gora: zL2 });    // rozwidlenie: bez dna
    o.push({ a: 0, b: 3, szer: szerSzczeliny, dno: zD, gora: zL1 });
    o.push({ a: 3, b: 4, szer: szerBoczny, dno: zD, gora: zL1 });
    o.push({ a: 0, b: 5, szer: szerSzczeliny, dno: zD, gora: zL1 });
    o.push({ a: 5, b: 6, szer: szerBoczny, dno: zD, gora: zL1 });

    const pol = spec.L / 2 - spec.rozstawWreg * 0.5;
    for (let k = Math.ceil(-pol / spec.rozstawWreg); k * spec.rozstawWreg <= pol; k++) sem.wregi.push(k * spec.rozstawWreg);

    const g = (typ, id, x, y, z, kier, r) => sem.gniazda.push({ typ, id, x: X(x), y: Y(y), z, kier, r });
    for (const s of [1, -1]) {
      const b = s > 0 ? '' : '-p';
      g('manewr', 'manewr-rufa' + b, -221, 176 * s, 0, [0, s, 0], 5);
      g('manewr', 'manewr-dziob' + b, 184, 131 * s, 0, [0, s, 0], 5);
      g('manewr', 'manewr-gora' + b, -240, 110 * s, zL1, [0, 0, 1], 5);
      g('bron', 'bron-dziob' + b, 207, 62 * s, zL2, [0, 0, 1], 8);
      g('bron', 'bron-skrzydlo' + b, 12, 140 * s, zL2, [0, 0, 1], 8);
      g('rakiety', 'rakiety' + b, 33, yKop * s, zL1, [0, 0, 1], 5.5);
      g('pd', 'pd-dziob' + b, 288, 44 * s, zL2, [0, 0, 1], 4.8);
      g('kwatery', 'kwatery' + b, -170, 62 * s, zL1 + 4.5, [0, s, 0], 50);
      g('tarcza', 'tarcza' + b, -20, yKop * s, zL1 + 2.1, [0, 0, 1], 15.5);
      g('ladownia', 'ladownia' + b, -40, 150 * s, zL2, [0, 0, 1], 28);
    }
    g('pd', 'pd-rufa', -256, 0, zL2, [0, 0, 1], 4.8);
    g('mostek', 'mostek', -175, 0, zL5, [0, 0, 1], 39);
    g('reaktor', 'reaktor', -17, 0, zR, [0, 0, 1], rR + 6);
    g('zbiornik', 'zbiornik', -162, 0, zD - 12, [0, 0, 1], 22);
  }

  const czesci = pisarz.czesci();
  return { spec, bounds: pudloCzesci(czesci), czesci, semantyka: sem };
}

export default zbudujOkret;
