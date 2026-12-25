// ============================================================
// PODGLĄD ŚWIATEŁ OKRĘTÓW — SCENY (moduł czysty: bez three i DOM). Kto gdzie stoi, skąd patrzy kamera, w czym świeci światło.
//
// Układ to układ FIZYKI (X wschód, Y północ, Z w górę) wokół miejsca sceny: `MIEJSCA` mówi, gdzie ono leży przy Ziemi (cień planety,
// Słońce, powietrze nad nocną stroną). Poza okrętu: środek masy (rama P0) i kąty w stopniach. `pochyl` > 0 podnosi dziób,
// `przechyl` > 0 podnosi lewą burtę.
//
// UJĘCIE ma jedną z trzech postaci:
//   { id, kadr }                 — zablokowana kamera gry (40°), `kadr` = jednostki świata na wysokość okna, środek w `srodek`,
//   { id, kadr, az, kat, cel }   — ta sama kamera wolna: azymut i kąt od pionu [stopnie], patrzy na `cel`,
//   { id, oko, cel }             — oko i cel wprost.
// `wUkladzie: 'gracz'` liczy `oko` i `cel` w ramie okrętu (dziób +X, lewa burta +Y, góra +Z), więc kadr jedzie z jego pozą.
// `szukacz` — punkt, na który świeci reflektor za myszą (bez niego zgaszony).
// ============================================================

const DEG = Math.PI / 180;

/** Okręty podglądu w kolejności `fiz.okrety`: gracz pierwszy, wrak ostatni (13 sprawnych i wrak). */
export const FLOTA = Object.freeze([
  { id: 'gracz', model: 'supercapital-tn' },
  { id: 'mars', model: 'supercapital-mars' },
  { id: 'pancernik', model: 'pancernik-mars' },
  { id: 'pirat', model: 'iron-skull' },
  { id: 'pirat2', model: 'iron-skull' },
  { id: 'm07', model: 'niszczyciel-mars' },
  { id: 'm07b', model: 'niszczyciel-mars' },
  { id: 'm14', model: 'fregata-mars' },
  { id: 'hasta', model: 'hasta' },
  { id: 'hasta2', model: 'hasta' },
  { id: 'custos', model: 'custos' },
  { id: 'custos2', model: 'custos' },
  { id: 'custos3', model: 'custos' },
  { id: 'wrak', model: 'hasta', wrak: true }
].map(Object.freeze));

/** Dziób gracza (Aquila, rama P0) [j.] i odsunięcie jego dwóch reflektorów od osi: wychodzą z końców skrajnych piór. */
export const DZIOB_GRACZA = 1046;
export const BOK_REFLEKTORA = 167;

/**
 * Wrak rozbija się RAZ przy starcie i zostaje na swoim miejscu (jego płyty lecą w świecie, nie przy kadłubie), dlatego scena
 * z zasłoną stoi przy nim, z dala od rzędu startowego okrętów.
 */
export const MIEJSCE_WRAKU = Object.freeze({ x: 3350, y: -8680, z: 50, kurs: 118, pochyl: -14, przechyl: 32 });
const W0 = [0, -9000, 0];

const p = (x, y, z, kurs = 0, pochyl = 0, przechyl = 0) => ({ x, y, z, kurs, pochyl, przechyl });
const pw = (x, y, z, kurs = 0, pochyl = 0, przechyl = 0) => p(W0[0] + x, W0[1] + y, W0[2] + z, kurs, pochyl, przechyl);
const vw = (x, y, z) => [W0[0] + x, W0[1] + y, W0[2] + z];

/** Bitwa: 13 okrętów i wrak poza nią. Ta sama flota gra w scenie DALEKO. */
const BITWA = {
  gracz: p(-2300, -350, 0, 12, 0, -4), hasta: p(-1750, 780, 120, 4), hasta2: p(-2500, -1450, -140, 22), custos: p(-900, -900, 60, 10),
  custos2: p(-1250, 1350, 220, -8), custos3: p(-600, 260, -90, 0),
  mars: p(2350, 420, 40, 190, 0, 5), pancernik: p(1750, -900, -120, 168), m07: p(900, 1000, 160, 205), m07b: p(1300, -1750, 40, 150), m14: p(500, -330, 120, 184),
  pirat: p(300, 2150, 0, 262), pirat2: p(1900, 1900, -160, 236)
};

