// PODGLĄD ŚWIATEŁ OKRĘTÓW: zamrożona kopia dawnych świateł nowej gry (commit 4e9c945b) do porównania „nowe / stare” w
// dema/swiatla-okretow.html. Gra tego nie ładuje. Nie poprawiać; znika razem z wyborem „stare” po decyzji użytkownika.
// ============================================================
// MIEJSCA ŚWIATEŁ NA OKRĘCIE NOWEJ GRY (moduł czysty: bez three i DOM): para reflektorów na dziobie, reflektor dziobowy i sześć
// lamp nawigacyjnych (dziób, najszersze miejsce, rufa; +y to lewa burta — czerwona, −y prawa — zielona, reguła
// `swiatla-nawigacyjne`). Raz na model, w pozycji spoczynkowej (rama P0, jak `positionGeometry` płyt).
//
// Najpierw lampy, które model już ma: wyspy trójkątów materiałów-lamp (jeden obiekt GLB trzyma nieraz kilkanaście lamp, więc
// środek obiektu wypadałby między nimi). Reflektorem zostaje biała lampa, przed którą nie ma własnego kadłuba (inaczej snop
// zalewa pokład), a czerwona i zielona — lampą nawigacyjną, gdy leży blisko swojego miejsca przy burcie. Gdy takiej nie ma,
// miejsce daje obrys z mapy wysokości modelu, a obiekt (płyta, z którą światło jedzie i ginie) — najbliższe pudło trafień.
// ============================================================

/** Dobór miejsc: ułamki długości kadłuba, kąty w stopniach. */
export const GNIAZDA = Object.freeze({
  dziob: 0.035,          // przód „na dziobie”: nie dalej niż tyle od najdalszego punktu
  rozstaw: 0.72,         // para przy tylu szerokości dziobu
  najwezej: 0.012,       // para nie bliżej osi kadłuba niż tyle długości (ostry dziób)
  strefaLampy: 0.12,     // biała lampa modelu liczy się tylko w tylu od dziobu
  blisko: 0.13,          // lampa barwna modelu najdalej od wzorcowego miejsca
  dziobNav: 0.05, rufaNav: 0.05,
  katDol: 13, katGora: 9 // wolne pole przed reflektorem (snop reflektora z pochyleniem)
});
const BIALE = new Set(['lampaBiala', 'Mars • bialy']);
const CZERWONE = new Set(['lampaCzerwona', 'Mars • led']);
const ZIELONE = new Set(['lampaZielona']);
const TG = (k) => Math.tan(k * Math.PI / 180);

/** Wyspy (spójne kawałki) trójkątów materiałów z `nazwy`: [{ obj, x, y, z, nx, ny, nz, rozm }]. `ukryte` — obiekty bez obrazu. */
export function wyspyLamp(partie, nazwy, ukryte = null) {
  const out = [];
  for (const P of partie) {
    if (!nazwy.has(P.material?.name || '') || !P.idx) continue;
    const n = P.pos.length / 3, rodzic = Int32Array.from({ length: n }, (_, i) => i), klucze = new Map();
    const korzen = (i) => { while (rodzic[i] !== i) { rodzic[i] = rodzic[rodzic[i]]; i = rodzic[i]; } return i; };
    const polacz = (a, b) => { const x = korzen(a), y = korzen(b); if (x !== y) rodzic[y] = x; };
    for (let i = 0; i < n; i++) {
      const k = `${P.obj[i]}|${Math.round(P.pos[i * 3] * 20)}|${Math.round(P.pos[i * 3 + 1] * 20)}|${Math.round(P.pos[i * 3 + 2] * 20)}`, j = klucze.get(k);
      if (j === undefined) klucze.set(k, i); else polacz(j, i);
    }
    for (let t = 0; t < P.idx.length; t += 3) { polacz(P.idx[t], P.idx[t + 1]); polacz(P.idx[t], P.idx[t + 2]); }
    const wyspy = new Map();
    for (let t = 0; t < P.idx.length; t++) {
      const i = P.idx[t], o = P.obj[i];
      if (ukryte && ukryte.has(o)) continue;
      const r = korzen(i);
      let w = wyspy.get(r);
      if (!w) wyspy.set(r, w = { obj: o, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], n: [0, 0, 0] });
      for (let q = 0; q < 3; q++) {
        const v = P.pos[i * 3 + q];
        if (v < w.lo[q]) w.lo[q] = v;
        if (v > w.hi[q]) w.hi[q] = v;
        w.n[q] += P.nor ? P.nor[i * 3 + q] : 0;
      }
    }
    for (const w of wyspy.values()) {
      const dx = w.hi[0] - w.lo[0], dy = w.hi[1] - w.lo[1], dz = w.hi[2] - w.lo[2], l = Math.sqrt(w.n[0] ** 2 + w.n[1] ** 2 + w.n[2] ** 2) || 1;
      out.push({ obj: w.obj, x: (w.lo[0] + w.hi[0]) / 2, y: (w.lo[1] + w.hi[1]) / 2, z: (w.lo[2] + w.hi[2]) / 2,
        nx: w.n[0] / l, ny: w.n[1] / l, nz: w.n[2] / l, rozm: Math.sqrt(dx * dx + dy * dy + dz * dz) });
    }
  }
  return out;
}

