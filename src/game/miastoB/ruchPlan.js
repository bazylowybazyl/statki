// PALMA NOVA — ROZKŁAD STATKÓW: linie, przystanki, stanowiska (czyste). Ruch z tych danych liczy `ruch.js`, sprawdza `scripts/miastoB-ruch.mjs`.
//
// Miejsca biorą się z `uklad.json` projektu: korytarze `trasy`, pomosty mariny, Redy, tarcza Przystani Zero, park. Tutaj są tylko decyzje rozkładu.
// Pas gracza w kanale (|y| < 1100, czyli g < −1060) jest wolny: statki lecą nad krawędzią kanału, liniowce wyżej niż jachty, w obie strony osobno.
import { STATKI, naWodzie } from './ruch.js';

const { cos, sin, PI, hypot, floor } = Math, DEG = 180 / PI;
/** Dwa kierunki nad krawędzią kanału (g osi pasa) i wysokości [m]. */
export const PAS_KANALU = Object.freeze({ naZachod: -745, naWschod: -935, liniowce: 432, jachty: 262 });
/** Miejsce poza kadrem, gdzie statki dalekich linii zawracają (x planu). Rysują się do `KONIEC_LINII` w `ruch.js`. */
const DALEKO = 60500;
/** Przystanie promowe (pływające pomosty, model `przystan_promow`): środek, kurs osi pomostu [°]. Stanowisk po trzy z każdej strony. */
export const PRZYSTANIE = Object.freeze({
  manta: Object.freeze({ x: 4330, g: 40, kurs: 90 }), perlaZach: Object.freeze({ x: 5470, g: 3120, kurs: 60 }), perlaWsch: Object.freeze({ x: 6640, g: 3420, kurs: 90 }), pien: Object.freeze({ x: 12330, g: 3590, kurs: 90 }), marina: Object.freeze({ x: 20760, g: 530, kurs: 0 })
});
/** Odstęp stanowisk wzdłuż pomostu i środek promu od jego osi [m]. */
export const STANOWISKO = Object.freeze({ odstep: 64, od: 76 });
/** Stanowiska jachtów w marinie: odsunięcie od osi pomostu, pierwszy rząd, odstęp rzędów [m]. */
const MARINA = Object.freeze({ od: 262, g0: 830, krok: 268, rzedy: 6 });

/** Punkty korytarza z `uklad.json`, odsunięte w prawo od kierunku lotu o `bok` i w górę o `dh`; `wstecz` — lot w drugą stronę. Końce (miejsca postoju) wypadają. */
export function korytarz(dane, nazwa, bok = 0, dh = 0, wstecz = false, utnij = [1, 1]) {
  const T = dane.trasy.find((q) => q.nazwa === nazwa); if (!T) throw new Error('nie ma trasy ' + nazwa); const P = wstecz ? [...T.punkty].reverse() : T.punkty;
  return P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], tx = b[0] - a[0], tg = b[1] - a[1], l = hypot(tx, tg) || 1; return [p[0] - tg / l * bok, p[1] + tx / l * bok, p[2] + dh]; }).slice(utnij[0], P.length - utnij[1]);
}

/** Stanowisko promu na przystani: `strona` +1 / −1, `nr` 0…2. Prom stoi dziobem od pomostu. */
export function stanowiskoPromu(P, strona, nr, h) {
  const a = P.kurs / DEG, w = (nr - 1) * STANOWISKO.odstep, u = strona * STANOWISKO.od, x = P.x + cos(a) * w - sin(a) * u, g = P.g + sin(a) * w + cos(a) * u;
  return { x, g, h, kurs: P.kurs + 90 * strona };
}

/** Stanowiska mariny: { x, g, kurs, los } — 36, po dwanaście na pomost, dziób od pomostu. */
export function stanowiskaMariny(dane) {
  const wyn = []; for (const p of dane.marina.pomosty) for (const z of [-1, 1]) for (let k = 0; k < MARINA.rzedy; k++) { const n = wyn.length, los = (n * 7.31 + .37) % 1; wyn.push({ x: p + z * (MARINA.od + (los - .5) * 14), g: MARINA.g0 + MARINA.krok * k, kurs: (z > 0 ? 0 : 180) + ((n * 3.77 + .2) % 1 - .5) * .9, los, pomost: p, strona: z, rzad: k }); }
  return wyn;
}
/** Numery stanowisk (kolejność `stanowiskaMariny`: pomost × strona × rząd): z których odpływają jachty rozkładu i które stoją puste. */
export const JACHTY_ROZKLADU = Object.freeze({ zachod: [2, 14, 25], wschod: [34, 32], palma: [11, 5], przyloty: [31, 19, 8] }), WOLNE = Object.freeze([3, 21, 27]);

