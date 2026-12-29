// City builder — GRAF DRÓG GRACZA: drogi miasta jako dane stanu (węzły, krawędzie proste z klasą, malowanie stron)
// i działania na nich — wstawienie łamanej z przecięciami (`GrafDrog.wstawLamana` z planu miasta), usunięcie odcinka
// drogi między skrzyżowaniami, zmiana klasy, rondo (pierścień z wlotami), cytadela (cokół z czterema bramami
// i początkami dróg). Po każdym poleceniu NORMALIZACJA (`normalizujDrogi`): początki cytadeli (wolny wraca na swoje
// miejsce, podłączony bierze klasę dołączonej drogi) i ZAKRĘTY (węzeł o dwóch ramionach skręcających → łuk styczny).
// Czysty JS (przeglądarka i Node), bez three, DOM i Math.random — wynik zależy tylko od stanu i polecenia.
//
// Stan dróg (`stan.wezly`, `stan.krawedzie`, `stan.ronda`): węzeł { x, y, typ, brama?, wylot?, cytadela? }, krawędź
// { a, b, klasa, strefy?: { L, P }, pierscien?, wyspa?, chroniona?, brama?, zakret? } — id = indeks tablicy (po każdym
// poleceniu tablice są zagęszczane). MALOWANIE KOMÓREK strony drogi (`komorkiBudowy.js`): `strefy.L` (po lewej od a → b)
// i `strefy.P` (po prawej) — przedziały [t0, t1, kody] parametru krawędzi 0…1, posortowane, rozłączne; `kody` — napis
// z kodem typu dla każdego rzędu komórek ('mmhh--', '-' — pusty). Podział krawędzi (nowa droga ją przecina) dzieli
// malowanie razem z nią (`GrafBudowy.rozbij`). CYTADELA: węzeł bramy (w portalu cokołu) { brama: 'E' | 'N' |
// 'W' | 'S', cytadela: id } — wspólny identyfikator cytadeli na bramach zostawia miejsce na przejazd przez port (etap
// ruchu); krawędzie początku { brama, chroniona }; wolny koniec początku { wylot: brama }. Łuk zakrętu: `zakret`
// = [x, y, R] — narożnik, z którego powstał, i promień osi (ponowne dopasowanie po zmianie klasy).
import { GrafDrog } from '../cityPlan/grafDrog.js';
import { rzutNaOdcinek, przeciecie, odlOdOdcinka } from '../cityPlan/geometria.js';
import { PRZEKROJE, krawedzJezdni, krawedzPasa } from '../cityPlan/grunt/przekroje.js';
import { KAT_BRAMY, RONDA_BUDOWY, PRZYCIAGANIE, KLASY_BUDOWY, ZAKRETY, PRZEJSCIA, polSzerokosci } from './katalogBudowy.js';
import { POZIOMY, zW, zNaKrawedzi, zLamanej, wstawLamanaZ, maPoziomy, rodzajKrawedzi, nachylenieKlasy, widokNaWysokosci } from './poziomyDrog.js';

const r2 = (v) => Math.round(v * 100) / 100;
const r4 = (v) => Math.round(v * 1e4) / 1e4;

/** Pola krawędzi stanu poza geometrią i klasą (przenoszone przy podziale). */
const POLA_DODATKOWE = ['pierscien', 'wyspa', 'chroniona', 'brama', 'zakret'];
/** Pola węzła stanu poza położeniem i typem. */
const POLA_WEZLA = ['wylot', 'brama', 'cytadela', 'z'];

/** Przedziały malowania [t0, t1, typ] przycięte do [s0, s1] i przeskalowane na 0…1. */
function przytnijPrzedzialy(lista, s0, s1) {
  if (!lista || !lista.length || !(s1 > s0)) return [];
  const out = [];
  for (const [a, b, typ] of lista) {
    const x0 = Math.max(a, s0), x1 = Math.min(b, s1);
    if (x1 - x0 < 1e-6) continue;
    out.push([r4((x0 - s0) / (s1 - s0)), r4((x1 - s0) / (s1 - s0)), typ]);
  }
  return out;
}

/** Kopia danych gracza krawędzi `zr` do `do` (fragment [s0, s1] parametru `zr`). */
function przeniesDane(zr, doK, s0 = 0, s1 = 1) {
  for (const k of POLA_DODATKOWE) if (zr[k] !== undefined) doK[k] = Array.isArray(zr[k]) ? zr[k].slice() : zr[k];
  if (zr.strefy) {
    const L = przytnijPrzedzialy(zr.strefy.L, s0, s1), P = przytnijPrzedzialy(zr.strefy.P, s0, s1);
    if (L.length || P.length) doK.strefy = { L, P };
  }
}

/**
 * Graf dróg gracza: `GrafDrog` z malowaniem i polami gracza przenoszonymi przy podziale krawędzi. POZIOMY DRÓG
 * (`poziomyDrog.js`, `poziomy` — graf ma węzły poza gruntem): węzeł podziału dostaje wysokość z krawędzi, szukanie
 * węzła w pobliżu bierze tylko węzły na tej wysokości (`wezelWZ`), wstawienie łamanej łączy się tylko z drogami na tej
 * samej wysokości (`wstawLamanaZ`). Bez poziomów — dokładnie `GrafDrog`.
 */
export class GrafBudowy extends GrafDrog {
  constructor() { super(200); this.poziomy = false; this._zF = undefined; }

  /** Węzeł w promieniu `tol` od (x, y) na wysokości `z` (± `POZIOMY.tol`) — najbliższy — albo −1. */
  wezelWZ(x, y, tol, z) {
    const stary = this._zF;
    this._zF = z;
    try { return this.wezelW(x, y, tol); } finally { this._zF = stary; }
  }

  wezelW(x, y, tol) {
    if (this._zF === undefined) return super.wezelW(x, y, tol);
    const c = this.komorka, zf = this._zF;
    const cx0 = Math.floor((x - tol) / c), cx1 = Math.floor((x + tol) / c), cy0 = Math.floor((y - tol) / c), cy1 = Math.floor((y + tol) / c);
    let best = -1, bd = tol;
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
      const l = this._wz.get(`${cx},${cy}`);
      if (!l) continue;
      for (const id of l) {
        const w = this.wezly[id];
        if (Math.abs(zW(w) - zf) >= POZIOMY.tol) continue;
        const d = Math.hypot(x - w.x, y - w.y);
        if (d <= bd) { bd = d; best = id; }
      }
    }
    return best;
  }

  wstawLamana(pts, klasa, opcje = {}) {
    if (!this.poziomy && !opcje.zs) return super.wstawLamana(pts, klasa, opcje);
    return wstawLamanaZ(this, pts, opcje.zs || pts.map(() => 0), klasa, opcje);
  }

  rozbij(id, t, x, y, typ = 'skrzyzowanie') {
    const e = this.krawedzie[id];
    const n0 = this.krawedzie.length;
    let n;
    if (this.poziomy) {
      // węzeł podziału na wysokości krawędzi w punkcie podziału (i tylko węzły na tej wysokości jako istniejące)
      const A = this.wezly[e.a], B = this.wezly[e.b];
      const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / L2));
      const z = zNaKrawedzi(this.wezly, e, u);
      const nw = this.wezly.length, stary = this._zF;
      this._zF = z;
      try { n = super.rozbij(id, t, x, y, typ); } finally { this._zF = stary; }
      if (n >= nw && Math.abs(z) > 0.005) this.wezly[n].z = r2(z);
    } else n = super.rozbij(id, t, x, y, typ);
    if (this.krawedzie.length > n0) {
      const A = this.wezly[e.a], B = this.wezly[e.b];
      const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1;
      const par = (w) => Math.max(0, Math.min(1, ((this.wezly[w].x - A.x) * dx + (this.wezly[w].y - A.y) * dy) / L2));
      for (let k = n0; k < this.krawedzie.length; k++) {
        const c = this.krawedzie[k];
        const pa = par(c.a), pb = par(c.b);
        przeniesDane(e, c, Math.min(pa, pb), Math.max(pa, pb));
      }
    }
    return n;
  }
}

/** Graf z danych stanu (id węzłów i krawędzi = indeksy). */
export function grafZeStanu(stan) {
  const G = new GrafBudowy();
  for (const w of stan.wezly) {
    const id = G.dodajWezel(w.x, w.y, w.typ);
    for (const k of POLA_WEZLA) if (w[k] !== undefined) G.wezly[id][k] = w[k];
    if (w.z) G.poziomy = true;
  }
  for (const k of stan.krawedzie) {
    const id = G.dodajKrawedz(k.a, k.b, k.klasa);
    if (id >= 0) przeniesDane(k, G.krawedzie[id]);
  }
  return G;
}

/**
 * Dane stanu z grafu: żywe krawędzie, węzły z krawędziami (sieroty odpadają), zagęszczone id, współrzędne do 1 cm,
 * typ węzła z liczby ramion (1 — koniec, 2 — punkt, ≥ 3 — skrzyżowanie, ze światłami przy alei / arterii; brama
 * cytadeli — brama, wolny koniec początku drogi cytadeli — wylot). Znacznik `wylot` zostaje na węźle końca początku
 * (droga gracza dołączona do niego). Zwraca { wezly, krawedzie, mapaWezlow }.
 */
export function stanZGrafu(G) {
  const st = new Int32Array(G.wezly.length);
  const zywe = [];
  for (const e of G.krawedzie) {
    if (e.usunieta || e.a === e.b) continue;
    const A = G.wezly[e.a], B = G.wezly[e.b];
    if (Math.hypot(B.x - A.x, B.y - A.y) < 0.05) continue;
    st[e.a]++; st[e.b]++;
    zywe.push(e);
  }
  const szerokie = new Uint8Array(G.wezly.length);
  for (const e of zywe) if (e.klasa === 'aleja' || e.klasa === 'arteria') { szerokie[e.a] = 1; szerokie[e.b] = 1; }
  const mapa = new Int32Array(G.wezly.length).fill(-1);
  const wezly = [];
  for (const w of G.wezly) {
    if (!st[w.id]) continue;
    mapa[w.id] = wezly.length;
    const typ = w.brama ? 'brama' : w.wylot && st[w.id] === 1 ? 'wylot' : st[w.id] === 1 ? 'koniec' : st[w.id] === 2 ? 'punkt' : szerokie[w.id] ? 'swiatla' : 'skrzyzowanie';
    const o = { x: r2(w.x), y: r2(w.y), typ };
    for (const k of POLA_WEZLA) if (w[k] !== undefined) o[k] = w[k];
    wezly.push(o);
  }
  const krawedzie = zywe.map((e) => {
    const k = { a: mapa[e.a], b: mapa[e.b], klasa: e.klasa };
    przeniesDane(e, k);
    return k;
  });
  return { wezly, krawedzie, mapaWezlow: mapa };
}

