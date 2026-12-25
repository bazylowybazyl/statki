// TOR GŁÓWNY POD MIASTEM A (czyste: bez three, DOM i okna): droga z odcinków zbiorczych pod Bramą na odkryty tor (z lotem) i powrót do portu, czyli most z pasa
// powrotnego, ten sam tor pod prąd, rampa i wyrzut w kanale na km +24,6, dziobem do R01. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkty 5.5 i 6.
//
// Tor jest jeden dla obu kierunków: gdy jedzie nim gracz, kolejka stacji przy Bramie stoi, a jej klapa jest zamknięta (pole `blokuje`).
// Most i rampa to kształty z miasta B, odbite, więc niosą je te same części. Wymiary bierze stąd także obraz: `otworyPortu21`, `MOST_A`.
import { PROFILE_ZJAZDU, nachylenieZjazdu, zZjazdu } from '../ringStocznia/lewa21.js';
import { Y_POWROTU } from './obwod21.js';
import { KANAL_PRZY_KORONIE, MOST_POWROTU, ksztaltMostu, ustawPodPrad } from './powrotB21.js';
import { STROP_KOLEI } from './zbiorcze21.js';

/** Most na tor główny: przęsło, w którym schodzi z pasa powrotnego. Kształt `MOST_POWROTU` liczony od końca, więc jego `x` = `MOST_POWROTU.koniec` − droga od tego przęsła. */
export const MOST_A = Object.freeze({ przeslo: 228 });
/**
 * Wyrzut w kanale przy porcie [m]: `korona` — szczyt rampy, `znika` — tu pusta platforma wjeżdża we wrota zajezdni, `puste` — profil zjazdu pustych platform.
 * Dalej od R01 niż Korona nie ma miejsca na otwór pustych: od km 17,97 dno kanału należy do modelu portu.
 */
export const WYRZUT_PORT = Object.freeze({ korona: 24600, znika: 11000, puste: 'stromy' });
/**
 * Ruch [m/s, m/s², m]: na moście, na torze głównym, na rampie i przy puszczeniu, droga hamowania przed rampą i przed mostem. Most jest wolniejszy od swojego wzoru w mieście B
 * (34 km/s): tam kadr pochyla się 30°/s, tu najwyżej 24.
 */
export const RUCH_TUNELU_A = Object.freeze({ most: 27000, tunel: 30000, rampa: 2500, koniec: 500, hamowanie: 89000, przedMostem: 150000, rozped: 7200, naRampie: 500 });
const Z = -3600, POL = 800, PASMO = 1e8;
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Wysokość szyny za rampą portu w drodze ringu `s` [m]: rampa z miasta B odbita, a za Koroną (w stronę R01) zjazd pustych platform pod dno. `dlRampy` — długość rampy. */
export const szynaPortu = (s, dlRampy) => (s >= WYRZUT_PORT.korona ? Z * gladko((s - WYRZUT_PORT.korona) / dlRampy) : zZjazdu(PROFILE_ZJAZDU[WYRZUT_PORT.puste], WYRZUT_PORT.korona - s));

/**
 * Otwory w dnie kanału przy porcie: rampa i zjazd pustych, { od, do } na łuku [m]. Rampę niosą części z miasta B, więc jej otwór to dokładnie tamten, odbity: `rampaB` —
 * pierwszy wpis `otworyDna21`, `sKorony` — Korona miasta B. Zjazd pustych liczy się z jego profilu i skrajni pustej platformy.
 */
export function otworyPortu21(rampaB, sKorony, { dol = -690, gora = 60, dno = -2705, wierzch = -2631, zapas = 60 } = {}) {
  const k = WYRZUT_PORT.korona, p = PROFILE_ZJAZDU[WYRZUT_PORT.puste]; let a = Infinity, b = -Infinity;
  for (let x = 0; x < p.dl; x += 5) { const h = Math.atan(nachylenieZjazdu(p, x)), c = Math.cos(h), t = Math.sin(h), z = zZjazdu(p, x); if (z + dol * c < wierzch) a = Math.min(a, x - dol * t); if (z + gora * c > dno) b = Math.max(b, x - gora * t); }
  return [{ od: k + sKorony - rampaB.do, do: k + sKorony - rampaB.od }, { od: k - b - zapas, do: k - a + zapas }];
}

