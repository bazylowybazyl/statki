// TORY LOTU DO MIARY KADRU. Każdy jest policzony raz, krokiem 1/240 s, i zapisany w tablicy: przebiegi 60 i 240 kl./s czytają te same chwile, więc różnica
// między nimi to sama kamera. Okręt ma granice prawdziwego Atlasa (obrót do 30°/s, `shipFlightSpecs.js`) i leci z wejścia pilota, nie po szynie.
//
// Kurs `psi` [rad] liczy się od kierunku lotu wzdłuż ringu: dodatni w lewo, ku kosmosowi. `ster(q, t, P)` oddaje życzenia pilota: { v, psi | ster, chi, z, … }.
import { lukBramy21 } from '../../src/game/ringStocznia/bramy21.js';
import { S_OBWODU } from '../../src/game/tor21/trasa21.js';
import { DOK_R01 } from '../../src/okrety-szkielet/dok/stanowiska.js';

export const HZ = 240;
const H = 1 / HZ, PI = Math.PI, DEG = PI / 180, zawin = (a) => Math.atan2(Math.sin(a), Math.cos(a)), przytnij = (x, a, b) => (x < a ? a : x > b ? b : x);

/**
 * Okręty gracza. `sylwetka` — 12 plastrów od rufy do dziobu [pół szerokości, spód, wierzch] [m], zmierzone na `<model>-plyty.glb`. `ciag` i `hamuje` [m/s²],
 * `obrot` [rad/s], `skret` [rad/s²].
 */
export const OKRETY = Object.freeze({
  atlas: { nazwa: 'Atlas', dl: 1698, tyl: -841, przod: 857, wierzch: 260, ciag: 150, hamuje: 170, obrot: 30 * DEG, skret: 34 * DEG,
    sylwetka: [[229, -113, 260], [410, -116, 231], [745, -114, 161], [297, -117, 156], [387, -83, 128], [450, -87, 104], [209, -87, 106], [442, -87, 105], [437, -77, 97], [328, -71, 67], [462, -57, 59], [112, -54, 55]] },
  jacht: { nazwa: 'Jacht „Stella Nova”', dl: 437, tyl: -216, przod: 221, wierzch: 66, ciag: 70, hamuje: 90, obrot: 45 * DEG, skret: 70 * DEG,
    sylwetka: [[75, -30, 22], [86, -30, 27], [87, -43, 28], [86, -45, 37], [75, -46, 66], [59, -46, 53], [52, -43, 35], [52, -40, 24], [50, -32, 20], [41, -23, 16], [27, -18, 11], [15, -13, 4]] }
});

/** Kolumny tablicy toru. `wej` — bity wejścia gracza: 1 ciąg, 2 hamowanie, 4 A, 8 D, 16 ciąg w bok, 32 strzał. */
export const KOL = Object.freeze({ s: 0, bok: 1, z: 2, psi: 3, vs: 4, vb: 5, vz: 6, wej: 7, ws: 8, wb: 9, wz: 10, wpsi: 11, ILE: 12 });

