// WIEŻE LEWEJ STRONY RINGU TERRA NOVY (moduł czysty: bez three, DOM i okna): gdzie stoją, jakie mają kule i w które strony każda kula może patrzeć.
// Każda wieża jest odbita w pionie: ta sama korona z kulą u góry i u dołu ringu (decyzja użytkownika 2026-12-25). Czytają stąd obraz wież, pole ścian,
// kamera, nalot na parkingi i moduł stanu (`src/game/wieze21/stan.js`). Umowa: docs/nowa-gra/KONTRAKT-ksztalt-lewej-strony.md, punkt 3.
//
//   const W = wiezeOrbity21(orbita);
//   W.wieze; W.kule                      // listy, stałe
//   W.liczMaski(okoS)                    // po kilka kierunków na klatkę, najbliższe wieże pierwsze
//   W.wolno(nr, s, bok, z)               // czy kula sięga celu i nie strzela przy tym przez ring ani przez drogę statków
//
// OSIE: s [m] z lotem od R01, bok [m] ku kosmosowi, z [m] w górę. Kierunek w poziomie α: 0 ku kosmosowi, + z lotem; podniesienie ε: + w górę świata.
// Kąty górnych i dolnych kul liczą się tak samo, w osiach ringu, nigdy względem wieży.
//
// AGENT: numer kuli (`nr`) to jej miejsce w liście, `id` jest stałe i nie zależy od kolejności; po nim ma się zapisywać zniszczenie wieży.
import { W_WASKI, brzegOrbity21 } from './brzeg21.js';
import { PRZESZKODA_LEWA, lewaOrbity21 } from './lewa21.js';

/** Płaszczyzna odbicia: w połowie między krawędzią pokładu (−842) a dolną krawędzią kadłuba (−3900). */
export const ZS_WIEZ = -2371;
const KAT = Math.PI / 180;
/**
 * Rodzaje wież [m]: `r` baszta, `rk` korona, `podloga` górnej korony, `zs` płaszczyzna odbicia, `odKrawedzi` oś od krawędzi pokładu (`naWaskim` na wąskim murze),
 * `zarys` baszty (promień, z), górna połowa. Kule: `R` promień, `nad` środek nad podłogą, `od` środek od osi baszty, `katy` od jej czoła, `zasieg`.
 */
export const RODZAJE_WIEZ = Object.freeze({
  rog: Object.freeze({ r: 700, rk: 770, podloga: -610, zs: ZS_WIEZ, odKrawedzi: 780, naWaskim: 780, zarys: Object.freeze([[770, -610], [770, -900], [700, -1130], [700, ZS_WIEZ]]),
    kula: Object.freeze({ model: 'wielka', R: 450, nad: 280, zasieg: 27200 }), sciana: Object.freeze({ model: 'srednia', R: 230, od: 780, zasieg: 13600 }), dzialka: Object.freeze({ model: 'dzialko', R: 90, nad: 56, od: 655, katy: Object.freeze([-100 * KAT, 100 * KAT]), zasieg: 4400 }) }),
  mur: Object.freeze({ r: 380, rk: 426, podloga: -680, zs: ZS_WIEZ, odKrawedzi: 1330, naWaskim: 530, zarys: Object.freeze([[426, -680], [426, -860], [380, -1040], [380, ZS_WIEZ]]),
    kula: Object.freeze({ model: 'srednia', R: 250, nad: 155, zasieg: 13600 }), sciana: Object.freeze({ model: 'mala', R: 130, od: 425, zasieg: 13600 }), dzialka: Object.freeze({ model: 'dzialko', R: 60, nad: 40, od: 350, katy: Object.freeze([-95 * KAT, 95 * KAT]), zasieg: 4400 }) }),
  molo: Object.freeze({ r: 210, rk: 236, podloga: -640, zs: -930, odKrawedzi: 0, naWaskim: 0, zarys: Object.freeze([[236, -640], [236, -700], [210, -760], [210, -930]]),
    kula: Object.freeze({ model: 'mala', R: 130, nad: 80, zasieg: 13600 }), sciana: null, dzialka: null })
});
/** Wielka kula nie kładzie klina na działku własnej korony: w tylu stopniach od jego kierunku trzyma co najmniej takie podniesienie [°] (dolna odwrotnie). */
const PRZY_DZIALKU = Object.freeze({ pol: 20 * KAT, rog: 1, mur: 5 });
/** Kula w ruchu zajmuje tyle swoich promieni: klin z przodu. Bryła kolizji i zapas dla sąsiadów. */
export const KLIN_KULI = 1.25;
/** Granice podniesienia [°] górnej kuli (dolna odwrotnie), działka i kuli w ścianie oraz połowa stożka kuli w ścianie. */
export const KATY_KUL = Object.freeze({ kula: Object.freeze([-12, 85]), dzialko: Object.freeze([-25, 85]), sciana: Object.freeze([-70, 70]), stozek: 85 });

