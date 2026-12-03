// Generator statków 3D — pancerz: POLA płyty w rzucie (czysty moduł: bez three, bez DOM, działa w Node).
//
// Płyta pancerza to w rzucie z góry podział jej obrysu na POLA (panele) rozdzielone rowkami. Pole bywa wklęsłe
// (cięcie w kształcie L albo Z z odcinkiem 45°, pole z wyciętą kieszenią), a narzędzia brył (`geom/bryla.js`) budują
// tylko bryły WYPUKŁE — dlatego pole jest zbiorem wypukłych KAWAŁKÓW sklejonych SZWAMI:
//
//   Kawałek = { w, f, strona }
//     w      — wielokąt wypukły XY, obieg przeciwny do zegara,
//     f      — rodzaj KAŻDEJ krawędzi (f[i]: krawędź w[i] → w[i + 1]) — stałe KR,
//     strona — 0: część płaska płyty, 1: połać (za linią załamania); jedzie z kawałkiem przez wszystkie cięcia.
//
// Wszystkie operacje to przycięcia półpłaszczyznami z przenoszeniem rodzaju krawędzi, więc kawałek zostaje wypukły,
// a rodzaj krawędzi mówi budowniczemu bryły, co z nią zrobić: SZEW — nic (sąsiad tego samego pola: bez odsunięcia,
// bez fazy, ściana niewidoczna), ROWEK — odsunięcie o pół rowka i faza, krawędź płyty — okap i gruba faza…
//
// Skąd szwy: pole wklęsłe dzieli się półprostą DWUSIECZNĄ z każdego wierzchołka wklęsłego. Dwusieczna przechodzi
// przez punkt przecięcia obu odsuniętych krawędzi, więc po odsunięciu o pół rowka i po sfazowaniu kawałki po obu
// stronach szwu dalej schodzą się dokładnie (ten sam przekrój fazy) — szwu nie widać.

/** Rodzaje krawędzi kawałka. */
export const KR = Object.freeze({
  SZEW: 0,        // styk kawałków jednego pola (także linia załamania połaci) — niewidoczny
  ROWEK: 1,       // rowek między polami (linia podziału paneli)
  OBWODKA: 2,     // rowek obwódki: rama przy krawędzi płyty / wnętrze
  KIESZEN: 3,     // krawędź kieszeni wyciętej w polu
  ZEWN: 4,        // krawędź płyty zewnętrzna: okap, gruba faza, szczelina cienia pod spodem
  ROW: 5,         // krawędź płyty przy rowie: prosta ściana, widać warstwy
  STYK: 6,        // krawędź płyty przy sąsiedniej płycie: rowek styku
  NAKLADKA: 7,    // krawędź nakładki drugiej warstwy (własna faza)
});

const EPS = 1e-7;          // „punkt leży na prostej cięcia” (j.)
const EPS_KRAWEDZI = 1e-6; // krawędź krótsza znika
const EPS_POLA = 1e-6;     // kawałek o mniejszym polu znika