/** Punkty okręgu / elipsy (oś pierścienia) przeciwnie do zegara, co `krok` stopni, od kąta 0; zamknięte (ostatni = pierwszy). */
export function obwodPierscienia(x, y, a, b, obrot, krok = RONDA_BUDOWY.lukStopni) {
  const n = Math.max(8, Math.round(360 / krok));
  const c = Math.cos(obrot), s = Math.sin(obrot);
  const p = [];
  for (let k = 0; k <= n; k++) {
    const t = ((k % n) / n) * Math.PI * 2, lx = Math.cos(t) * a, ly = Math.sin(t) * b;
    p.push([r2(x + lx * c - ly * s), r2(y + lx * s + ly * c)]);
  }
  return p;
}

/** Czy punkt leży w elipsie (x, y, a, b, obrót) pomniejszonej o `zapas` [m] (zapas > 0 — głębiej w środku). */
export function wElipsie(px, py, el, zapas = 0) {
  const c = Math.cos(el.obrot || 0), s = Math.sin(el.obrot || 0);
  const lx = (px - el.x) * c + (py - el.y) * s, ly = -(px - el.x) * s + (py - el.y) * c;
  const a = Math.max(1, el.a - zapas), b = Math.max(1, el.b - zapas);
  return (lx / a) ** 2 + (ly / b) ** 2 < 1;
}

// ------------------------------------------------------------------------------------------------ cytadela

/** Obrys cokołu cytadeli `c` (stan.cytadela): ośmiokąt (kwadrat ze ściętymi narożami) przeciwnie do zegara. */
export function obrysCokolu(c) {
  const H = c.bok / 2, s = c.sciecie;
  return [[H, -H + s], [H, H - s], [H - s, H], [-H + s, H], [-H, H - s], [-H, -H + s], [-H + s, -H], [H - s, -H]]
    .map(([x, y]) => [r2(c.x + x), r2(c.y + y)]);
}

/**
 * Odległość ze znakiem od cokołu [m] (< 0 — na cokole): największa z odległości od prostych boków — w środku dokładna,
 * na zewnątrz przy narożu nie większa od prawdziwej (test „za blisko” wychodzi ostrożny).
 */
export function odlCokolu(c, x, y) {
  const H = c.bok / 2, dx = Math.abs(x - c.x), dy = Math.abs(y - c.y);
  return Math.max(dx - H, dy - H, (dx + dy - (2 * H - c.sciecie)) * Math.SQRT1_2);
}

/**
 * Bramy cytadeli: [{ brama, d: [dx, dy] (na zewnątrz), lico: [x, y] (środek portalu w licu), G (węzeł bramy w portalu),
 * W (koniec wolnego początku drogi) }] — kolejność `c.bramy`.
 */
export function bramyCytadeli(c) {
  const H = c.bok / 2;
  return c.bramy.map((brama) => {
    const k = KAT_BRAMY[brama];
    const d = [Math.round(Math.cos(k) * 1e9) / 1e9, Math.round(Math.sin(k) * 1e9) / 1e9];
    const pkt = (o) => [r2(c.x + d[0] * o), r2(c.y + d[1] * o)];
    return { brama, d, lico: pkt(H), G: pkt(H - c.glebokoscBramy), W: pkt(H + c.dlPoczatku) };
  });
}

/**
 * Wyspy (przeszkody bez zabudowy i dróg): cokół cytadeli (wielokąt `p`; `a` = `b` — promień koła opisanego) i ronda
 * gracza — { id, x, y, a, b, obrot, p? } (półosie wyspy ronda: oś pierścienia − pół pasa).
 */
export function wyspyStanu(stan) {
  const out = [];
  const c = stan.cytadela;
  if (c) { const R = Math.hypot(c.bok / 2, c.bok / 2 - c.sciecie); out.push({ id: c.id, x: c.x, y: c.y, a: R, b: R, obrot: 0, p: obrysCokolu(c) }); }
  for (const r of stan.ronda || []) out.push({ id: r.id, x: r.x, y: r.y, a: r.a - r.pas / 2, b: r.b - r.pas / 2, obrot: r.obrot });
  return out;
}

/** Pierścienie (oś drogi) rond: { id, x, y, a, b, obrot } — droga nie wchodzi do środka. */
export function pierscienieStanu(stan) {
  return (stan.ronda || []).map((r) => ({ id: r.id, x: r.x, y: r.y, a: r.a, b: r.b, obrot: r.obrot }));
}

/** Drogi startowe cytadeli `c`: cztery wolne początki (brama → wylot) klasy `c.klasa`, chronione. Zwraca stan dróg. */
export function drogiCytadeli(c) {
  const G = new GrafBudowy();
  for (const b of bramyCytadeli(c)) {
    const g = G.dodajWezel(b.G[0], b.G[1], 'brama');
    Object.assign(G.wezly[g], { brama: b.brama, cytadela: c.id });
    const w = G.dodajWezel(b.W[0], b.W[1], 'wylot');
    Object.assign(G.wezly[w], { wylot: b.brama, cytadela: c.id });
    const e = G.dodajKrawedz(g, w, c.klasa);
    Object.assign(G.krawedzie[e], { chroniona: true, brama: b.brama });
  }
  return stanZGrafu(G);
}

/**
 * POCZĄTKI CYTADELI w grafie `G` (po poleceniu): łańcuch krawędzi bramy od węzła bramy; wolny koniec (jedno ramię)
 * wraca do kanonicznego odcinka brama → wylot klasy `c.klasa` (np. po zburzeniu dołączonej drogi, po zakręcie, który
 * go skrócił), podłączony bierze klasę najszerszej dołączonej drogi (ta sama szerokość — bez schodka). Malowanie stron
 * przechodzi na odbudowany odcinek (po odległości od bramy).
 */
function poczatkiCytadeli(G, c) {
  const adj = G.sasiedztwo();
  for (const b of bramyCytadeli(c)) {
    const brama = G.wezly.findIndex((w) => w.brama === b.brama && adj[w.id].length > 0);
    if (brama < 0) continue;
    const lanc = [];
    let biez = brama, poprz = -1;
    for (let n = 0; n < 1000; n++) {
      const nast = adj[biez].find(({ e }) => e !== poprz && G.krawedzie[e].brama === b.brama);
      if (!nast) break;
      lanc.push(nast.e); poprz = nast.e; biez = nast.n;
    }
    const koniec = biez;
    if (adj[koniec].length > 1) {
      let kl = null;
      for (const { e } of adj[koniec]) {
        const k = G.krawedzie[e];
        if (k.brama) continue;
        if (!kl || polSzerokosci(k.klasa) > polSzerokosci(kl) || (polSzerokosci(k.klasa) === polSzerokosci(kl) && KLASY_BUDOWY.indexOf(k.klasa) > KLASY_BUDOWY.indexOf(kl))) kl = k.klasa;
      }
      for (const e of lanc) G.krawedzie[e].klasa = kl || c.klasa;
      continue;
    }
    const K = G.wezly[koniec];
    if (lanc.length === 1 && Math.hypot(K.x - b.W[0], K.y - b.W[1]) < 0.05) {
      G.krawedzie[lanc[0]].klasa = c.klasa;
      K.wylot = b.brama; K.cytadela = c.id;
      continue;
    }
    // odbudowa kanonicznego początku z malowaniem przeniesionym po odległości od bramy
    const Gp = G.wezly[brama], Lc = Math.hypot(b.W[0] - Gp.x, b.W[1] - Gp.y) || 1;
    const nowe = { L: [], P: [] };
    for (const e of lanc) {
      const k = G.krawedzie[e];
      if (!k.strefy) continue;
      const A = G.wezly[k.a], B = G.wezly[k.b];
      const sA = ((A.x - Gp.x) * b.d[0] + (A.y - Gp.y) * b.d[1]) / Lc, sB = ((B.x - Gp.x) * b.d[0] + (B.y - Gp.y) * b.d[1]) / Lc;
      const zgodna = sB >= sA;
      for (const st of ['L', 'P']) for (const [t0, t1, typ] of k.strefy[st] || []) {
        const u0 = sA + (sB - sA) * t0, u1 = sA + (sB - sA) * t1;
        const strona = zgodna ? st : st === 'L' ? 'P' : 'L';
        nowe[strona] = ustawPrzedzial(nowe[strona], Math.max(0, Math.min(u0, u1)), Math.min(1, Math.max(u0, u1)), typ);
      }
    }
    for (const e of lanc) G.usunKrawedz(e);
    const w = G.dodajWezel(b.W[0], b.W[1], 'wylot');
    Object.assign(G.wezly[w], { wylot: b.brama, cytadela: c.id });
    const ne = G.dodajKrawedz(brama, w, c.klasa);
    Object.assign(G.krawedzie[ne], { chroniona: true, brama: b.brama });
    if (nowe.L.length || nowe.P.length) G.krawedzie[ne].strefy = nowe;
  }
}

// ------------------------------------------------------------------------------------------------ zakręty

const ST = Math.PI / 180;
const ogr = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Węższa z dwóch klas (pół pasa), przy równych — pierwsza. */
const wezsza = (k1, k2) => (polSzerokosci(k2) < polSzerokosci(k1) ? k2 : k1);

/** Ramię krawędzi `e` z węzła `n`: { o (drugi węzeł), L, d (kierunek jednostkowy od n) }. */
function ramie(G, n, e) {
  const k = G.krawedzie[e], o = k.a === n ? k.b : k.a;
  const A = G.wezly[n], B = G.wezly[o];
  const L = Math.hypot(B.x - A.x, B.y - A.y) || 1e-9;
  return { o, L, d: [(B.x - A.x) / L, (B.y - A.y) / L] };
}

/**
 * GŁADKI BIEG ramienia z węzła `n` krawędzią `e`: dalej przez węzły o dwóch ramionach, póki skręt w węźle jest mniejszy
 * niż `ZAKRETY.minKat` (łuk, krzywa, prosta), a krawędź ma tę samą klasę i znaczniki (brama, pierścień); do `maks` m.
 * Zwraca { L, krawedzie, wezly (od n), stopienKonca, d (kierunek pierwszej krawędzi), dalej (bieg trwa za `maks`) }.
 */
function gladkiBieg(G, adj, n, e, maks = 600) {
  const r0 = ramie(G, n, e), k0 = G.krawedzie[e];
  const krawedzie = [e], wezly = [n, r0.o];
  let L = r0.L, biez = r0.o, poprz = e, dPop = r0.d;
  for (let i = 0; i < 2000 && L < maks; i++) {
    const s = adj[biez];
    if (s.length !== 2) break;
    const nast = s[0].e === poprz ? s[1] : s[0];
    const kn = G.krawedzie[nast.e];
    if (kn.klasa !== k0.klasa || !!kn.brama !== !!k0.brama || !!kn.pierscien !== !!k0.pierscien) break;
    const r = ramie(G, biez, nast.e);
    if (r.d[0] * dPop[0] + r.d[1] * dPop[1] < Math.cos(ZAKRETY.minKat * ST - 1e-9)) break;
    L += r.L; krawedzie.push(nast.e); wezly.push(r.o); poprz = nast.e; biez = r.o; dPop = r.d;
  }
  return { L, krawedzie, wezly, stopienKonca: adj[biez].length, d: r0.d, dalej: L >= maks };
}