/** Rozruch, dwa trafienia i zgaszenie okrętu: chwile [s] od początku sceny. `petla` — długość pokazu na stronie. */
export const PRZEBIEG_GASNIE = Object.freeze({
  zdarzenia: Object.freeze([
    Object.freeze({ t: 0, co: 'wylaczony' }), Object.freeze({ t: 0.5, co: 'wlacz' }),
    Object.freeze({ t: 7.6, co: 'trafienie', sila: 0.45 }), Object.freeze({ t: 9.6, co: 'urwij' }), Object.freeze({ t: 12, co: 'wylacz' })
  ]),
  klatki: Object.freeze([0.4, 1.6, 2.2, 2.7, 3.1, 3.5, 3.9, 4.3, 5, 7.5, 7.64, 7.66, 7.7, 7.74, 7.9, 8.5, 9.5, 9.68, 11.8, 12.3, 12.6, 12.9, 13.2, 13.8]),
  petla: 15.5
});

/** Ziemia mapy układu (`src/gra/mapaUkladu.js`, skala ×1) ma w obrazie promień 37 800 j. i 2646 j. powietrza. */
export const ZIEMIA_R = 37800;
/**
 * Miejsca przy Ziemi: `obrot` — kąt [°] od osi cienia (0 = dokładnie za planetą) i odległość od jej środka [j.].
 * Stoi tam początek fizyki. Test sprawdza widoczność Słońca lustrem `widocznoscSloncaCpu`.
 */
export const MIEJSCA = Object.freeze({
  cien: Object.freeze({ obrot: 0, odl: 60000 }),
  slonce: Object.freeze({ obrot: -72, odl: 64000 }),
  powietrze: Object.freeze({ obrot: 6, odl: ZIEMIA_R + 1700 })
});

/** Ośrodek bez niczego: światło nie ma w czym świecić. */
const PUSTKA = Object.freeze({ tlo: 0, powietrze: null, kule: Object.freeze([]) });

/**
 * Doba Ziemi [rad] na początku każdej sceny: zrzuty mają to samo tło, a wielki gryz jest po drugiej stronie kuli niż wszystkie miejsca
 * (test liczy to dla najdłuższej sceny).
 */
export const DOBA_ZIEMI = 35 * DEG;
/** Punkt na posadzce ringu, w który świeci reflektor za myszą w ujęciu „posadzka”. Wierzch posadzki ma z = −440. */
const NA_POSADZCE = Object.freeze([2450, -160, -440]);

/** Nawigacyjne lampy gracza (id 1) są w środku błysku w tej chwili i co 1,6 s (`shipNavLights.js`, wzór „double”). */
export const CHWILA_BLYSKU = 0.6512;
/** Chwila zrzutu [s]: światła zdążyły się rozpalić, a lampy nawigacyjne błyskają. */
export const CHWILA_ZRZUTU = CHWILA_BLYSKU + 1.6 * 4;

