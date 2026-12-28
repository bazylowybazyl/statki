// City builder — WARTOŚĆ MIEJSCA (decyzja użytkownika 2026-12-27: „wartosc miejsca tez potrzebna”): 0–100 na siatce co 52 m, z powodami.
// Podnoszą ją widok na wodę, wzgórze, park, usługi i sklepy, obniżają fabryki, bazy robotów, duże drogi, kasyna i korki. Decyduje, gdzie
// powstają rezydencje patrycjuszy i ile zarabiają mieszkańcy; gracz ogląda ją jako nakładkę. Czysty JS, bez three, DOM i Math.random.
//
// SIATKA obejmuje tylko pas przy drogach (tam stoi miasto). Komórka trzyma osobno każdy składnik, więc zawsze da się powiedzieć dlaczego.
// Liczy się PO TROCHU: teren raz na komórkę, reszta tylko w zasięgu tego, co się zmieniło (nowy park psuje świeżość komórek wokół siebie,
// nie całego miasta). Limit to liczba porównań na krok, nie czas, żeby wynik nie zależał od komputera.
import { GOSPODARKA } from './gospodarkaLiczby.js';
import { kotwica, zatloczenie } from './gospodarkaDojazdy.js';
import { OKOLICA } from './rozrywkaLiczby.js';

const z = Object.freeze;
export const WARTOSC = z({
  /** Bok komórki [m] (dwa oczka działek), komórek w boku siatki, jak daleko od osi drogi [m] sięga pas. */
  bok: 52, n: 160, pas: 190,
  /** Zwykłe miejsce bez niczego obok. */
  baza: 40,
  /** Składniki w kolejności tablic: punkty tuż obok i odległość od ściany budynku [m], przy której znikają. */
  woda: z({ pkt: 20, od: 120, do: 420 }), wzgorze: z({ pkt: 15, pelne: 25 }),
  /** Parki, kasyna i hałas: zasięg i siła rodzaju w `OKOLICA` (`rozrywkaLiczby.js`), tu najwięcej punktów składnika. */
  park: z({ pkt: 20 }), kasyno: z({ pkt: -15 }), halas: z({ pkt: -14 }),
  uslugi: z({ pkt: 4, m: 900 }), sklepy: z({ pkt: 5, m: 420 }),
  fabryka: z({ pkt: -35, m: 420 }), roboty: z({ pkt: -20, m: 340 }),
  droga: z({ aleja: -4, arteria: -8, m: 70 }), korek: z({ pkt: -10, od: 1.3, pelny: 2.5 }),
  /** Porównań komórka–budynek na krok i świeżych komórek terenu na krok. */
  naKrok: 6000, terenNaKrok: 15
});
/** Składniki komórki (kolejność w tablicach) i zdania dla gracza. */
export const SKLADNIKI = z(['woda', 'wzgorze', 'park', 'uslugi', 'sklepy', 'fabryka', 'roboty', 'kasyno', 'halas', 'droga', 'korek']);
const OPISY = z({
  woda: 'widok na wodę', wzgorze: 'wzgórze', park: 'park w pobliżu', uslugi: 'usługi w pobliżu', sklepy: 'sklepy w pobliżu', fabryka: 'fabryka w okolicy',
  roboty: 'baza robotów w okolicy', kasyno: 'kasyno w okolicy', halas: 'hałas stadionu albo wesołego miasteczka', droga: 'duża droga obok', korek: 'korki przy domu'
});
const NS = SKLADNIKI.length, [WODA, WZGORZE, PARK, USLUGI, SKLEPY, FABRYKA, ROBOTY, KASYNO, HALAS, DROGA, KOREK] = SKLADNIKI.map((_, i) => i);
const ROZRYWKI = z({ park: PARK, kasyno: KASYNO, halas: HALAS });
const N = WARTOSC.n, POL = (N * WARTOSC.bok) / 2, BRAK = 0, STARA = 1, SWIEZA = 2;
const j01 = (v) => Math.max(0, Math.min(1, v));