/** Lampa: zawsze ten sam kształt obiektu, bo klatka czyta setki lamp, a V8 przy różnych kształtach pakuje każdą odczytaną liczbę. */
const gniazdo = (x, y, z, obj, wlasna, burta = 0, miejsce = '') => ({ x, y, z, obj, burta, miejsce, wlasna });

const pelna = (m, ix, iy) => ix >= 0 && iy >= 0 && ix < m.W && iy < m.H && Number.isFinite(m.top[iy * m.W + ix]);
const wiersz = (m, y) => Math.round((y - m.y0) / m.cell);

/** Przód (`znak` 1) albo tył (−1) kadłuba przy `y`: { x, dol, gora } najdalszej pełnej kolumny mapy, null — nic tam nie ma. */
export function skrajKadluba(m, y, znak = 1) {
  const iy = wiersz(m, y);
  for (let k = 0; k < m.W; k++) {
    const ix = znak > 0 ? m.W - 1 - k : k;
    if (pelna(m, ix, iy)) return { x: m.x0 + ix * m.cell, dol: m.bot[iy * m.W + ix], gora: m.top[iy * m.W + ix] };
  }
  return null;
}
/** Burta (`znak` 1: +y) przy `x`: { y, dol, gora } albo null. */
export function burtaKadluba(m, x, znak) {
  const ix = Math.round((x - m.x0) / m.cell);
  for (let k = 0; k < m.H; k++) {
    const iy = znak > 0 ? m.H - 1 - k : k;
    if (pelna(m, ix, iy)) return { y: m.y0 + iy * m.cell, dol: m.bot[iy * m.W + ix], gora: m.top[iy * m.W + ix] };
  }
  return null;
}

/**
 * Czy przed punktem (x, y, z) w kierunku `az` [rad, 0 — dziób] pole snopu jest puste: żadna kolumna kadłuba nie wchodzi między
 * płaszczyzny opadającą pod `katDol` i wznoszącą pod `katGora`. Trzy promienie w poprzek snopu.
 */
export function wolnePole(m, x, y, z, az = 0, dol = GNIAZDA.katDol, gora = GNIAZDA.katGora) {
  const td = TG(dol), tg = TG(gora), dl = (m.W + m.H) * m.cell;
  for (const bok of [-0.16, 0, 0.16]) {
    const c = Math.cos(az + bok), s = Math.sin(az + bok);
    for (let d = m.cell * 1.5; d < dl; d += m.cell * 0.5) {
      const ix = Math.round((x + c * d - m.x0) / m.cell), iy = Math.round((y + s * d - m.y0) / m.cell);
      if (!pelna(m, ix, iy)) continue;
      const p = iy * m.W + ix;
      if (m.top[p] > z - d * td && m.bot[p] < z + d * tg) return false;
    }
  }
  return true;
}

/** Obiekt modelu najbliżej punktu (pudła `trafienia.aabb`, 6 liczb na obiekt; przy remisie mniejszy). */
export function obiektPrzy(d, x, y, z, ukryte = null) {
  const A = d.glb.trafienia.aabb, n = d.M.n;
  let naj = 0, najD = Infinity;
  for (let o = 0; o < n; o++) {
    if (ukryte && ukryte.has(o)) continue;
    const b = o * 6;
    if (!(A[b] <= A[b + 3])) continue;
    const dx = Math.max(A[b] - x, 0, x - A[b + 3]), dy = Math.max(A[b + 1] - y, 0, y - A[b + 4]), dz = Math.max(A[b + 2] - z, 0, z - A[b + 5]);
    const D = dx * dx + dy * dy + dz * dz + 1e-6 * ((A[b + 3] - A[b]) + (A[b + 4] - A[b + 1]) + (A[b + 5] - A[b + 2]));
    if (D < najD) { najD = D; naj = o; }
  }
  return naj;
}