export const SCENY = Object.freeze({
  SAM: {
    nazwa: 'Sam okręt', opis: 'Okręt gracza w cieniu planety.', miejsce: 'cien', osrodek: PUSTKA,
    okrety: { gracz: p(0, 0, 0, 24) },
    ujecia: [
      { id: 'gra', kadr: 4800, srodek: [900, 400, 0] },
      { id: 'kadlub', kadr: 1500, az: -38, kat: 58, cel: [120, 40, 20] },
      { id: 'dziob', wUkladzie: 'gracz', oko: [1700, 900, 420], cel: [760, 0, 0] },
      { id: 'szukacz', kadr: 5200, srodek: [1500, 300, 0], szukacz: [3300, -700, 0] }
    ]
  },
  SLONCE: {
    nazwa: 'W Słońcu', opis: 'Ten sam okręt w pełnym Słońcu, przed nim okręt Marsa.', miejsce: 'slonce', osrodek: PUSTKA,
    okrety: { gracz: p(0, 0, 0, 24), mars: p(3300, 1350, 0, 118) },
    ujecia: [{ id: 'gra', kadr: 5200, srodek: [1500, 550, 0] }, { id: 'blisko', kadr: 2300, az: -30, kat: 62, cel: [900, 330, 0] }]
  },
  PRZECHYL: {
    nazwa: 'Pochylony i przechylony', opis: 'Dziób 25° w górę, przechył 40°, okręt wyżej niż reszta. Światło ma iść za dziobem.', miejsce: 'cien',
    osrodek: Object.freeze({ tlo: 0.06, powietrze: null, kule: Object.freeze([]) }),
    okrety: { gracz: p(0, 0, 900, 30, 25, 40), pancernik: p(1960, 1130, 1955, 118, 8, -20), custos: p(900, -900, 0, 40) },
    ujecia: [{ id: 'gra', kadr: 5200, srodek: [900, 520, 1150] }, { id: 'bok', kadr: 4200, az: 28, kat: 84, cel: [950, 540, 1250] }]
  },
  ZASLONA: {
    nazwa: 'Okręt w snopie', opis: 'Pancernik wchodzi w światło gracza, obok niego wrak z lecącymi płytami. Za nimi ma być cień.', miejsce: 'cien',
    osrodek: Object.freeze({ tlo: 0.05, powietrze: null, kule: Object.freeze([[W0[0] + 2700, W0[1], W0[2] + 20, 1700, 0.5]]) }),
    // w chwili zrzutu pancernik zasłania cały prawy reflektor i połowę lewego: obok siebie widać światło i cień, wrak stoi w świetle
    okrety: { gracz: pw(0, 0, 0, 0), pancernik: pw(2500, -260, 0, 78, 0, 12), wrak: null },
    ruch: (t, P) => { P.pancernik.y = W0[1] - 260 + 330 * Math.sin((t - CHWILA_ZRZUTU) * 0.22); },
    // narzędzie robi z tego planszę: okręt wchodzi w światło, a jego cień idzie po snopie
    seria: Object.freeze({ ujecie: 1, klatki: Object.freeze([1.4, 3.8, 6.2, 8.6, 11, 13.4]) }),
    ujecia: [
      { id: 'gra', kadr: 4200, srodek: vw(1900, 0, 0) },
      { id: 'bok', kadr: 2600, az: 12, kat: 74, cel: vw(2300, 0, 0) },
      { id: 'pod-swiatlo', oko: vw(4700, 420, 330), cel: vw(1900, 0, 0) },
      // zza lewej burty: widać tę stronę pancernika, w którą bije światło, i cień po drugiej
      { id: 'oswietlony', kadr: 1900, az: -58, kat: 68, cel: vw(2500, -160, 0) }
    ]
  },
  'W-SNOPIE': {
    nazwa: 'Kamera w snopie', opis: 'Oko w środku światła: do przodu, w bok na drugi snop z małym okrętem i pod światło.', miejsce: 'cien',
    osrodek: Object.freeze({ tlo: 0.14, powietrze: null, kule: Object.freeze([]) }),
    okrety: { gracz: p(0, 0, 0, 0), mars: p(4300, 260, 0, 208), custos: p(2800, -190, 10, 75, 0, 8) },
    ujecia: [
      { id: 'przod', oko: [DZIOB_GRACZA + 900, BOK_REFLEKTORA, 30], cel: [4300, 160, 0] },
      { id: 'bok', oko: [DZIOB_GRACZA + 1500, BOK_REFLEKTORA + 40, 40], cel: [2950, -500, -20] },
      { id: 'wstecz', oko: [DZIOB_GRACZA + 1900, 40, 60], cel: [DZIOB_GRACZA - 300, 0, 0] }
    ]
  },
  'PATRZY-W-LAMPE': {
    nazwa: 'Światło prosto w oczy', opis: 'Okręt świeci w kamerę: na wprost, 12° i 35° obok.', miejsce: 'cien', osrodek: PUSTKA,
    okrety: { gracz: p(0, 0, 0, 0) },
    ujecia: [
      { id: 'wprost', oko: [DZIOB_GRACZA + 2600, 0, 60], cel: [DZIOB_GRACZA - 200, 0, 0] },
      { id: '12-stopni', oko: [DZIOB_GRACZA + 2540, 540, 90], cel: [DZIOB_GRACZA - 200, 0, 0] },
      { id: '35-stopni', oko: [DZIOB_GRACZA + 2130, 1490, 240], cel: [DZIOB_GRACZA - 200, 0, 0] }
    ]
  },
  RING: {
    nazwa: 'Ściana i posadzka', opis: 'Światło na stali ringu, przed ścianą mały okręt rzuca cień. Na ścianie nieruchome oprawy, reflektor za myszą świeci na ścianę i na posadzkę.', miejsce: 'cien', ring: true,
    osrodek: Object.freeze({ tlo: 0.22, powietrze: null, kule: Object.freeze([]) }),
    okrety: { gracz: p(0, 0, 0, 0), custos: p(2250, 175, 20, 96, 0, 10) },
    ujecia: [
      { id: 'gra', kadr: 4600, srodek: [2100, 0, 0] },
      { id: 'sciana', oko: [1500, -1300, 420], cel: [3500, 120, -40] },
      { id: 'posadzka', oko: [3250, 560, 40], cel: [2330, -180, -400], szukacz: NA_POSADZCE },
      { id: 'szukacz', kadr: 4600, srodek: [2100, 0, 0], szukacz: [3590, 1050, 160] }
    ]
  },
  BITWA: {
    nazwa: 'Bitwa', opis: 'Trzynaście okrętów trzech stron i dym.', miejsce: 'cien',
    osrodek: Object.freeze({ tlo: 0.03, powietrze: null, kule: Object.freeze([
      [150, 350, 0, 1300, 0.55], [1450, -1250, -40, 900, 0.7], [-1300, 950, 80, 700, 0.45], [900, 1900, 0, 1000, 0.5]].map(Object.freeze)) }),
    okrety: BITWA,
    ujecia: [{ id: 'gra', kadr: 6200, srodek: [0, 150, 0] }, { id: 'nisko', kadr: 3600, az: -62, kat: 72, cel: [-300, 200, 0] }]
  },
  DALEKO: {
    nazwa: 'Z daleka (20 km)', opis: 'Ta sama flota z 20 km.', miejsce: 'cien',
    osrodek: Object.freeze({ tlo: 0.03, powietrze: null, kule: Object.freeze([]) }),
    okrety: BITWA,
    ujecia: [{ id: 'gra', kadr: 2 * 20000 * Math.tan(25 * DEG), srodek: [0, 150, 0] }]
  },
  GASNIE: {
    nazwa: 'Rozpalanie, trafienie, gaszenie', opis: 'Rozruch okrętu, trafienie, urwany kawał dziobu i zgaszenie, w kółko.', miejsce: 'cien', osrodek: Object.freeze({ tlo: 0.05, powietrze: null, kule: Object.freeze([]) }),
    okrety: { gracz: p(0, 0, 0, 0) }, przebieg: PRZEBIEG_GASNIE,
    ujecia: [{ id: 'dziob', kadr: 2300, az: -24, kat: 60, cel: [900, 0, 0] }]
  },
  ATMOSFERA: {
    nazwa: 'W powietrzu', opis: 'Nisko nad nocną stroną Ziemi: gęste powietrze i chmura na drodze światła.', miejsce: 'powietrze',
    // dziób lekko ku Ziemi: światło schodzi w coraz gęstsze powietrze, a chmura stoi za małym okrętem
    osrodek: Object.freeze({ tlo: 0, powietrze: Object.freeze({ R: ZIEMIA_R, h: 900, gestosc: 1 }), kule: Object.freeze([[2450, 1900, -60, 900, 0.8]]) }),
    okrety: { gracz: p(0, 0, 0, 38), hasta: p(2010, 1390, 20, 150, 0, 8) },
    ujecia: [{ id: 'gra', kadr: 4800, srodek: [1200, 750, 0] }, { id: 'nisko', kadr: 3200, az: -8, kat: 76, cel: [1250, 950, 0] }]
  }
});