/** Odcinek 3: tor główny z lotem, na osi kanału i na wysokości pasów, od ramp po włączenie w odkryty tor (`sWlaczenia`). `pozaRingu` — poza pasa na wysokości pasów. */
export function utworzTorGlowny({ sA, sWlaczenia, sKorony, etapy, pozaRingu }, nr, blokuje) {
  const V = RUCH_TUNELU_A, s0 = nr * PASMO;
  function krok(stan, dt) { const v0 = stan.v, v = Math.min(v0 + V.rozped * dt, V.tunel), n = stan.s - s0 + (v0 + v) / 2 * dt; stan.v = v; stan.s = n < sWlaczenia ? n + s0 : n; return false; }
  return Object.freeze({
    nr, id: 'glowny', zwrot: 1, s0, koniec: sKorony, dl: sWlaczenia, odKanalu: true, stacja: null, blokuje,
    os: (u, wy) => { wy.z = Z; wy.kat = 0; return wy; }, poza: (u, bok, nad, wy) => pozaRingu(u, bok, nad, wy, true), pozaPustej: (u, nad, wy) => pozaRingu(u, 0, nad, wy, true),
    naRing: (u) => u, zRingu: (s) => s, bok: () => 0, limit: () => V.tunel, etapy, krok,
    dalej: (bylo, u) => (u < sWlaczenia ? u + s0 : u), doKonca: (u) => sKorony - u, konczy: null, pusta: null, wKanale: () => false,
    strop: (u) => (u < sA ? STROP_KOLEI.rura : STROP_KOLEI.odkryty), wTunelu: (u) => u < sA, nazwa: (u) => (u < sA - 300 ? 'TUNEL POD MIASTEM' : u < sA + 5000 ? 'BRAMA' : 'PRZEDMIEŚCIE')
  });
}

/**
 * Odcinek 4: z pasa powrotnego do kanału przy porcie. Droga `u` rośnie od przęsła `MOST_A` w stronę jazdy: na ringu to `sMostu` − u. Kończy się na Koronie portu; dalej w dół jedzie
 * tylko pusta platforma. `dlRampy` jak w mieście B, bo rampę niosą te same części.
 */