/** Pole ze znakiem wielokąta XY. */
function pole2(w) {
  let s = 0;
  for (let i = 0, n = w.length; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s * 0.5;
}

/**
 * Kawałek z wielokąta wypukłego.
 * @param {number[][]} w  wielokąt XY (obieg przeciwny do zegara)
 * @param {number | number[]} f  rodzaj wszystkich krawędzi albo tablica per krawędź
 * @param {number} [strona]
 */
export function kawalek(w, f, strona = 0) {
  if (!(w.length >= 3)) throw new Error('kawalek: wielokąt ma mniej niż 3 punkty');
  if (!(pole2(w) > 0)) throw new Error('kawalek: wielokąt o zerowym polu albo w obiegu zgodnym z zegarem');
  const ff = typeof f === 'number' ? w.map(() => f) : f.slice();
  if (ff.length !== w.length) throw new Error('kawalek: liczba rodzajów krawędzi inna niż liczba punktów');
  return { w: w.map((p) => [p[0], p[1]]), f: ff, strona };
}

/** Pole powierzchni kawałków. */
export function poleKawalkow(kawalki) {
  let s = 0;
  for (let i = 0; i < kawalki.length; i++) s += pole2(kawalki[i].w);
  return s;
}

/**
 * Przycięcie kawałka półpłaszczyzną: zostaje część nx·x + ny·y ≤ d; nowa krawędź (na prostej cięcia) dostaje rodzaj
 * `flaga`, pozostałe zachowują swój. (nx, ny) nie musi być jednostkowy.
 * @returns kawałek (ten sam obiekt, gdy cięcie go nie dotyka) albo null, gdy nic nie zostało
 */
export function przytnijKawalek(k, nx, ny, d, flaga) {
  const dl = Math.sqrt(nx * nx + ny * ny);
  if (!(dl > 0)) throw new Error('przytnijKawalek: zerowa normalna');
  nx /= dl; ny /= dl; d /= dl;
  const w = k.w, f = k.f, n = w.length;
  const ds = new Array(n);
  let dod = 0, uj = 0;
  for (let i = 0; i < n; i++) {
    let v = nx * w[i][0] + ny * w[i][1] - d;
    if (v > EPS) dod++; else if (v < -EPS) uj++; else v = 0;
    ds[i] = v;
  }
  if (dod === 0) return k;
  if (uj === 0) return null;
  const pw = [], pf = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = w[i], b = w[j], da = ds[i], db = ds[j];
    if (da <= 0) {
      if (db <= 0) { pw.push(a); pf.push(f[i]); }
      else if (da === 0) { pw.push(a); pf.push(flaga); }           // a na prostej, krawędź wychodzi: dalej idzie cięcie
      else {
        const t = da / (da - db);
        pw.push(a); pf.push(f[i]);
        pw.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); pf.push(flaga);
      }
    } else if (db < 0) {
      const t = da / (da - db);
      pw.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); pf.push(f[i]);
    }
  }
  return oczyscKawalek(pw, pf, k.strona);
}

/** Usuwa krawędzie zerowej długości; za mało punktów albo zerowe pole → null. */
function oczyscKawalek(pw, pf, strona) {
  const w = [], f = [];
  for (let i = 0, n = pw.length; i < n; i++) {
    const a = pw[i], b = pw[(i + 1) % n];
    if (Math.abs(a[0] - b[0]) < EPS_KRAWEDZI && Math.abs(a[1] - b[1]) < EPS_KRAWEDZI) continue;   // krawędź a → b znika
    w.push(a); f.push(pf[i]);
  }
  if (w.length < 3 || !(pole2(w) > EPS_POLA)) return null;
  return { w, f, strona };
}

/** Przycięcie listy kawałków półpłaszczyzną (zostaje n·p ≤ d). */
export function przytnij(kawalki, nx, ny, d, flaga) {
  const wy = [];
  for (let i = 0; i < kawalki.length; i++) {
    const k = przytnijKawalek(kawalki[i], nx, ny, d, flaga);
    if (k) wy.push(k);
  }
  return wy;
}

/**
 * Cięcie prostą n·p = d: [część n·p ≤ d, część n·p ≥ d]; krawędzie na prostej dostają `flaga`.
 * @returns {[object[], object[]]}
 */
export function tnijProsta(kawalki, nx, ny, d, flaga) {
  return [przytnij(kawalki, nx, ny, d, flaga), przytnij(kawalki, -nx, -ny, -d, flaga)];
}

function jedn(x, y) {
  const d = Math.sqrt(x * x + y * y);
  return d > 0 ? [x / d, y / d] : [0, 0];
}

/**
 * Cięcie ŁAMANĄ (linia podziału w kształcie L albo Z): pierwszy i ostatni odcinek biegną do nieskończoności.
 * Strona wklęsła przy załamaniu dzieli się szwem po dwusiecznej (patrz nagłówek), strona wypukła zostaje jednym
 * kawałkiem. Krawędzie na łamanej dostają `flaga`, na dwusiecznych — KR.SZEW.
 * @param {object[]} kawalki
 * @param {number[][]} punkty  łamana [[x, y], …] (≥ 2 punkty), kolejne odcinki pod kątem < 180°
 * @param {number} flaga
 * @returns {[object[], object[]]}  [po LEWEJ stronie kierunku łamanej, po PRAWEJ]
 */