/** Oś symetrii modelu: rama P0 stoi w środku masy, a ten leży czasem parę jednostek obok osi kadłuba. */
const osModelu = (d) => -(d.com?.[1] || 0);

/**
 * Miejsce lampy na przedniej krawędzi przy `y`: x przed każdą częścią dziobu, która weszłaby w snop. `stromo` — o ile j. w przód
 * może wystawać część odległa w bok o 1 j. (ctg połowy kąta snopu). `luka` — ile lampa stoi przed własnym wierszem mapy.
 */
function przedDziobem(m, przody, iy, stromo) {
  let x = przody[iy];
  for (let k = 0; k < m.H; k++) { const q = przody[k] - stromo * Math.abs(k - iy) * m.cell; if (q > x) x = q; }
  return { x: x + m.cell * 0.5, luka: x - przody[iy] };
}

/** Para reflektorów i reflektor dziobowy. */
function reflektory(d, biale, dl, ukryte) {
  const m = d.mapa, os = osModelu(d), przody = new Float64Array(m.H).fill(-Infinity);
  let x1 = -Infinity;
  for (let iy = 0; iy < m.H; iy++) { const s = skrajKadluba(m, m.y0 + iy * m.cell); if (s) { przody[iy] = s.x; if (s.x > x1) x1 = s.x; } }
  let polDziobu = 0;
  for (let iy = 0; iy < m.H; iy++) if (przody[iy] >= x1 - GNIAZDA.dziob * dl) polDziobu = Math.max(polDziobu, Math.abs(m.y0 + iy * m.cell - os));
  const yw = Math.max(GNIAZDA.najwezej * dl, GNIAZDA.rozstaw * polDziobu);
  const zMapy = (iy, x, y = m.y0 + iy * m.cell) => { const p = skrajKadluba(m, y) || skrajKadluba(m, m.y0 + iy * m.cell), z = (p.dol + p.gora) / 2; return gniazdo(x, y, z, obiektPrzy(d, p.x, y, z, ukryte), false); };
  // z obrysu: ta sama odległość od osi i ten sam x po obu burtach
  const zObrysu = () => {
    let najA = 0, najK = Infinity, xN = 0;
    for (let a = GNIAZDA.najwezej * dl * 0.6; a < m.H * m.cell; a += m.cell * 0.5) {
      const l = wiersz(m, os + a), p = wiersz(m, os - a);
      if (l >= m.H || p < 0) break;
      const przod = Math.min(przody[l], przody[p]);
      if (przod < x1 - GNIAZDA.strefaLampy * dl) continue;
      const L = przedDziobem(m, przody, l, 3.5), P = przedDziobem(m, przody, p, 3.5), k = Math.abs(a - yw) + 0.5 * (x1 - przod) + 2 * Math.max(L.luka, P.luka);
      if (k < najK) { najK = k; najA = a; xN = Math.max(L.x, P.x); }
    }
    if (najK === Infinity) { najA = m.cell * 0.5; xN = x1 + m.cell * 0.5; }
    return [zMapy(przody.indexOf(x1), xN, os + najA), zMapy(przody.indexOf(x1), xN, os - najA)];
  };
  const zModelu = (znak) => {
    let naj = null, najK = Infinity;
    for (const l of biale) {
      const y = (l.y - os) * znak;
      if (y < GNIAZDA.najwezej * dl * 0.6 || l.x < x1 - GNIAZDA.strefaLampy * dl) continue;
      const k = Math.abs(y - yw) + 0.5 * (x1 - l.x);
      if (k < najK && wolnePole(m, l.x, l.y, l.z)) { najK = k; naj = l; }
    }
    return naj && gniazdo(naj.x + Math.max(0.3, 0.1 * naj.rozm), naj.y, naj.z, naj.obj, true);
  };
  // lampy modelu tylko parą po obu burtach: jedna z modelu i druga z obrysu wyglądałyby jak zgaszony reflektor
  const L = zModelu(1), P = zModelu(-1), para = L && P && rowne(L, P, os, dl) ? [L, P] : zObrysu();
  // reflektor dziobowy obraca się o ±60°, więc przed nim i po bokach nie może wystawać żadna część dziobu
  let iyD = -1, kD = Infinity, xD = 0;
  for (let iy = 0; iy < m.H; iy++) {
    if (przody[iy] < x1 - GNIAZDA.strefaLampy * dl) continue;
    const p = przedDziobem(m, przody, iy, 0.4), k = p.luka * 2 + 0.15 * Math.abs(m.y0 + iy * m.cell - os) + 0.3 * (x1 - przody[iy]);
    if (k < kD) { kD = k; iyD = iy; xD = p.x; }
  }
  return { para, dziobowy: zMapy(iyD, xD) };
}