export function utworzPowrotDoPortu({ o, sA, dlRampy }, nr, blokuje) {
  const V = RUCH_TUNELU_A, W = WYRZUT_PORT, Q = MOST_POWROTU, S = STROP_KOLEI, R = o.r, sMostu = MOST_A.przeslo * o.krok, dl = sMostu - W.korona, uStopy = dl - dlRampy, uTunelu = sMostu - sA, s0 = nr * PASMO, D = { y: 0, y1: 0, h: 0, h1: 0, roll: 0 };
  /** Oś, po której jedzie okręt: za Koroną leci już poziomo. */
  const os = (u) => (u > dl ? 0 : szynaPortu(sMostu - u, dlRampy));
  const naMoscie = (u) => u < Q.koniec;
  /** Poza na drodze `u`; `a` — podniesienie iglic mostu: opuszczone leżą w szynach obu pasów. */
  function poza(u, bok, nad, wy, a = 1) {
    const al = o.kat - (sMostu - u) / R; let kurs = al - 1.5 * Math.PI, kat = 0, roll = 0, z = Z, r = R;
    if (naMoscie(u)) { ksztaltMostu(D, Q.koniec - u, a); r += D.y; z += D.h; const w1 = r / R, p = Math.sqrt(w1 * w1 + D.y1 * D.y1); kurs += Math.atan2(D.y1, w1); kat = -Math.atan2(D.h1, p); roll = D.roll; }
    else { z = os(u); kat = Math.atan((os(u + POL) - os(u - POL)) / (2 * POL)); }
    return ustawPodPrad(wy, al, r, z, kurs, kat, roll, bok, nad);
  }
  /** Pusta platforma jedzie szyną także za Koroną. Przód cięciwy schodzi na opadającą szynę stopniowo, więc przy puszczeniu okrętu platforma nie zmienia pochylenia. */
  function pozaPustej(u, nad, wy) {
    if (u < dl - POL) return poza(u, 0, nad, wy);
    const w = gladko((u - dl) / POL), szyna = (x) => szynaPortu(sMostu - x, dlRampy), kat = Math.atan((os(u + POL) * (1 - w) + szyna(u + POL) * w - szyna(u - POL)) / (2 * POL)), al = o.kat - (sMostu - u) / R;
    return ustawPodPrad(wy, al, R, szyna(u), al - 1.5 * Math.PI, kat, 0, 0, nad);
  }
  function limit(u) {
    if (u < Q.koniec) return V.most;
    if (u < uStopy) return Math.sqrt(V.rampa * V.rampa + (V.tunel * V.tunel - V.rampa * V.rampa) * Math.min(1, (uStopy - u) / V.hamowanie));
    return Math.sqrt(V.koniec * V.koniec + (V.rampa * V.rampa - V.koniec * V.koniec) * Math.min(1, Math.max(0, (dl - u) / dlRampy)));
  }
  function skala(u) {
    if (naMoscie(u)) { ksztaltMostu(D, Q.koniec - u, 1); const g = (R + D.y) / R; return 1 / Math.sqrt(g * g + D.y1 * D.y1 + D.h1 * D.h1); }
    if (u < uStopy) return 1;
    const h = (szynaPortu(sMostu - u - 5, dlRampy) - szynaPortu(sMostu - u + 5, dlRampy)) / 10; return 1 / Math.sqrt(1 + h * h);
  }
  function krok(stan, dt) {
    const v0 = stan.v, u = stan.s - s0, v = Math.min(v0 + (u < uStopy ? V.rozped : V.naRampie) * dt, limit(u + v0 * dt)), d = (v0 + v) / 2 * dt, n = u + d * skala(u + d / 2);
    if (n < dl) { stan.v = v; stan.s = n + s0; return false; }
    stan.v = V.koniec; stan.s = s0 + dl; return true;
  }
  return Object.freeze({
    nr, id: 'doPortu', zwrot: -1, s0, koniec: s0 + dl, dl, stacja: null, blokuje, sMostu, uStopy, uTunelu, naMoscie, iglica: (u) => { const x = Q.koniec - u; return x < Q.iglice[0] || x > Q.iglice[1]; },
    os(u, wy) { if (naMoscie(u)) { ksztaltMostu(D, Q.koniec - u, 1); const w1 = (R + D.y) / R; wy.z = Z + D.h; wy.kat = -Math.atan2(D.h1, Math.sqrt(w1 * w1 + D.y1 * D.y1)); } else { wy.z = os(u); wy.kat = Math.atan((os(u + POL) - os(u - POL)) / (2 * POL)); } return wy; },
    poza, pozaPustej, naRing: (u) => sMostu - u, zRingu: (s) => sMostu - s, bok: (u) => { if (!naMoscie(u)) return 0; ksztaltMostu(D, Q.koniec - u, 1); return D.y; },
    skala, limit, etapy: [], krok,
    dalej: (bylo, u) => u + s0, doKonca: (u) => dl - u, konczy: 'kanal', pusta: Object.freeze({ rodzaj: 'zjazd', znika: s0 + sMostu - W.znika }), wKanale: (u) => u > dl - KANAL_PRZY_KORONIE,
    strop: (u) => (u < uTunelu ? S.zjazd : u < uStopy - 9000 ? S.rura : S.rampa), wTunelu: (u) => u > uTunelu && u < uStopy + 8500,
    nazwa: (u) => (u < Q.koniec ? 'MOST NA TOR GŁÓWNY' : u < uTunelu - 5000 ? 'PRZEDMIEŚCIE' : u < uTunelu + 300 ? 'BRAMA' : u < uStopy ? 'TUNEL POD MIASTEM' : 'RAMPA DO KANAŁU')
  });
}