/** Wielka wieża przy bramie stoi tyle przęseł od jej osi: bliżej wchodziłaby w głowicę. Wieże na molach [m od osi bramy, bok, obrót od czoła]. */
const OD_OSI_BRAMY = 2, MOLO = Object.freeze({ od: 2330, bok: 14900, kurs: 20 * KAT });
/** Wieże przy portach i para przy bramie C03 z kosmosu: rodzaj, port, metry od jego środka, metry osi od krawędzi pokładu (lica portów stoją przed burtą). */
const PRZY_PORTACH = Object.freeze([['mur', 'H02', 5000, 2200], ['mur', 'R01', 6200, 2750], ['mur', 'M03', 5000, 2200], ['rog', 'C03', 4000, 2750], ['mur', 'P04', 5000, 2200]]);
/** Tyle od środka portu zwykła wieża na murze nie stanie [m]. */
const PRZY_PORCIE = Object.freeze({ R01: 9460, H02: 9400, M03: 9400, P04: 9400, C03: 9460 });
/** Wieża przed Bramą miasta: metry przed końcem miasta, bo Brama zaczyna się 900 m wcześniej. */
const PRZED_BRAMA_MIASTA = 1900;

/** Okno, którym małe statki nadlatują z kosmosu na parking, między wieżami [m]: największa szerokość, najmniejsza, zapas razem po obu stronach. */
const NALOT = Object.freeze({ szer: 1200, najmniej: 500, zapas: 800 });

/** Kierunków w masce kuli i krok próbki wzdłuż promienia [m]. */
export const SEKTOROW_MASKI = 72;
const KROK_MASKI = 120, STOPNI = 180 / Math.PI;
/** Zakaz ognia nad lewą stroną [m]: najwyższa budowla w przęśle i statki nad nią. */
const PULAP = Object.freeze({ brak: 1200, tor: 14000, brama: 3600, R01: 4700, H02: 5100, M03: 4700, P04: 3400, halaC: 4500, zajezdnia: 1200, dworzec: 1900 });
const ZAKAZ = Object.freeze({ miasto: 10000, kanal: 2000, spod: -4600, spodMiasta: -5800, skosDol: -3960, skosGora: -780, ramy: 450, koniecMiasta: 900 });
/** Droga okrętu do bramy G i okno nalotu: promień nie przetnie ich przed celem ani `ZA_CELEM` za nim. */
const DROGA_BRAMY = Object.freeze({ pol: 1750, bok0: 13100, bok1: 30000, z0: -640, z1: 1120 }), OKNO = Object.freeze({ bok1: 16000, z0: -740, z1: 760 }), ZA_CELEM = 1000;
/** Do tylu metrów od oka maski mają być gotowe. */
const MASKI_DO = 60000;

/** Wieże tej orbity, jedne na orbitę. */
export const wiezeOrbity21 = (o) => (o.wieze21 ??= utworzWieze21(o));

/** Okno nalotu na parking `p` ({ start, ile }) między wieżami: { s, szer } najbliżej środka parkingu, null, gdy się nie mieści. */
export function oknoNalotu21(p, wieze, krok) {
  const od = p.start, kres = p.start + p.ile * krok / 2, srodek = (od + kres) / 2; let naj = null;
  for (let s = od; s <= kres; s += 5) {
    let luz = Infinity; for (const w of wieze) { if (w.rodzaj === 'molo') continue; const r = RODZAJE_WIEZ[w.rodzaj].rk, a = Math.abs(s - w.s) - r; if (a < luz) luz = a; }
    const szer = Math.min(NALOT.szer, 10 * Math.floor((2 * luz - NALOT.zapas) / 10)); if (szer < NALOT.najmniej) continue;
    if (naj === null || szer > naj.szer || (szer === naj.szer && Math.abs(s - srodek) < Math.abs(naj.s - srodek))) naj = { s, szer };
  }
  return naj;
}