/** Macierz obrotu okrętu (wiersze; kolumny: dziób, lewa burta, góra) z kątów w stopniach. */
export function macierzPozy(P, out = new Float64Array(9)) {
  const k = P.kurs * DEG, a = P.pochyl * DEG, f = P.przechyl * DEG;
  const ck = Math.cos(k), sk = Math.sin(k), ca = Math.cos(a), sa = Math.sin(a), cf = Math.cos(f), sf = Math.sin(f);
  // bez przechyłu: dziób (ck·ca, sk·ca, sa), lewa burta (−sk, ck, 0), góra (−ck·sa, −sk·sa, ca)
  const gx = -ck * sa, gy = -sk * sa, gz = ca;
  out[0] = ck * ca; out[3] = sk * ca; out[6] = sa;
  out[1] = -sk * cf + gx * sf; out[4] = ck * cf + gy * sf; out[7] = gz * sf;
  out[2] = sk * sf + gx * cf; out[5] = -ck * sf + gy * cf; out[8] = gz * cf;
  return out;
}

/** Punkt z ramy okrętu do układu fizyki. */
export function zRamy(P, v, R = macierzPozy(P)) {
  return [P.x + R[0] * v[0] + R[1] * v[1] + R[2] * v[2], P.y + R[3] * v[0] + R[4] * v[1] + R[5] * v[2], P.z + R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
}

/** Pozy okrętów sceny w chwili t: { id: poza } — nowe obiekty (scena jest wzorem i się nie zmienia). Wrak nie ma pozy (stoi, gdzie padł). */
export function pozySceny(scena, t) {
  const P = {};
  for (const [id, q] of Object.entries(scena.okrety)) if (q) P[id] = { ...q };
  scena.ruch?.(t, P);
  return P;
}

/**
 * Ujęcie → nastawy kamery gry (`src/gra/kamera.js`): { wolna, zoom, az, kat, srodek [3], przes [3] }. `srodek` idzie do kamery jako
 * poza okrętu, `przes` to przesunięcie celu od niego. `viewH` [px CSS], `fov` pionowy [°].
 */
export function kameraUjecia(U, pozy, viewH, fov = 50) {
  const G = pozy.gracz || { x: 0, y: 0, z: 0, kurs: 0, pochyl: 0, przechyl: 0 }, tg = Math.tan(fov * DEG / 2);
  const naSwiat = (v) => (U.wUkladzie ? zRamy(pozy[U.wUkladzie], v) : v);
  if (U.oko) {
    const oko = naSwiat(U.oko), cel = naSwiat(U.cel), d = [cel[0] - oko[0], cel[1] - oko[1], cel[2] - oko[2]];
    const l = Math.sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2) || 1;
    return { wolna: true, zoom: viewH / (2 * l * tg), az: Math.atan2(-d[0], d[1]) / DEG, kat: Math.acos(Math.max(-1, Math.min(1, -d[2] / l))) / DEG, srodek: cel, przes: [0, 0, 0] };
  }
  const zoom = viewH / U.kadr;
  if (U.cel) return { wolna: true, zoom, az: U.az, kat: U.kat, srodek: naSwiat(U.cel), przes: [0, 0, 0] };
  return { wolna: false, zoom, az: 0, kat: 40, srodek: U.srodek || [G.x, G.y, G.z], przes: [0, 0, 0] };
}