/** Punkt biegu `b` w odległości `t` od jego początku i kierunek biegu tam (od węzła startu): { x, y, d }. */
function punktBiegu(G, b, t) {
  let acc = 0;
  for (let i = 0; i < b.krawedzie.length; i++) {
    const A = G.wezly[b.wezly[i]], B = G.wezly[b.wezly[i + 1]], L = Math.hypot(B.x - A.x, B.y - A.y) || 1e-9;
    if (acc + L < t - 1e-6 && i < b.krawedzie.length - 1) { acc += L; continue; }
    const u = ogr((t - acc) / L, 0, 1);
    return { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u, d: [(B.x - A.x) / L, (B.y - A.y) / L] };
  }
  const B = G.wezly[b.wezly[b.wezly.length - 1]];
  return { x: B.x, y: B.y, d: b.d };
}

/** Żywa krawędź między węzłami a i b (−1 — brak). */
function krawedzMiedzy(G, a, b) {
  for (const e of G.krawedzie) if (!e.usunieta && ((e.a === a && e.b === b) || (e.a === b && e.b === a))) return e.id;
  return -1;
}

/**
 * Punkt biegu `b` w odległości `t` od jego początku jako węzeł (podział krawędzi); krawędzie biegu bliżej początku
 * znikają. Zwraca id węzła.
 */
function przytnijBieg(G, b, t) {
  let acc = 0;
  for (let i = 0; i < b.krawedzie.length; i++) {
    const e = b.krawedzie[i], od = b.wezly[i], doW = b.wezly[i + 1];
    const A = G.wezly[od], B = G.wezly[doW], L = Math.hypot(B.x - A.x, B.y - A.y) || 1e-9;
    if (acc + L < t - 1e-6 && i < b.krawedzie.length - 1) { acc += L; continue; }
    const u = ogr((t - acc) / L, 0, 1);
    const k = G.krawedzie[e];
    const nn = G.rozbij(e, k.a === od ? u : 1 - u, r2(A.x + (B.x - A.x) * u), r2(A.y + (B.y - A.y) * u), 'punkt');
    for (let j = 0; j < i; j++) G.usunKrawedz(b.krawedzie[j]);
    if (nn !== od) { const kaw = krawedzMiedzy(G, od, nn); if (kaw >= 0) G.usunKrawedz(kaw); }
    return nn;
  }
  return b.wezly[b.wezly.length - 1];
}

/** Kody malowania rzędów strony `strona` krawędzi `k` przy parametrze końca `u` (0 albo 1) — null, gdy niepomalowana. */
function typPrzyKoncu(k, strona, u) {
  for (const [t0, t1, typ] of k.strefy?.[strona] || []) if (u < 0.5 ? t0 <= 1e-6 : t1 >= 1 - 1e-6) return typ;
  return null;
}

/** Wspólne rzędy dwóch napisów kodów (ten sam kod w rzędzie — zostaje, inaczej '-'); null, gdy nic wspólnego. */
function wspolneRzedy(a, b) {
  if (!a || !b) return null;
  let s = '', jest = false;
  for (let j = 0; j < Math.max(a.length, b.length); j++) {
    const k = a[j] === b[j] && a[j] && a[j] !== '-' ? a[j] : '-';
    if (k !== '-') jest = true;
    s += k;
  }
  return jest ? s : null;
}

/**
 * ZAKRĘT w węźle `n` (dwa ramiona, skręt między `ZAKRETY.minKat` a `maksKat`, bez pierścieni, nie dwa ramiona początku
 * cytadeli): krzywa styczna do obu ramion (Béziera 3. stopnia z punktów styku wzdłuż ramion; przy prostych ramionach
 * to łuk okręgu, przy łuku i krzywej — styczna do nich), klasy węższego ramienia. Odległość punktu styku od narożnika
 * z promienia osi `ZAKRETY.promien` — mniejsza, gdy ramię jest krótkie (≤ 0,45 gładkiego biegu, przy ślepym końcu 0,85,
 * na początku cytadeli do 4 m przed portalem; szersze ramię przy różnych klasach zostawia też miejsce na przejście
 * klas); najmniejszy promień krzywizny ≥ pół pasa + zapas (inaczej narożnik zostaje). Krzywa co ≤ `ZAKRETY.krok`°,
 * jej krawędzie niosą `zakret` = [x, y, R] (narożnik, najmniejszy promień krzywizny); strona krzywej dostaje typ
 * strefy, gdy obie strony ramion przy narożniku mają ten sam. Zwraca czy powstała.
 */
function zaokraglijWezel(G, adj, n, c) {
  const s = adj[n];
  if (s.length !== 2) return false;
  const e1 = s[0].e, e2 = s[1].e;
  const k1 = G.krawedzie[e1], k2 = G.krawedzie[e2];
  if (k1.pierscien || k2.pierscien || (k1.brama && k2.brama)) return false;
  const b1 = gladkiBieg(G, adj, n, e1), b2 = gladkiBieg(G, adj, n, e2);
  const skret = Math.PI - Math.acos(ogr(b1.d[0] * b2.d[0] + b1.d[1] * b2.d[1], -1, 1));
  if (skret < ZAKRETY.minKat * ST || skret > ZAKRETY.maksKat * ST) return false;
  const klasa = wezsza(k1.klasa, k2.klasa);
  const tg = Math.tan(skret / 2);
  const Rmin = polSzerokosci(klasa) + ZAKRETY.zapas;
  const dost = (b, k) => {
    let d = k.brama ? b.L - (c ? c.glebokoscBramy : 0) - 1 : b.dalej ? b.L : b.stopienKonca === 1 ? 0.85 * b.L : 0.45 * b.L;
    // bieg kończy się skrzyżowaniem: zostaje prosta, której potrzebują jego naroża
    if (!b.dalej && b.stopienKonca >= 3) {
      const J = b.wezly[b.wezly.length - 1], eJ = b.krawedzie[b.krawedzie.length - 1], adjJ = adj[J];
      if (!naPierscieniuG(G, adjJ)) {
        const need = wymaganiaSkrzyzowania(G.wezly, G.krawedzie, J, adjJ.map((q) => q.e)).potrzeba.get(eJ) || 0;
        d = Math.min(d, b.L - need - 1);
      }
    }
    // szersze ramię: miejsce na przejście klas za krzywą (gdy się mieści)
    if (k.klasa !== klasa) { const zp = Math.min(d, b.L - dlugoscPrzejscia(klasa, k.klasa) - 8); if (zp >= Rmin * tg) d = zp; }
    return d;
  };
  let t = Math.min(ZAKRETY.promien[klasa] * tg, dost(b1, k1), dost(b2, k2));
  if (!(t / tg >= Rmin) || t < 2.5) return false;
  // krzywa styczna: punkty styku wzdłuż ramion i kierunki ramion tam (od narożnika)
  let pts = null, Rk = 0;
  for (let proba = 0; proba < 3 && !pts; proba++) {
    const P1 = punktBiegu(G, b1, t), P2 = punktBiegu(G, b2, t);
    const tin = [-P1.d[0], -P1.d[1]], tout = P2.d;           // kierunek jazdy: w krzywą od ramienia 1, z niej w ramię 2
    const delta = Math.acos(ogr(tin[0] * tout[0] + tin[1] * tout[1], -1, 1));
    if (delta < 1e-3) return false;
    const R = t / Math.tan(delta / 2), h = (4 / 3) * Math.tan(delta / 4) * R;
    const C1 = [P1.x + tin[0] * h, P1.y + tin[1] * h], C2 = [P2.x - tout[0] * h, P2.y - tout[1] * h];
    const m = Math.max(3, Math.ceil(delta / (ZAKRETY.krok * ST)) + 1);
    const q = [];
    for (let i = 0; i <= m; i++) {
      const u = i / m, a = (1 - u) ** 3, b = 3 * (1 - u) ** 2 * u, cc = 3 * (1 - u) * u * u, d = u ** 3;
      q.push([a * P1.x + b * C1[0] + cc * C2[0] + d * P2.x, a * P1.y + b * C1[1] + cc * C2[1] + d * P2.y]);
    }
    // najmniejszy promień krzywizny (z kolejnych odcinków łamanej) z ramionami na końcach
    let Rmn = Infinity;
    const kier = (A, B) => { const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1e-9; return [(B[0] - A[0]) / l, (B[1] - A[1]) / l, l]; };
    for (let i = 1; i < q.length - 1; i++) {
      const a = kier(q[i - 1], q[i]), b = kier(q[i], q[i + 1]);
      const kat = Math.acos(ogr(a[0] * b[0] + a[1] * b[1], -1, 1));
      if (kat > 1e-6) Rmn = Math.min(Rmn, (a[2] + b[2]) / 2 / kat);
    }
    if (Rmn >= Rmin - 0.5) { pts = q; Rk = Rmn; } else t *= 1.25;
    if (t > Math.min(dost(b1, k1), dost(b2, k2)) + 1e-6) break;
  }
  if (!pts) return false;
  // malowanie krzywej: lewa strona przejazdu ramię 1 → węzeł → ramię 2 (i prawa)
  const lewa1 = k1.b === n ? 'L' : 'P', u1 = k1.b === n ? 1 : 0;
  const lewa2 = k2.a === n ? 'L' : 'P', u2 = k2.a === n ? 0 : 1;
  const inna = (st) => (st === 'L' ? 'P' : 'L');
  // rzędy malowane tak samo na obu ramionach przy narożniku (kody komórek rząd po rzędzie)
  const typL = wspolneRzedy(typPrzyKoncu(k1, lewa1, u1), typPrzyKoncu(k2, lewa2, u2));
  const typP = wspolneRzedy(typPrzyKoncu(k1, inna(lewa1), u1), typPrzyKoncu(k2, inna(lewa2), u2));
  const N = G.wezly[n], Nx = N.x, Ny = N.y;
  const nT1 = przytnijBieg(G, b1, t), nT2 = przytnijBieg(G, b2, t);
  if (nT1 === n || nT2 === n || nT1 === nT2) return false;
  const T1 = G.wezly[nT1], T2 = G.wezly[nT2];
  pts = pts.map((p) => [r2(p[0]), r2(p[1])]);
  pts[0] = [T1.x, T1.y]; pts[pts.length - 1] = [T2.x, T2.y];
  const n0 = G.krawedzie.length;
  const seq = G.wstawLamana(pts, klasa, G.poziomy ? { zs: zLamanej(pts, zW(T1), zW(T2)) } : {});
  const zakret = [r2(Nx), r2(Ny), r2(Rk)];
  for (let i = 1; i < seq.length; i++) {
    let e = -1;
    for (let q = n0; q < G.krawedzie.length; q++) { const k = G.krawedzie[q]; if (!k.usunieta && ((k.a === seq[i - 1] && k.b === seq[i]) || (k.a === seq[i] && k.b === seq[i - 1]))) { e = q; break; } }
    if (e < 0) continue;
    const k = G.krawedzie[e];
    k.zakret = zakret.slice();
    const zgodna = k.a === seq[i - 1];
    const L = zgodna ? typL : typP, P = zgodna ? typP : typL;
    if (L || P) k.strefy = { L: L ? [[0, 1, L]] : [], P: P ? [[0, 1, P]] : [] };
  }
  return true;
}