/** Kolejność stanowisk w sznurze i odstęp promów [s], dobrane symulacją (`scripts/miastoB-ruch.mjs`). */
export const KOLEJ = Object.freeze({ manta: { kolej: ['012', '210'], odstep: 11 }, perla: { kolej: ['012', '012'], odstep: 9 }, pien: { kolej: ['012', '210'], odstep: 7.5 }, marina: { kolej: ['012', '210'], odstep: 11 } });

export function planRuchu(U) {
  const D = U.dane, HW = D.woda, linie = [], P = PAS_KANALU, hj = HW + naWodzie('jacht'), hl = HW + naWodzie('liniowiec'), hp = HW + naWodzie('prom'), M = stanowiskaMariny(D), J = JACHTY_ROZKLADU;
  // za miastem (x ponad 38 km) nikt ich nie ogląda z bliska: lecą tam prawie dwa razy szybciej
  const pas = (x0, x1, g, h, v) => { const n = Math.max(1, Math.round(Math.abs(x1 - x0) / 4000)); return Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n; return [x, g, h, v ?? (Math.min(x, x + (x1 - x0) / n) > 37000 ? 165 : undefined)]; }); };

  // ── Liniowce: z dalekiej bramy nad krawędzią kanału do nabrzeża „Manty” i z powrotem. Stoją burtą do kanału, jeden za drugim, wzdłuż czół pomostów ──
  const [mx, mg] = [D.jedyne.find((q) => q.id === 'manta').x, -286], dok = (x, postoj) => ({
    kroki: [
      { x, g: mg, h: hl, kurs: 180, czas: postoj, waga: .12 },
      // w górę, bokiem nad kanał (dach terminalu jest wyżej niż burta), tam zawraca na wschód
      { przez: [[x, mg, 352, 16, 180], [x - 60, -640, 412, 18, 180], [x - 120, -705, 416, 18, 180], [x - 420, -705, 420, 20], [x - 470, -757, 422, 14], [x - 160, -768, 426, 22], [x + 900, P.naWschod, P.liniowce], ...pas(9000, DALEKO, P.naWschod, P.liniowce)] },
      { x: DALEKO + 700, g: (P.naWschod + P.naZachod) / 2, h: P.liniowce, kurs: 180, czas: 5, waga: 1 },
      { przez: [...pas(DALEKO, 7400, P.naZachod, P.liniowce), [x + 1500, P.naZachod, 426, 42], [x + 420, P.naZachod + 20, 412, 26, 180], [x + 40, -640, 392, 18, 180], [x, mg, 352, 14, 180]] }
    ]
  });
  linie.push({ nazwa: 'liniowce kanał – Manta', rodzaj: 'liniowiec', model: 'liniowiec', T: 2400, sciezki: [dok(mx + 338, 480), dok(mx - 340, 700)], statki: [[0, 0], [0, 760], [0, 1640], [1, 380], [1, 1400]] });

  // ── Jachty ──
  // Nad mariną lecą na jej wysokości, na stanowisko i ze stanowiska schodzą pionowo: rzędy są gęste.
  const jacht = (nazwa, stan, kroki, fazy, T = 1200) => linie.push({ nazwa, rodzaj: 'jacht', T, sciezki: stan.map((nr) => ({ nazwa: `${nazwa} ${nr}`, kroki: kroki(M[nr]) })), statki: stan.map((nr, i) => [i, fazy[i], `jacht_${nr % 3}`]) });
  const cuma = (m, waga = 1, czas = 30) => ({ x: m.x, g: m.g, h: hj, kurs: m.kurs, czas, waga }), nad = (m, h = P.jachty, v = 42) => [m.x, m.g, h, v];
  // Do kanału i z kanału przechodzą pod łukiem „Tęczy” (nad nią i obok niej tor schodzi za nisko), każdy swoją stroną.
  const naKanal = [[22060, 980, 262, 36], [22060, 300, 262, 45]], zKanalu = [[21770, 200, 262, 42], [21770, 980, 262, 34]], wprawo = [[22500, -420, 262, 62], [24200, P.naWschod, P.jachty]], zPrawej = [[23500, P.naZachod, P.jachty], [22000, -480, 262, 62]];
  // Na zachód lecą nad kanałem, przed ujściem Zapadliska. W zatoce wodują, płyną z kilwaterem, stają i startują z wody. Pola regat omijają.
  jacht('jachty marina – Reda Zachodnia', J.zachod, (m) => [cuma(m), { przez: [nad(m), ...naKanal, [21500, -560, 262, 62], ...pas(19400, 1900, P.naZachod, P.jachty), [560, -620, 236, 68], [250, 120, 150, 52], [380, 700, 72, 40], [620, 1180, hj + 3, 30], [860, 1520, hj, 22], [1020, 1740, hj, 12]] },
    { x: 1180, g: 1940, h: hj, kurs: 45, czas: 40, waga: .8 }, { przez: [[1400, 2080, hj, 7], [1720, 2060, hj, 9], [1870, 1820, hj, 14], [1880, 1450, hj, 25], [1850, 950, hj, 40], [1830, 420, hj + 34, 54], [1900, -260, 190, 62], [2700, P.naWschod, 262], ...pas(4600, 19000, P.naWschod, P.jachty), [20900, -640, 262, 62], ...zKanalu, nad(m)] }], [440, 860, 160]);
  jacht('jachty marina – Reda Wschodnia', J.wschod, (m) => [cuma(m), { przez: [nad(m), [24060, 2200, 190, 42], [24330, 2650, 90, 38], [24540, 3050, hj + 3, 30], [24680, 3400, hj, 20]] },
    { x: 24800, g: 3740, h: hj, kurs: 68, czas: 80, waga: 1 }, { przez: [[24880, 3990, hj, 7], [24700, 4170, hj, 8], [24460, 4060, hj, 12], [24290, 3700, hj, 24], [24130, 3150, hj, 38], [24000, 2600, hj + 36, 48], [23950, 2050, 190, 46], nad(m)] }], [460, 1000]);
  jacht('jachty marina – Brama Palmy', J.palma, (m) => [cuma(m), { przez: [nad(m), [21700, 2760, 262, 40], [21150, 3080, 170, 44], [20760, 3420, 80, 36], [20470, 3700, hj + 3, 28], [20250, 3920, hj, 18]] },
    { x: 20050, g: 4120, h: hj, kurs: 135, czas: 90, waga: 1 }, { przez: [[19880, 4270, hj, 7], [19700, 4190, hj, 8], [19740, 3950, hj, 14], [20050, 3640, hj, 26], [20480, 3240, hj + 8, 40], [20850, 2900, 120, 44], [21150, 2640, 235, 40], nad(m)] }], [500, 1160]);
  jacht('jachty kanał – marina', J.przyloty, (m) => [cuma(m), { przez: [nad(m), ...naKanal, ...wprawo, ...pas(27000, DALEKO, P.naWschod, P.jachty)] }, { x: DALEKO + 260, g: (P.naWschod + P.naZachod) / 2, h: P.jachty, kurs: 180, czas: 5, waga: .2 },
    { przez: [...pas(DALEKO, 26000, P.naZachod, P.jachty), ...zPrawej, ...zKanalu, nad(m)] }], [300, 880, 20]);

  // ── Promy: sznury po trzy. Każdy ma swoje stanowisko na obu końcach, w locie jadą jeden za drugim, w obie strony osobno ──
  const [px, pg] = D.przystan, platek = (i) => { const a = i * PI / 5 + .3; return { x: px + 344 * cos(a), g: pg + 344 * sin(a), h: 42.3 - STATKI.prom.pudlo[2] + .6, kurs: a * DEG }; }, BOK = 25;
  // W stronę „tam” lecą niżej, z powrotem `NAD_LINIA` metrów wyżej: przy przystaniach oba tory się krzyżują. `kolej` — które stanowisko zajmuje kolejny
  // prom sznura na początku i na końcu linii (pierwszy przylatuje na najdalsze, pierwszy odlatuje z najbliższego toru), `odstep` — sekundy między promami.
  const NAD_LINIA = 55, sznury = (ile, T, odstep) => Array.from({ length: ile * 3 }, (_, i) => [i % 3, floor(i / 3) * T / ile + (i % 3) * odstep]);
  const linia = (nazwa, T, ile, A, B, tam, zpowrotem, hA, hB, { kolej = ['012', '012'], odstep = 7 } = {}) => linie.push({ nazwa, rodzaj: 'prom', model: 'prom', T, sznur: true, statki: sznury(ile, T, odstep), sciezki: [0, 1, 2].map((k) => {
    const a = A(+kolej[0][k]), b = B(+kolej[1][k]);
    return { nazwa: `${nazwa} ${k}`, kroki: [{ ...a, czas: 32 }, { przez: [[a.x, a.g, hA], ...tam, [b.x, b.g, hB]] }, { ...b, czas: 32 }, { przez: [[b.x, b.g, hB + NAD_LINIA], ...zpowrotem, [a.x, a.g, hA + NAD_LINIA]] }] };
  }) });
  const st = (p, strona) => (k) => stanowiskoPromu(PRZYSTANIE[p], strona, k, hp), oba = (nazwa, utnij) => [korytarz(D, nazwa, BOK, 0, false, utnij), korytarz(D, nazwa, BOK, NAD_LINIA, true, [utnij[1], utnij[0]])];
  linia('prom Przystań Zero – Manta', 300, 3, (k) => platek(4 + k), st('manta', -1), ...oba('prom Przystań Zero – Manta', [1, 2]), 125, 110, KOLEJ.manta);
  linia('prom Manta – Perła', 300, 2, st('manta', 1), st('perlaZach', 1), ...oba('prom Manta – Perła', [4, 1]), 110, 120, KOLEJ.perla);
  linia('prom Perła – pień', 2400 / 7, 2, st('perlaWsch', -1), st('pien', 1), ...oba('prom Perła – pień', [1, 3]), 110, 130, KOLEJ.pien);
  linia('prom Przystań Zero – Marina Zero', 480, 4, (k) => platek(7 + k), st('marina', -1), ...oba('prom Przystań Zero – Marina Zero', [1, 3]), 125, 130, KOLEJ.marina);
  const petla = (nazwa, rodzaj, model, T, ile, punkty, faza = 0, nierowno = .45) => linie.push({ nazwa, rodzaj, model, T, sciezki: [{ petla: punkty }], statki: Array.from({ length: ile }, (_, i) => { const m = typeof model === 'string' ? model : model[i % model.length]; return [0, faza + i * T / ile + ((i * 5.37) % 1 - .5) * T / ile * nierowno, m]; }) });
  // „Grot i Fok”: linia widokowa bez lądowania. Sznur leci nad mostem i przez obręcz Koła, okrąża obie wieże i wraca drugą stroną korytarza. Tor kolejki mija
  // wieże od strony morza tuż pod h 1150, więc okrążenie idzie wyżej.
  { const Z = D.jedyne.find((q) => q.id === 'zagiel'), R = 590, [tam, zpowrotem] = oba('prom Przystań Zero – Grot i Fok', [2, 4]), kolo = []; for (let i = 0; i <= 13; i++) { const a = (-150 + i * 23.5) / DEG; kolo.push([Z.x + R * cos(a), Z.g + R * sin(a), 1300, 78]); }
    const [ax, ag, ah] = tam[0], [bx, bg, bh] = zpowrotem[zpowrotem.length - 1], ux = -cos(D.os / DEG), ug = -sin(D.os / DEG); petla('prom Przystań Zero – Grot i Fok', 'prom', 'prom', 2400 / 7, 24, [...tam, ...kolo, ...zpowrotem, [bx + ux * 420 + ug * 150, bg + ug * 420 - ux * 150, bh - 25, 74], [(ax + bx) / 2 + ux * 640, (ag + bg) / 2 + ug * 640, (ah + bh) / 2, 68], [ax + ux * 420 - ug * 150, ag + ug * 420 + ux * 150, ah + 20, 74]], 0, .35); }
  // Promy na postoju: zajęte płatki Przystani i wolne stanowiska przystani.
  { const stoi = [platek(1), platek(3), ...[['perlaZach', -1, 0], ['perlaZach', -1, 2], ['pien', -1, 1], ['marina', 1, 0], ['marina', 1, 1]].map(([p, s, k]) => stanowiskoPromu(PRZYSTANIE[p], s, k, hp))]; linie.push({ nazwa: 'promy na postoju', rodzaj: 'prom', model: 'prom', T: 8, sciezki: stoi.map((q) => ({ kroki: [{ ...q, czas: 8 }] })), statki: stoi.map((_, i) => [i, 0]) }); }

  // ── Taksówki: pętle bez postoju nad promenadami i wokół atrakcji ──
  const [zx, zg] = [D.zapadlisko.x, D.zapadlisko.g], luk = (q, h, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) / DEG; return [zx + D.zapadlisko.a * q * cos(a), zg + D.zapadlisko.b * q * sin(a), h]; });
  petla('taksówki korony zapory', 'taksowka', 'taksowka', 480, 20, [...luk(1.115, 150, 20, 160, 22), ...luk(1.205, 118, 160, 20, 22)]);
  petla('taksówki plaży', 'taksowka', 'taksowka', 300, 14, [[14150, 30, 140], [15500, 30, 136], [16700, 30, 138], [17700, 40, 136], [18060, 220, 124], [17800, 390, 100], [16900, 470, 88], [16100, 560, 92], [15300, 1120, 104], [14500, 1040, 110], [14480, 560, 120]]);
  petla('taksówki laguny', 'taksowka', 'taksowka', 300, 14, [[4700, 330, 92], [5350, 700, 84], [5750, 1500, 88], [5330, 2350, 96], [5180, 3300, 92], [6050, 3950, 96], [7000, 3600, 92], [6650, 2700, 84], [6350, 1700, 88], [6400, 700, 96], [5600, 140, 90]]);
  petla('taksówki palmy', 'taksowka', 'taksowka', 300, 12, petlaPnia(D, 150));
  petla('taksówki mariny', 'taksowka', 'taksowka', 300, 14, [[20640, 1050, 352], [21200, 780, 352], [22200, 760, 352], [23300, 790, 352], [23980, 1100, 352], [23990, 2300, 352], [23500, 2720, 352], [21000, 2720, 352], [20620, 2300, 352]]);

  // ── Motorówki: szybkie kursy po lagunie z długim kilwaterem ──
  const lodz = ['lodz_duza', 'lodz_srednia'], w = (T, v) => T.map(([x, g]) => [x, g, HW, v]);
  petla('motorówki Muszli', 'motorowka', lodz, 300, 5, w([[2700, 2350], [3400, 2300], [3880, 2700], [3920, 3300], [3600, 3950], [2950, 4180], [2560, 3650], [2520, 2900]]));
  petla('motorówki Perły', 'motorowka', lodz, 300, 5, w([[6500, 4080], [7300, 3980], [8030, 4020], [8190, 4330], [7720, 4590], [6950, 4630], [6480, 4430]]), 40);
  petla('motorówki plaża', 'motorowka', lodz, 200, 4, w([[14700, 1700], [15600, 1500], [16250, 1250], [16250, 850], [15900, 880], [15500, 1230], [14900, 1300]]), 90);
  // wyścig dookoła najdalszego atolu
  { const [[ax, ag]] = D.atole[5]; petla('motorówki atolu', 'motorowka', lodz, 400, 7, w(Array.from({ length: 12 }, (_, i) => [ax + (900 + 90 * sin(i * 2.2)) * cos(i * PI / 6), ag + (860 + 70 * cos(i * 1.7)) * sin(i * PI / 6)])), 150); }
  return { linie, marina: M, hJacht: hj, hLiniowiec: hl, hProm: hp };
}

/** Pętla wzdłuż pnia palmy: w jedną stronę po jednej, w drugą po drugiej stronie osi, ze wznoszeniem nad kolejnymi progami; `v` — odsunięcie od osi [m]. */
function petlaPnia(D, v) {
  const [x0, g0] = D.palma.srodek, c = cos(D.os / DEG), q = sin(D.os / DEG), os = (u, w) => [x0 + u * c - w * q, g0 + u * q + w * c], w = [], h = (u) => 345 + Math.max(0, u + 2300) * .185;
  for (let i = 0; i <= 7; i++) { const u = -3500 + i * 640; w.push([...os(u, -v), h(u)]); } for (let i = 7; i >= 0; i--) { const u = -3500 + i * 640; w.push([...os(u, v), h(u) + 34]); } return w;
}