/** Oko kamery z nastaw `kameraUjecia` (układ fizyki) — test i harness. */
export function okoKamery(K, viewH, fov = 50) {
  const d = viewH / (2 * K.zoom * Math.tan(fov * DEG / 2)), a = K.az * DEG, k = K.kat * DEG;
  return [K.srodek[0] + Math.sin(a) * Math.sin(k) * d, K.srodek[1] - Math.cos(a) * Math.sin(k) * d, K.srodek[2] + Math.cos(k) * d];
}

/** Początek fizyki w scenie [x, y] dla miejsca przy Ziemi (`ziemia`, `slonce`: { x, y } w SCENIE, y w górę). */
export function poczatekMiejsca(miejsce, ziemia, slonce) {
  const M = MIEJSCA[miejsce], dx = ziemia.x - slonce.x, dy = ziemia.y - slonce.y, l = Math.sqrt(dx * dx + dy * dy) || 1;
  const c = Math.cos(M.obrot * DEG), s = Math.sin(M.obrot * DEG), ux = dx / l, uy = dy / l;
  return [ziemia.x + (ux * c - uy * s) * M.odl, ziemia.y + (ux * s + uy * c) * M.odl];
}

/** Nieruchome oprawy na ścianie ringu (układ fizyki sceny RING): rząd nad ścianą, każda świeci w dół po stali. */
export const OPRAWY_RINGU = Object.freeze([-1800, -900, 0, 900, 1800].map((y) => Object.freeze({
  x: 3470, y, z: 880, dx: 0.17, dy: 0, dz: -0.985, kat: 30, zasieg: 1500, moc: 1, barwa: Object.freeze([1, 0.86, 0.66]), grupa: 'sciana' })));

/** Ściana i posadzka ringu, za które światło nie przechodzi: [środek 3, normalna 3, pół boku 3, pół boku 3] w układzie fizyki (`wej.sciany`). */
export const SCIANY_RINGU = Object.freeze([
  Object.freeze([3600, 0, 150, -1, 0, 0, 0, 2800, 0, 0, 0, 850]),
  Object.freeze([2100, 0, -440, 0, 0, 1, 1500, 0, 0, 0, 2800, 0])
]);