export function utworzWartosc() {
  return {
    // stan komórki, składniki, suma; `teren` — czy woda i wzgórze już policzone, `wys` — wysokość środka komórki (wspólna dla sąsiadów)
    stan: new Uint8Array(N * N), teren: new Uint8Array(N * N), wys: new Float32Array(N * N).fill(NaN), skl: new Float32Array(N * N * NS), suma: new Float32Array(N * N).fill(WARTOSC.baza),
    czynne: [], wsk: 0, siec: null, zrodla: new Map(), lista: [], wersja: 0, policzone: 0, korki: 0
  };
}
const kom = (v) => Math.floor((v + POL) / WARTOSC.bok);
const srodek = (i) => (i + 0.5) * WARTOSC.bok - POL;

/** Rodzaj wpływu budynku i jego siła 0…1; null — nie wpływa. */
function wplyw(b) {
  if (b.plac) return null;
  if (b.typ === 'przemyslowa') return { s: FABRYKA, m: WARTOSC.fabryka.m, sila: Math.min(1, 0.55 + b.p / 900) };
  if (b.m > 0 || !(b.prad && b.woda) || b.zamkniety) return null;
  if (b.typ === 'handlowa') return b.pracuje > 0 ? { s: SKLEPY, m: WARTOSC.sklepy.m, sila: 1 } : null;
  if (b.typ !== 'usluga') return null;
  const o = OKOLICA[b.kl];
  if (o) return { s: ROZRYWKI[o.skladnik], m: o.m, sila: o.pkt / WARTOSC[o.skladnik].pkt };
  if (GOSPODARKA.budowle[b.kl].roboty) return { s: ROBOTY, m: WARTOSC.roboty.m, sila: 1 };
  const d = GOSPODARKA.budowle[b.kl];
  return d.usluga ? { s: USLUGI, m: WARTOSC.uslugi.m * (d.zasieg ? d.zasieg / GOSPODARKA.zadowolenie.usluga.minuty : 1), sila: 1 } : null;
}

/** Komórki w kwadracie wokół (x, y) tracą świeżość. */
function zepsuj(V, x, y, r) {
  const x0 = Math.max(0, kom(x - r)), x1 = Math.min(N - 1, kom(x + r)), y0 = Math.max(0, kom(y - r)), y1 = Math.min(N - 1, kom(y + r));
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (V.stan[j * N + i] === SWIEZA) V.stan[j * N + i] = STARA;
}

/** Pas siatki przy drogach po zmianie sieci: nowe komórki dochodzą, opuszczone wypadają, zostają policzone składniki terenu. */
function pasDrog(V, S) {
  const { wezly: W, krawedzie: K } = S.stan, jest = new Uint8Array(N * N), r = WARTOSC.pas;
  for (const k of K) {
    const A = W[k.a], B = W[k.b], L = Math.sqrt((B.x - A.x) ** 2 + (B.y - A.y) ** 2), n = Math.max(1, Math.ceil(L / WARTOSC.bok));
    for (let q = 0; q <= n; q++) {
      const x = A.x + ((B.x - A.x) * q) / n, y = A.y + ((B.y - A.y) * q) / n;
      for (let j = Math.max(0, kom(y - r)); j <= Math.min(N - 1, kom(y + r)); j++) for (let i = Math.max(0, kom(x - r)); i <= Math.min(N - 1, kom(x + r)); i++) jest[j * N + i] = 1;
    }
  }
  V.czynne.length = 0;
  for (let c = 0; c < N * N; c++) { V.stan[c] = jest[c] ? STARA : BRAK; if (jest[c]) V.czynne.push(c); }
  V.siec = S;
}

