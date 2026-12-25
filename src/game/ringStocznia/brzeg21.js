// BRZEG LEWEJ STRONY RINGU TERRA NOVY (moduł czysty: bez three, DOM i okna): jak szeroki jest pokład w danym miejscu, jaki ma tam przekrój burta i z jakich
// elementów składa się mur. Czytają stąd kadłub (`orbita21.js`), pokład, pole ścian (`bryly21/kadlub21.js`), kamera i wieże (`wieze21.js`): jeden wzór, więc
// obraz i zderzenia nie mogą się rozjechać. Umowa: docs/nowa-gra/KONTRAKT-ksztalt-lewej-strony.md, punkt 2.
//
//   const B = brzegOrbity21(orbita);     // po `ustawPrzerwe21`; bez przerwy na tor nie ma miasta, więc wszędzie jest pełna szerokość
//   B.szer(s); B.lico(s); B.nachylenie(s)     // [m], [m], [m/m]; dowolne okrążenie, bez alokacji
//   B.profil(s, wy)                      // dziesięć punktów [bok, z] od krawędzi pokładu w dół
//   B.burta(k, stawiaj)                  // elementy muru w przęśle k
//
// SZEROKOŚĆ wynika z tego, co stoi w przęśle: same szyny dają brzeg wąski, doki średni, bramy, porty, stacja, parkingi i dworzec pełny. Skos wchodzi zawsze
// w stronę szyn, więc nigdy nie ucina doku ani parkingu. Miasto dostaje kształt polem `brzeg` w `MIASTA_LEWEJ` (`lewa21.js`), bez zmian tutaj. Poza miastami
// z tym polem brzeg ma wszędzie 10 600 m, tak jak przed zmianą kształtu.
//
// AGENT: `lewa21.js`, `orbita21.js`, `brzeg21.js` i `wieze21.js` importują się nawzajem. Wartości z sąsiedniego modułu czytaj w funkcjach, nie na poziomie modułu.
import { sektorBramy21 } from './bramy21.js';
import { CO_LEWA, MIASTA_LEWEJ, PRZESZKODA_LEWA, lewaOrbity21 } from './lewa21.js';
import { RODZAJE_WIEZ, wiezeOrbity21 } from './wieze21.js';

/** Bok krawędzi pokładu [m]: przy samych szynach, przy dokach, przy bramach, portach, stacji, parkingach i dworcu. */
export const W_WASKI = 5500, W_DOKI = 8900, W_PELNY = 10600;
/** Lewa część profilu kadłuba: dziesięć punktów [bok, z] dla każdej z trzech szerokości. Między nimi każdy punkt idzie po prostej od szerokości. Pierwsza kolumna jest dawnym kadłubem. */
export const PROFILE_BRZEGU = Object.freeze([
  [W_PELNY, [10600, -842, 11200, -1090, 11480, -1090, 11800, -1360, 11800, -1740, 11800, -1760, 11800, -2540, 10400, -3900, 8230, -3900, 7020, -4350]],
  [W_DOKI, [8900, -842, 9500, -1090, 9780, -1090, 10100, -1360, 10100, -1740, 10100, -1760, 10100, -2540, 8700, -3900, 7700, -3900, 7020, -4350]],
  [W_WASKI, [5500, -842, 5690, -960, 5760, -960, 5900, -1360, 5900, -1740, 5900, -1760, 5900, -2540, 5700, -3900, 5630, -4125, 5560, -4350]]
].map(([W, p]) => Object.freeze({ W, p: Object.freeze(p) })));
/** Liczb w profilu brzegu i miejsce pionowej ściany (lica) w nich. */
export const LICZB_PROFILU = 20, LICO = 6;

/** Punkty profilu dla szerokości `W` → wy (`Float64Array(20)`). */
export function profilBrzegu21(W, wy) {
  const i = W >= W_DOKI ? 0 : 1, A = PROFILE_BRZEGU[i], C = PROFILE_BRZEGU[i + 1], f = (W - C.W) / (A.W - C.W), a = A.p, c = C.p;
  for (let j = 0; j < LICZB_PROFILU; j++) wy[j] = f >= 1 ? a[j] : c[j] + (a[j] - c[j]) * f;
  return wy;
}
const licoOd = (W) => { const i = W >= W_DOKI ? 0 : 1, A = PROFILE_BRZEGU[i], C = PROFILE_BRZEGU[i + 1], f = (W - C.W) / (A.W - C.W); return f >= 1 ? A.p[LICO] : C.p[LICO] + (A.p[LICO] - C.p[LICO]) * f; };