/** Długość przejścia klas (zwężenie jezdni klasy `szeroka` do jezdni klasy `waska`) [m] — `PRZEJSCIA`. */
export function dlugoscPrzejscia(waska, szeroka) {
  const dWe = Math.abs(krawedzJezdni(PRZEKROJE[szeroka]) - krawedzJezdni(PRZEKROJE[waska]));
  return ogr(PRZEJSCIA.baza + PRZEJSCIA.naMetr * dWe, PRZEJSCIA.min, PRZEJSCIA.maks);
}

/**
 * Łuk zakrętu (krawędzie `ids` o tym samym `zakret`) z powrotem w NAROŻNIK: dwie krawędzie z punktów styku do
 * narożnika (klasa i znaczniki z sąsiednich krawędzi biegu). Tylko prosty łańcuch bez odgałęzień. Zwraca id węzła
 * narożnika albo −1.
 */
function przywrocNaroznik(G, ids, adj) {
  const k0 = G.krawedzie[ids[0]];
  let klasa = k0.klasa;
  for (const e of ids) if (polSzerokosci(G.krawedzie[e].klasa) > polSzerokosci(klasa)) klasa = G.krawedzie[e].klasa;
  const zb = new Set(ids), st = new Map();
  for (const e of ids) for (const w of [G.krawedzie[e].a, G.krawedzie[e].b]) st.set(w, (st.get(w) || 0) + 1);
  const konce = [...st].filter(([, v]) => v === 1).map(([w]) => w);
  if (konce.length !== 2 || [...st].some(([w, v]) => v === 2 && adj[w].length !== 2)) return -1;
  const [x, y] = k0.zakret;
  const polaKonca = (w) => { const obca = adj[w].find(({ e }) => !zb.has(e)); return obca ? G.krawedzie[obca.e] : null; };
  const pola = konce.map(polaKonca);
  for (const e of ids) G.usunKrawedz(e);
  const N = G.dodajWezel(x, y, 'punkt');
  const zN = (zW(G.wezly[konce[0]]) + zW(G.wezly[konce[1]])) / 2;
  if (Math.abs(zN) > 0.005) G.wezly[N].z = r2(zN);
  konce.forEach((w, i) => {
    const wz = pola[i];
    // punkt styku w linii z ramieniem (dwie krawędzie, ta sama klasa i znaczniki) znika: ramię wraca do jednej krawędzi
    // do narożnika — jak droga położona od razu z narożnikiem
    const obca = wz ? adj[w].find(({ e }) => !zb.has(e)) : null;
    if (wz && obca && adj[w].length === 2 && !wz.zakret && !wz.pierscien && !G.wezly[w].brama && !G.wezly[w].wylot) {
      const D = G.wezly[obca.n], T = G.wezly[w], Nn = G.wezly[N];
      const ux = T.x - D.x, uy = T.y - D.y, vx = Nn.x - T.x, vy = Nn.y - T.y;
      const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
      if (lu > 1e-6 && lv > 1e-6 && (ux * vx + uy * vy) / (lu * lv) > Math.cos(0.1 * ST)) {
        const nowa = wz.a === w ? G.dodajKrawedz(N, wz.b, wz.klasa) : G.dodajKrawedz(wz.a, N, wz.klasa);
        if (nowa >= 0) {
          const k = G.krawedzie[nowa];
          for (const p of ['brama', 'chroniona']) if (wz[p] !== undefined) k[p] = wz[p];
          // malowanie dalszej krawędzi na wspólną (po długości; kawałek przy narożniku bez malowania)
          if (wz.strefy) {
            const L = lu + lv, f = lu / L, przes = wz.a === w ? lv / L : 0;
            const sk = (lista) => lista.map(([t0, t1, typ]) => [r4(przes + t0 * f), r4(przes + t1 * f), typ]);
            k.strefy = { L: sk(wz.strefy.L || []), P: sk(wz.strefy.P || []) };
          }
          G.usunKrawedz(obca.e);
          return;
        }
      }
    }
    const ne = G.dodajKrawedz(w, N, wz ? wz.klasa : klasa);
    if (ne >= 0 && wz) for (const p of ['brama', 'chroniona']) if (wz[p] !== undefined) G.krawedzie[ne][p] = wz[p];
  });
  return N;
}

/** Grupy łuków zakrętów grafu: klucz `zakret` → [id krawędzi]. */
function grupyLukow(G) {
  const grupy = new Map();
  for (const e of G.krawedzie) {
    if (e.usunieta || !e.zakret) continue;
    const kl = e.zakret.join(',');
    if (!grupy.has(kl)) grupy.set(kl, []);
    grupy.get(kl).push(e.id);
  }
  return grupy;
}

/**
 * PONOWNE DOPASOWANIE ŁUKÓW: łuk zakrętu, którego promień jest już za mały dla klasy (zmiana klasy drogi albo początku
 * cytadeli), wraca do narożnika (`przywrocNaroznik`), a `zakretyGrafu` zaokrągla go od nowa.
 */
function dopasujLuki(G) {
  const grupy = grupyLukow(G);
  if (!grupy.size) return;
  let adj = G.sasiedztwo();
  for (const ids of grupy.values()) {
    let klasa = G.krawedzie[ids[0]].klasa;
    for (const e of ids) if (polSzerokosci(G.krawedzie[e].klasa) > polSzerokosci(klasa)) klasa = G.krawedzie[e].klasa;
    if (G.krawedzie[ids[0]].zakret[2] >= polSzerokosci(klasa) + ZAKRETY.zapas - 0.5 - 1e-6) continue;
    if (przywrocNaroznik(G, ids, adj) >= 0) adj = G.sasiedztwo();
  }
}

/**
 * ZAKRĘTY w całym grafie: każdy węzeł o dwóch ramionach skręcających o ≥ `ZAKRETY.minKat` dostaje łuk
 * (`zaokraglijWezel`), po kolei wg id (wynik powtarzalny); łuk, którego nie da się zrobić (za krótkie ramiona), zostawia
 * narożnik.
 */
function zakretyGrafu(G, c) {
  let adj = G.sasiedztwo();
  // kandydaci: dwa ramiona i skręt ≥ minKat (szybki test z kierunków pierwszych krawędzi)
  const kand = [];
  for (let n = 0; n < G.wezly.length; n++) {
    if (adj[n].length !== 2) continue;
    const r1 = ramie(G, n, adj[n][0].e), r2_ = ramie(G, n, adj[n][1].e);
    const skret = Math.PI - Math.acos(ogr(r1.d[0] * r2_.d[0] + r1.d[1] * r2_.d[1], -1, 1));
    if (skret >= ZAKRETY.minKat * ST) kand.push(n);
  }
  for (const n of kand) {
    if (adj[n].length !== 2) continue;
    if (zaokraglijWezel(G, adj, n, c)) adj = G.sasiedztwo();
  }
}

// ------------------------------------------------------------------------------------------------ skrzyżowania

/** Najmniejszy kąt między sąsiednimi ramionami skrzyżowania [°] — ostrzejsze `gruntMiasta` rysuje źle (blokada). */
export const SKRZYZOWANIA = Object.freeze({ minKat: 45 });
const mod2pi = (a) => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };

/**
 * Najdłuższy styk łuku krawężnika `m` [m], jaki `gruntMiasta` mieści na ramieniu długości `L` (cofnięcie ramienia
 * w łacie skrzyżowania ≤ 0,45 krawędzi i ≤ jej kawałek 100 m − 0,5) → najkrótsza krawędź ramienia dla styku `m`.
 */
function dlugoscDlaStyku(m) {
  if (m <= 90) return m / 0.45;
  return 3 * (m + 0.5);
}

/**
 * WYMAGANIA SKRZYŻOWANIA `J` (jak łata `gruntMiasta`: ramiona po kącie, naroże między sąsiednimi ramionami
 * o kącie < 180° − 0,15 rad — łuk krawężnika promienia mniejszego `R` przekroju styczny do krawędzi jezdni obu ramion).
 * `wezly`, `krawedzie` — stan albo graf, `ramiona` — id krawędzi węzła. Zwraca { minKat [rad], potrzeba: Map(e →
 * najkrótsza długość pierwszej krawędzi ramienia [m]), niewykonalne (naroże bez łuku nawet przy długich ramionach) }.
 */
export function wymaganiaSkrzyzowania(wezly, krawedzie, J, ramiona) {
  const N = wezly[J];
  const ram = ramiona.map((e) => {
    const k = krawedzie[e], o = wezly[k.a === J ? k.b : k.a];
    const L = Math.hypot(o.x - N.x, o.y - N.y) || 1e-9, d = [(o.x - N.x) / L, (o.y - N.y) / L];
    const p = PRZEKROJE[k.klasa];
    return { e, d, n: [-d[1], d[0]], we: krawedzJezdni(p), wz: krawedzPasa(p), R: p.R || 4, kat: Math.atan2(d[1], d[0]) };
  }).sort((a, b) => a.kat - b.kat);
  const potrzeba = new Map(ram.map((a) => [a.e, 0]));
  let minKat = Infinity, niewykonalne = false;
  for (let i = 0; i < ram.length; i++) {
    const A = ram[i], B = ram[(i + 1) % ram.length];
    const alfa = mod2pi(B.kat - A.kat);
    if (!(alfa < Math.PI - 0.15)) continue;
    minKat = Math.min(minKat, alfa);
    const r = Math.min(A.R, B.R), wa = A.we + r, wb = B.we + r;
    // d_A·u − d_B·v = −n_B·wb − n_A·wa (jak `rozw` w gruntMiasta)
    const rx = -B.n[0] * wb - A.n[0] * wa, ry = -B.n[1] * wb - A.n[1] * wa;
    const det = A.d[0] * -B.d[1] - (-B.d[0]) * A.d[1];
    if (Math.abs(det) < 1e-9) { niewykonalne = true; continue; }
    const u = (rx * -B.d[1] - (-B.d[0]) * ry) / det, v = (A.d[0] * ry - A.d[1] * rx) / det;
    const m = Math.max(u, v) + 0.5;
    if (!(u >= 0 && v >= 0) || m > 4 * Math.max(A.wz, B.wz)) { niewykonalne = true; continue; }
    const L = dlugoscDlaStyku(m) + 0.5;
    potrzeba.set(A.e, Math.max(potrzeba.get(A.e), L));
    potrzeba.set(B.e, Math.max(potrzeba.get(B.e), L));
  }
  return { minKat, potrzeba, niewykonalne };
}

/** Węzeł na pierścieniu ronda (wloty rysuje rondo, nie łata skrzyżowania). */
const naPierscieniuG = (G, adjJ) => adjJ.some(({ e }) => G.krawedzie[e].pierscien);

/**
 * Malowanie krawędzi łańcucha `lanc` (po kolei od węzła `w0`; `wezly` — węzły łańcucha) przeniesione na jedną
 * krawędź w0 → koniec długości `Lc` (po długości łańcucha, strony wg kierunku jazdy od w0). Zwraca { L, P } albo null.
 */