/** Lot sterowany życzeniami pilota → tablica co 1/240 s. */
function lot(okret, start, czas, ster, wrog = null) {
  const n = Math.round(czas * HZ) + 1, T = new Float64Array(n * KOL.ILE), P = {}, O = OKRETY[okret], q = { s: start.s, bok: start.bok ?? 0, z: start.z ?? 0, psi: start.psi ?? 0, om: 0, vs: 0, vb: 0, vz: 0, v: start.v ?? 0 };
  q.vs = q.v * Math.cos(q.psi); q.vb = q.v * Math.sin(q.psi);
  for (let i = 0; i < n; i++) {
    const t = i * H, c = ster(q, t, P) ?? {}, j = i * KOL.ILE;
    let wej = (c.strzela ? 32 : 0) | (c.v > 20 && c.v >= q.v - 6 ? 1 : 0) | (q.v > (c.v ?? 0) + 12 ? 2 : 0) | (c.chi !== undefined ? 16 : 0);
    // obrót: pełny ster, puszczony tak, żeby okręt stanął na zadanym kursie
    let om; if (c.ster !== undefined) om = c.ster * O.obrot; else { const e = zawin((c.psi ?? q.psi) - q.psi); om = Math.sign(e) * Math.min(O.obrot, Math.sqrt(1.3 * O.skret * Math.abs(e)), 3 * Math.abs(e)); }
    if (om > .06) wej |= 4; else if (om < -.06) wej |= 8;
    T[j] = q.s; T[j + 1] = q.bok; T[j + 2] = q.z; T[j + 3] = q.psi; T[j + 4] = q.vs; T[j + 5] = q.vb; T[j + 6] = q.vz; T[j + 7] = wej;
    if (wrog) { const w = wrog(q, t); T[j + 8] = w.s; T[j + 9] = w.bok; T[j + 10] = w.z; T[j + 11] = w.psi ?? 0; } else T[j + 8] = NaN;
    q.om += przytnij(om - q.om, -O.skret * H, O.skret * H); const psi0 = q.psi; q.psi += q.om * H;
    // prędkość goni życzenie: wzdłuż dziobu albo w podanym kierunku (`chi`), najwyżej z przyspieszeniem okrętu; w locie za dziobem ślizg gaśnie sam
    const v = c.v ?? q.v, a = c.chi ?? (psi0 + q.psi) / 2, dx = v * Math.cos(a) - q.vs, dy = v * Math.sin(a) - q.vb, l = Math.hypot(dx, dy), maks = (v < q.v ? O.hamuje : O.ciag) * H, k = l > maks ? maks / l : 1, vs0 = q.vs, vb0 = q.vb;
    q.vs += dx * k; q.vb += dy * k; q.v = Math.hypot(q.vs, q.vb); const vzc = przytnij(((c.z ?? q.z) - q.z) * .55, -(c.vz ?? 130), c.vz ?? 130), vz0 = q.vz; q.vz += przytnij(vzc - q.vz, -55 * H, 55 * H);
    q.s += (vs0 + q.vs) / 2 * H / (1 + q.bok / 6.4e6); q.bok += (vb0 + q.vb) / 2 * H; q.z += (vz0 + q.vz) / 2 * H;
  }
  return { T, n, czas };
}
/** Pilot trzyma oś kanału ręką: drobne poprawki, a nie linijka. */
const osKanalu = (q, t, na = 0) => przytnij((na - q.bok) * .0007, -.35, .35) + .022 * Math.sin(t * .41 + 1) + .012 * Math.sin(t * 1.13);

/** Lot przez punkty planu Palma Nova: dziób celuje w miejsce kawałek dalej na łamanej. [[x, g, h, v], …] */
function przezPunkty(R, P) {
  const p = P.map(([x, g, h, v]) => ({ s: R.B.droga(x), bok: -2160 - g, z: h - 419, v })); let i = 0;
  return (q) => {
    const a = () => p[Math.min(i, p.length - 1)], b = () => p[Math.min(i + 1, p.length - 1)]; let u = 1, l = 1;
    for (;;) { const dx = b().s - a().s, dy = b().bok - a().bok; l = Math.hypot(dx, dy) || 1; u = ((q.s - a().s) * dx + (q.bok - a().bok) * dy) / (l * l); if (u > 1 && i < p.length - 2) i++; else break; }
    let j = i, d = u * l + 1500 + q.v * 2, A = a(), B = b(), L = l; while (d > L && j < p.length - 2) { d -= L; j++; A = p[j]; B = p[j + 1]; L = Math.hypot(B.s - A.s, B.bok - A.bok); }
    const w = Math.min(1, d / L), k = przytnij(u, 0, 1), z0 = a(), z1 = b(), s = A.s + (B.s - A.s) * w, bok = A.bok + (B.bok - A.bok) * w, m = k * k * (3 - 2 * k);
    return { v: z0.v + (z1.v - z0.v) * k, psi: Math.atan2(bok - q.bok, s - q.s), z: z0.z + (z1.z - z0.z) * m, koniec: u > 1 && i >= p.length - 2 };
  };
}

/**
 * Sceny z umowy. `lot(R)` buduje tablicę toru; `rodzaj`: 'ring' (domyślnie), 'dok' albo 'tor'. `mierz` [s] — od kiedy liczyć. `opis` trafia na rysunek.
 * `tlo` — zakres rysunku z góry { b0, b1, z0, z1 } [m].
 */