export function tnijLamana(kawalki, punkty, flaga) {
  const m = punkty.length - 1;
  if (!(m >= 1)) throw new Error('tnijLamana: potrzeba co najmniej dwóch punktów');
  const kier = [];
  for (let j = 0; j < m; j++) {
    const k = jedn(punkty[j + 1][0] - punkty[j][0], punkty[j + 1][1] - punkty[j][1]);
    if (k[0] === 0 && k[1] === 0) throw new Error('tnijLamana: odcinek zerowej długości');
    kier.push(k);
  }
  // skręt w wierzchołku j (między odcinkiem j − 1 a j): > 0 w lewo
  const skret = [0];
  for (let j = 1; j < m; j++) skret.push(kier[j - 1][0] * kier[j][1] - kier[j - 1][1] * kier[j][0]);
  const strona = (znak) => {
    // znak +1: lewa (n = −lewa normalna → warunek „po lewej”: −l·p ≤ −l·p_j), wklęsła przy skręcie w PRAWO
    let wynik = [];
    let ja = 0;
    for (let j = 1; j <= m; j++) {
      const koniecGrupy = j === m || skret[j] * znak < -1e-12;
      if (!koniecGrupy) continue;
      let czesc = kawalki;
      for (let s = ja; s < j && czesc.length; s++) {
        const lx = -kier[s][1] * znak, ly = kier[s][0] * znak;             // normalna ku zachowanej stronie
        czesc = przytnij(czesc, -lx, -ly, -(lx * punkty[s][0] + ly * punkty[s][1]), flaga);
      }
      if (ja > 0 && czesc.length) {                                          // za dwusieczną w wierzchołku ja
        const t = jedn(kier[ja - 1][0] + kier[ja][0], kier[ja - 1][1] + kier[ja][1]);
        czesc = przytnij(czesc, -t[0], -t[1], -(t[0] * punkty[ja][0] + t[1] * punkty[ja][1]), KR.SZEW);
      }
      if (j < m && czesc.length) {                                           // przed dwusieczną w wierzchołku j
        const t = jedn(kier[j - 1][0] + kier[j][0], kier[j - 1][1] + kier[j][1]);
        czesc = przytnij(czesc, t[0], t[1], t[0] * punkty[j][0] + t[1] * punkty[j][1], KR.SZEW);
      }
      wynik = wynik.concat(czesc);
      ja = j;
    }
    return wynik;
  };
  return [strona(1), strona(-1)];
}

/**
 * Wycina z kawałków otwór o kształcie wielokąta WYPUKŁEGO (kieszeń): zostaje to, co na zewnątrz. Otoczenie otworu
 * dzieli się szwami po dwusiecznych jego naroży, więc każda krawędź przy otworze jest w całości rodzaju `flaga`.
 * @param {object[]} kawalki
 * @param {number[][]} otwor  wielokąt wypukły XY (obieg przeciwny do zegara)
 * @param {number} flaga
 */
export function wytnijOtwor(kawalki, otwor, flaga) {
  const n = otwor.length;
  const kier = [];
  for (let i = 0; i < n; i++) {
    const a = otwor[i], b = otwor[(i + 1) % n];
    kier.push(jedn(b[0] - a[0], b[1] - a[1]));
  }
  let wynik = [];
  for (let i = 0; i < n; i++) {
    const a = otwor[i], b = otwor[(i + 1) % n];
    const p = (i + n - 1) % n, q = (i + 1) % n;
    const nx = kier[i][1], ny = -kier[i][0];                                 // normalna na zewnątrz otworu
    let czesc = przytnij(kawalki, -nx, -ny, -(nx * a[0] + ny * a[1]), flaga);
    const ta = jedn(kier[p][0] + kier[i][0], kier[p][1] + kier[i][1]);
    if (czesc.length) czesc = przytnij(czesc, -ta[0], -ta[1], -(ta[0] * a[0] + ta[1] * a[1]), KR.SZEW);
    const tb = jedn(kier[i][0] + kier[q][0], kier[i][1] + kier[q][1]);
    if (czesc.length) czesc = przytnij(czesc, tb[0], tb[1], tb[0] * b[0] + tb[1] * b[1], KR.SZEW);
    wynik = wynik.concat(czesc);
  }
  return wynik;
}