/** Czy lampy lewa i prawa stoją naprzeciw siebie (względem osi kadłuba). */
const rowne = (L, P, os, dl) => Math.abs(L.x - P.x) < 0.02 * dl && Math.abs((L.y - os) + (P.y - os)) < 0.02 * dl && Math.abs(L.z - P.z) < 0.02 * dl;

/** Sześć lamp nawigacyjnych: dziób L / P, najszersze L / P, rufa L / P. */
function nawigacyjne(d, czerwone, zielone, dl, ukryte) {
  const m = d.mapa, o = d.obrys, os = osModelu(d), out = [];
  // najszersze miejsce: środek odcinka, na którym burta trzyma pełną szerokość
  let naj = 0;
  const pol = new Float64Array(m.W);
  for (let ix = 0; ix < m.W; ix++) {
    const L = burtaKadluba(m, m.x0 + ix * m.cell, 1), P = burtaKadluba(m, m.x0 + ix * m.cell, -1);
    pol[ix] = L && P ? Math.min(L.y - os, os - P.y) : 0;
    if (pol[ix] > naj) naj = pol[ix];
  }
  const szerokie = [];
  for (let ix = 0; ix < m.W; ix++) if (pol[ix] >= naj - m.cell * 1.01) szerokie.push(m.x0 + ix * m.cell);
  const xSrodka = szerokie[szerokie.length >> 1] ?? 0;
  const uzyte = new Set();
  for (const miejsce of ['dziob', 'srodek', 'rufa']) {
    const x0 = miejsce === 'dziob' ? o.x1 - GNIAZDA.dziobNav * dl : miejsce === 'rufa' ? o.x0 + GNIAZDA.rufaNav * dl : xSrodka;
    let x = x0, L = null, P = null;
    // przy rozwidlonym dziobie i rufie pierwsza pełna kolumna w stronę śródokręcia
    for (let k = 0; k < m.W && !(L && P); k++) {
      x = x0 + (miejsce === 'dziob' ? -k : k) * m.cell;
      L = burtaKadluba(m, x, 1); P = burtaKadluba(m, x, -1);
      if (L && P && !(L.y > os && P.y < os)) L = P = null;
    }
    const wzor = [1, -1].map((znak) => { const b = (znak > 0 ? L : P) || { y: os + znak * m.cell, gora: 0 }; return { x, y: b.y, z: b.gora, znak }; });
    const lampy = wzor.map((W) => {
      let l = null, D0 = (GNIAZDA.blisko * dl) ** 2;
      for (const q of W.znak > 0 ? czerwone : zielone) {
        if (uzyte.has(q) || (q.y - os) * W.znak < 0.6 * Math.abs(W.y - os)) continue;
        const D = (q.x - W.x) ** 2 + (q.y - W.y) ** 2 + (q.z - W.z) ** 2;
        if (D < D0) { D0 = D; l = q; }
      }
      return l;
    });
    const zModelu = lampy[0] && lampy[1] && rowne(lampy[0], lampy[1], os, dl);
    wzor.forEach((W, i) => {
      const l = lampy[i];
      if (zModelu) { uzyte.add(l); out.push(gniazdo(l.x, l.y, l.z, l.obj, true, W.znak, miejsce)); }
      else out.push(gniazdo(W.x, W.y + W.znak * 0.002 * dl, W.z + 0.002 * dl, obiektPrzy(d, W.x, W.y, W.z, ukryte), false, W.znak, miejsce));
    });
  }
  return out;
}

/**
 * Miejsca świateł modelu `d` (dane z `daneModelu`): { dl, promien, para: [2], dziobowy, nav: [6] }, każde { x, y, z, obj, wlasna }.
 * `ukryte` — Set obiektów bez obrazu (wieże zastąpione modelem broni).
 */
export function gniazdaSwiatel(d, ukryte = null) {
  const dl = d.obrys.x1 - d.obrys.x0, P = d.glb.partie;
  const r = reflektory(d, wyspyLamp(P, BIALE, ukryte), dl, ukryte);
  return { dl, promien: d.promien || dl / 2, para: r.para, dziobowy: r.dziobowy, nav: nawigacyjne(d, wyspyLamp(P, CZERWONE, ukryte), wyspyLamp(P, ZIELONE, ukryte), dl, ukryte) };
}