/** Skosy: 10 600 ↔ 8900 na pół przęsła i 8900 ↔ 5500 na jedno, oba pod tym samym kątem, więc 10 600 ↔ 5500 to jedna prosta przez półtora. */
const SPADEK = (W_PELNY - W_WASKI) / 3;      // metrów na pół przęsła
/** Najkrótsza równina wcięcia [połówek przęsła]; krótsze znika, bo z kanału wyglądałoby jak ząb. */
const NAJKROTSZE = Object.freeze({ szyny: 2, doki: 3 });
/** Tyle przęseł przed końcem miasta ma pełny brzeg: Brama i odkryty tor. */
const PRZED_KONCEM = 3;

/** Elementy muru [m]: długość modelu, a dla ram najmniejszy odstęp. */
const DL = Object.freeze({ gzyms: 946, pas: 946, spod: 946, rama: 1350, odstepRam: 1500 });

/** Brzeg tej orbity, jeden na orbitę. */
export const brzegOrbity21 = (o) => (o.brzeg21 ??= utworzBrzeg21(o));

/** Szerokości na połówkach przęseł miasta z polem `brzeg`: { id, od, do (przęsła), bramy (przęsła osi bram G), W (na każdej granicy połówek) }. */
function ksztaltMiasta(o, m) {
  const L = lewaOrbity21(o), C = CO_LEWA, P = PRZESZKODA_LEWA, q = { co: 0, dok: 0, rzedy: 0, kolej: 0, przeszkoda: 0 }, bramy = [], kon = m.brzeg.do, od = sektorBramy21(o, m.brzeg.odBramy) - 1, n = 2 * (kon - od + 1), S = new Uint8Array(n);
  for (let i = m.brzeg.odBramy, k; (k = sektorBramy21(o, i)) <= kon; i++) bramy.push(k);
  // stopień połówki: 1 same szyny, 2 doki i zajezdnia, 3 reszta
  for (let k = od; k <= kon; k++) {
    L.przeslo(k, q); const co = q.co, waskie = co === C.szyna || co === C.zjazd || co === C.poklad;
    S[2 * (k - od)] = S[2 * (k - od) + 1] = k > kon - PRZED_KONCEM ? 3 : q.przeszkoda === P.zajezdnia ? 2 : q.przeszkoda !== P.brak ? 3 : co === C.dok ? 2 : waskie ? 1 : 3;
  }
  for (const b of bramy) for (const i of [2 * (b - 1 - od) - 1, 2 * (b + 2 - od)]) if (i >= 0 && i < n) S[i] = 3;      // terminale bramy wystają poza jej przęsła
  const biegi = () => { const w = []; for (let i = 0; i < n;) { let j = i; while (j < n && S[j] === S[i]) j++; w.push([i, j, S[i]]); i = j; } return w; };
  for (let zmiana = true; zmiana;) {      // wcięcie krótsze niż jego skosy i kawałek równiny zostaje wypełnione
    zmiana = false; const B = biegi();
    for (let b = 1; b < B.length - 1; b++) {
      const [i, j, t] = B[b], l = B[b - 1][2], p = B[b + 1][2]; if (l <= t || p <= t) continue;
      const skosy = t === 1 ? l + p : 2, reszta = t === 1 ? NAJKROTSZE.szyny : NAJKROTSZE.doki;      // 5500 → 8900 zajmuje dwie połówki, 5500 → 10 600 trzy, 8900 → 10 600 jedną
      if (j - i - skosy < reszta) { S.fill(Math.min(l, p), i, j); zmiana = true; break; }
    }
  }
  const pelna = [0, W_WASKI, W_DOKI, W_PELNY], W = new Float64Array(n + 1).fill(W_WASKI);
  for (const [i, j, t] of biegi()) for (let x = 0; x <= n; x++) W[x] = Math.max(W[x], pelna[t] - SPADEK * Math.max(0, i - x, x - j));
  return { id: m.id, brzeg: m.brzeg, od, do: kon, bramy, W, wezly: [] };
}

