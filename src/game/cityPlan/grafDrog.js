// Plan miasta — GRAF DRÓG: węzły i krawędzie (odcinki proste) z klasą, indeks przestrzenny w kratce, wstawianie
// łamanej z przecięciami (skrzyżowanie w poziomie albo przejazd bezkolizyjny — wiadukt), składowe spójne, A*.
// Czysty JS, bez Math.random. Kolejność węzłów i krawędzi wynika tylko z kolejności wywołań (wynik powtarzalny).
import { odl, przeciecie, rzutNaOdcinek } from './geometria.js';

/** Klasy dróg: szerokość jezdni z poboczami [m], prędkość [km/h] (koszt trasy = czas), poziom 0 grunt / 1 estakada. */
export const KLASY_DROG = Object.freeze({
  ulica: Object.freeze({ szer: 26, v: 50, poziom: 0 }),
  aleja: Object.freeze({ szer: 60, v: 60, poziom: 0 }),
  arteria: Object.freeze({ szer: 70, v: 80, poziom: 0 }),
  autostrada: Object.freeze({ szer: 90, v: 130, poziom: 1 }),
  dojazd: Object.freeze({ szer: 14, v: 30, poziom: 0 })
});
export const KOLEJNOSC_KLAS = Object.freeze(['ulica', 'dojazd', 'aleja', 'arteria', 'autostrada']);

export class GrafDrog {
  constructor(komorka = 400) {
    this.komorka = komorka;
    this.wezly = [];          // { id, x, y, typ }
    this.krawedzie = [];      // { id, a, b, klasa, szer, linia, teren, usunieta }
    this._kr = new Map();     // "cx,cy" → [id krawędzi]
    this._wz = new Map();     // "cx,cy" → [id węzła]
    this.przejazdy = [];      // { x, y, gora: id krawędzi (wstawiana), dol: id krawędzi (istniejąca) } — wiadukty
  }

  _klucz(x, y) { return `${Math.floor(x / this.komorka)},${Math.floor(y / this.komorka)}`; }

  dodajWezel(x, y, typ = 'skrzyzowanie') {
    const id = this.wezly.length;
    this.wezly.push({ id, x, y, typ });
    const k = this._klucz(x, y);
    if (!this._wz.has(k)) this._wz.set(k, []);
    this._wz.get(k).push(id);
    return id;
  }