function malowanieLancucha(G, lanc, wezly, dlugosci, Lc) {
  const nowe = { L: [], P: [] };
  let s0 = 0, jest = false;
  lanc.forEach((e, i) => {
    const k = G.krawedzie[e], L = dlugosci[i];
    const zgodna = k.a === wezly[i];
    for (const st of ['L', 'P']) for (const [t0, t1, typ] of k.strefy?.[st] || []) {
      const u0 = zgodna ? t0 : 1 - t1, u1 = zgodna ? t1 : 1 - t0;
      const strona = zgodna ? st : st === 'L' ? 'P' : 'L';
      const a = Math.min(1, (s0 + u0 * L) / Lc), b = Math.min(1, (s0 + u1 * L) / Lc);
      if (b - a > 1e-6) { nowe[strona] = ustawPrzedzial(nowe[strona], a, b, typ); jest = true; }
    }
    s0 += L;
  });
  return jest ? nowe : null;
}

/**
 * PROSTOWANIE RAMION SKRZYŻOWAŃ: łata skrzyżowania w `gruntMiasta` cofa ramię tylko na jego pierwszej krawędzi — ramię
 * z krótką pierwszą krawędzią (łuk, krzywa, węzeł w linii) dostaje cięciwę: od skrzyżowania do punktu łańcucha
 * w odległości potrzebnej narożom (`wymaganiaSkrzyzowania`) jedna prosta krawędź (malowanie przeniesione). Odległość liczy się
 * w linii prostej, bo taka jest cięciwa, a jej kierunek zmienia potrzebę naroży, stąd kolejne przebiegi. Łańcuch
 * tylko przez węzły o dwóch ramionach tej samej klasy, bez skrętu łącznie > 60°; bez pierścieni rond.
 */
function prostujRamiona(G) {
  for (let przebieg = 0; przebieg < 6; przebieg++) {
    let adj = G.sasiedztwo();
    let zmiana = false;
    for (let J = 0; J < G.wezly.length; J++) {
      if (adj[J].length < 3 || naPierscieniuG(G, adj[J])) continue;
      const wym = wymaganiaSkrzyzowania(G.wezly, G.krawedzie, J, adj[J].map((q) => q.e));
      for (const { e } of adj[J]) {
        const wymaga = wym.potrzeba.get(e) || 0, need = wymaga + 0.05;
        const k0 = G.krawedzie[e], NJ = G.wezly[J];
        if (k0.usunieta || k0.brama) continue;
        const r0 = ramie(G, J, e), odJ = (w) => Math.hypot(G.wezly[w].x - NJ.x, G.wezly[w].y - NJ.y);
        if (r0.L >= wymaga - 1e-6) continue;
        // łańcuch od J
        const lanc = [e], wezly = [J, r0.o], dl = [r0.L];
        let acc = r0.L, biez = r0.o, poprz = e, dPop = r0.d, skret = 0, ok = false;
        while (acc < need) {
          const sj = adj[biez];
          if (sj.length !== 2) break;
          const nast = sj[0].e === poprz ? sj[1] : sj[0];
          const kn = G.krawedzie[nast.e];
          if (kn.klasa !== k0.klasa || !!kn.brama || !!kn.pierscien) break;
          const r = ramie(G, biez, nast.e);
          skret += Math.acos(ogr(r.d[0] * dPop[0] + r.d[1] * dPop[1], -1, 1));
          if (skret > Math.PI / 3) break;
          lanc.push(nast.e); wezly.push(r.o); dl.push(r.L); acc = odJ(r.o); poprz = nast.e; biez = r.o; dPop = r.d;
          if (acc >= need) ok = true;
        }
        if (!ok) continue;
        // punkt na ostatniej krawędzi łańcucha w odległości `need` od J
        const ost = lanc.length - 1, od = wezly[ost], doW = wezly[ost + 1];
        // punkt odcinka A–B, który leży `need` od J: A bliżej, B dalej. Co najmniej 2 m za A, bo bliższy graf skleja z A i ramię
        // zostaje za krótkie o kilka centymetrów
        const A = G.wezly[od], B = G.wezly[doW], ex = B.x - A.x, ey = B.y - A.y, ax = A.x - NJ.x, ay = A.y - NJ.y;
        const qa = ex * ex + ey * ey || 1e-9, qb = ax * ex + ay * ey, cel = ost ? Math.max(need, Math.sqrt(ax * ax + ay * ay) + 2) : need, qc = ax * ax + ay * ay - cel * cel;
        const u = ogr((-qb + Math.sqrt(Math.max(0, qb * qb - qa * qc))) / qa, 0, 1);
        const kOst = G.krawedzie[lanc[ost]];
        const Pn = G.rozbij(lanc[ost], kOst.a === od ? u : 1 - u, r2(A.x + (B.x - A.x) * u), r2(A.y + (B.y - A.y) * u), 'punkt');
        // krawędzie łańcucha do Pn (po podziale — kawałek przy `od`)
        const kawalki = lanc.slice(0, ost), wezK = wezly.slice(0, ost + 1), dlK = dl.slice(0, ost);
        if (Pn !== od) {
          const kaw = krawedzMiedzy(G, od, Pn);
          if (kaw >= 0) { kawalki.push(kaw); wezK.push(Pn); dlK.push(Math.hypot(G.wezly[Pn].x - A.x, G.wezly[Pn].y - A.y)); }
        }
        const doUsuniecia = kawalki;
        const Lc = Math.hypot(G.wezly[Pn].x - G.wezly[J].x, G.wezly[Pn].y - G.wezly[J].y);
        const malowanie = malowanieLancucha(G, kawalki, wezK, dlK, Lc);
        const pola = {};
        for (const p of ['chroniona']) if (k0[p] !== undefined) pola[p] = k0[p];
        for (const q of doUsuniecia) G.usunKrawedz(q);
        const ne = G.dodajKrawedz(J, Pn, k0.klasa);
        if (ne >= 0) { Object.assign(G.krawedzie[ne], pola); if (malowanie) G.krawedzie[ne].strefy = malowanie; }
        zmiana = true;
        adj = G.sasiedztwo();
      }
    }
    if (!zmiana) break;
  }
}

/** Potrzeby ramion skrzyżowań stanu (bez pierścieni rond): Map('J|e' → najkrótsza pierwsza krawędź ramienia [m]). */
export function potrzebyRamion(stan) {
  const adj = sasiedztwoStanu(stan);
  const out = new Map();
  for (let J = 0; J < stan.wezly.length; J++) {
    if (adj[J].length < 3 || adj[J].some((e) => stan.krawedzie[e].pierscien)) continue;
    const w = wymaganiaSkrzyzowania(stan.wezly, stan.krawedzie, J, adj[J]);
    for (const [e, L] of w.potrzeba) out.set(`${J}|${e}`, L);
  }
  return out;
}

/**
 * PROBLEMY SKRZYŻOWAŃ stanu (łata `gruntMiasta` wyszłaby zepsuta): kąt między sąsiednimi ramionami < `SKRZYZOWANIA.minKat`,
 * naroże bez łuku, ramię krótsze niż potrzebują naroża (drugie skrzyżowanie albo koniec drogi za blisko). Skrzyżowania
 * na pierścieniach rond — osobno (`problemyRond`). Zwraca [{ klucz ('x,y'), x, y, opis }].
 */
export function problemySkrzyzowan(stan) {
  const adj = sasiedztwoStanu(stan);
  const out = [];
  for (let J = 0; J < stan.wezly.length; J++) {
    if (adj[J].length < 3 || adj[J].some((e) => stan.krawedzie[e].pierscien)) continue;
    const N = stan.wezly[J];
    const w = wymaganiaSkrzyzowania(stan.wezly, stan.krawedzie, J, adj[J]);
    const klucz = `${Math.round(N.x)},${Math.round(N.y)}`;
    const kat = (w.minKat * 180) / Math.PI;
    if (w.niewykonalne || kat < SKRZYZOWANIA.minKat - 1e-6) {
      out.push({ klucz, x: N.x, y: N.y, opis: `zbyt ostry kąt skrzyżowania: ${Math.round(kat)}° (najmniej ${SKRZYZOWANIA.minKat}°)` });
      continue;
    }
    for (const e of adj[J]) {
      const k = stan.krawedzie[e], o = stan.wezly[k.a === J ? k.b : k.a];
      const L = Math.hypot(o.x - N.x, o.y - N.y), need = w.potrzeba.get(e) || 0;
      if (L < need - 0.05) {
        out.push({ klucz, x: N.x, y: N.y, opis: `skrzyżowanie za blisko innego skrzyżowania, zakrętu albo końca drogi: odcinek ${Math.round(L)} m, potrzeba ${Math.ceil(need)} m prostej drogi` });
        break;
      }
    }
  }
  return out;
}

/**
 * NORMALIZACJA dróg po poleceniu (w grafie `G`, przed `stanZGrafu`): początki cytadeli `c` (wolny — na swoje miejsce,
 * podłączony — klasa dołączonej drogi), ponowne dopasowanie łuków za ciasnych dla klasy, prostowanie ramion skrzyżowań
 * (cięciwa na długość potrzebną narożom) i zakręty (węzeł o dwóch ramionach skręcających → łuk).
 */
export function normalizujDrogi(G, c) {
  if (c) poczatkiCytadeli(G, c);
  dopasujLuki(G);
  prostujRamiona(G);
  zakretyGrafu(G, c);
}

/**
 * Kolizja łamanej drogi klasy `klasa` z cytadelą: początek na cokole, oś bliżej cokołu niż pół pasa drogi, przecięcie
 * początku drogi cytadeli gdzie indziej niż na jego wolnym końcu. Zwraca opis błędu albo null.
 */
function kolizjaCytadeli(stan, pts, klasa) {
  const c = stan.cytadela;
  if (!c) return null;
  if (odlCokolu(c, pts[0][0], pts[0][1]) < 0 || odlCokolu(c, pts[pts.length - 1][0], pts[pts.length - 1][1]) < 0) return 'koniec drogi na cokole cytadeli';
  const w = polSzerokosci(klasa);
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
    const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / 2));
    for (let q = 0; q <= n; q++) if (odlCokolu(c, ax + ((bx - ax) * q) / n, ay + ((by - ay) * q) / n) < w - 0.5) return 'droga wchodzi na cokół cytadeli';
  }
  for (const kr of stan.krawedzie) {
    if (!kr.brama) continue;
    const A = stan.wezly[kr.a], B = stan.wezly[kr.b];
    const O = A.brama ? B : A;          // wolny koniec początku (strona od bramy)
    const wolno = (x, y) => Math.hypot(x - O.x, y - O.y) <= 1.5;
    for (let k = 1; k < pts.length; k++) {
      const X = przeciecie(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1], A.x, A.y, B.x, B.y, 1e-9);
      if (X && !wolno(X.x, X.y)) return 'droga przecina początek drogi cytadeli (dołącz na jego końcu)';
    }
    for (const p of [pts[0], pts[pts.length - 1]]) if (odlOdOdcinka(p[0], p[1], A.x, A.y, B.x, B.y) < 2 && !wolno(p[0], p[1])) return 'droga dołączona do boku początku drogi cytadeli (dołącz na jego końcu)';
  }
  return null;
}

// ------------------------------------------------------------------------------------------------ zapytania