/** `tabela` — miasta z polem `brzeg`; test dokłada tu następne, żeby sprawdzić, że do zwężenia wystarczy wiersz. */
export function utworzBrzeg21(o, tabela = MIASTA_LEWEJ) {
  const N = o.liczba, K = o.krok, POL = K / 2, miasta = [];
  if (o.przerwa) for (const m of tabela) if (m.brzeg) miasta.push(ksztaltMiasta(o, m));
  const zeZnakiem = (k) => k - N * Math.floor(k / N + .5), sZnakiem = (s) => s - o.obwod * Math.floor(s / o.obwod + .5);

  /** Szerokość na granicy połówki `h` miasta i miejsce w połówce, bez obiektów po drodze: `_h` numer, `_f` ułamek, `_m` miasto albo null. */
  let _m = null, _h = 0, _f = 0;
  function znajdz(s) {
    _m = null; if (miasta.length === 0) return false;
    const x = sZnakiem(s) / POL;
    for (let i = 0; i < miasta.length; i++) { const m = miasta[i], u = x - 2 * m.od, n = m.W.length - 1; if (u > 0 && u < n) { _m = m; _h = Math.floor(u); _f = u - _h; return true; } }
    return false;
  }
  function szer(s) { if (!znajdz(s)) return W_PELNY; const W = _m.W, a = W[_h]; return a + (W[_h + 1] - a) * _f; }
  /** Zmiana szerokości na metr drogi; na samym węźle liczy się odcinek za nim. */
  function nachylenie(s) { if (!znajdz(s)) return 0; const W = _m.W; return (W[_h + 1] - W[_h]) / POL; }
  const lico = (s) => licoOd(szer(s)), profil = (s, wy) => profilBrzegu21(szer(s), wy);
  /** Najwęższe miejsce w połówce `h` (2 · przęsło + 0 albo 1). */
  const najwezejWPolowce = (h) => { const x = h - 2 * N * Math.floor(h / (2 * N) + .5); for (let i = 0; i < miasta.length; i++) { const m = miasta[i], u = x - 2 * m.od; if (u >= 0 && u < m.W.length - 1) return Math.min(m.W[u], m.W[u + 1]); } return W_PELNY; };
  /** Najwęższe miejsce w przęśle `k`. */
  const najwezej = (k) => Math.min(najwezejWPolowce(2 * k), najwezejWPolowce(2 * k + 1));
  const pelne = (k) => (najwezej(k) >= W_PELNY ? 1 : 0);
  /** Czy przęsło leży w mieście z polem `brzeg`: tam burtę stawia `burta`, nie dawny kil i skraj. */
  const wMiescie = (k) => { const i = zeZnakiem(k); for (let j = 0; j < miasta.length; j++) if (i >= miasta[j].od && i <= miasta[j].do) return true; return false; };
  const droga = (k) => { const w = najwezej(k); return w >= W_PELNY ? 2 : w >= W_DOKI ? 1 : 0; };

  // Węzły: gdzie brzeg się łamie, razem z przejściem prostej 10 600 ↔ 5500 przez 8900, bo tam zmienia się krój burty.
  const wezly = [], wiersze = [];
  for (const m of miasta) {
    const W = m.W, n = W.length - 1;
    for (let h = 0; h <= n; h++) if (h === 0 || h === n || W[h] - W[h - 1] !== W[h + 1] - W[h] || (W[h] === W_DOKI && W[h - 1] !== W[h])) { m.wezly.push(h); wezly.push((m.od + h / 2) * K, W[h]); }
    // Wiersze kadłuba: na skosie co ćwierć przęsła, bo jego powierzchnie są lekko skręcone i dwa trójkąty na cały skos odstawałyby od wzoru o ponad 100 m.
    for (let h = 0; h < n; h++) if (W[h] !== W[h + 1]) for (let j = 0; j <= 2; j++) { const s = (m.od + h / 2 + j / 4) * K; if (wiersze.length === 0 || s - wiersze[wiersze.length - 1] > 1) wiersze.push(s); }
  }

  // ── Elementy muru ──
  /** Przęsło → jego elementy muru. Powstają przy pierwszym pytaniu, bo ramy stoją między wieżami, a wieże liczą się z tego brzegu. */
  let mur = null;
  function burta(k, stawiaj) {
    if (miasta.length === 0) return; if (mur === null) { mur = new Map(); for (const m of miasta) elementyMuru(m); }
    const l = mur.get(zeZnakiem(k)); if (l !== undefined) for (let i = 0; i < l.length; i++) { const e = l[i]; stawiaj(e.id, e.s, e.bok, e.kat, e.dl, e.odmiana, e.zwrot); }
  }
  function elementyMuru(m) {
    const L = lewaOrbity21(o), P = PRZESZKODA_LEWA, q = { co: 0, dok: 0, rzedy: 0, kolej: 0, przeszkoda: 0 }, wieze = wiezeOrbity21(o).wieze.filter((w) => w.rodzaj !== 'molo'), W = (h) => m.W[h - 2 * m.od], h0 = 2 * m.od, h1 = 2 * m.do + 2;
    /** Mur stoi tam, gdzie burta jest goła: porty, hala C i bramy mają na licu własne ściany. */
    const wolne = (k) => { if (k < m.od || k > m.do) return false; const p = L.przeslo(k, q).przeszkoda; return p === P.brak || p === P.zajezdnia || p === P.dworzec; };
    const daj = (id, s, bok, kat, dl, odmiana = 0, zwrot = 1) => { const k = Math.floor(s / K + 1e-9); let l = mur.get(k); if (!l) mur.set(k, l = []); l.push({ id, s, bok, kat, dl, odmiana, zwrot }); };
    const rowno = (id, dl, s0, b0, s1, b1, odmian = 1) => { const l = Math.sqrt((s1 - s0) ** 2 + (b1 - b0) ** 2), n = Math.max(1, Math.round(l / dl)), kat = Math.atan2(b1 - b0, s1 - s0); for (let i = 0; i < n; i++) { const f = (i + .5) / n; daj(id, s0 + (s1 - s0) * f, b0 + (b1 - b0) * f, kat, l / n, i % odmian); } };
    // proste odcinki [połówki]: węzły brzegu i granice portów i bram
    const ciecia = new Set(m.wezly.map((h) => h + h0)); for (let k = m.od; k <= m.do; k++) if (wolne(k) !== wolne(k - 1)) ciecia.add(2 * k); ciecia.add(h1);
    const x = [...ciecia].sort((a, b) => a - b);
    for (let i = 1; i < x.length; i++) {
      const a = x[i - 1], b = x[i]; if (!wolne(Math.floor((a + b) / 4))) continue;
      const s0 = a * POL, s1 = b * POL, W0 = W(a), W1 = W(b), l0 = licoOd(W0), l1 = licoOd(W1), skos = W0 !== W1, waski = Math.min(W0, W1) < W_DOKI, krok = waski ? 'waski' : 'szeroki';
      if (skos || W0 < W_PELNY) rowno('gzyms', DL.gzyms, s0, W0, s1, W1);
      rowno('pas-' + krok, DL.pas, s0, l0, s1, l1, 2);
      if (skos) daj(waski ? 'spod-skos-b' : 'spod-skos-a', (s0 + s1) / 2, 0, 0, s1 - s0, 0, W1 < W0 ? 1 : -1); else rowno('spod-' + krok, DL.spod, s0, W0, s1, W1);
      // ramy Y w wolnych odcinkach lica między wieżami
      const l = Math.sqrt((s1 - s0) ** 2 + (l1 - l0) ** 2), zapas = skos ? 0 : 60, zajete = [[-Infinity, zapas], [l - zapas, Infinity]];
      for (const w of wieze) { const u = ((w.s - s0) * (s1 - s0) + (w.bok - l0) * (l1 - l0)) / l, d = Math.abs((w.s - s0) * (l1 - l0) - (w.bok - l0) * (s1 - s0)) / l, r = RODZAJE_WIEZ[w.rodzaj].rk + 40; if (d < r) { const h = Math.sqrt(r * r - d * d); if (u + h > 0 && u - h < l) zajete.push([u - h, u + h]); } }
      zajete.sort((p, r) => p[0] - r[0]); let g = zajete[0][1];
      for (let j = 1; j < zajete.length; j++) { const c = zajete[j][0] - g, n = Math.floor((c + DL.odstepRam - DL.rama) / DL.odstepRam); for (let i = 0; i < n; i++) { const u = (g + c * (i + .5) / n) / l; daj('rama', s0 + (s1 - s0) * u, l0 + (l1 - l0) * u, Math.atan2(l1 - l0, s1 - s0), DL.rama); } g = Math.max(g, zajete[j][1]); }
    }
    // narożnik wklęsły, w którym nie stoi wieża, zamyka słup
    for (const h of m.wezly) {
      if (h === 0 || h === m.W.length - 1) continue; const l = m.W[h] - m.W[h - 1], p = m.W[h + 1] - m.W[h], s = (h + h0) * POL;
      if (p - l > 50 && !wieze.some((w) => w.rodzaj === 'mur' && Math.abs(w.s - s) < 400)) daj('slup', s, licoOd(m.W[h]), (Math.atan(l / POL) + Math.atan(p / POL)) / 2, 300);
    }
    for (const l of mur.values()) l.sort((p, r) => p.s - r.s);
  }

  // `miasta`: [{ id, brzeg (wpis z tabeli miast), od, do, bramy, W, wezly }] — dla wież i pola ścian; `wiersze` — miejsca, w których siatka kadłuba musi mieć wiersz.
  return { szer, nachylenie, lico, profil, wezly: Float64Array.from(wezly), pelne, droga, burta, wMiescie, najwezej, najwezejWPolowce, miasta, wiersze };
}
