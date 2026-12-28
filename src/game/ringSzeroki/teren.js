// LĄD TERRA NOVY. S rośnie od R01 z ruchem w kanale, d od dolnej krawędzi ku portowi.
// Kształt niesie mapa po erozji (`mapa.js`, węzeł co 644 m), szczegół liczymy z miejsca: żleby i grzędy układają się
// wzdłuż spadku, więc rozgałęziają się jak prawdziwe. Ten sam wzór liczy karta (`src/3d/ringSzeroki/terenTSL.js`):
// zmiana tutaj = zmiana tam, zgodność sprawdza `tests/ringSzerokiTeren.test.mjs`.
import { D_TORU, PROBEK_TORU, TUNEL_LADU as T_, portaleToru, zTabeliToru } from '../tor21/profilToru.js';
import { TARAS, GORA, DOL, LICO, PLECY, PRZELECZ, POWROT, S_RONDA, Z_RONDA } from './wymiary.js';
import { APRON, NABRZEZE as NAB, SKARPA, W_DOKU, ZEJSCIE, tabelaDokow } from './doki.js';
import { ILE_JEDN, WEZEL, KROK_H, ZERO_H, KRATKA_RZEK, mapaLadu } from './mapa.js';

const TAU = Math.PI * 2;
const gladko = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const mieszaj = (a, b, t) => a + (b - a) * t;

/** Żleby od największych. [log₂ komórki, siła]. Komórka 2¹¹ jednostek to 2577 m, 2⁴ — 20 m. */
export const ZLEBY = [[11, 1.15], [10, 1.15], [9, 1.02], [8, .84], [7, .70], [6, .54], [5, .40], [4, .26]];
/** Półki skalne na ścianach: [grubość ławicy w m, udział stopnia, oczko, przy którym zaczynają znikać]. Drobne żleby same dawały wrażenie futra. */
export const POLKI = [[165, .62, 15], [58, .50, 5.4]];
/** Rzeka: jak bardzo zmienia się szerokość, próg łach na nizinie i w górskiej dolinie. */
export const RZEKA = { szer: .46, drobna: .20, prog: .46, progGor: .16 };
/** Nierówności niziny: [log₂ komórki, wysokość w m]. */
export const FALDY = [[12, 30], [11, 15], [10, 7], [9, 3.2], [8, 1.5], [7, .7]];
export const PROMIEN2 = 1.32, CZEST = 1.12;
/** Plac pod rondem: promień płaski, przejście, wysokość [m]. */
export const PLAC = [15300, 3400, 210];
/** O tyle najwyżej szczegół wystaje ponad mapę [m]: suma żlebów na ścianie, fałd i brzegu rzeki. */
export const ZAPAS_SZCZEGOLU = 1050;

// AGENT: V8 pakuje ułamki przy wywołaniach, których nie włączył do funkcji nadrzędnej. Liczby idą przez bufor `q`.
const X = 0, D = 1, H = 2, GX = 3, GY = 4, C = 5, S = 6, WODA = 7, KOR = 8, LUSTRO = 9, N0 = 10, TX = 11, TY = 12, SIATKA = 13, SKR = 14, OCZKO = 15, OS = 16, KRYTY = 17, SUMA = 18, CEL = 19, MOC = 20, NAJ = 21, LUST = 22, SZER = 23, ZM = 24, TAR = 25, DD = 26, ST = 27;
/** Miejsca w buforze `lad.q` po `probkaT`: ściana nabrzeża w tym przekroju i stan doków (`doki.js`). */
export const Q_SCIANA = DD, Q_STAN = ST;

export function mieszaj32(i, j, sol) {
  let k = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801) ^ sol;
  k = Math.imul(k ^ (k >>> 16), 0x7feb352d);
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b);
  return (k ^ (k >>> 16)) >>> 0;
}

/** Szum gradientowy w komórkach 2^l jednostek; q[X], q[D] w jednostkach. Wynik −1…1 w q[N0]. */
function szum(q, l, solny, k0) {
  const sol = solny[k0], sk = 1 / (1 << l), okres = ILE_JEDN / (1 << l), x = q[X] * sk, y = q[D] * sk;
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10);
  let w = 0;
  for (let k = 0; k < 4; k++) {
    const p = k & 1, r = k >> 1, h = mieszaj32((i + p) & (okres - 1), j + r, sol);
    // Osiem kierunków bez sinusów: dokładnie to samo na karcie.
    const gx = (h & 1 ? 1 : -1) * (h & 4 ? 1 : .4142135), gy = (h & 2 ? 1 : -1) * (h & 4 ? .4142135 : 1);
    w += (gx * (a - p) + gy * (b - r)) * (p ? u : 1 - u) * (r ? v : 1 - v);
  }
  q[N0] = w * 1.35;
}