/** Sąsiedztwo stanu: węzeł → [id krawędzi]. */
export function sasiedztwoStanu(stan) {
  const adj = stan.wezly.map(() => []);
  stan.krawedzie.forEach((k, i) => { adj[k.a].push(i); adj[k.b].push(i); });
  return adj;
}

/**
 * Najbliższa krawędź do punktu (x, y) w promieniu `maks` [m] (z `wPasie` — także w pasie drogi): { id, t, d, strona:
 * 'L' | 'P', x, y } albo null.
 */
export function najblizszaKrawedz(stan, x, y, maks = Infinity, filtr = null, { wPasie = false } = {}) {
  let best = null;
  stan.krawedzie.forEach((k, id) => {
    if (filtr && !filtr(k, id)) return;
    const A = stan.wezly[k.a], B = stan.wezly[k.b];
    const r = rzutNaOdcinek(x, y, A.x, A.y, B.x, B.y);
    // `wPasie` — także dalej niż `maks`, gdy punkt leży w pasie drogi (pół szerokości + 1 m)
    const zasieg = wPasie ? Math.max(maks, polSzerokosci(k.klasa) + 1) : maks;
    if (r.d > zasieg || (best && r.d >= best.d)) return;
    const kr = (B.x - A.x) * (y - A.y) - (B.y - A.y) * (x - A.x);
    best = { id, t: r.t, d: r.d, strona: kr >= 0 ? 'L' : 'P', x: r.x, y: r.y };
  });
  return best;
}

/** Najbliższy węzeł w promieniu `maks` [m]: { id, d } albo null; `filtr(w, id)` — tylko węzły, dla których prawda. */
export function najblizszyWezel(stan, x, y, maks = Infinity, filtr = null) {
  let best = null;
  stan.wezly.forEach((w, id) => {
    if (filtr && !filtr(w, id)) return;
    const d = Math.hypot(w.x - x, w.y - y);
    if (d <= maks && (!best || d < best.d)) best = { id, d };
  });
  return best;
}

/**
 * Łańcuch krawędzi (odcinek drogi między skrzyżowaniami i końcami): krawędzie przez węzły o dwóch ramionach od `id`
 * w obie strony. `tylkoKlasa` — przez węzeł tylko do krawędzi tej samej klasy. Zwraca listę id (po kolei).
 */
export function lancuchKrawedzi(stan, id, { tylkoKlasa = false, adj = null } = {}) {
  const S = adj || sasiedztwoStanu(stan);
  const k0 = stan.krawedzie[id];
  // poziomy: łańcuch nie przechodzi między drogą w gruncie a mostem / pochylnią / tunelem
  const grunt0 = rodzajKrawedzi(stan.wezly, k0) === 0;
  const zgodna = (j) => (!tylkoKlasa || stan.krawedzie[j].klasa === k0.klasa) && (rodzajKrawedzi(stan.wezly, stan.krawedzie[j]) === 0) === grunt0;
  const idz = (wezel, od) => {
    const out = [];
    let w = wezel, e = od;
    const byly = new Set([id]);
    while (S[w].length === 2) {
      const nast = S[w][0] === e ? S[w][1] : S[w][0];
      const kn = stan.krawedzie[nast];
      if (byly.has(nast) || !zgodna(nast) || !!kn.pierscien !== !!k0.pierscien || !!kn.chroniona !== !!k0.chroniona) break;
      byly.add(nast);
      out.push(nast);
      const k = stan.krawedzie[nast];
      w = k.a === w ? k.b : k.a;
      e = nast;
    }
    return out;
  };
  const wstecz = idz(k0.a, id).reverse(), naprzod = idz(k0.b, id);
  return [...wstecz, id, ...naprzod];
}

// ------------------------------------------------------------------------------------------------ polecenia dróg

/**
 * NAROŻNIK ZAKRĘTU pod punktem (x, y): punkt na łuku zakrętu, w jego pasie albo między łukiem a narożnikiem, z którego
 * powstał (odległość od narożnika ≤ odległość narożnika od osi łuku + pół szerokości drogi + 1 m). Zwraca { x, y,
 * klucz (`zakret` łuku) } albo null — koniec drogi w tym miejscu dołącza się do narożnika (łuk wraca do narożnika).
 */
export function naroznikPod(stan, x, y) {
  const grupy = new Map();
  stan.krawedzie.forEach((k) => {
    if (!k.zakret) return;
    const kl = k.zakret.join(',');
    if (!grupy.has(kl)) grupy.set(kl, { z: k.zakret, w: polSzerokosci(k.klasa), dC: Infinity, dP: Infinity });
    const g = grupy.get(kl), A = stan.wezly[k.a], B = stan.wezly[k.b];
    g.dC = Math.min(g.dC, odlOdOdcinka(g.z[0], g.z[1], A.x, A.y, B.x, B.y));
    g.dP = Math.min(g.dP, odlOdOdcinka(x, y, A.x, A.y, B.x, B.y));
  });
  let best = null;
  for (const [kl, g] of grupy) {
    const dN = Math.hypot(x - g.z[0], y - g.z[1]);
    if (!(dN <= g.dC + g.w + 1 || g.dP <= g.w + 1)) continue;
    if (!best || dN < best.d) best = { x: g.z[0], y: g.z[1], klucz: kl, d: dN };
  }
  return best ? { x: best.x, y: best.y, klucz: best.klucz } : null;
}

/**
 * Przyciągnięcie punktu do sieci: węzeł w promieniu `wezel` (pierwszeństwo), krawędź w promieniu `krawedz` (rzut na nią).
 * Węzeł bramy (w portalu cokołu) i bok początku drogi cytadeli nie przyciągają — tylko jego koniec. Zwraca
 * { x, y, wezel?: id, krawedz?: id }.
 */
export function przyciagnij(stan, x, y, { wezel = PRZYCIAGANIE.wezel, krawedz = PRZYCIAGANIE.krawedz, z } = {}) {
  // `z` (poziomy dróg) — tylko węzły i drogi na tej wysokości (bez `z` — wszystkie, jak przed poziomami)
  const naZ = (w) => z === undefined || Math.abs(zW(w) - z) < POZIOMY.tol;
  const krNaZ = (kr) => {
    if (z === undefined) return true;
    const A = stan.wezly[kr.a], B = stan.wezly[kr.b];
    const r = rzutNaOdcinek(x, y, A.x, A.y, B.x, B.y);
    return Math.abs(zNaKrawedzi(stan.wezly, kr, r.t) - z) < POZIOMY.tol;
  };
  const w = najblizszyWezel(stan, x, y, wezel, (n) => !n.brama && naZ(n));
  if (w) return { x: stan.wezly[w.id].x, y: stan.wezly[w.id].y, wezel: w.id };
  // droga pod punktem: w promieniu albo w jej pasie (koniec w pasie drogi nie zostaje luzem na jej jezdni)
  const k = najblizszaKrawedz(stan, x, y, krawedz, (kr) => !kr.brama && krNaZ(kr), { wPasie: true });
  if (k) return { x: r2(k.x), y: r2(k.y), krawedz: k.id };
  return { x: r2(x), y: r2(y) };
}

/** Pierwsze przecięcie łamanej z zamkniętą łamaną pierścienia: { k (odcinek łamanej), s, x, y } albo null. */
function pierwszePrzeciecie(pts, obw) {
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
    let best = null;
    for (let q = 1; q < obw.length; q++) {
      const X = przeciecie(ax, ay, bx, by, obw[q - 1][0], obw[q - 1][1], obw[q][0], obw[q][1], 1e-9);
      if (X && (!best || X.s < best.s)) best = { k, s: X.s, x: X.x, y: X.y };
    }
    if (best) return best;
  }
  return null;
}

/** Łamana bez samoprzecięć: ucina ją przed pierwszym przecięciem z własnym wcześniejszym odcinkiem. */
export function bezSamoprzeciec(pts) {
  for (let k = 2; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
    for (let q = 1; q < k - 1; q++) {
      const X = przeciecie(ax, ay, bx, by, pts[q - 1][0], pts[q - 1][1], pts[q][0], pts[q][1], 1e-9);
      if (X && X.s > 1e-6) return [...pts.slice(0, k), [r2(X.x), r2(X.y)]];
    }
  }
  return pts;
}

/**
 * KŁADZENIE DROGI: łamana `pts` [[x, y], …] (gęsta dla łuku i krzywej) klasy `klasa`. Końce przyciągają się do węzłów
 * i krawędzi sieci; droga nie wchodzi na wyspę ronda (ucięta na pierścieniu) ani na cokół cytadeli i dochodzi do
 * początku drogi cytadeli tylko na jego końcu (inaczej błąd); przecięcia z drogami to skrzyżowania. Po wstawieniu —
 * normalizacja (klasa początku cytadeli, zakręty). Zwraca { stan: { wezly, krawedzie }, blad?, ramka }.
 */
export function polozDroge(stan, pts0, klasa, { dokladnie = false, z = null, mosty = null } = {}) {
  if (!KLASY_BUDOWY.includes(klasa)) return { blad: `nieznana klasa drogi „${klasa}”` };
  // POZIOMY DRÓG (`z` = [z początku, z końca] [m]): osobna ścieżka; droga w gruncie bez poziomów w mieście — jak dotąd
  // `mosty(pts, zs)` — prawdziwy teren: dokłada przęsła nad wodą (`mostyNadWoda` w `terenBudowy.js`)
  if ((z && (z[0] !== 0 || z[1] !== 0)) || maPoziomy(stan) || mosty) return polozDrogeZ(stan, pts0, klasa, { dokladnie, z: z || [0, 0], mosty });
  let pts = pts0.filter((p, i) => i === 0 || Math.hypot(p[0] - pts0[i - 1][0], p[1] - pts0[i - 1][1]) > 0.5).map((p) => [r2(p[0]), r2(p[1])]);
  if (pts.length < 2) return { blad: 'za krótka droga' };
  // końce przyciągnięte do sieci (`dokladnie` — narzędzie już przyciągnęło: tylko dokładne trafienia)
  const pr = dokladnie ? { wezel: 1.5, krawedz: 1.5 } : {};
  const a = przyciagnij(stan, pts[0][0], pts[0][1], pr), b = przyciagnij(stan, pts[pts.length - 1][0], pts[pts.length - 1][1], pr);
  pts[0] = [a.x, a.y]; pts[pts.length - 1] = [b.x, b.y];
  pts = bezSamoprzeciec(pts);
  // wyspy: początek na wyspie — błąd; łamana wchodząca na pierścień — ucięta na nim (skrzyżowanie z pierścieniem)
  for (const P of pierscienieStanu(stan)) {
    if (wElipsie(pts[0][0], pts[0][1], P, 2)) return { blad: 'początek drogi na wyspie' };
    const obw = obwodPierscienia(P.x, P.y, P.a, P.b, P.obrot, RONDA_BUDOWY.lukStopni);
    if (!pts.some((p) => wElipsie(p[0], p[1], P, 2)) && !pierwszePrzeciecie(pts, obw)) continue;
    // przecięcie z osią pierścienia → koniec drogi na pierścieniu
    const X = pierwszePrzeciecie(pts, obw);
    if (!X) return { blad: 'droga na wyspie' };
    const reszta = pts.slice(0, X.k);
    reszta.push([r2(X.x), r2(X.y)]);
    pts = reszta;
  }
  let L = 0;
  for (let k = 1; k < pts.length; k++) L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  if (pts.length < 2 || L < PRZYCIAGANIE.minDroga) return { blad: 'za krótka droga' };
  const kol = kolizjaCytadeli(stan, pts, klasa);
  if (kol) return { blad: kol };
  const G = grafZeStanu(stan);
  // koniec na łuku zakrętu, w jego pasie albo w narożniku: łuk wraca do narożnika, a droga dochodzi do narożnika
  // (skrzyżowanie tam, gdzie był węzeł — T z zakrętu, rozwidlenie Y budowane z końca drogi z łukiem)
  const grupaLuku = (s, P) => {
    if (s.krawedz !== undefined) { const k = stan.krawedzie[s.krawedz]; if (k.zakret) return k.zakret.join(','); }
    if (s.wezel !== undefined) {
      const ks = stan.krawedzie.filter((k) => k.a === s.wezel || k.b === s.wezel);
      if (ks.length && ks.every((k) => k.zakret && k.zakret.join(',') === ks[0].zakret.join(','))) return ks[0].zakret.join(',');
      return null;
    }
    const n = naroznikPod(stan, P[0], P[1]);
    return n ? n.klucz : null;
  };
  for (const [i, sn] of [[0, a], [pts.length - 1, b]]) {
    const kl = grupaLuku(sn, pts[i]);
    if (!kl) continue;
    const ids = G.krawedzie.filter((k) => !k.usunieta && k.zakret && k.zakret.join(',') === kl).map((k) => k.id);
    const N = ids.length ? przywrocNaroznik(G, ids, G.sasiedztwo()) : -1;
    if (N >= 0) pts[i] = [G.wezly[N].x, G.wezly[N].y];
  }
  G.wstawLamana(pts, klasa);
  normalizujDrogi(G, stan.cytadela);
  const wynik = stanZGrafu(G);
  return { stan: { wezly: wynik.wezly, krawedzie: wynik.krawedzie }, ramka: ramkaPunktow(pts) };
}