  /** Węzeł w promieniu `tol` od (x, y) — najbliższy — albo −1. */
  wezelW(x, y, tol) {
    const c = this.komorka;
    const cx0 = Math.floor((x - tol) / c), cx1 = Math.floor((x + tol) / c), cy0 = Math.floor((y - tol) / c), cy1 = Math.floor((y + tol) / c);
    let best = -1, bd = tol;
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
      const l = this._wz.get(`${cx},${cy}`);
      if (!l) continue;
      for (const id of l) {
        const w = this.wezly[id];
        const d = odl(x, y, w.x, w.y);
        if (d <= bd) { bd = d; best = id; }
      }
    }
    return best;
  }

  wezelLubNowy(x, y, tol = 1, typ = 'skrzyzowanie') {
    const w = this.wezelW(x, y, tol);
    return w >= 0 ? w : this.dodajWezel(x, y, typ);
  }

  _komorkiOdcinka(ax, ay, bx, by, fn) {
    const c = this.komorka;
    const x0 = Math.floor(Math.min(ax, bx) / c), x1 = Math.floor(Math.max(ax, bx) / c);
    const y0 = Math.floor(Math.min(ay, by) / c), y1 = Math.floor(Math.max(ay, by) / c);
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      // komórka przecina odcinek? (test odległości środka komórki od odcinka ≤ pół przekątnej)
      const mx = (cx + 0.5) * c, my = (cy + 0.5) * c;
      if (rzutNaOdcinek(mx, my, ax, ay, bx, by).d <= c * 0.7072) fn(`${cx},${cy}`);
    }
  }

  dodajKrawedz(a, b, klasa, props = {}) {
    if (a === b) return -1;
    const id = this.krawedzie.length;
    const K = KLASY_DROG[klasa];
    const e = { id, a, b, klasa, szer: props.szer ?? K.szer, linia: props.linia ?? -1, teren: !!props.teren, usunieta: false };
    this.krawedzie.push(e);
    const A = this.wezly[a], B = this.wezly[b];
    this._komorkiOdcinka(A.x, A.y, B.x, B.y, (k) => {
      if (!this._kr.has(k)) this._kr.set(k, []);
      this._kr.get(k).push(id);
    });
    return id;
  }

  usunKrawedz(id) { this.krawedzie[id].usunieta = true; }

  /** Krawędzie (żywe), których komórki dotykają prostokąta wokół odcinka z marginesem. */
  krawedzieWPoblizu(ax, ay, bx, by, margines = 0) {
    const c = this.komorka;
    const x0 = Math.floor((Math.min(ax, bx) - margines) / c), x1 = Math.floor((Math.max(ax, bx) + margines) / c);
    const y0 = Math.floor((Math.min(ay, by) - margines) / c), y1 = Math.floor((Math.max(ay, by) + margines) / c);
    const out = new Set();
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const l = this._kr.get(`${cx},${cy}`);
      if (l) for (const id of l) if (!this.krawedzie[id].usunieta) out.add(id);
    }
    return [...out].sort((p, q) => p - q);
  }

  /** Dzieli krawędź w punkcie (parametr t); zwraca węzeł podziału (koniec krawędzi, gdy punkt przy końcu < 1 m). */
  rozbij(id, t, x, y, typ = 'skrzyzowanie') {
    const e = this.krawedzie[id];
    const A = this.wezly[e.a], B = this.wezly[e.b];
    if (odl(x, y, A.x, A.y) < 1) return e.a;
    if (odl(x, y, B.x, B.y) < 1) return e.b;
    const n = this.wezelLubNowy(x, y, 1, typ);
    this.usunKrawedz(id);
    const props = { szer: e.szer, linia: e.linia, teren: e.teren };
    const e1 = this.dodajKrawedz(e.a, n, e.klasa, props);
    const e2 = this.dodajKrawedz(n, e.b, e.klasa, props);
    // potomkowie dziedziczą znacznik „wstawiana w tym przebiegu”
    if (e._nowa) { if (e1 >= 0) this.krawedzie[e1]._nowa = e._nowa; if (e2 >= 0) this.krawedzie[e2]._nowa = e._nowa; }
    return n;
  }

  /**
   * Wstawia łamaną `pts` jako drogę klasy `klasa`. Przecięcie z istniejącą krawędzią e: gdy `laczy(e)` — wspólny
   * węzeł (skrzyżowanie / węzeł drogowy), inaczej przejazd bezkolizyjny (zapis w `przejazdy`). Każdy wierzchołek
   * łamanej to węzeł. Zwraca listę węzłów łamanej po kolei.
   */
  wstawLamana(pts, klasa, { laczy = () => true, linia = -1, teren = false, szer, typWezla = 'skrzyzowanie', typKonca = null } = {}) {
    const znacznik = Symbol('wstawka');
    const seq = [];
    let zrobione = 0;
    const dodajDoSeq = (n) => { if (n >= 0 && seq[seq.length - 1] !== n) seq.push(n); };
    // węzeł początku: istniejący w pobliżu albo nowy (także na istniejącej krawędzi, gdy łączy)
    const wezelPunktu = (x, y, typ) => {
      const w = this.wezelW(x, y, 1.5);
      if (w >= 0) return w;
      for (const id of this.krawedzieWPoblizu(x, y, x, y, 2)) {
        const e = this.krawedzie[id];
        if (e._nowa === znacznik || !laczy(e)) continue;
        const A = this.wezly[e.a], B = this.wezly[e.b];
        const r = rzutNaOdcinek(x, y, A.x, A.y, B.x, B.y);
        if (r.d < 1) return this.rozbij(id, r.t, r.x, r.y, typWezla);
      }
      return this.dodajWezel(x, y, typ);
    };
    dodajDoSeq(wezelPunktu(pts[0][0], pts[0][1], typKonca || 'punkt'));
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
      const L = odl(ax, ay, bx, by);
      const hits = [];
      for (const id of this.krawedzieWPoblizu(ax, ay, bx, by, 1)) {
        const e = this.krawedzie[id];
        if (e._nowa === znacznik) continue;
        const A = this.wezly[e.a], B = this.wezly[e.b];
        const X = przeciecie(ax, ay, bx, by, A.x, A.y, B.x, B.y, 1e-7);
        if (!X) continue;
        if (!laczy(e)) {
          // (przejazd nad węzłem końca łamanej albo nad krawędzią)
          if (X.s * L > 1 && (1 - X.s) * L > 1) this.przejazdy.push({ x: X.x, y: X.y, dol: id, gora: null, klasaDol: e.klasa });
          continue;
        }
        hits.push({ s: X.s, t: X.t, id, x: X.x, y: X.y });
      }
      hits.sort((p, q) => p.s - q.s || p.id - q.id);
      for (const h of hits) {
        if (this.krawedzie[h.id].usunieta) {
          // krawędź już podzielona przez wcześniejsze trafienie w tym odcinku — znajdź jej kawałek pod punktem
          const w = this.wezelW(h.x, h.y, 1);
          if (w >= 0) { dodajDoSeq(w); continue; }
          let znal = -1;
          for (const id of this.krawedzieWPoblizu(h.x, h.y, h.x, h.y, 2)) {
            const e = this.krawedzie[id];
            if (e._nowa === znacznik) continue;
            const A = this.wezly[e.a], B = this.wezly[e.b];
            const r = rzutNaOdcinek(h.x, h.y, A.x, A.y, B.x, B.y);
            if (r.d < 0.5) { znal = this.rozbij(id, r.t, r.x, r.y, typWezla); break; }
          }
          if (znal >= 0) dodajDoSeq(znal);
          continue;
        }
        dodajDoSeq(this.rozbij(h.id, h.t, h.x, h.y, typWezla));
      }
      const ostatni = k === pts.length - 1;
      // wierzchołek łamanej: nowy węzeł (istniejący tylko, gdy to węzeł przecięcia, które właśnie dodano)
      const wPob = ostatni ? -1 : this.wezelW(bx, by, 1);
      const n = ostatni ? wezelPunktu(bx, by, typKonca || 'punkt') : wPob >= 0 && wPob === seq[seq.length - 1] ? wPob : this.dodajWezel(bx, by, 'punkt');
      dodajDoSeq(n);
      // krawędzie tego odcinka powstają od razu (kolejne odcinki ich nie przecinają — znacznik)
      for (; zrobione < seq.length - 1; zrobione++) {
        const id = this.dodajKrawedz(seq[zrobione], seq[zrobione + 1], klasa, { linia, teren, szer });
        if (id >= 0) this.krawedzie[id]._nowa = znacznik;
      }
    }
    // znaczniki przejazdów: krawędź „góra” = najbliższa nowa krawędź nad punktem
    for (const p of this.przejazdy) {
      if (p.gora !== null) continue;
      let best = -1, bd = 2;
      for (const id of this.krawedzieWPoblizu(p.x, p.y, p.x, p.y, 2)) {
        const e = this.krawedzie[id];
        if (e._nowa !== znacznik) continue;
        const A = this.wezly[e.a], B = this.wezly[e.b];
        const d = rzutNaOdcinek(p.x, p.y, A.x, A.y, B.x, B.y).d;
        if (d < bd) { bd = d; best = id; }
      }
      p.gora = best;
    }
    for (const e of this.krawedzie) if (e._nowa === znacznik) delete e._nowa;
    return seq;
  }

  /** Lista sąsiedztwa żywych krawędzi: węzeł → [{ e, n }]. */
  sasiedztwo() {
    const adj = this.wezly.map(() => []);
    for (const e of this.krawedzie) {
      if (e.usunieta) continue;
      adj[e.a].push({ e: e.id, n: e.b });
      adj[e.b].push({ e: e.id, n: e.a });
    }
    return adj;
  }

  /**
   * Zostawia tylko składową spójną zawierającą węzeł najbliższy (x, y); węzły bez krawędzi i resztę usuwa.
   * Przenumerowuje węzły i krawędzie (kolejność zachowana). Zwraca mapę starych id węzłów → nowe (−1 usunięty).
   */
  zostawSkladowa(x, y) {
    const adj = this.sasiedztwo();
    let start = -1, bd = Infinity;
    for (const w of this.wezly) {
      if (!adj[w.id].length) continue;
      const d = odl(x, y, w.x, w.y);
      if (d < bd) { bd = d; start = w.id; }
    }
    const jest = new Uint8Array(this.wezly.length);
    if (start >= 0) {
      const q = [start];
      jest[start] = 1;
      for (let t = 0; t < q.length; t++) for (const { n } of adj[q[t]]) if (!jest[n]) { jest[n] = 1; q.push(n); }
    }
    const mapa = new Int32Array(this.wezly.length).fill(-1);
    const wezly = [];
    for (const w of this.wezly) if (jest[w.id]) { mapa[w.id] = wezly.length; wezly.push({ ...w, id: wezly.length }); }
    const krawedzie = [];
    const mapaK = new Int32Array(this.krawedzie.length).fill(-1);
    for (const e of this.krawedzie) {
      if (e.usunieta || !jest[e.a]) continue;
      mapaK[e.id] = krawedzie.length;
      krawedzie.push({ ...e, id: krawedzie.length, a: mapa[e.a], b: mapa[e.b] });
    }
    this.wezly = []; this.krawedzie = []; this._kr = new Map(); this._wz = new Map();
    for (const w of wezly) this.dodajWezel(w.x, w.y, w.typ);
    for (const e of krawedzie) this.dodajKrawedz(e.a, e.b, e.klasa, e);
    this.przejazdy = this.przejazdy
      .map((p) => ({ ...p, dol: p.dol >= 0 ? mapaK[p.dol] : -1, gora: p.gora >= 0 ? mapaK[p.gora] : -1 }))
      .filter((p) => p.dol >= 0 && p.gora >= 0);
    return mapa;
  }
}