/** Sześcienna krzywa sklejana po 16 węzłach mapy: wysokość i spadek [m/m]. */
function zMapy(m, q, wez) {
  const x = q[X] / WEZEL, y = Math.max(0, q[D] / WEZEL), i = Math.floor(x), j = Math.min(m.ny - 3, Math.floor(y)), a = x - i, b = y - j, A = 1 - a, B = 1 - b;
  let h = 0, gx = 0, gy = 0;
  for (let r = 0; r < 4; r++) {
    const jj = Math.max(0, j + r - 1) * m.nx;
    let s = 0, g = 0;
    for (let k = 0; k < 4; k++) {
      let ii = (i + k - 1 - m.x0) % m.nx; if (ii < 0) ii += m.nx;
      const z = m.h[jj + ii];
      s += z * (k === 0 ? A * A * A / 6 : k === 3 ? a * a * a / 6 : k === 1 ? a * a * (a - 2) / 2 + 2 / 3 : A * A * (A - 2) / 2 + 2 / 3);
      g += z * (k === 0 ? -A * A / 2 : k === 3 ? a * a / 2 : k === 1 ? a * (1.5 * a - 2) : -A * (1.5 * A - 2));
    }
    const w = r === 0 ? B * B * B / 6 : r === 3 ? b * b * b / 6 : r === 1 ? b * b * (b - 2) / 2 + 2 / 3 : B * B * (B - 2) / 2 + 2 / 3;
    const dw = r === 0 ? -B * B / 2 : r === 3 ? b * b / 2 : r === 1 ? b * (1.5 * b - 2) : -B * (1.5 * B - 2);
    h += s * w; gx += g * w; gy += s * dw;
  }
  q[H] = h * KROK_H + ZERO_H; q[GX] = gx * KROK_H / wez; q[GY] = gy * KROK_H / wez;
}

/** Bliskość morza albo jeziora 0…1, dwuliniowo z węzłów: przejście w zwykły teren jest ciągłe. */
function bliskoWody(m, q) {
  const x = q[X] / WEZEL, y = Math.max(0, q[D] / WEZEL), i = Math.floor(x), j = Math.min(m.ny - 2, Math.floor(y)), a = x - i, b = y - j;
  let i0 = (i - m.x0) % m.nx; if (i0 < 0) i0 += m.nx;
  const i1 = i0 + 1 === m.nx ? 0 : i0 + 1, k = j * m.nx, l = k + m.nx, B = m.bajt;
  return (((B[k + i0] >> 4) * (1 - a) + (B[k + i1] >> 4) * a) * (1 - b) + ((B[l + i0] >> 4) * (1 - a) + (B[l + i1] >> 4) * a) * b) / 15;
}

/** Jedna skala żlebów: fale w poprzek spadku, posklejane z kęp o losowych środkach. cos i sin w q[C], q[S]. */
function zleb(q, l, solny, k0) {
  const sol = solny[k0], sk = 1 / (1 << l), okres = ILE_JEDN / (1 << l), x = q[X] * sk, y = q[D] * sk;
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  let c = 0, s = 0, w = 1e-5;
  for (let r = -1; r < 2; r++) for (let p = -1; p < 2; p++) {
    const h = mieszaj32((i + p) & (okres - 1), j + r, sol);
    const vx = a - p - .15 - (h & 1023) * (.7 / 1023), vy = b - r - .15 - (h >>> 10 & 1023) * (.7 / 1023);
    const t = 1 - (vx * vx + vy * vy) / PROMIEN2;
    if (t <= 0) continue;
    const f = TAU * CZEST * (vx * q[TX] + vy * q[TY]), k = t * t * t;
    c += k * Math.cos(f); s += k * Math.sin(f); w += k;
  }
  q[C] = c / w; q[S] = s / w;
}