/** Okrąg ok. 300 m wokół komórki, w całych komórkach: sąsiedzi pytają o te same środki, więc teren czyta się kilka razy rzadziej. */
const OKRAG = z([[6, 0], [4, 4], [0, 6], [-4, 4], [-6, 0], [-4, -4], [0, -6], [4, -4]]);
/** Wysokość środka komórki (i, j), z pamięci; za krawędzią mapy — wprost z terenu. */
function wysokoscKomorki(V, i, j, teren) {
  if (i < 0 || j < 0 || i >= N || j >= N) return teren.wysokosc(srodek(i), srodek(j));
  const k = j * N + i;
  if (V.wys[k] !== V.wys[k]) V.wys[k] = teren.wysokosc(srodek(i), srodek(j));
  return V.wys[k];
}
/** Woda i wzgórze komórki — zależą tylko od planety. */
function policzTeren(V, c, teren) {
  const o = c * NS, i = c % N, j = Math.floor(c / N), T = WARTOSC;
  V.teren[c] = 1;
  if (!teren) return;
  const w = teren.punkt(srodek(i), srodek(j)).woda;
  V.skl[o + WODA] = T.woda.pkt * (w < 0 ? 0 : j01((T.woda.do - w) / (T.woda.do - T.woda.od)));
  let s = 0;
  for (const [di, dj] of OKRAG) s += wysokoscKomorki(V, i + di, j + dj, teren);
  V.skl[o + WZGORZE] = T.wzgorze.pkt * j01((wysokoscKomorki(V, i, j, teren) - s / 8) / T.wzgorze.pelne);
}

/** Reszta składników komórki. */
function policzKomorke(G, V, c) {
  const o = c * NS, x = srodek(c % N), y = srodek(Math.floor(c / N)), T = WARTOSC, q = V.skl;
  for (let s = PARK; s < NS; s++) q[o + s] = 0;
  let uslug = 0;
  for (const p of V.lista) {
    const dx = p.x - x, dy = p.y - y, z = p.m + p.r;
    if (dx * dx + dy * dy >= z * z) continue;
    const u = p.sila * Math.min(1, 1.25 * (1 - Math.max(0, Math.sqrt(dx * dx + dy * dy) - p.r) / p.m));
    if (p.s === USLUGI) uslug |= p.bit; else if (u > q[o + p.s]) q[o + p.s] = u;
  }
  q[o + PARK] *= T.park.pkt; q[o + SKLEPY] *= T.sklepy.pkt; q[o + FABRYKA] *= T.fabryka.pkt; q[o + ROBOTY] *= T.roboty.pkt; q[o + KASYNO] *= T.kasyno.pkt; q[o + HALAS] *= T.halas.pkt;
  q[o + USLUGI] = T.uslugi.pkt * ((uslug & 1) + ((uslug >> 1) & 1) + ((uslug >> 2) & 1));
  const k = kotwica(G.siec, x, y);
  if (k) {
    q[o + DROGA] = k.d < T.droga.m ? T.droga[k.klasa] || 0 : 0;
    q[o + KOREK] = T.korek.pkt * j01((zatloczenie(G.siec, k.l) - T.korek.od) / (T.korek.pelny - T.korek.od));
  }
  let s = T.baza;
  for (let i = 0; i < NS; i++) s += q[o + i];
  V.suma[c] = Math.max(0, Math.min(100, s));
  V.stan[c] = SWIEZA; V.policzone++;
}

/**
 * Krok wartości miejsca. Zmiany: porównuje listę wpływów z poprzednią i psuje świeżość komórek tylko w ich zasięgu; korek — gdy
 * `G.wersjaKorkow` urośnie (ruch uliczny), odświeża całość po trochu.
 */