export const SCENY = {
  'kanal-300': { opis: 'Kanałem przez miasto A, 300 m/s, pod Koroną pierwszego zespołu', lot: (R) => lot('atlas', { s: 124000, v: 300 }, 90, (q, t) => ({ v: 300, psi: osKanalu(q, t) })) },
  'kanal-700': { opis: 'Kanałem przez miasto A, 700 m/s', lot: (R) => lot('atlas', { s: 112000, v: 700 }, 62, (q, t) => ({ v: 700, psi: osKanalu(q, t) })) },
  'kanal-jacht': { opis: 'Jacht kanałem przez miasto A, 200 m/s', okret: 'jacht', lot: (R) => lot('jacht', { s: 134000, v: 200 }, 70, (q, t) => ({ v: 200, psi: osKanalu(q, t, -300) })) },
  'tunel-r01': { opis: 'Pod dzielnicą mieszkalną R01 i wyjazd z tunelu, 450 m/s', lot: (R) => lot('atlas', { s: 1000, v: 450 }, 48, (q, t) => ({ v: 450, psi: osKanalu(q, t) })) },
  'centralny': { opis: 'Obok dworca Centralnego, pod Koroną i przez Bramę miasta A, 600 m/s', lot: (R) => lot('atlas', { s: 264000, v: 600 }, 67, (q, t) => ({ v: 600, psi: osKanalu(q, t) })) },
  'stacja-port': { opis: 'Kanałem od stoczni R01 obok stacji kolei PORT, 300 m/s', lot: (R) => lot('atlas', { s: -1500, v: 300, psi: Math.PI }, 45, (q, t) => ({ v: 300, psi: Math.PI - osKanalu(q, t) })) },
  'brama-lewo': { opis: 'Wlot z kosmosu bramą G0001, skręt w lewo w kanał ku stoczni R01', lot: (R) => wlot(R, 1) },
  'brama-prawo': { opis: 'Wlot z kosmosu bramą G0001, skręt w prawo w kanał ku hucie H02', lot: (R) => wlot(R, -1) },
  'palma': { opis: 'Od dworca Palma Nova kanałem, potem nad laguną, między Kołem a palmą, do „Wachlarza”', lot: (R) => {
    const W = [25050, 1080], f = przezPunkty(R, [[-24000, -2160, 419, 600], [-3600, -2160, 419, 600], [-900, -1700, 480, 480], [900, 500, 600, 420], [1900, 2500, 720, 400], [4600, 4300, 850, 400], [9300, 5000, 1000, 400], [12400, 2600, 1150, 400], [14300, 900, 1450, 420], [17600, -500, 1450, 460], [20800, 300, 1350, 460], [22800, 2100, 1300, 300], [23600, 2400, 1300, 90]]);
    return lot('atlas', { s: R.B.droga(-24000), v: 600 }, 118, (q, t, P) => { const c = f(q); if (c.koniec) P.koniec = true; return P.koniec ? { v: 0, z: q.z, psi: Math.atan2(-2160 - W[1] - q.bok, R.B.droga(W[0]) - q.s) } : c; }); } },
  'zapadlisko': { opis: 'Z kanału w głąb Zapadliska, zwrot nad wodą dna i powrót w górę', lot: (R) => {
    const f = przezPunkty(R, [[5200, -2160, 419, 260], [8600, -2160, 419, 220], [9750, -1500, 419, 110], [9920, 500, 380, 45]]);
    return lot('atlas', { s: R.B.droga(5200), bok: 0, v: 260 }, 92, (q, t, P) => {
      const g = -2160 - q.bok; if (!P.dol) { const c = f(q); if (g > -220) { P.dol = true; P.t = t; } return c; }
      const w = t - P.t, nad = 100; if (w < 26) return { v: 0, psi: q.psi, z: -1700 - 419 + nad, vz: 100 };
      if (w < 44) return { v: 0, psi: q.psi + .06, z: -1600 - 419 + nad, vz: 60 };      // zwrot w miejscu w lewo nad wodą
      return { v: 0, psi: PI / 2, z: 0, vz: 100 }; }); } },
  'korona-zawis': { opis: 'Hamowanie i zawis w kanale pod Koroną: 30 s bez ruchu gracza, potem W', lot: (R) => lot('atlas', { s: 2 * R.u21.zespol - 5200, v: 260 }, 66, (q, t) => ({ v: t < 14 ? 260 : t < 52 ? 0 : 260, psi: t < 15 ? osKanalu(q, t) : q.psi })) },
  'korona-dach': { opis: 'Nad dachem miasta przy Koronie, 250 m/s i zawis', lot: (R) => lot('atlas', { s: -9000, bok: -12300, z: 10100, v: 250 }, 50, (q, t) => ({ v: t < 26 ? 250 : 0, psi: 0 })) },
  'hala-c': { opis: 'Przez halę C: brama C01, wnętrze, brama C02, 300 m/s', lot: (R) => lot('atlas', { s: 49000 - 7412 - 5200, v: 300 }, 86, (q, t) => ({ v: 300, psi: osKanalu(q, t) * .5 })) },
  'dok-d01': { opis: 'Dolot do doku D01, wejście w uchwyty i postój', rodzaj: 'dok', lot: (R) => {
    const D = DOK_R01, d0 = 19500, m = R.doki[0], a = R.naLuk(m.x, m.y, {}), T = lot('atlas', { s: a.s, bok: 2060 + d0, psi: -PI / 2, v: 330 }, 78, (q) => { const d = q.bok - 2060 - D.postoj; return { v: Math.max(0, Math.min(330, Math.sqrt(Math.max(0, 2 * 14 * (d - 2))))), psi: -PI / 2 }; });
    T.dok = (i) => { const d = T.T[i * KOL.ILE + 1] - 2060; if (d > 14000) return null; if (Math.abs(T.T[i * KOL.ILE + 5]) > .8) { T.siadl = undefined; return 'naprowadza'; } T.siadl ??= i; return i - T.siadl < 4 * HZ ? 'osiada' : 'stoi'; }; return T; } },
  'walka-przod': { opis: 'Walka w kanale: wróg 5,5 → 3 km przed dziobem, ogień od 12. s', walka: true, lot: (R) => lot('atlas', { s: 205000, v: 250 }, 40, (q, t) => ({ v: 250, psi: osKanalu(q, t), strzela: t > 12 && t < 24 }), (q, t) => ({ s: q.s + 5500 - 62 * t, bok: 900 * Math.sin(t * .33), z: 140 + 120 * Math.sin(t * .21), psi: PI })) },
  'walka-bok': { opis: 'Walka w kanale: wróg z prawej burty nad miastem, 3,2 km', walka: true, lot: (R) => lot('atlas', { s: 205000, v: 250 }, 40, (q, t) => ({ v: 250, psi: osKanalu(q, t), strzela: t > 12 && t < 24 }), (q, t) => ({ s: q.s + 600 + 1500 * Math.sin(t * .17), bok: -3200, z: 700, psi: 0 })) },
  'walka-tyl': { opis: 'Walka w kanale: wróg za rufą, 4,2 → 3 km', walka: true, lot: (R) => lot('atlas', { s: 205000, v: 250 }, 40, (q, t) => ({ v: 250, psi: osKanalu(q, t), strzela: t > 12 && t < 24 }), (q, t) => ({ s: q.s - 4200 + 30 * t, bok: 600 * Math.sin(t * .3), z: 120, psi: 0 })) },
  'bokiem-tylem': { opis: 'Lot kanałem dziobem, potem bokiem (dziób na miasto), potem tyłem', lot: (R) => lot('atlas', { s: 205000, v: 260 }, 48, (q, t) => (t < 7 ? { v: 260, psi: osKanalu(q, t) } : { v: 220, chi: przytnij(-q.bok * .0009, -.3, .3), psi: t < 24 ? -PI / 2 : -PI + .001 })) },
  'szarpanie': { opis: 'Szarpanie sterem: A i D na zmianę bez przerwy, 300 m/s', lot: (R) => lot('atlas', { s: 205000, v: 300 }, 40, (q, t, P) => {
    if (t < 4 || t > 34) return { v: 300, psi: osKanalu(q, t) }; P.w ??= 1; if (q.psi * P.w > 17 * DEG) P.w = -P.w; return { v: 300, chi: q.psi * .6 - q.bok * .0004, ster: P.w }; }) },
  'przy-fabrykach': { opis: 'Kanałem 1150 m od osi, tuż przy nabrzeżu fabryk, 500 m/s', lot: (R) => lot('atlas', { s: 88000, bok: 1150, v: 500 }, 45, (q, t) => ({ v: 500, psi: osKanalu(q, t, 1150) })) },
  'obrot-w-miejscu': { opis: 'Postój 600 m od osi po stronie fabryk i dwa pełne obroty po 20°/s, w lewo i w prawo', lot: (R) => lot('atlas', { s: 200000, bok: 600, v: 0 }, 48, (q, t) => ({ v: 0, ster: t > 2 && t < 20 ? .67 : t > 25 && t < 43 ? -.67 : 0 })) },
  'zawis-port': { opis: 'Zawis nad portem H02 między budowlami i powolny pełny obrót', lot: (R) => lot('atlas', { s: -30104, bok: 2434, z: 1289, v: 0 }, 50, (q, t) => ({ v: 0, z: 1289, ster: t > 2 ? .29 : 0 })) },
  'tor-start': { opis: 'Tor: wyrzutnia, łuk Bramy, zejście i kop przy kotwicy 239', rodzaj: 'tor', tor: { czas: 21 } },
  'tor-miasto': { opis: 'Tor: hamowanie na Akwedukcie, Klif, tunel, rampa i puszczenie przy Koronie', rodzaj: 'tor', tor: { od: 815, v: 62000, czas: 34, wybor: 'zjazd' } },
  'tor-obwod': { opis: 'Tor: zwrotnica i pierwsza część obwodu na prawej burcie', rodzaj: 'tor', tor: { od: 792, v: 38000, czas: 14 } }
};