/** Długość łamanej [m]. */
function dlugoscL(pts) {
  let L = 0;
  for (let k = 1; k < pts.length; k++) L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  return L;
}
/** Łamana z punktem w odległości `d` od początku (wstawionym, gdy nie wypada w wierzchołku). */
function zPunktemNa(pts, d) {
  let acc = 0;
  for (let k = 1; k < pts.length; k++) {
    const L = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    if (acc + L >= d - 1e-6) {
      const u = L > 1e-9 ? (d - acc) / L : 0;
      if (u <= 0.02 || u >= 0.98 || (1 - u) * L < 1 || u * L < 1) return pts;
      const P = [r2(pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * u), r2(pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * u)];
      return [...pts.slice(0, k), P, ...pts.slice(k)];
    }
    acc += L;
  }
  return pts;
}

/**
 * KIKUT przy skrzyżowaniu w gruncie (poziomy dróg): pochylnia, która zaczyna się na skrzyżowaniu albo w środku drogi
 * w gruncie, zaczyna się płasko — łata skrzyżowania `gruntMiasta` potrzebuje prostego ramienia w gruncie (pierwsza
 * krawędź ≥ to, czego żądają naroża), a obraz poziomów zaczyna pochylnię za nim. Długość [m] z najszerszej klasy przy
 * węźle (jak `wymaganiaSkrzyzowania`: styk łuku krawężnika ≤ 0,45 krawędzi).
 */
export function dlugoscKikuta(klasy) {
  let m = 0;
  for (const kl of klasy) { const p = PRZEKROJE[kl]; if (p) m = Math.max(m, krawedzJezdni(p) + (p.R || 4)); }
  return Math.ceil(dlugoscDlaStyku(m + 1.5) + 2);
}

/**
 * KŁADZENIE DROGI Z POZIOMAMI (`polozDroge` z `z` albo w mieście z poziomami): końce przyciągają się tylko do węzłów
 * i dróg na wysokości końca; przecięcia z drogami na innej wysokości to przejazdy bez węzła; pochylnia zaczęta
 * (skończona) na skrzyżowaniu albo w środku drogi w gruncie dostaje płaski kikut (`dlugoscKikuta`); nachylenie ≤ limit
 * klasy (komunikat z najkrótszą długością); ronda tnie tylko droga w całości w gruncie. Zwraca jak `polozDroge`.
 */
function polozDrogeZ(stan, pts0, klasa, { dokladnie = false, z, mosty = null }) {
  const [zA, zB] = z;
  let pts = pts0.filter((p, i) => i === 0 || Math.hypot(p[0] - pts0[i - 1][0], p[1] - pts0[i - 1][1]) > 0.5).map((p) => [r2(p[0]), r2(p[1])]);
  if (pts.length < 2) return { blad: 'za krótka droga' };
  const pr = dokladnie ? { wezel: 1.5, krawedz: 1.5 } : {};
  const a = przyciagnij(stan, pts[0][0], pts[0][1], { ...pr, z: zA }), b = przyciagnij(stan, pts[pts.length - 1][0], pts[pts.length - 1][1], { ...pr, z: zB });
  pts[0] = [a.x, a.y]; pts[pts.length - 1] = [b.x, b.y];
  pts = bezSamoprzeciec(pts);
  if (zA === 0 && zB === 0) {
    for (const P of pierscienieStanu(stan)) {
      if (wElipsie(pts[0][0], pts[0][1], P, 2)) return { blad: 'początek drogi na wyspie' };
      const obw = obwodPierscienia(P.x, P.y, P.a, P.b, P.obrot, RONDA_BUDOWY.lukStopni);
      if (!pts.some((p) => wElipsie(p[0], p[1], P, 2)) && !pierwszePrzeciecie(pts, obw)) continue;
      const X = pierwszePrzeciecie(pts, obw);
      if (!X) return { blad: 'droga na wyspie' };
      const reszta = pts.slice(0, X.k);
      reszta.push([r2(X.x), r2(X.y)]);
      pts = reszta;
    }
  }
  let L = dlugoscL(pts);
  if (pts.length < 2 || L < PRZYCIAGANIE.minDroga) return { blad: 'za krótka droga' };
  const kol = kolizjaCytadeli(stan, pts, klasa);
  if (kol) return { blad: kol };
  // kikuty przy skrzyżowaniach w gruncie i nachylenie
  const adjS = sasiedztwoStanu(stan);
  const klasyPrzy = (s) => {
    if (s.wezel !== undefined) return adjS[s.wezel].length >= 2 ? [klasa, ...adjS[s.wezel].map((e) => stan.krawedzie[e].klasa)] : null;
    if (s.krawedz !== undefined) return [klasa, stan.krawedzie[s.krawedz].klasa];
    return null;
  };
  // przejście klas na styku z wolnym końcem drogi w gruncie innej klasy: płaski kikut nowej klasy na długość zwężenia
  // (przejście klas leży w gruncie, w jednym obrazie — bez skoku szerokości na styku z pochylnią)
  const przejscieKonca = (s) => {
    if (s.wezel === undefined || adjS[s.wezel].length !== 1) return 0;
    const kl = stan.krawedzie[adjS[s.wezel][0]].klasa;
    if (kl === klasa) return 0;
    const [w, sz] = polSzerokosci(kl) < polSzerokosci(klasa) ? [kl, klasa] : [klasa, kl];
    return Math.ceil(dlugoscPrzejscia(w, sz) + 8);
  };
  let s0 = 0, s1 = 0;
  if (zA !== zB) {
    const kA = zA === 0 ? klasyPrzy(a) : null, kB = zB === 0 ? klasyPrzy(b) : null;
    if (kA) s0 = dlugoscKikuta(kA); else if (zA === 0) s0 = przejscieKonca(a);
    if (kB) s1 = dlugoscKikuta(kB); else if (zB === 0) s1 = przejscieKonca(b);
    const potrzeba = s0 + s1 + Math.ceil(dlugoscZmianyZ(zB - zA, klasa));
    if (L < potrzeba - 0.5) {
      const proc = (v) => `${(Math.round(v * 1000) / 10).toString().replace('.', ',')}%`;
      const nach = Math.abs(zB - zA) / Math.max(1e-6, L - s0 - s1);
      const kik = s0 + s1 > 0 ? ` (z płaskim początkiem przy skrzyżowaniu: ${s0 + s1} m)` : '';
      return { blad: `za stromo: ${L - s0 - s1 > 1 ? proc(nach) : 'pion'} — zmiana poziomu o ${Math.abs(zB - zA)} m drogą klasy ${klasa} (najwięcej ${proc(nachylenieKlasy(klasa))}) potrzebuje co najmniej ${potrzeba} m${kik}` };
    }
    if (s0 > 0) pts = zPunktemNa(pts, s0);
    if (s1 > 0) { L = dlugoscL(pts); pts = zPunktemNa(pts, L - s1); }
  }
  const G = grafZeStanu(stan);
  G.poziomy = true;
  // narożnik zakrętu pod końcem (tylko na wysokości końca)
  const grupaLuku = (s, P, zk) => {
    if (s.krawedz !== undefined) { const k = stan.krawedzie[s.krawedz]; if (k.zakret) return k.zakret.join(','); }
    if (s.wezel !== undefined) {
      const ks = stan.krawedzie.filter((k) => k.a === s.wezel || k.b === s.wezel);
      if (ks.length && ks.every((k) => k.zakret && k.zakret.join(',') === ks[0].zakret.join(','))) return ks[0].zakret.join(',');
      return null;
    }
    const n = naroznikPod(widokNaWysokosci(stan, zk), P[0], P[1]);
    return n ? n.klucz : null;
  };
  for (const [i, sn, zk] of [[0, a, zA], [pts.length - 1, b, zB]]) {
    const kl = grupaLuku(sn, pts[i], zk);
    if (!kl) continue;
    const ids = G.krawedzie.filter((k) => !k.usunieta && k.zakret && k.zakret.join(',') === kl && Math.abs(zW(G.wezly[k.a]) - zk) < POZIOMY.tol).map((k) => k.id);
    const N = ids.length ? przywrocNaroznik(G, ids, G.sasiedztwo()) : -1;
    if (N >= 0) pts[i] = [G.wezly[N].x, G.wezly[N].y];
  }
  // wysokości punktów: płasko na kikutach, liniowo między nimi
  L = dlugoscL(pts);
  let zs = zLamanej(pts, zA, zB, s0, s1);
  if (mosty) { const m = mosty(pts, zs); if (m.blad) return { blad: m.blad }; pts = m.pts; zs = m.zs; }
  G.wstawLamana(pts, klasa, { zs });
  if (G._bladPoziomu) return { blad: G._bladPoziomu };
  normalizujDrogi(G, stan.cytadela);
  const wynik = stanZGrafu(G);
  return { stan: { wezly: wynik.wezly, krawedzie: wynik.krawedzie }, ramka: ramkaPunktow(pts) };
}
const dlugoscZmianyZ = (dz, klasa) => Math.abs(dz) / nachylenieKlasy(klasa);

/** Ramka punktów { x0, y0, x1, y1 }. */
export function ramkaPunktow(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1 };
}