/** Część wspólna kawałków z wielokątem wypukłym; nowe krawędzie dostają `flaga`. */
export function czescWspolna(kawalki, wielokat, flaga) {
  let czesc = kawalki;
  for (let i = 0, n = wielokat.length; i < n && czesc.length; i++) {
    const a = wielokat[i], b = wielokat[(i + 1) % n];
    const k = jedn(b[0] - a[0], b[1] - a[1]);
    czesc = przytnij(czesc, k[1], -k[0], k[1] * a[0] - k[0] * a[1], flaga);
  }
  return czesc;
}

/** Czy wielokąt wypukły leży CAŁY w zbiorze kawałków (rozłącznych). */
export function zawieraWielokat(kawalki, wielokat) {
  const p = pole2(wielokat);
  if (!(p > 0)) return false;
  let s = 0;
  const k0 = { w: wielokat, f: wielokat.map(() => 0), strona: 0 };
  for (let i = 0; i < kawalki.length; i++) {
    const c = czescWspolna([k0], kawalki[i].w, 0);
    if (c.length) s += pole2(c[0].w);
  }
  return s >= p * (1 - 1e-6) - 1e-6;
}

/** Czy wielokąt wypukły nachodzi na którykolwiek kawałek (pole części wspólnej > eps). */
export function nachodzi(kawalki, wielokat, eps = 1e-4) {
  const k0 = { w: wielokat, f: wielokat.map(() => 0), strona: 0 };
  for (let i = 0; i < kawalki.length; i++) {
    const c = czescWspolna([k0], kawalki[i].w, 0);
    if (c.length && pole2(c[0].w) > eps) return true;
  }
  return false;
}

/** Proste krawędzi wielokąta: [nx, ny, c] z normalną jednostkową na zewnątrz (wnętrze: n·p ≤ c). */
function linie(w) {
  const l = [];
  for (let i = 0, n = w.length; i < n; i++) {
    const a = w[i], b = w[(i + 1) % n];
    const k = jedn(b[0] - a[0], b[1] - a[1]);
    l.push([k[1], -k[0], k[1] * a[0] - k[0] * a[1]]);
  }
  return l;
}

/**
 * Rama płyty: pasy przy krawędziach obrysu (pas i = punkty, którym najbliżej do krawędzi i, nie dalej niż `szer`)
 * i wnętrze. Pasy stykają się szwami po dwusiecznych naroży; krawędź zewnętrzna pasa zachowuje rodzaj krawędzi
 * płyty, wewnętrzna i brzeg wnętrza dostają `flagaWewn` (rowek obwódki).
 * @param {number[][]} obrys   wielokąt wypukły XY
 * @param {number[]} flagi     rodzaj każdej krawędzi obrysu
 * @param {number} szer        szerokość ramy (j.)
 * @param {number} [flagaWewn]
 * @returns {{ paski: (object | null)[], wnetrze: object | null }}  paski[i] — pas krawędzi i (null, gdy zniknął)
 */
export function ramaObrysu(obrys, flagi, szer, flagaWewn = KR.OBWODKA) {
  const L = linie(obrys);
  const baza = kawalek(obrys, flagi);
  const paski = [];
  for (let i = 0; i < L.length; i++) {
    const li = L[i];
    // d_i = c_i − n_i·p ≤ szer
    let k = przytnijKawalek(baza, -li[0], -li[1], szer - li[2], flagaWewn);
    for (let j = 0; j < L.length && k; j++) {
      if (j === i) continue;
      const lj = L[j];
      const ax = lj[0] - li[0], ay = lj[1] - li[1];
      if (ax * ax + ay * ay < 1e-18) continue;                              // krawędzie równoległe o tym samym zwrocie
      k = przytnijKawalek(k, ax, ay, lj[2] - li[2], KR.SZEW);               // d_i ≤ d_j
    }
    paski.push(k);
  }
  let wn = baza;
  for (let j = 0; j < L.length && wn; j++) wn = przytnijKawalek(wn, L[j][0], L[j][1], L[j][2] - szer, flagaWewn);
  if (wn) wn = { w: wn.w, f: wn.w.map(() => flagaWewn), strona: wn.strona };
  return { paski, wnetrze: wn };
}