export function utworzWieze21(o) {
  const B = brzegOrbity21(o), L = lewaOrbity21(o), P = PRZESZKODA_LEWA, K = o.krok, wieze = [], kule = [], korytarze = [], q = { co: 0, dok: 0, rzedy: 0, kolej: 0, przeszkoda: 0 };
  const sZnakiem = (s) => s - o.obwod * Math.floor(s / o.obwod + .5), srodekPortu = (p) => (p === 'C03' ? o.hala : o.porty[p]);
  for (const m of B.miasta) wiezeMiasta(m);
  wieze.sort((a, b) => a.s - b.s);

  // ── Miejsca ──
  function wiezeMiasta(m) {
    const W = m.W, n = W.length - 1, przyBramie = (x, d) => m.bramy.some((k) => Math.abs(k + .5 - x) < d), numer = (i) => 'G' + String(i - o.wloty.ile * Math.floor(i / o.wloty.ile) + 1).padStart(4, '0');
    /** Nachylenie brzegu tuż przed miejscem `x` [przęsła] i tuż za nim. */
    const nach = (x, za) => { const u = 2 * (x - m.od), h = za ? Math.floor(u + 1e-9) : Math.ceil(u - 1e-9) - 1; return h < 0 || h >= n ? 0 : (W[h + 1] - W[h]) / (K / 2); }, szer = (x) => { const u = 2 * (x - m.od), h = Math.max(0, Math.min(n - 1, Math.floor(u))); return W[h] + (W[h + 1] - W[h]) * (u - h); };
    /** Zwrot wieży na rogu: w połowie między kierunkami obu ścian. */
    const zwrot = (x) => (Math.atan(-nach(x, false)) + Math.atan(-nach(x, true))) / 2;
    const daj = (rodzaj, id, x, od, ds = 0, konsola = '') => { const kurs = rodzaj === 'mur' ? 0 : zwrot(x), s = x * K + ds + od * Math.sin(kurs); wieze.push({ id, rodzaj, k: Math.floor(s / K), s, bok: szer(x) + od * Math.cos(kurs), kurs, konsola, kule: [] }); };
    const R = RODZAJE_WIEZ, rogi = [];
    m.bramy.forEach((k, i) => { const nr = numer(i + m.brzeg.odBramy); for (const zn of [-1, 1]) { const ab = zn < 0 ? 'a' : 'b', x = k + .5 + zn * OD_OSI_BRAMY, s = (k + .5) * K + zn * MOLO.od; rogi.push(x); daj('rog', nr + ab, x, R.rog.odKrawedzi); wieze.push({ id: nr + 'm' + ab, rodzaj: 'molo', k: Math.floor(s / K), s, bok: MOLO.bok, kurs: zn * MOLO.kurs, konsola: '', kule: [] }); } });
    for (const h of m.wezly) { const x = m.od + h / 2; if (h > 0 && h < n && nach(x, false) - nach(x, true) > .5 && !przyBramie(x, 3)) { rogi.push(x); daj('rog', 'R' + x, x, R.rog.odKrawedzi); } }
    if (L.przeslo(m.do + 1, q).przeszkoda === P.tor) { rogi.push(m.do + 1 - PRZED_BRAMA_MIASTA / K); daj('rog', 'BM', m.do + 1, R.rog.odKrawedzi, -PRZED_BRAMA_MIASTA); }
    rogi.sort((a, b) => a - b);
    const wMiescie = (s) => s > m.od * K && s < (m.do + 1) * K, przyPorcie = (s) => { for (const p in PRZY_PORCIE) if (Math.abs(s - srodekPortu(p)) < PRZY_PORCIE[p]) return true; return false; };
    for (const [rodzaj, port, d, od] of PRZY_PORTACH) { const c = srodekPortu(port); if (wMiescie(c)) for (const zn of [-1, 1]) daj(rodzaj, port + (zn < 0 ? 'a' : 'b'), (c + zn * d) / K, od, 0, rodzaj === 'rog' ? 'c03' : 'port'); }
    for (const x of m.brzeg.wieze ?? []) daj('mur', 'M' + x, x, R.mur.odKrawedzi, 0, 'mur');
    // wąski mur: co drugi styk przęseł, licząc od końca, za którym są doki; gdy mieści się jedna wieża, stoi w środku
    const waskie = []; for (let h = 0; h < n; h++) if (W[h] === W[h + 1] && W[h] === W_WASKI) { const w = waskie[waskie.length - 1]; if (w && w[1] === h) w[1] = h + 1; else waskie.push([h, h + 1]); }
    for (const [h0, h1] of waskie) { const a = m.od + h0 / 2 + .5, b = m.od + h1 / 2, ile = Math.floor((b - a) / 2); if (ile === 0) { const x = Math.round((a + b) / 2); daj('mur', 'M' + x, x, R.mur.naWaskim); } else for (let j = ile; j >= 0; j--) daj('mur', 'M' + (b - 2 * j), b - 2 * j, R.mur.naWaskim); }
    // reszta brzegu: równo między wielkimi wieżami, co ok. trzy przęsła, na stykach przęseł poza portami
    for (let i = 1; i < rogi.length; i++) {
      const p = rogi[i - 1], r = rogi[i], ile = Math.round((r - p) / 3 + 1e-9) - 1; if (waskie.some(([h]) => m.od + h / 2 > p && m.od + h / 2 < r)) continue;
      for (let j = 1; j <= ile; j++) { const x = Math.round(p + j * (r - p) / (ile + 1)); if (!przyPorcie(x * K) && !przyBramie(x, 2)) daj('mur', 'M' + x, x, R.mur.odKrawedzi, 0, 'mur'); }
    }
    // korytarze statków tego miasta
    for (const k of m.bramy) korytarze.push((k + .5) * K - DROGA_BRAMY.pol, (k + .5) * K + DROGA_BRAMY.pol, DROGA_BRAMY.bok0, DROGA_BRAMY.bok1, DROGA_BRAMY.z0, DROGA_BRAMY.z1);
  }
  for (const m of B.miasta) for (const p of L.parkingi) if (p.przyloty && p.przesla[0] >= m.od && p.przesla[1] <= m.do) { const N = oknoNalotu21(p, wieze, K); if (N) korytarze.push(N.s - N.szer / 2, N.s + N.szer / 2, B.szer(N.s), OKNO.bok1, OKNO.z0, OKNO.z1); }

  // ── Kule ──
  for (const w of wieze) {
    const T = RODZAJE_WIEZ[w.rodzaj], daj = (gniazdo, strona, g, kat, z) => { const od = g.od ?? 0; w.kule.push(kule.length); kule.push({ nr: kule.length, id: w.id + ':' + gniazdo, wieza: w.id, model: g.model, strona, s: w.s + od * Math.sin(w.kurs + kat), bok: w.bok + od * Math.cos(w.kurs + kat), z, R: g.R, zasieg: g.zasieg, kurs: w.kurs }); };
    const gora = T.podloga + T.kula.nad; daj('G', 'gora', T.kula, 0, gora); daj('D', 'dol', T.kula, 0, 2 * T.zs - gora); if (T.sciana) daj('S', 'sciana', T.sciana, 0, T.zs);
    if (T.dzialka) for (const [lit, strona, z] of [['dG', 'gora', T.podloga + T.dzialka.nad], ['dD', 'dol', 2 * T.zs - T.podloga - T.dzialka.nad]]) T.dzialka.katy.forEach((kat, i) => daj(lit + (i + 1), strona, T.dzialka, kat, z));
  }

  // ── Zakaz ognia ──
  const pulapy = new Float64Array(Object.keys(PULAP).length); for (const p in PULAP) pulapy[P[p]] = PULAP[p];
  /**
   * Zakazane wysokości nad miejscem (s, bok) miasta `m` → `_zd`, `_zg`; false, gdy w tym miejscu wolno strzelać na każdej wysokości. Pudełka z umowy, punkt 3.3:
   * budowle razem z przestrzenią statków nad nimi, więc promień ani nie trafi w ring, ani nie przejdzie nad pokładem.
   */
  let _zd = 0, _zg = 0;
  function zakaz(m, s, bok) {
    const W = B.szer(s); if (s > (m.do + 1) * K - ZAKAZ.koniecMiasta && bok < 12500) { _zd = -9000; _zg = 14000; return true; }
    const p = L.przeslo(Math.floor(s / K), q).przeszkoda;
    if (bok < W + 50) { if (bok < -23000) return false; _zd = bok < -3100 ? ZAKAZ.spodMiasta : ZAKAZ.spod; _zg = bok < -2300 ? ZAKAZ.miasto : bok < 2300 ? ZAKAZ.kanal : pulapy[p]; return true; }
    if (p === P.brama && bok < 15150) {      // głowica bramy, za nią molo z kioskami na rogach
      let x = Infinity; for (let i = 0; i < m.bramy.length; i++) x = Math.min(x, Math.abs(s - (m.bramy[i] + .5) * K));
      if (x < 2850 && bok < 13200) { _zd = -2750; _zg = pulapy[p]; return true; }
      if (x < 2500 && bok >= 13200) { _zd = bok > 14600 ? -1230 : bok > 13800 ? -1650 : -2750; _zg = bok < 14700 && x > 1850 ? 400 : -590; return true; }
    }
    if ((p === P.R01 && bok < 13300 && Math.abs(s) < 7600) || (p === P.halaC && bok < 13000 && Math.abs(s - o.hala) < 5500)) { _zd = ZAKAZ.skosDol; _zg = pulapy[p]; return true; }
    if ((p === P.H02 || p === P.M03 || p === P.P04) && bok < 12750) { _zd = ZAKAZ.skosDol; _zg = bok < 12150 ? pulapy[p] : -450; return true; }
    if (bok < B.lico(s) + ZAKAZ.ramy) { _zd = ZAKAZ.skosDol; _zg = ZAKAZ.skosGora; return true; }
    return false;
  }

  // ── Maski: w które strony kula może patrzeć ──
  const n = kule.length, M3 = 3 * SEKTOROW_MASKI, BAJTY = new Uint8Array(n * M3), MASKI = kule.map((_, i) => BAJTY.subarray(i * M3, (i + 1) * M3)), GOTOWE = new Uint8Array(n), miastoKuli = new Uint8Array(n);
  const OD = new Float64Array(n), DO = new Float64Array(n);      // granice podniesienia w osiach świata [°]
  kule.forEach((k, i) => { const g = k.strona === 'sciana' ? KATY_KUL.sciana : k.model === 'dzialko' ? KATY_KUL.dzialko : KATY_KUL.kula, dol = k.strona === 'dol'; OD[i] = dol ? -g[1] : g[0]; DO[i] = dol ? -g[0] : g[1]; miastoKuli[i] = Math.max(0, B.miasta.findIndex((m) => k.s > (m.od - 3) * K && k.s < (m.do + 4) * K)); });
  /** Kąty działek na koronie tej kuli i podniesienie, które kula ma przy nich trzymać [°]; tylko wielkie kule wież z działkami. */
  const DZIALKA = new Float64Array(3 * n); kule.forEach((k, i) => { const w = wieze.find((q) => q.id === k.wieza), T = RODZAJE_WIEZ[w.rodzaj]; if (T.dzialka && k.strona !== 'sciana' && k.model !== 'dzialko') { DZIALKA[3 * i] = k.kurs + T.dzialka.katy[0]; DZIALKA[3 * i + 1] = k.kurs + T.dzialka.katy[1]; DZIALKA[3 * i + 2] = PRZY_DZIALKU[w.rodzaj]; } });
  // Liczby wchodzą do środka i wychodzą tablicami: ułamek w argumencie albo w wyniku funkcji, której silnik nie wklei, zostawia śmieci na stercie.
  const _gr = new Float64Array(3), WE = new Float64Array(4), _p = new Float64Array(6), S_ = Float64Array.from(kule, (k) => k.s), B_ = Float64Array.from(kule, (k) => k.bok), Z_ = Float64Array.from(kule, (k) => k.z), ZAS = Float64Array.from(kule, (k) => k.zasieg), R_ = Float64Array.from(kule, (k) => k.R);
  /** Granice samego mechanizmu kuli `nr` w kierunku `_gr[2]` [rad] → `_gr` = [od, do] w stopniach; od > do: w tę stronę kula się nie obróci. */
  function graniceKuli(nr) {
    let a = OD[nr], b = DO[nr]; const alfa = _gr[2], d = DZIALKA[3 * nr + 2], S = kule[nr].strona;
    if (S === 'sciana') { let r = alfa - kule[nr].kurs; r -= 2 * Math.PI * Math.round(r / (2 * Math.PI)); if (r > KATY_KUL.stozek * KAT || r < -KATY_KUL.stozek * KAT) { a = 1; b = 0; } }
    else if (d > 0) for (let j = 0; j < 2; j++) { let r = alfa - DZIALKA[3 * nr + j]; r -= 2 * Math.PI * Math.round(r / (2 * Math.PI)); if (r < PRZY_DZIALKU.pol && r > -PRZY_DZIALKU.pol) { if (S === 'dol') { if (b > -d) b = -d; } else if (a < d) a = d; } }
    _gr[0] = a; _gr[1] = b;
  }
  const granice = (nr, alfa, wy) => { _gr[2] = alfa; graniceKuli(nr); wy[0] = _gr[0]; wy[1] = _gr[1]; return wy; };
  // Sąsiednie wieże też zasłaniają cel: słup od kuli do kuli, a przed nim kula w ścianie, po pięć liczb: [s, bok, promień, dół, góra]. Każda kula ma spis tych, do których
  // sięga jej ogień. Liczą się dokładnie, przy samym celu: w masce co 5° zabrałyby dziesiątą część przedpola przy murze.
  const SLUPY = wieze.flatMap((w) => { const T = RODZAJE_WIEZ[w.rodzaj], gora = T.podloga + T.kula.nad + KLIN_KULI * T.kula.R, s = T.sciana, r = s && KLIN_KULI * s.R; return [{ id: w.id, p: [w.s, w.bok, T.rk, 2 * T.zs - gora, gora] }, ...(s ? [{ id: w.id, p: [w.s + s.od * Math.sin(w.kurs), w.bok + s.od * Math.cos(w.kurs), r, T.zs - r, T.zs + r] }] : [])]; });
  const SL = Float64Array.from(SLUPY.flatMap((q) => q.p)), obok = kule.map((k) => SLUPY.flatMap((q, i) => (q.id !== k.wieza && Math.sqrt(sZnakiem(q.p[0] - k.s) ** 2 + (q.p[1] - k.bok) ** 2) - q.p[2] < 1.25 * k.zasieg ? [i] : []))), OBOK = Int32Array.from(obok.flat()), OD_OBOK = new Int32Array(n + 1); obok.forEach((l, i) => { OD_OBOK[i + 1] = OD_OBOK[i] + l.length; });
  /** Zakazane podniesienia [°] działka w kierunku `kat` [°] ± pół sektora: stożek styczny do wielkiej kuli własnej korony → [dół, góra, droga do niej] albo null. */
  function zaKula(k, kat) {
    if (k.model !== 'dzialko') return null;
    const w = wieze.find((q) => q.id === k.wieza), g = kule[w.kule[k.strona === 'dol' ? 1 : 0]], a = g.s - k.s, b = g.bok - k.bok, c = g.z - k.z, d = Math.sqrt(a * a + b * b + c * c), cr = Math.sqrt(1 - Math.min(1, (KLIN_KULI * g.R / d) ** 2)); let r = kat * KAT - Math.atan2(a, b); r -= 2 * Math.PI * Math.round(r / (2 * Math.PI)); r = Math.max(0, Math.abs(r) - Math.PI / SEKTOROW_MASKI);
    const A = Math.sqrt(a * a + b * b) / d * Math.cos(r), C = c / d, l = Math.sqrt(A * A + C * C); if (l <= cr) return null; const f = Math.atan2(C, A) * STOPNI, u = Math.acos(cr / l) * STOPNI; return [f - u, f + u, Math.max(0, d - KLIN_KULI * g.R)];
  }
  /** Kierunek `i` maski kuli `nr`: podniesienie [od, do] + 90 (od > do: zamknięty) i droga, na której nie ma nic zakazanego, × 120 m. Najgorszy z trzech promieni. */
  function kierunek(nr, i) {
    const k = kule[nr], M = MASKI[nr], m = B.miasta[miastoKuli[nr]], kat = i * 360 / SEKTOROW_MASKI, [a0, a1] = granice(nr, kat * KAT, [0, 0]); let gora = -90, dol = 90, jest = false, wolne = 255;
    if (k.strona === 'sciana') { let d = kat - k.kurs * STOPNI; d -= 360 * Math.round(d / 360); if (Math.abs(d) > KATY_KUL.stozek - 2.5) { M[3 * i] = 91; M[3 * i + 1] = 90; M[3 * i + 2] = 0; return; } }
    for (let j = -1; j <= 1; j++) {
      const a = (kat + 2.4 * j) / STOPNI, sn = Math.sin(a), cs = Math.cos(a);
      for (let d = k.R * 1.6; d < k.zasieg; d += KROK_MASKI) {
        const bok = k.bok + d * cs; if (cs > 0 ? bok > 15150 : bok < -23000) break;      // dalej ku kosmosowi i za miastem nic nie stoi
        if (!zakaz(m, k.s + d * sn, bok)) continue;
        const e1 = Math.atan2(_zg - k.z, d) * STOPNI, e0 = Math.atan2(_zd - k.z, d) * STOPNI; jest = true; if (e1 > gora) gora = e1; if (e0 < dol) dol = e0; if (e1 > a0 && e0 < a1) wolne = Math.min(wolne, Math.floor(d / KROK_MASKI));
      }
    }
    const w = zaKula(k, kat); if (w !== null) { jest = true; if (w[1] > gora) gora = w[1]; if (w[0] < dol) dol = w[0]; if (w[1] > a0 && w[0] < a1) wolne = Math.min(wolne, Math.floor(w[2] / KROK_MASKI)); }
    let od = a0, kres = a1;
    if (jest) { const nad = Math.max(a0, Math.ceil(gora)), pod = Math.min(a1, Math.floor(dol)); if (a1 - nad >= pod - a0) od = nad; else kres = pod; if (od > kres) { od = 1; kres = 0; } }      // nad przeszkodą albo pod nią, co szersze
    M[3 * i] = od + 90; M[3 * i + 1] = kres + 90; M[3 * i + 2] = wolne;
  }
  let wToku = -1, nastepny = 0;
  function najblizszaBezMaski(okoS) { let naj = MASKI_DO, nr = -1; for (let i = 0; i < n; i++) if (GOTOWE[i] === 0) { const d = Math.abs(sZnakiem(kule[i].s - okoS)); if (d < naj) { naj = d; nr = i; } } return nr; }
  /**
   * Liczy maski porcjami: `kierunkow` na wywołanie (najwyżej, a co najmniej jeden), najbliższe oka `okoS` pierwsze. Zwraca true, gdy wszystkie do 60 km są gotowe.
   * Porcja jest liczbą kierunków, nie czasem, żeby wieże ruszały się tak samo na każdym komputerze; 8 kierunków to najwyżej ok. 0,3 ms. Rdzeń podaje Infinity.
   */
  function liczMaski(okoS, kierunkow = 8) {
    for (let i = 0; i === 0 || i < kierunkow; i++) {
      if (wToku < 0) { wToku = najblizszaBezMaski(okoS); nastepny = 0; if (wToku < 0) return true; }
      kierunek(wToku, nastepny++); if (nastepny === SEKTOROW_MASKI) { GOTOWE[wToku] = 1; wToku = -1; }
    }
    return false;
  }
  const maska = (nr) => (GOTOWE[nr] === 1 ? MASKI[nr] : null);

  // ── Czy kula sięga celu ──
  const KOR = Float64Array.from(korytarze), nKor = KOR.length / 6;
  /** Czy odcinek `_p` = [s, bok, z, wektor s, bok, z] przecina korytarz `j`. */
  function przecina(j) {
    const k = 6 * j, as = _p[0], ab = _p[1], az = _p[2], ds = _p[3], db = _p[4], dz = _p[5]; let t0 = 0, t1 = 1, a, b;
    if (ds > -1e-9 && ds < 1e-9) { if (as < KOR[k] || as > KOR[k + 1]) return false; } else { a = (KOR[k] - as) / ds; b = (KOR[k + 1] - as) / ds; if (a > b) { const c = a; a = b; b = c; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
    if (db > -1e-9 && db < 1e-9) { if (ab < KOR[k + 2] || ab > KOR[k + 3]) return false; } else { a = (KOR[k + 2] - ab) / db; b = (KOR[k + 3] - ab) / db; if (a > b) { const c = a; a = b; b = c; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
    if (dz > -1e-9 && dz < 1e-9) { if (az < KOR[k + 4] || az > KOR[k + 5]) return false; } else { a = (KOR[k + 4] - az) / dz; b = (KOR[k + 5] - az) / dz; if (a > b) { const c = a; a = b; b = c; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
    return true;
  }
  /** Czy kula `nr` sięga celu (s, bok, z): zasięg (razy `krotnosc`), podniesienie, maska i korytarze statków. Bez maski: nie. W pętli kroku gry: `siega` z liczbami w `WE`. */
  function wolno(nr, s, bok, z, krotnosc = 1) { WE[0] = s; WE[1] = bok; WE[2] = z; WE[3] = krotnosc; return siega(nr); }
  function siega(nr) {
    if (GOTOWE[nr] === 0) return false;
    let a = WE[0] - S_[nr]; a -= o.obwod * Math.floor(a / o.obwod + .5);
    const b = WE[1] - B_[nr], c = WE[2] - Z_[nr], d2 = a * a + b * b + c * c, R = R_[nr] * 1.5, Z = ZAS[nr] * WE[3]; if (d2 > Z * Z || d2 < R * R) return false;
    const d = Math.sqrt(d2), e = Math.asin(c / d) * STOPNI, alfa = Math.atan2(a, b); _gr[2] = alfa; graniceKuli(nr); if (e < _gr[0] || e > _gr[1]) return false;
    let i = Math.round(alfa * SEKTOROW_MASKI / (2 * Math.PI)); if (i < 0) i += SEKTOROW_MASKI; if (i >= SEKTOROW_MASKI) i -= SEKTOROW_MASKI;
    const M = MASKI[nr]; if (d + ZA_CELEM >= KROK_MASKI * M[3 * i + 2] && (e + 90 < M[3 * i] || e + 90 > M[3 * i + 1])) return false;
    const h2 = a * a + b * b + 1e-6;
    for (let q = OD_OBOK[nr]; q < OD_OBOK[nr + 1]; q++) {      // odcinek do celu i słup sąsiedniej wieży: od wejścia do wyjścia w rzucie z góry, potem wysokości w tych miejscach
      const p = 5 * OBOK[q]; let x = SL[p] - S_[nr]; x -= o.obwod * Math.floor(x / o.obwod + .5); const r = SL[p + 2]; if (a > 0 ? x < -r || x > a + r : x > r || x < a - r) continue; const y = SL[p + 1] - B_[nr], r2 = SL[p + 2] * SL[p + 2], t = (x * a + y * b) / h2, u = x - t * a, v = y - t * b, w = r2 - u * u - v * v; if (w <= 0) continue;
      const l = Math.sqrt(w / h2), t0 = t - l > 0 ? t - l : 0, t1 = t + l < 1 ? t + l : 1; if (t0 >= t1) continue; const z0 = Z_[nr] + t0 * c, z1 = Z_[nr] + t1 * c; if ((z0 < SL[p + 3] && z1 < SL[p + 3]) || (z0 > SL[p + 4] && z1 > SL[p + 4])) continue; return false;
    }
    const f = (d + ZA_CELEM) / d, u = a * f, s0 = S_[nr]; _p[0] = s0; _p[1] = B_[nr]; _p[2] = Z_[nr]; _p[3] = u; _p[4] = b * f; _p[5] = c * f;
    for (let j = 0; j < nKor; j++) if (KOR[6 * j] < (u > 0 ? s0 + u : s0) && KOR[6 * j + 1] > (u > 0 ? s0 : s0 + u) && przecina(j)) return false;
    return true;
  }
  /** Numery wież bliżej niż `zasieg` metrów drogi od `s` → wy, zwraca ich liczbę. */
  function wPoblizu(s, zasieg, wy) { let ile = 0; for (let i = 0; i < wieze.length && ile < wy.length; i++) if (Math.abs(sZnakiem(wieze[i].s - s)) <= zasieg) wy[ile++] = i; return ile; }

  return { obwod: o.obwod, wieze, kule, maska, liczMaski, granice, graniceKuli, GR: _gr, korytarze: KOR, wolno, siega, WE, wPoblizu };
}