/**
 * A* po grafie (węzły [{ x, y }], krawędzie [{ a, b, klasa }]): koszt krawędzi = długość / prędkość klasy × `waga(e)`
 * (1, gdy brak). `adj` — lista sąsiedztwa. Wynik: { wezly: [id], krawedzie: [id], koszt } albo null.
 */
export function aGwiazdka(wezly, krawedzie, adj, start, cel, waga = null) {
  if (start === cel) return { wezly: [start], krawedzie: [], koszt: 0 };
  const vMax = KLASY_DROG.autostrada.v;
  const W = wezly.length;
  const g = new Float64Array(W).fill(Infinity);
  const skad = new Int32Array(W).fill(-1);
  const skadE = new Int32Array(W).fill(-1);
  const zamk = new Uint8Array(W);
  const cx = wezly[cel].x, cy = wezly[cel].y;
  const hz = (n) => odl(wezly[n].x, wezly[n].y, cx, cy) / vMax;
  // kopiec binarny (f, węzeł)
  const kf = [], kn = [];
  const wloz = (f, n) => {
    let i = kf.length; kf.push(f); kn.push(n);
    while (i > 0) { const p = (i - 1) >> 1; if (kf[p] <= kf[i]) break; [kf[p], kf[i]] = [kf[i], kf[p]]; [kn[p], kn[i]] = [kn[i], kn[p]]; i = p; }
  };
  const zdejmij = () => {
    const n = kn[0];
    const lf = kf.pop(), ln = kn.pop();
    if (kf.length) {
      kf[0] = lf; kn[0] = ln;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < kf.length && kf[l] < kf[m]) m = l;
        if (r < kf.length && kf[r] < kf[m]) m = r;
        if (m === i) break;
        [kf[m], kf[i]] = [kf[i], kf[m]]; [kn[m], kn[i]] = [kn[i], kn[m]]; i = m;
      }
    }
    return n;
  };
  g[start] = 0;
  wloz(hz(start), start);
  while (kf.length) {
    const n = zdejmij();
    if (zamk[n]) continue;
    if (n === cel) break;
    zamk[n] = 1;
    for (const { e, n: m } of adj[n]) {
      if (zamk[m]) continue;
      const k = krawedzie[e];
      const w = waga ? waga(k) : 1;
      if (!(w < Infinity)) continue;
      const c = g[n] + odl(wezly[n].x, wezly[n].y, wezly[m].x, wezly[m].y) / KLASY_DROG[k.klasa].v * w;
      if (c < g[m]) { g[m] = c; skad[m] = n; skadE[m] = e; wloz(c + hz(m), m); }
    }
  }
  if (!(g[cel] < Infinity)) return null;
  const wz = [cel], kr = [];
  for (let n = cel; n !== start; n = skad[n]) { kr.push(skadE[n]); wz.push(skad[n]); }
  wz.reverse(); kr.reverse();
  return { wezly: wz, krawedzie: kr, koszt: g[cel] };
}