export function krokWartosci(G, teren = null, wszystko = false) {
  const V = G.wartosc;
  if (!G.siec) return;
  if (V.siec !== G.siec) pasDrog(V, G.siec);
  if (V.korki !== G.wersjaKorkow) { V.korki = G.wersjaKorkow; for (const c of V.czynne) if (V.stan[c] === SWIEZA) V.stan[c] = STARA; }
  let zmiana = false;
  V.wersja++;
  for (let i = 1; i < G.B.length; i++) {
    const b = G.B[i], w = b && wplyw(b);
    if (!w) continue;
    let p = V.zrodla.get(b);
    if (!p || p.s !== w.s || Math.abs(p.sila - w.sila) > 0.02) {
      const nr = w.s === USLUGI ? ['straz', 'policja', 'szpital'].indexOf(GOSPODARKA.budowle[b.kl].usluga) : -1, bit = nr < 0 ? 0 : 1 << nr;
      V.zrodla.set(b, p = { b, x: b.x, y: b.y, r: b.r, s: w.s, m: w.m, sila: w.sila, bit, wersja: 0 });
      zepsuj(V, b.x, b.y, w.m + b.r); zmiana = true;
    }
    p.wersja = V.wersja;
  }
  for (const [b, p] of V.zrodla) if (p.wersja !== V.wersja) { V.zrodla.delete(b); zepsuj(V, p.x, p.y, p.m + p.r); zmiana = true; }
  if (zmiana) V.lista = [...V.zrodla.values()];

  let praca = wszystko ? Infinity : WARTOSC.naKrok, terenu = wszystko ? Infinity : WARTOSC.terenNaKrok;
  for (let k = 0; k < V.czynne.length && praca > 0; k++) {
    V.wsk = (V.wsk + 1) % V.czynne.length;
    const c = V.czynne[V.wsk];
    if (V.stan[c] === SWIEZA) continue;
    if (!V.teren[c]) { if (terenu <= 0) continue; terenu--; policzTeren(V, c, teren); }
    policzKomorke(G, V, c);
    praca -= V.lista.length + 12;
  }
}

/** Wartość w (x, y) 0–100; poza pasem dróg i w komórce jeszcze nie policzonej — null. */
export function wartoscW(G, x, y) {
  const V = G.wartosc, i = kom(x), j = kom(y);
  return i < 0 || j < 0 || i >= N || j >= N || V.stan[j * N + i] === BRAK || !V.teren[j * N + i] ? null : V.suma[j * N + i];
}
/** Punkty widoku (woda i wzgórze) w (x, y) — jedyna część wartości, której zwykły dom nie liczy już gdzie indziej. */
export function widokW(G, x, y) {
  const i = kom(x), j = kom(y), o = (j * N + i) * NS;
  return i < 0 || j < 0 || i >= N || j >= N ? 0 : G.wartosc.skl[o + WODA] + G.wartosc.skl[o + WZGORZE];
}
/** Powody wartości w (x, y): { wartosc, punkty: [{ klucz, pkt, opis }] } od najsilniejszego; null — poza miastem. */
export function opisWartosci(G, x, y) {
  const v = wartoscW(G, x, y);
  if (v === null) return null;
  const o = (kom(y) * N + kom(x)) * NS, punkty = [];
  SKLADNIKI.forEach((klucz, i) => { const pkt = G.wartosc.skl[o + i]; if (Math.abs(pkt) >= 0.5) punkty.push({ klucz, pkt: Math.round(pkt * 10) / 10, opis: OPISY[klucz] }); });
  return { wartosc: Math.round(v), punkty: punkty.sort((a, b) => Math.abs(b.pkt) - Math.abs(a.pkt)) };
}
/**
 * NAKŁADKA na mapę: { bok, n, x0, y0, wersja, dane } — `dane` Uint8Array n × n wierszami od (x0, y0) (lewy dolny róg siatki): 0 — poza miastem,
 * 1…101 — wartość + 1. Podaj poprzedni wynik w `out`, wtedy przy tej
 * samej `wersja` nic się nie liczy od nowa.
 */
export function nakladkaWartosci(G, out = { bok: WARTOSC.bok, n: N, x0: -POL, y0: -POL, wersja: -1, dane: new Uint8Array(N * N) }) {
  const V = G.wartosc;
  if (out.wersja === V.policzone) return out;
  out.wersja = V.policzone;
  for (let c = 0; c < N * N; c++) out.dane[c] = V.stan[c] === BRAK || !V.teren[c] ? 0 : 1 + Math.round(V.suma[c]);
  return out;
}