/**
 * Pasy przy wybranych krawędziach kawałka (np. falc wokół nakładki): pas krawędzi i = punkty kawałka nie dalej niż
 * `szer` od niej i bliżej niej niż innych wybranych krawędzi (styk pasów po dwusiecznej — szew).
 * @param {object} k
 * @param {(rodzaj: number) => boolean} czy  które krawędzie dostają pas
 * @param {number} szer
 * @param {number} [flagaWewn]  rodzaj krawędzi wewnętrznej pasa (domyślnie szew — pas chowa się pod czymś)
 * @returns {object[]}
 */
export function paskiKrawedzi(k, czy, szer, flagaWewn = KR.SZEW) {
  const L = linie(k.w);
  const wy = [];
  for (let i = 0; i < L.length; i++) {
    if (!czy(k.f[i])) continue;
    const li = L[i];
    let t = przytnijKawalek(k, -li[0], -li[1], szer - li[2], flagaWewn);
    for (let j = 0; j < L.length && t; j++) {
      if (j === i || !czy(k.f[j])) continue;
      const lj = L[j];
      const ax = lj[0] - li[0], ay = lj[1] - li[1];
      if (ax * ax + ay * ay < 1e-18) continue;
      t = przytnijKawalek(t, ax, ay, lj[2] - li[2], KR.SZEW);
    }
    if (t) wy.push(t);
  }
  return wy;
}

/**
 * Odsunięcie krawędzi kawałka do środka: `odl(rodzaj, indeksKrawedzi)` → odległość (0 = bez zmian). Nowa krawędź
 * zachowuje rodzaj krawędzi, z której powstała; krawędzie, które przy odsuwaniu znikają, znikają poprawnie.
 * @returns kawałek albo null
 */
export function odsunKawalek(k, odl) {
  const L = linie(k.w);
  let t = k;
  for (let i = 0; i < L.length && t; i++) {
    const d = odl(k.f[i], i);
    if (!(d > 0)) continue;
    t = przytnijKawalek(t, L[i][0], L[i][1], L[i][2] - d, k.f[i]);
  }
  return t;
}

/** Krawędzie kawałków spełniające `czy(rodzaj, indeks)`: prosta, odcinek, rodzaj i kawałek-właściciel. */
function krawedziePola(kawalki, czy) {
  const E = [];
  for (const k of kawalki) {
    const L = linie(k.w);
    for (let i = 0; i < L.length; i++) {
      const wart = czy(k.f[i], i);
      if (!wart) continue;
      const a = k.w[i], b = k.w[(i + 1) % k.w.length];
      E.push({ nx: L[i][0], ny: L[i][1], c: L[i][2], f: k.f[i], k, ax: a[0], ay: a[1], dl: Math.hypot(b[0] - a[0], b[1] - a[1]), wart });
    }
  }
  return E;
}

/**
 * Czy kawałek leży PRZY krawędzi e innego kawałka tego samego pola: cały po jej wewnętrznej stronie i z wierzchołkiem
 * nie dalej niż `zasieg` od jej odcinka. (Przy narożu wklęsłym pola sąsiad za szwem-dwusieczną wychodzi poza prostą
 * krawędzi — nie leży przy niej.)
 */
function dotyka(k, e, zasieg = 0) {
  let na = false;
  for (let i = 0; i < k.w.length; i++) {
    const p = k.w[i];
    const d = e.nx * p[0] + e.ny * p[1] - e.c;
    if (d > 1e-6) return false;
    if (d > -zasieg - 1e-6) {
      const t = -(p[0] - e.ax) * e.ny + (p[1] - e.ay) * e.nx;            // droga wzdłuż krawędzi (kierunek = (−ny, nx))
      if (t > -1e-6 && t < e.dl + 1e-6) na = true;
    }
  }
  return na;
}