export function utworzLad(o) {
  const { r, kat, seed: ziarno } = o.ladRingu, W = GORA - DOL;
  const O = TAU * r, seed = Math.imul(ziarno ?? 21, 1664525) ^ 0x216c80b;
  const JED = O / ILE_JEDN, WEZ = JED * WEZEL;
  const q = new Float64Array(28), SOL_Z = Int32Array.from(ZLEBY, (_, k) => seed + 101 * k), SOL_F = Int32Array.from(FALDY, (_, k) => seed + 977 + 31 * k), SOL_P = Int32Array.of(seed + 5011, seed + 5077), SOL_R = Int32Array.of(seed + 6007, seed + 6029, seed + 6043, seed + 6067);
  const PORTALE = portaleToru(JED), DOK = tabelaDokow(JED);
  const profil = { u: 0, od: 0, do: W, spod: LICO - PLECY, cos: 0, sin: 0, luk: 0, przelecz: 0 };
  // Stare szyny i dolny pas w przerwie między miastami potrzebują miejsca pod z = −5050.
  // Kadłub kończy się przed obniżeniem półki. Góra znów zachodzi na kil pod miastem B.
  function przekroj(s) { q[0] = s; return przekrojT(q); }
  function przekrojT(Q) {
    const s = Q[0];
    const luk = s - Math.round(s / O) * O, a = kat - luk / r;
    profil.cos = Math.cos(a);
    profil.sin = Math.sin(a);
    profil.luk = luk;
    profil.u = luk / O;
    profil.do = W - (7300 + GORA) * gladko((luk - 303000) / 6800) * gladko((1623000 - luk) / 6800);
    const odl = Math.min(Math.abs(luk - PRZELECZ), Math.abs(luk - POWROT));
    profil.przelecz = 1 - gladko((odl - 18000) / 12500);
    return profil;
  }

  function probka(p, d, out) { q[0] = d; return policz(p, out, 0); }
  /** `oczko` [m] — odstęp próbek obrazu. Skale drobniejsze niż dwa oczka znikają płynnie. */
  function policz(p, out, oczko) {
    const m = mapaLadu(), d = q[0];
    q[X] = p.u * ILE_JEDN; if (q[X] < 0) q[X] += ILE_JEDN;
    q[D] = d / JED; q[OCZKO] = oczko;
    zMapy(m, q, WEZ);
    const h0 = q[H], gx0 = q[GX], gy0 = q[GY];
    doki();      // pod miastem wojskowym zostaje sama gładka mapa: bez drobnej rzeźby i bez rzek
    // Najbliższe lustro (morze, jezioro). Blisko brzegu drobna rzeźba cichnie, więc plaża jest łagodna, a dno równe.
    const ix = Math.floor(q[X] / WEZEL + .5), iy = Math.min(m.ny - 1, Math.max(0, Math.floor(q[D] / WEZEL + .500001)));
    let ii = (ix - m.x0) % m.nx; if (ii < 0) ii += m.nx;
    const lustro = m.poziomy[m.bajt[iy * m.nx + ii] & 15];
    const blisko = bliskoWody(m, q), przyWodzie = (1 - .93 * gladko(blisko * 1.5) * (1 - gladko(Math.abs(h0 - lustro) / 90))) * (1 - Math.min(1, q[ST]));

    let sp = Math.sqrt(gx0 * gx0 + gy0 * gy0);
    const strome = gladko((sp - .035) / .30);
    let suma = 0, gx = gx0, gy = gy0;
    if (strome > 0) for (let k = 0; k < ZLEBY.length; k++) {
      const l = ZLEBY[k][0], bok = JED * (1 << l), waga = 1 - gladko((oczko * 2.4 / bok - .5) * 2);
      if (waga <= 0) break;
      sp = Math.sqrt(gx * gx + gy * gy) + 1e-6;
      q[TX] = -gy / sp; q[TY] = gx / sp;
      zleb(q, l, SOL_Z, k);
      const A = ZLEBY[k][1] * strome * waga * bok * Math.min(sp, .95) / (TAU * CZEST);
      // Ostra grań, łagodniejsze dno.
      const c = q[C], s = q[S], mo = Math.sqrt(c * c + s * s) + .12, cn = c / mo, ostro = 1 - Math.abs(s) / mo;
      const f = cn > 0 ? .55 * cn + .45 * ostro * cn : cn;
      suma += A * f;
      const dg = -s / mo * A * TAU * CZEST / bok * (cn > 0 ? 1.25 : 1);
      gx += dg * q[TX]; gy += dg * q[TY];
    }
    let faldy = 0;
    for (let k = 0; k < FALDY.length; k++) {
      const l = FALDY[k][0], waga = 1 - gladko((oczko * 2.4 / (JED * (1 << l)) - .5) * 2);
      if (waga <= 0) break;
      szum(q, l, SOL_F, k);
      faldy += FALDY[k][1] * waga * q[N0];
    }
    q[H] = h0 + (suma + faldy * (1 + 2.2 * strome)) * przyWodzie;
    // Półki: ściana schodzi stopniami wzdłuż ławic, które leżą lekko skośnie.
    const skalne = gladko((Math.sqrt(gx0 * gx0 + gy0 * gy0) - .40) / .38) * przyWodzie;
    if (skalne > 0 && oczko < 2 * POLKI[0][2]) {
      szum(q, 14, SOL_P, 0); let upad = 300 * q[N0];
      szum(q, 10, SOL_P, 1); const lom = q[N0]; upad += 70 * lom;
      for (let k = 0; k < POLKI.length; k++) {
        const L = POLKI[k][0], waga = 1 - gladko(oczko / POLKI[k][2] - 1); if (waga <= 0) break;
        // Ławice są cieńsze i grubsze na zmianę, a miejscami zatarte.
        const y = (q[H] + upad) / L, f = y + .30 * Math.sin(2.23 * y) + .16 * Math.sin(5.11 * y), t = f - Math.floor(f);
        q[H] += L * POLKI[k][1] * waga * skalne * mieszaj(.12, 1, gladko(lom * 1.6 + .5)) * (gladko((t - .42) / .5) - t + .27);
      }
    }
    if (q[ST] < .5) rzeki(m); else { q[WODA] = 1e5; q[LUSTRO] = -1e4; }
    if (Math.abs(q[D] * JED - D_TORU) < 7000) przekop();
    // Płaski plac pod rondem: bez rzek i jezior.
    const rx = p.luk - S_RONDA, ry = d + DOL - Z_RONDA, plac = 1 - gladko((Math.sqrt(rx * rx + ry * ry) - PLAC[0]) / PLAC[1]);
    if (plac > 0) { q[H] = mieszaj(q[H], PLAC[2], plac); q[WODA] = Math.max(q[WODA], 4000 * plac); q[LUSTRO] = -1e4; }
    if (d < TARAS.do) taras();
    if (q[ST] > 0) baseny();
    const h = q[H];
    out.h = Math.max(h, q[LUSTRO]);
    out.grunt = h;
    out.lustro = q[LUSTRO];
    out.woda = q[LUSTRO] - h;
    out.rzeka = q[WODA];
    out.blisko = blisko;
    out.strome = strome;
    return out;
  }

  function nasyp(out) {
    for (let i = 0; i < PORTALE.length; i += 2) if (q[X] > PORTALE[i] && q[X] < PORTALE[i + 1]) {
      q[OS] = q[X] / (ILE_JEDN / PROBEK_TORU); zTabeliToru(q, OS); out.gora = Math.max(out.gora, q[OS] + T_.strop + T_.nadklad); return;
    }
  }
  /**
   * Ziemia pod torem głównym: gdzie szyna wchodzi w zbocze, jest wykop o ścianach 51°, a w tunelu skała zostaje nad stropem (niska dolina dostaje nasyp).
   * Rzeka i jezioro w wykopie znikają. Portal stoi dokładnie na początku tunelu, więc przejście ma tylko 120 m.
   */
  function przekop() {
    q[OS] = q[X] / (ILE_JEDN / PROBEK_TORU); zTabeliToru(q, OS);
    const bok = Math.abs(q[D] * JED - D_TORU), os = q[OS], przed = q[H], T = PORTALE; q[KRYTY] = 0;
    for (let i = 0; i < T.length; i += 2) q[KRYTY] = Math.max(q[KRYTY], Math.min(q[X] - T[i], T[i + 1] - q[X]) * JED / 120);
    q[H] = Math.min(przed, os + T_.dno + Math.max(0, bok - T_.pol) * T_.zbocze);
    if (q[KRYTY] > 0) q[H] += (Math.max(przed, os + T_.strop + T_.nadklad - Math.max(0, bok - T_.pol - 250) * .55) - q[H]) * Math.min(1, q[KRYTY]);
    if (Math.abs(q[H] - przed) > .5) { q[WODA] = Math.max(q[WODA], 4000); q[LUSTRO] = -1e4; }
  }

  /** Doki miasta wojskowego: ściana nabrzeża, wysokość tarasu i stan w tym miejscu obwodu (`doki.js`). Poza miastem q[ST] = 0. */
  function doki() {
    const u = (q[X] - DOK.i0) / DOK.krok; if (!(u >= 0 && u < DOK.n - 1)) { q[TAR] = TARAS.h; q[ST] = 0; return; }
    const i = Math.floor(u), t = u - i, k = W_DOKU * i, T = DOK.t, g = q[D] * JED > 75000 ? 1 : 0;
    q[DD] = T[k + g] + (T[k + W_DOKU + g] - T[k + g]) * t; q[TAR] = T[k + 2] + (T[k + W_DOKU + 2] - T[k + 2]) * t; q[ST] = T[k + 3 + g] + (T[k + W_DOKU + 3 + g] - T[k + 3 + g]) * t;
  }
  /** Przed ścianą równy pokład, który dalej wraca do zwykłego gruntu, za nią dno basenu. Woda i rzeki kończą się przed dokami. */
  function baseny() {
    const m = q[D] * JED, dol = m <= 75000, od = dol ? m - q[DD] : q[DD] - m; if (od > ZEJSCIE) return;
    const n = dol ? NAB.dol : NAB.gora, w = Math.min(1, q[ST]) * (1 - gladko((od - APRON) / (ZEJSCIE - APRON)));
    q[H] += (n - q[H]) * w; q[H] += ((dol ? NAB.dnoDol : NAB.dnoGora) - q[H]) * gladko(-od / SKARPA) * Math.max(0, q[ST] - 1); if (w > .02) { q[WODA] = Math.max(q[WODA], 4000); q[LUSTRO] = -1e4; }
  }

  /** Przy dolnej ścianie ląd schodzi do równego tarasu. Morze kończy się przed nim zwykłym brzegiem, a rzeka schodzi razem z gruntem, płycieje i ginie. */
  function taras() {
    const x = Math.max(0, (q[D] * JED - TARAS.od) / (TARAS.do - TARAS.od)), t = x * x * (3 - 2 * x);
    q[H] = q[TAR] + (q[H] - q[TAR]) * t;
    if (q[LUSTRO] > 65) q[LUSTRO] = q[TAR] + (q[LUSTRO] - q[TAR]) * t - 12 * (1 - t);
    if (q[WODA] < 1e4) q[WODA] += 400 * (1 - t);
  }

  /** Dolina, koryto i lustro rzeki. q[WODA] — odległość od brzegu rzeki [m], ujemna w wodzie. */
  function rzeki(m) {
    const h0 = q[H];
    const ix = Math.floor(q[X] / WEZEL + .5), iy = Math.min(m.ny - 1, Math.max(0, Math.floor(q[D] / WEZEL + .500001)));
    let ii = (ix - m.x0) % m.nx; if (ii < 0) ii += m.nx;
    q[LUSTRO] = (m.bajt[iy * m.nx + ii] & 15) ? m.poziomy[m.bajt[iy * m.nx + ii] & 15] : -1e4;
    q[WODA] = 1e5;
    if (!m.kratki) return;
    const kr = Math.min(m.ky - 1, Math.floor(Math.max(0, q[D]) / (WEZEL * KRATKA_RZEK) + 1e-9)) * m.kx + (Math.floor((((Math.floor(q[X] / WEZEL + 1e-8) - m.x0) % m.nx) + m.nx) % m.nx / KRATKA_RZEK));
    const od = m.kratki[kr], doK = m.kratki[kr + 1];
    if (od === doK) return;
    q[SUMA] = 1e-9; q[CEL] = 0; q[MOC] = 0; q[NAJ] = 1e5; q[LUST] = -1e4; q[SZER] = 0;      // w tablicy, bo liczby zmieniane w pętli lądowały na stercie
    // Koryto rozszerza się i zwęża z biegiem. W górskiej dolinie jest szersze i dzieli się na odnogi.
    szum(q, 10, SOL_R, 0); q[ZM] = 1 + RZEKA.szer * 1.6 * q[N0]; szum(q, 8, SOL_R, 1); q[ZM] += RZEKA.drobna * 1.6 * q[N0];
    const gorska = gladko((h0 - 190) / 330); q[ZM] = Math.max(.45, q[ZM]) * (1 + .55 * gorska);
    for (let k = od; k < doK; k++) {
      const n = m.odnosniki[k] * 4;
      let px = q[X] - m.xy[n]; if (px > ILE_JEDN / 2) px -= ILE_JEDN; else if (px < -ILE_JEDN / 2) px += ILE_JEDN;
      const py = q[D] - m.xy[n + 1], ax = m.xy[n + 2], ay = m.xy[n + 3];
      const t = Math.max(0, Math.min(1, (px * ax + py * ay) / (ax * ax + ay * ay))), ex = px - t * ax, ey = py - t * ay;
      const e = Math.sqrt(ex * ex + ey * ey) * JED, w = (m.wz[n] + (m.wz[n + 1] - m.wz[n]) * t) * q[ZM], z = m.wz[n + 2] + (m.wz[n + 3] - m.wz[n + 2]) * t;
      const b = e - w, dolina = 260 + 5.5 * w, y = Math.max(0, Math.min(1, (b - w * .4) / dolina)), v = 1 - y * y * (3 - 2 * y);      // rozpisane: funkcji nad limitem wstawiania silnik oddaje liczby przez stertę
      if (b < q[NAJ]) { q[NAJ] = b; q[LUST] = z; q[SZER] = w; }
      if (v <= 0) continue;
      const om = v * v / (1.0005 - v);
      // Dno pod wodą, próg brzegu, potem terasa zalewowa łagodnie rosnąca ku zboczu.
      const profil = b < 0 ? Math.max(-1.6 - .035 * w, b * .11) : Math.min(2.4, b * .10) + Math.min(60, b * b / (dolina * 34));
      q[CEL] += om * (z + profil); q[SUMA] += om; q[MOC] = Math.max(q[MOC], v);
    }
    if (q[MOC] > 0) { const cel = q[CEL] / q[SUMA]; q[H] = h0 + (Math.min(cel, Math.max(h0, cel - 40)) - h0) * q[MOC]; }
    if (q[NAJ] < 0) {
      const szer = q[SZER], lust = q[LUST];
      // Łachy: tam, gdzie szum wychodzi ponad próg, z wody wystaje żwir i nurt dzieli się na odnogi. `lacha` to odległość od jej brzegu.
      szum(q, 7, SOL_R, 2); q[ZM] = q[N0] * .62; szum(q, 8, SOL_R, 3); q[ZM] += q[N0] * .62;
      const lacha = (q[ZM] - RZEKA.prog - (RZEKA.progGor - RZEKA.prog) * gorska) * Math.min(150, szer * 1.9) - 14 * gladko(1 + q[NAJ] / 26) - 200 * gladko(q[OCZKO] / 40 - .5);
      const naj = q[NAJ] = Math.max(q[NAJ], lacha);
      // Dno samej rzeki z najbliższego odcinka: średnia z sąsiednich robiłaby progi w poprzek nurtu.
      q[H] = lust + (naj < 0 ? Math.max(-1.6 - .035 * szer, naj * .11) : Math.min(1.5, naj * .06));
      if (naj < 0 && lust > q[LUSTRO]) q[LUSTRO] = lust;
    }
    q[WODA] = q[NAJ];
  }

  /** Tani zarys bez szczegółu: `h` — sama mapa, `gora` — najwyżej tyle może mieć grunt albo woda, `spad` — stromość. */
  function zarys(p, d, out) { q[0] = d; return zarysT(p, out); }
  /** Jak `zarys`, z odległością od krawędzi w `lad.q[0]`: bez liczby pakowanej na stercie. */
  function zarysT(p, out) {
    const m = mapaLadu(), d = q[0];
    q[X] = p.u * ILE_JEDN; if (q[X] < 0) q[X] += ILE_JEDN;
    q[D] = d / JED;
    zMapy(m, q, WEZ);
    out.h = q[H]; out.spad = Math.sqrt(q[GX] * q[GX] + q[GY] * q[GY]);
    out.gora = q[H] + ZAPAS_SZCZEGOLU;
    if (d < TARAS.do) out.gora = Math.max(out.gora, TARAS.h + 1);
    // Nasyp nad tunelem w dolinie wychodzi ponad mapę.
    if (Math.abs(d - D_TORU) < 4500) nasyp(out);
    return out;
  }

  function punkt(p, d, h, out) {
    const rho = r + LICO - h;
    out.x = rho * p.cos;
    out.y = rho * p.sin;
    out.z = DOL + d;
    return out;
  }

  return { r, kat, seed, obwod: O, szerokosc: W, jednostka: JED, przekroj, przekrojT, probka, zarys, zarysT, probkaT(p, out, oczko) { return policz(p, out, oczko); }, q, punkt };
}