/**
 * USUNIĘCIE DROGI: odcinek drogi (łańcuch krawędzi między skrzyżowaniami) pod punktem (x, y) w promieniu `maks`.
 * Krawędź pierścienia ronda usuwa całe rondo (pierścień i wyspę); początków drogi cytadeli nie da się zburzyć (wolny
 * początek po zburzeniu dołączonej drogi wraca na swoje miejsce). Zwraca { stan, ronda, ramka, blad? }.
 */
export function usunDroge(stan, x, y, maks = 40, { z } = {}) {
  const k = najblizszaKrawedz(stan, x, y, maks, filtrWysokosci(stan, x, y, z));
  if (!k) return { blad: 'brak drogi pod kursorem' };
  const kr = stan.krawedzie[k.id];
  if (kr.chroniona) return { blad: 'początków drogi cytadeli nie da się zburzyć' };
  let usun, ronda = stan.ronda || [];
  if (kr.pierscien) {
    usun = stan.krawedzie.map((q, i) => (q.pierscien === kr.pierscien ? i : -1)).filter((i) => i >= 0);
    ronda = ronda.filter((r) => r.id !== kr.pierscien);
  } else usun = lancuchKrawedzi(stan, k.id);
  const zbior = new Set(usun);
  const pkt = [];
  for (const i of usun) { const q = stan.krawedzie[i]; pkt.push([stan.wezly[q.a].x, stan.wezly[q.a].y], [stan.wezly[q.b].x, stan.wezly[q.b].y]); }
  const G = grafZeStanu(stan);
  for (const i of zbior) G.usunKrawedz(i);
  normalizujDrogi(G, stan.cytadela);
  const wynik = stanZGrafu(G);
  return { stan: { wezly: wynik.wezly, krawedzie: wynik.krawedzie }, ronda, ramka: ramkaPunktow(pkt) };
}

/**
 * Filtr krawędzi na wysokości `z` w rzucie punktu (± 1,5 m — wskazanie drogi myszą przy poziomach; bez `z` — null,
 * wszystkie krawędzie jak przed poziomami).
 */
function filtrWysokosci(stan, x, y, z) {
  if (z === undefined || z === null) return null;
  return (kr) => {
    const A = stan.wezly[kr.a], B = stan.wezly[kr.b];
    return Math.abs(zNaKrawedzi(stan.wezly, kr, rzutNaOdcinek(x, y, A.x, A.y, B.x, B.y).t) - z) <= 1.5;
  };
}

/** ZMIANA KLASY odcinka drogi pod punktem (bez pierścieni rond i początków cytadeli). Zwraca { stan, ramka, blad? }. */
export function zmienKlase(stan, x, y, klasa, maks = 40, { z } = {}) {
  if (!KLASY_BUDOWY.includes(klasa)) return { blad: `nieznana klasa drogi „${klasa}”` };
  const k = najblizszaKrawedz(stan, x, y, maks, filtrWysokosci(stan, x, y, z));
  if (!k) return { blad: 'brak drogi pod kursorem' };
  const kr = stan.krawedzie[k.id];
  if (kr.brama) return { blad: 'początek drogi cytadeli bierze klasę dołączonej drogi' };
  if (kr.chroniona || kr.pierscien) return { blad: 'pierścienia ronda nie zmienia się' };
  const lan = lancuchKrawedzi(stan, k.id);
  if (lan.every((i) => stan.krawedzie[i].klasa === klasa)) return { blad: 'droga ma już tę klasę' };
  const krawedzie = stan.krawedzie.map((q) => ({ ...q }));
  const pkt = [];
  for (const i of lan) { krawedzie[i].klasa = klasa; const q = krawedzie[i]; pkt.push([stan.wezly[q.a].x, stan.wezly[q.a].y], [stan.wezly[q.b].x, stan.wezly[q.b].y]); }
  const G = grafZeStanu({ wezly: stan.wezly, krawedzie });
  normalizujDrogi(G, stan.cytadela);
  const wynik = stanZGrafu(G);
  return { stan: { wezly: wynik.wezly, krawedzie: wynik.krawedzie }, ramka: ramkaPunktow(pkt) };
}

/**
 * RONDO GRACZA w (x, y): `ksztalt` 'kolo' | 'elipsa' (elipsa: dłuższa oś wzdłuż najszerszej drogi przy węźle pod
 * kursorem, inaczej `obrot`). Środek przyciąga się do skrzyżowania w promieniu 40 m. Drogi wewnątrz wyspy znikają,
 * drogi przecinające pierścień kończą się na nim (wloty). Zwraca { stan, rondo, ramka, blad? }.
 */
export function wstawRondo(stan, x, y, ksztalt = 'kolo', obrot = 0) {
  let cx = x, cy = y;
  // poziomy dróg: rondo tylko w gruncie — środek przyciąga się do skrzyżowania w gruncie, znikają tylko drogi w gruncie
  const wGruncie = (n) => !n.z;
  const w = najblizszyWezel(stan, x, y, 40, wGruncie);
  const adj = sasiedztwoStanu(stan);
  if (w && adj[w.id].length >= 3) { cx = stan.wezly[w.id].x; cy = stan.wezly[w.id].y; }
  const [a, b] = ksztalt === 'elipsa' ? RONDA_BUDOWY.elipsa : [RONDA_BUDOWY.kolo, RONDA_BUDOWY.kolo];
  let ob = obrot;
  if (ksztalt === 'elipsa' && w && adj[w.id].length) {
    const naj = adj[w.id].slice().sort((p, q) => polSzerokosci(stan.krawedzie[q].klasa) - polSzerokosci(stan.krawedzie[p].klasa) || p - q)[0];
    const kr = stan.krawedzie[naj], o = kr.a === w.id ? stan.wezly[kr.b] : stan.wezly[kr.a];
    ob = Math.atan2(o.y - cy, o.x - cx);
  }
  ob = r4(ob);
  const pas = polSzerokosci(RONDA_BUDOWY.klasa) * 2;
  const nowe = { x: r2(cx), y: r2(cy), a, b, obrot: ob };
  // nie na innym pierścieniu: odstęp osi
  for (const P of pierscienieStanu(stan)) {
    const d = Math.hypot(P.x - nowe.x, P.y - nowe.y);
    if (d < Math.max(P.a, P.b) + Math.max(a, b) + pas + 20) return { blad: 'za blisko innego ronda' };
  }
  const obw = obwodPierscienia(nowe.x, nowe.y, a, b, ob, RONDA_BUDOWY.lukStopni);
  const el = { x: nowe.x, y: nowe.y, a, b, obrot: ob };
  // nie na cokole cytadeli ani na początku drogi cytadeli (pierścień z chodnikiem 5 m od lica, początki poza pierścieniem)
  const c = stan.cytadela;
  if (c) {
    if (obw.some((p) => odlCokolu(c, p[0], p[1]) < pas / 2 + 5) || odlCokolu(c, nowe.x, nowe.y) < 0) return { blad: 'za blisko cytadeli' };
    for (const kr of stan.krawedzie) {
      if (!kr.brama) continue;
      const A = stan.wezly[kr.a], B = stan.wezly[kr.b];
      for (let q = 0; q <= 8; q++) {
        const px = A.x + ((B.x - A.x) * q) / 8, py = A.y + ((B.y - A.y) * q) / 8;
        if (wElipsie(px, py, el, -(pas / 2 + 2))) return { blad: 'rondo nie wejdzie na początek drogi cytadeli' };
      }
    }
  }
  const G = grafZeStanu(stan);
  // drogi w środku: krawędzie z oboma końcami w elipsie osi pierścienia − zapas wlotu
  for (const e of G.krawedzie) {
    if (e.usunieta || rodzajKrawedzi(G.wezly, e) !== 0) continue;
    const A = G.wezly[e.a], B = G.wezly[e.b];
    if (wElipsie(A.x, A.y, el, -1) && wElipsie(B.x, B.y, el, -1)) {
      if (e.chroniona) return { blad: 'rondo nie wejdzie na cytadelę' };
      G.usunKrawedz(e.id);
    }
  }
  const n0 = G.krawedzie.length;
  const seq = G.wstawLamana(obw, RONDA_BUDOWY.klasa, G.poziomy ? { zs: obw.map(() => 0) } : {});
  const id = `r${(stan.licznikRond || 0) + 1}`;
  // krawędzie pierścienia: między kolejnymi węzłami łamanej (kolejność wstawienia — wyspa po lewej)
  const naPierscieniu = new Set(seq);
  for (let k = n0; k < G.krawedzie.length; k++) {
    const e = G.krawedzie[k];
    if (e.usunieta) continue;
    if (naPierscieniu.has(e.a) && naPierscieniu.has(e.b) && e.klasa === RONDA_BUDOWY.klasa) {
      const A = G.wezly[e.a], B = G.wezly[e.b];
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
      if (!wElipsie(mx, my, el, 3) && wElipsie(mx, my, el, -3)) { e.pierscien = id; e.wyspa = 'L'; }
    }
  }
  // kawałki dróg wewnątrz wyspy (środek odcinka głębiej niż pół pasa) znikają
  for (const e of G.krawedzie) {
    if (e.usunieta || e.pierscien === id || rodzajKrawedzi(G.wezly, e) !== 0) continue;
    const A = G.wezly[e.a], B = G.wezly[e.b];
    if (wElipsie((A.x + B.x) / 2, (A.y + B.y) / 2, el, 2)) {
      if (e.chroniona) return { blad: 'rondo nie wejdzie na cytadelę' };
      G.usunKrawedz(e.id);
    }
  }
  normalizujDrogi(G, stan.cytadela);
  const wynik = stanZGrafu(G);
  const rondo = { id, typ: ksztalt === 'elipsa' ? 'elipsa' : 'kolo', ...nowe, pas };
  return {
    stan: { wezly: wynik.wezly, krawedzie: wynik.krawedzie }, rondo,
    ramka: { x0: nowe.x - Math.max(a, b) - 60, y0: nowe.y - Math.max(a, b) - 60, x1: nowe.x + Math.max(a, b) + 60, y1: nowe.y + Math.max(a, b) + 60 }
  };
}

// ------------------------------------------------------------------------------------------------ malowanie

/** Ustawia typ `typ` (null — czyści) na przedziale [t0, t1] listy przedziałów (posortowanej, rozłącznej). */
export function ustawPrzedzial(lista, t0, t1, typ) {
  const out = [];
  for (const [a, b, ty] of lista || []) {
    if (b <= t0 || a >= t1) { out.push([a, b, ty]); continue; }
    if (a < t0) out.push([a, t0, ty]);
    if (b > t1) out.push([t1, b, ty]);
  }
  if (typ) out.push([t0, t1, typ]);
  out.sort((p, q) => p[0] - q[0]);
  // scalenie sąsiednich tego samego typu, odrzucenie okruchów
  const sc = [];
  for (const p of out) {
    if (p[1] - p[0] < 1e-4) continue;
    const o = sc[sc.length - 1];
    if (o && o[2] === p[2] && p[0] - o[1] < 1e-4) o[1] = p[1];
    else sc.push([r4(p[0]), r4(p[1]), p[2]]);
  }
  return sc;
}