/**
 * A* z karą za zakręt: stan = (krawędź, kierunek przejazdu), koszt przejścia = długość / prędkość klasy × `waga(e)`
 * + `kara` · (1 − cos kąta skrętu) w węźle. Trasa woli długie proste odcinki od schodków po kracie ulic (kolej
 * na estakadzie). Wynik jak `aGwiazdka`: { wezly, krawedzie, koszt } albo null.
 */
export function aGwiazdkaZakretami(wezly, krawedzie, adj, start, cel, waga = null, kara = 0) {
  if (start === cel) return { wezly: [start], krawedzie: [], koszt: 0 };
  const vMax = KLASY_DROG.autostrada.v;
  const S = krawedzie.length * 2;
  const g = new Float64Array(S).fill(Infinity);
  const skad = new Int32Array(S).fill(-1);
  const zamk = new Uint8Array(S);
  const cx = wezly[cel].x, cy = wezly[cel].y;
  const hz = (n) => odl(wezly[n].x, wezly[n].y, cx, cy) / vMax;
  // stan s = 2e + k: krawędź e przejechana a → b (k = 0, koniec w b) albo b → a (k = 1, koniec w a)
  const koniec = (s) => (s & 1 ? krawedzie[s >> 1].a : krawedzie[s >> 1].b);
  const poczatek = (s) => (s & 1 ? krawedzie[s >> 1].b : krawedzie[s >> 1].a);
  const kf = [], kn = [];
  const wloz = (f, n) => {
    let i = kf.length; kf.push(f); kn.push(n);
    while (i > 0) { const p = (i - 1) >> 1; if (kf[p] <= kf[i]) break; [kf[p], kf[i]] = [kf[i], kf[p]]; [kn[p], kn[i]] = [kn[i], kn[p]]; i = p; }
  };
  const zdejmij = () => {
    const n = kn[0];
    const lf = kf.pop(), ln = kn.pop();
    if (kf.length) {
      kf[0] = lf; kn[0] = ln;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < kf.length && kf[l] < kf[m]) m = l;
        if (r < kf.length && kf[r] < kf[m]) m = r;
        if (m === i) break;
        [kf[m], kf[i]] = [kf[i], kf[m]]; [kn[m], kn[i]] = [kn[i], kn[m]]; i = m;
      }
    }
    return n;
  };
  const kosztKrawedzi = (e) => {
    const k = krawedzie[e];
    const w = waga ? waga(k) : 1;
    if (!(w < Infinity)) return Infinity;
    const A = wezly[k.a], B = wezly[k.b];
    return odl(A.x, A.y, B.x, B.y) / KLASY_DROG[k.klasa].v * w;
  };
  const kier = (s) => {
    const a = wezly[poczatek(s)], b = wezly[koniec(s)];
    const l = odl(a.x, a.y, b.x, b.y) || 1;
    return [(b.x - a.x) / l, (b.y - a.y) / l];
  };
  for (const { e, n } of adj[start]) {
    const s = 2 * e + (krawedzie[e].a === start ? 0 : 1);
    const c = kosztKrawedzi(e);
    if (!(c < Infinity) || c >= g[s]) continue;
    g[s] = c; wloz(c + hz(n), s);
  }
  let wynik = -1;
  while (kf.length) {
    const s = zdejmij();
    if (zamk[s]) continue;
    zamk[s] = 1;
    const n = koniec(s);
    if (n === cel) { wynik = s; break; }
    const [dx, dy] = kier(s);
    for (const { e, n: m } of adj[n]) {
      if (e === (s >> 1)) continue;
      const t = 2 * e + (krawedzie[e].a === n ? 0 : 1);
      if (zamk[t]) continue;
      const c0 = kosztKrawedzi(e);
      if (!(c0 < Infinity)) continue;
      const [ex, ey] = kier(t);
      const c = g[s] + c0 + kara * (1 - (dx * ex + dy * ey));
      if (c < g[t]) { g[t] = c; skad[t] = s; wloz(c + hz(m), t); }
    }
  }
  if (wynik < 0) return null;
  const wz = [cel], kr = [];
  for (let s = wynik; s >= 0; s = skad[s]) { kr.push(s >> 1); wz.push(poczatek(s)); }
  wz.reverse(); kr.reverse();
  return { wezly: wz, krawedzie: kr, koszt: g[wynik] };
}