/** Brama G0001: hamowanie w portalu, zwrot w miejscu w osi kanału i lot kanałem. `strona` 1 — w lewo (A), −1 — w prawo (D). */
function wlot(R, strona) {
  const s = lukBramy21(R.o, 0);
  return lot('atlas', { s, bok: 21500, psi: -PI / 2, v: 500 }, 84, (q, t, P) => {
    if (!P.skret && q.bok < 260) P.skret = t; if (!P.skret) return { v: Math.min(500, Math.sqrt(2 * 95 * Math.max(0, q.bok - 40)) + 12), psi: -PI / 2 + przytnij((q.s - s) * -.0008, -.1, .1) };
    const cel = strona > 0 ? 0 : -PI, zostalo = Math.abs(zawin(cel - q.psi)); return zostalo > .3 && !P.dalej ? { v: 25, psi: cel } : (P.dalej = true, { v: 380, psi: cel + (strona > 0 ? 1 : -1) * osKanalu(q, t) }); });
}

/** Przejazd torem: droga i prędkość z prawdziwego `trasa.krok`, po puszczeniu lot prosto kanałem. Tablica: s, v, a, trzyma, x, y, z, kurs, kat, przechyl. */
export const TOR = Object.freeze({ s: 0, v: 1, a: 2, trzyma: 3, x: 4, y: 5, z: 6, kurs: 7, kat: 8, przechyl: 9, uchwyt: 10, ILE: 11 });
export function lotToru(R, { od = null, v = 0, czas, wybor = 'jazda' }) {
  const G = R.trasa, n = Math.round(czas * HZ) + 1, T = new Float64Array(n * TOR.ILE), st = { s: od === null ? G.sStart : od * R.o.krok, v, wybor }, p = {}; let trzyma = 1, uchwyt = od === null ? 0 : 1, a = 0, z = 0, sk = 0;
  for (let i = 0; i < n; i++) {
    const j = i * TOR.ILE; if (trzyma) G.poza(st.s, 0, 0, p); else { G.poza(sk, 0, 0, p); p.kat *= Math.exp(-(i * H - z) * 1.2); }
    T[j] = trzyma ? st.s : sk; T[j + 1] = st.v; T[j + 2] = a; T[j + 3] = trzyma; T[j + 4] = p.x; T[j + 5] = p.y; T[j + 6] = p.z; T[j + 7] = p.kurs; T[j + 8] = p.kat; T[j + 9] = p.przechyl; T[j + 10] = uchwyt;
    if (uchwyt < 1) { uchwyt = Math.min(1, uchwyt + H / 1.8); continue; }
    const v0 = st.v; if (trzyma) { if (G.krok(st, H)) { trzyma = 0; z = i * H; sk = st.s; } } else { st.v = 500; sk += 500 * H; } a = (st.v - v0) / H;
  }
  return { T, n, czas, tor: true };
}

const PAMIEC = new Map();
/** Tablica toru sceny na ringu `R` (liczona raz). */
export function torSceny(R, id) {
  const klucz = R.planeta + ':' + id, S = SCENY[id]; if (!S) throw new Error(`Nie ma sceny „${id}”. Są: ${Object.keys(SCENY).join(', ')}`);
  if (!PAMIEC.has(klucz)) PAMIEC.set(klucz, S.rodzaj === 'tor' ? lotToru(R, S.tor) : S.lot(R));
  return PAMIEC.get(klucz);
}
export const naObwodzieToru = (s) => s >= S_OBWODU / 2;