/**
 * Odsunięcie krawędzi POLA (zbioru kawałków): jak `odsunKawalek`, ale kawałek jest przycinany także odsuniętą
 * krawędzią SĄSIADA, gdy leży przy niej bliżej niż odsunięcie. Bez tego klin między dwoma szwami zbiegającymi się
 * na brzegu pola (styk samym wierzchołkiem) albo kawałek za wąskim paskiem przy rowku (pasek znika cały) zostaje
 * nieodsunięty: jego czubek wystaje w rowek albo poza cofniętą płytę.
 * @returns {(object | null)[]}  kawałki w kolejności wejścia (null — kawałek zniknął); pola własne kawałka (`malowany`) zostają
 */
export function odsunPole(kawalki, odl) {
  const E = krawedziePola(kawalki, (f, i) => { const d = odl(f, i); return d > 0 ? d : 0; });
  const wy = [];
  for (const k of kawalki) {
    let t = k;
    for (let i = 0; i < E.length && t; i++) {
      const e = E[i];
      if (e.k !== k && !dotyka(k, e, e.wart)) continue;
      t = przytnijKawalek(t, e.nx, e.ny, e.c - e.wart, e.f);
    }
    wy.push(t && t !== k ? { ...k, w: t.w, f: t.f } : t);
  }
  return wy;
}

/**
 * Pasy przy wybranych krawędziach POLA (jak `paskiKrawedzi`, z kawałkami sąsiadów leżącymi w zasięgu pasa).
 * @returns {object[]}
 */
export function paskiPola(kawalki, czy, szer, flagaWewn = KR.SZEW) {
  const E = krawedziePola(kawalki, (f) => czy(f));
  const wy = [];
  for (const k of kawalki) {
    const moje = [];
    for (const e of E) {
      if (e.k !== k && !dotyka(k, e, szer)) continue;
      if (moje.some((g) => Math.abs(g.nx - e.nx) + Math.abs(g.ny - e.ny) < 1e-9 && Math.abs(g.c - e.c) < 1e-7)) continue;   // ta sama prosta
      moje.push(e);
    }
    for (const e of moje) {
      let t = przytnijKawalek(k, -e.nx, -e.ny, szer - e.c, flagaWewn);
      for (let j = 0; j < moje.length && t; j++) {
        const g = moje[j];
        if (g === e) continue;
        const ax = g.nx - e.nx, ay = g.ny - e.ny;
        if (ax * ax + ay * ay < 1e-18) continue;
        t = przytnijKawalek(t, ax, ay, g.c - e.c, KR.SZEW);
      }
      if (t) wy.push(t === k ? k : { ...k, w: t.w, f: t.f });
    }
  }
  return wy;
}

/**
 * Proste BRZEGU pola widziane z każdego kawałka: krawędzie własne (poza szwami) i krawędzie sąsiadów, przy których
 * kawałek leży bliżej niż `zasieg`. Z nich pisarz siatki liczy odległość od krawędzi pola (brud i przetarcia brzegu
 * w materiale) — ta sama prosta po obu stronach szwu, więc odległość jest ciągła przez szew.
 * @returns {number[][][]}  dla każdego kawałka lista prostych [nx, ny, c] (normalna na zewnątrz; wnętrze n·p ≤ c)
 */
export function brzegPola(kawalki, zasieg) {
  const E = krawedziePola(kawalki, (f) => f !== KR.SZEW);
  return kawalki.map((k) => {
    const proste = [];
    for (const e of E) {
      if (e.k !== k && !dotyka(k, e, zasieg)) continue;
      if (proste.some((g) => Math.abs(g[0] - e.nx) + Math.abs(g[1] - e.ny) < 1e-9 && Math.abs(g[2] - e.c) < 1e-7)) continue;
      proste.push([e.nx, e.ny, e.c]);
    }
    return proste;
  });
}

/** Pudło kawałków w układzie (os u, oś v = u obrócona o +90°): { u0, u1, v0, v1 }. */
export function pudloUV(kawalki, os) {
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < kawalki.length; i++) {
    const w = kawalki[i].w;
    for (let j = 0; j < w.length; j++) {
      const u = w[j][0] * os[0] + w[j][1] * os[1], v = -w[j][0] * os[1] + w[j][1] * os[0];
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
  }
  return { u0, u1, v0, v1 };
}
