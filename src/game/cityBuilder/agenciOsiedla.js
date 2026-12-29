// City builder — AGENCI, OSIEDLA: droga między garażem albo drzwiami a ulicą. Czysty JS, bez three, DOM i Math.random.
//
// Sieć wewnętrzną strefy buduje `drogiOsiedli.js`: drogi, ścieżki, wjazdy z ulicy, garaż (`auto`) i drzwi każdego budynku. Tu powstaje z niej
// TOR: najkrótsza droga prawą stroną, z zaokrąglonymi rogami, od budynku do wjazdu albo z powrotem. Ruch w osiedlu jest mały, dlatego auto
// nie ma tu pasów ani skrzyżowań: jedzie po torze i ustawia się w kolejce przed wyjazdem na ulicę (`agenciMiasta.js`).
import { dojscie } from './agenciSiec.js';
import { AGENCI } from './agenciLiczby.js';
import { odPrzodu, zakretOsiedla } from './agenciKola.js';

const C = AGENCI.osiedle;

/** Sieć strefy `D` (`drogiOsiedla`) podłączona do pasów ulic `S`. */
export function utworzOsiedle(D, S) {
  const przy = D.wezly.map(() => []);
  D.odcinki.forEach((o, nr) => { przy[o.a].push(nr, o.b); if (o.b !== o.a) przy[o.b].push(nr, o.a); });
  const kum = D.odcinki.map((o) => { const c = [0]; for (let i = 1; i < o.pkt.length; i++) c.push(c[i - 1] + Math.sqrt((o.pkt[i][0] - o.pkt[i - 1][0]) ** 2 + (o.pkt[i][1] - o.pkt[i - 1][1]) ** 2)); return c; });
  return { D, przy, kum, wjazdy: D.wjazdy.map((w, nr) => ({ nr, wezel: w.wezel, rodzaj: w.rodzaj, doj: dojscie(S, w.e, w.t, w.lewa) })), auto: new Map(), drzwi: new Map(), podjazdy: null };
}

/** Odsunięcie w prawo od osi odcinka [m]: auto na swojej połowie jezdni, pieszy na chodniku; wąski podjazd i ścieżka — środkiem. */
const odOsi = (o, auto) => (auto ? (o.szer >= 4.5 ? o.szer / 4 : 0) : o.rodzaj === 'droga' && o.chodnik > 0.4 ? (o.szer + o.chodnik) / 2 : 0);
const dlugosc = (O, nr) => O.kum[nr][O.kum[nr].length - 1];

/** Najkrótsze drogi z miejsca `p` = { odc, s } do wszystkich węzłów; auto jedzie tylko drogami, a jednokierunkową tylko zgodnie z nią. */
function odMiejsca(O, p, auto, doUlicy) {
  const { D, przy } = O, n = D.wezly.length, T = new Float64Array(n).fill(Infinity), skad = new Int32Array(n).fill(-1), start = new Uint8Array(n), byl = new Uint8Array(n);
  const wolno = (o, zA) => !auto || (o.rodzaj === 'droga' && (!o.jedno || zA === doUlicy));
  const o = D.odcinki[p.odc], dl = dlugosc(O, p.odc);
  if (wolno(o, false)) { T[o.a] = p.s; skad[o.a] = p.odc * 2 + 1; start[o.a] = 1; }
  if (wolno(o, true) && dl - p.s < T[o.b]) { T[o.b] = dl - p.s; skad[o.b] = p.odc * 2; start[o.b] = 1; }
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!byl[i] && T[i] < Infinity && (u < 0 || T[i] < T[u])) u = i;
    if (u < 0) return { T, skad, start };
    byl[u] = 1;
    const l = przy[u];
    for (let q = 0; q < l.length; q += 2) {
      const nr = l[q], v = l[q + 1], k = D.odcinki[nr], zA = k.a === u;
      if (!wolno(k, zA)) continue;
      const d = T[u] + dlugosc(O, nr);
      if (d < T[v] - 1e-9) { T[v] = d; skad[v] = nr * 2 + (zA ? 0 : 1); start[v] = 0; }
    }
  }
}
/** Kawałki odcinków od miejsca `p` do węzła `w` w kolejności marszu: [{ nr, od, doo }] (metry od początku odcinka). */
function doWezla(O, p, R, w) {
  const out = [];
  for (let v = w, i = 0; i < 400; i++) {
    const k = R.skad[v], nr = k >> 1, wstecz = k & 1, o = O.D.odcinki[nr], L = dlugosc(O, nr);
    if (R.start[v]) { out.push({ nr, od: p.s, doo: wstecz ? 0 : L }); break; }
    out.push({ nr, od: wstecz ? L : 0, doo: wstecz ? 0 : L });
    v = wstecz ? o.b : o.a;
  }
  return out.reverse();
}
const punkt = (O, nr, s) => { const c = O.kum[nr], P = O.D.odcinki[nr].pkt; let i = 1; while (i < c.length - 1 && c[i] < s) i++; const l = c[i] - c[i - 1] || 1, t = Math.max(0, Math.min(1, (s - c[i - 1]) / l)); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]; };
/** Punkty kawałka drogi od `od` do `doo`. */
function lamana(O, { nr, od, doo }) {
  const c = O.kum[nr], P = O.D.odcinki[nr].pkt, out = [punkt(O, nr, od)];
  if (doo >= od) { for (let i = 0; i < c.length; i++) if (c[i] > od + 0.05 && c[i] < doo - 0.05) out.push(P[i]); } else for (let i = c.length - 1; i >= 0; i--) if (c[i] < od - 0.05 && c[i] > doo + 0.05) out.push(P[i]);
  out.push(punkt(O, nr, doo));
  return out;
}

const WJAZDOW = 5;
/**
 * WJAZDY, z których korzysta budynek `id`: `co` = 'auto' albo 'drzwi'. Najbliższy na każdej ulicy i następne najbliższe, razem do `WJAZDOW`:
 * [{ wj, doj, L, kaw, p }] od najbliższego. Kilka bram przy jednej ulicy to osobne wyjazdy, bo każda ma swoją kolejkę. Pusta lista — budynek nie ma
 * dojazdu od środka.
 */
export function wjazdyBudynku(O, id, co) {
  const pam = O[co];
  let l = pam.get(id);
  if (l) return l;
  const p = O.D.budynki[id]?.[co];
  pam.set(id, l = p ? wjazdyZMiejsca(O, p, co === 'auto') : []);
  return l;
}
/** To samo z miejsca `p` = { odc, s, x, y } na sieci osiedla, choćby z drogi, na której stoi wóz (`miejsceNaSieci`). */
export function wjazdyZMiejsca(O, p, auto) {
  const R = odMiejsca(O, p, auto, true), ulice = new Set(), blisko = (a, b) => a.dalszy - b.dalszy || a.L - b.L || a.wj - b.wj;
  let l = [];
  for (const w of O.wjazdy) { const t = R.T[w.wezel]; if (w.doj && t < Infinity && (!auto || w.rodzaj === 'droga')) l.push({ wj: w.nr, doj: w.doj, L: t, p, dalszy: 0 }); }
  l.sort(blisko);
  for (const q of l) { if (ulice.has(q.doj.odc)) q.dalszy = 1; ulice.add(q.doj.odc); }
  l = l.sort(blisko).slice(0, WJAZDOW).sort((a, b) => a.L - b.L || a.wj - b.wj);
  for (const q of l) {
    q.kaw = doWezla(O, p, R, O.wjazdy[q.wj].wezel);
    // auto wyjeżdża prawą połową drogi, a wjeżdża drugą, dlatego na ulicy to dwa różne miejsca
    const w = odOsi(O.D.odcinki[q.kaw[q.kaw.length - 1].nr], auto), zn = q.doj.poLewej ? -1 : 1;
    q.wyjazd = { ...q.doj, s: q.doj.s + zn * w, osiedle: true }; q.wjazd = { ...q.doj, s: q.doj.s - zn * w, osiedle: true };
  }
  return l;
}
/** Miejsce na najbliższej drodze osiedla od punktu (x, y): { odc, s, x, y } albo null. */
export function miejsceNaSieci(O, x, y) {
  let naj = null, d2 = Infinity;
  O.D.odcinki.forEach((o, odc) => {
    if (o.rodzaj !== 'droga') return;
    for (let i = 1; i < o.pkt.length; i++) {
      const [ax, ay] = o.pkt[i - 1], ux = o.pkt[i][0] - ax, uy = o.pkt[i][1] - ay, l2 = ux * ux + uy * uy || 1, t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / l2)), dx = ax + ux * t - x, dy = ay + uy * t - y, r = dx * dx + dy * dy;
      if (r < d2) { d2 = r; naj = { odc, s: O.kum[odc][i - 1] + Math.sqrt(l2) * t, x, y }; }
    }
  });
  return naj;
}
/** O ile metrów dalej wóz o długości `dl` powinien stanąć zamiast w pozie `w` = { x, y, kurs }, bo zastawia czyjś podjazd: auto stamtąd musiałoby przez niego przejechać. */
export function zastawia(O, w, dl) {
  if (!O.podjazdy) O.podjazdy = Object.values(O.D.budynki).filter((b) => b?.auto).map(({ auto: p }) => { const [x, y] = punkt(O, p.odc, p.s); return [x, y, p.x - x, p.y - y]; });
  const c = Math.cos(w.kurs), s = Math.sin(w.kurs), h = dl / 2, { podjazd: [tyl, przod, bok], cofnij } = AGENCI.postoj;
  let prawy = 0, lewy = 0;
  for (const [x, y, ex, ey] of O.podjazdy) {
    const dx = x - w.x, dy = y - w.y, u = dx * c + dy * s, v = ey * c - ex * s;
    if (Math.abs(dy * c - dx * s - 1.5) > 2.5) continue;                         // inna droga
    if (v < -0.5 && u > -h - tyl && u < h + przod) prawy = cofnij[0]; else if (v > 0.5 && Math.abs(u) < h + bok) lewy = cofnij[1];
  }
  return prawy + lewy;
}

/**
 * TOR z łamanych `[{ P: [[x, y], …], w }]` w kolejności jazdy: każda odsunięta w prawo o `w`, rogi ścięte o ok. `r` m albo, gdy jest `zakret` (`zakretOsiedla`), łukiem koła, po którym auto
 * naprawdę skręci.
 * Zwraca { pkt: Float32Array [x, y, droga, …], L }.
 */
export function zlozTor(czesci, r, zakret = null) {
  const X = [], Y = [], U = [], V = [], W = [];                                // odcinki: początek, kierunek, odsunięcie
  let kx = 0, ky = 0;
  for (const { P, w } of czesci) for (let i = 1; i < P.length; i++) { const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], l = Math.sqrt(dx * dx + dy * dy); if (l < 0.05) continue; X.push(P[i - 1][0]); Y.push(P[i - 1][1]); U.push(dx / l); V.push(dy / l); W.push(w); kx = P[i][0]; ky = P[i][1]; }
  const n = X.length, Q = [];
  if (!n) return null;
  Q.push([X[0] + V[0] * W[0], Y[0] - U[0] * W[0]]);
  for (let i = 1; i < n; i++) {
    // przecięcie dwóch odsuniętych prostych
    const a = i - 1, c = U[a] * V[i] - V[a] * U[i], ax = V[a] * W[a], ay = -U[a] * W[a], bx = V[i] * W[i], by = -U[i] * W[i];
    // ostry nawrót: przecięcie wypada daleko za zakrętem, więc auto objeżdża róg dwoma punktami
    if (U[a] * U[i] + V[a] * V[i] < -0.3) { Q.push([X[i] + ax, Y[i] + ay], [X[i] + bx, Y[i] + by]); continue; }
    const t = Math.abs(c) < 0.08 ? NaN : ((bx - ax) * V[i] - (by - ay) * U[i]) / c;
    if (!(Math.abs(t) < 9)) { Q.push([X[i] + (ax + bx) / 2, Y[i] + (ay + by) / 2]); continue; }
    Q.push([X[i] + ax + U[a] * t, Y[i] + ay + V[a] * t]);
  }
  Q.push([kx + V[n - 1] * W[n - 1], ky - U[n - 1] * W[n - 1]]);
  if (zakret && zakret.szerzej) szerzej(Q, zakret);
  // lekkie załamanie oddaje prawie całą prostą sąsiedniemu zakrętowi, inaczej przy krótkiej prostej łuk wychodzi za ciasny
  const skret = (i) => { const p = Q[i - 1], q = Q[i], z = Q[i + 1]; if (!p || !z) return 0; const ax = q[0] - p[0], ay = q[1] - p[1], bx = z[0] - q[0], by = z[1] - q[1]; return Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)); };
  const ile = (i, j) => (skret(i) < 0.35 ? (skret(j) < 0.35 ? 0.48 : 0.1) : skret(j) < 0.35 ? 0.88 : 0.48);
  const out = [];
  Q.forEach((q, i) => {
    const p = Q[i - 1], z = Q[i + 1];
    if (!p || !z || !r) { out.push(q); return; }
    const ax = p[0] - q[0], ay = p[1] - q[1], bx = z[0] - q[0], by = z[1] - q[1], la = Math.sqrt(ax * ax + ay * ay), lb = Math.sqrt(bx * bx + by * by), cos = (ax * bx + ay * by) / (la * lb || 1);
    if (la < 0.05 || lb < 0.05) return;
    if (cos < -0.985) { out.push(q); return; }
    if (zakret) {
      const fi = Math.PI - Math.acos(Math.max(-1, Math.min(1, cos))), t = Math.tan(Math.min(fi, 2.6) / 2), d = Math.min(zakret.R * t, la * ile(i, i - 1), lb * ile(i, i + 1)), R = d / t, ux = -ax / la, uy = -ay / la, zn = ux * by - uy * bx > 0 ? 1 : -1, n = Math.ceil(fi / 0.2);
      const x0 = q[0] - ux * d, y0 = q[1] - uy * d;
      for (let k = 0; k < n; k++) { const f = (fi * k) / n, s = R * Math.sin(f), w = zn * R * (1 - Math.cos(f)); out.push([x0 + ux * s - uy * w, y0 + uy * s + ux * w]); }
      out.push([q[0] + (bx / lb) * d, q[1] + (by / lb) * d]);
      return;
    }
    const d = Math.min(r, la * 0.48, lb * 0.48), x0 = q[0] + (ax / la) * d, y0 = q[1] + (ay / la) * d, x1 = q[0] + (bx / lb) * d, y1 = q[1] + (by / lb) * d;
    for (let k = 0; k <= 5; k++) { const t = k / 5, u = 1 - t; out.push([u * u * x0 + 2 * u * t * q[0] + t * t * x1, u * u * y0 + 2 * u * t * q[1] + t * t * y1]); }
  });
  const T = new Float32Array(out.length * 3);
  let L = 0;
  out.forEach((q, i) => { if (i) L += Math.sqrt((q[0] - out[i - 1][0]) ** 2 + (q[1] - out[i - 1][1]) ** 2); T[i * 3] = q[0]; T[i * 3 + 1] = q[1]; T[i * 3 + 2] = L; });
  return { pkt: T, L };
}
/** Długi wóz przed zakrętem wychodzi ku osi jezdni i za nim wraca, bo w prawo zahaczyłby tyłem o krawężnik, a w lewo wyjechałby przodem na przeciwny: przesuwa róg łamanej `Q` i dokłada punkty, w których zaczyna i kończy. */
function szerzej(Q, { szerzej: ile }) {
  for (let i = Q.length - 2; i > 0; i--) {
    const p = Q[i - 1], q = Q[i], z = Q[i + 1], la = Math.sqrt((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2), lb = Math.sqrt((z[0] - q[0]) ** 2 + (z[1] - q[1]) ** 2);
    if (la < 12 || lb < 12) continue;                                          // za krótko, żeby wyjść i wrócić
    const ux = (q[0] - p[0]) / la, uy = (q[1] - p[1]) / la, vx = (z[0] - q[0]) / lb, vy = (z[1] - q[1]) / lb, s = ux * vy - uy * vx, c = ux * vx + uy * vy;
    if (Math.abs(s) < 0.5 || c < -0.3) continue;
    const a = Math.min(20, la * 0.45), b = Math.min(20, lb * 0.45), e = Math.min(ile, a / 9, b / 9);   // róg dwóch prostych odsuniętych o `e` w lewo
    Q.splice(i, 1, [q[0] - ux * a, q[1] - uy * a], [q[0] + (ux - vx) * (e / -s), q[1] + (uy - vy) * (e / -s)], [q[0] + vx * b, q[1] + vy * b]);
  }
}
const odwroc = (kaw) => kaw.map(({ nr, od, doo }) => ({ nr, od: doo, doo: od })).reverse();
/** Od ściany do osi drogi: przedłużone o `w` metrów w głąb budynku, bo auto znika dopiero za bramą. */
function odSciany(O, p, w) { const q = punkt(O, p.odc, p.s), dx = p.x - q[0], dy = p.y - q[1], l = Math.sqrt(dx * dx + dy * dy); return l < 0.3 ? null : [[p.x + (dx / l) * w, p.y + (dy / l) * w], q]; }

/**
 * Tor auta między garażem budynku a ulicą: `q` z `wjazdyBudynku(…, 'auto')`, `doUlicy` — kierunek, `brama` [x, y, kx, ky] — punkt, w którym zaczyna się
 * (albo skończył) skręt na ulicy, z kierunkiem jazdy; `dl` — długość auta, które ma się zmieścić w garażu.
 */
export function torAuta(O, q, doUlicy, brama, dl = 5) {
  const s = odSciany(O, q.p, dl + 1), kaw = doUlicy ? q.kaw : odwroc(q.kaw), cz = kaw.map((k) => ({ P: lamana(O, k), w: odOsi(O.D.odcinki[k.nr], true) }));
  // krótki podjazd wprost z ulicy kończy się w garażu: tor idzie dalej prosto w głąb budynku
  const wGlab = (P) => { const [a, b] = [P[0], P[1]], l = Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) || 1; return [[a[0] + ((a[0] - b[0]) / l) * (dl + 1), a[1] + ((a[1] - b[1]) / l) * (dl + 1)], a]; };
  // długi wóz wjeżdża na plac fabryki (`szer`, `glab` podjazdu) o metr bliżej słupka, od którego skręca, bo przodem zahaczyłby o drugi
  const bok = !doUlicy && s && dl > 8 && q.p.glab >= dl + 1 ? naPlac(cz[cz.length - 1].P, s) : 0;
  if (doUlicy) cz.unshift({ P: s || wGlab(cz[0].P), w: s ? 0 : cz[0].w }); else cz.push({ P: (s || wGlab([...cz[cz.length - 1].P].reverse())).reverse(), w: s ? bok : cz[cz.length - 1].w });
  return zBrama(zlozTor(cz, C.zakret, zakretOsiedla(dl)), doUlicy, brama);
}
/** W którą stronę od osi bramy przesunąć tor (1 — w prawo): droga `P` skręca w bramę, a `s` to [punkt w głębi, punkt na osi drogi]. */
function naPlac(P, [g, q]) { const n = P.length, a = P[n - 2], b = P[n - 1]; return (b[0] - a[0]) * (g[1] - q[1]) - (b[1] - a[1]) * (g[0] - q[0]) < 0 ? 1 : -1; }
/** Tor `T` z końcem (`doUlicy`) albo początkiem dokładnie w punkcie `brama` i z prędkością w zakrętach. */
function zBrama(T, doUlicy, brama) {
  if (!T || !brama) return T && zPredkoscia(T);
  // Ostatni (pierwszy) punkt toru leży dokładnie tam, gdzie auto przejmuje ulica, i tor dochodzi do niego prosto. Małe przesunięcie `d` rozkłada się
  // łagodnie na ostatnich metrach. Duże zdarza się, gdy wjazd leży przy samym skrzyżowaniu, a ulica przyjmuje auta dopiero kilkanaście metrów dalej:
  // wtedy auto trzyma się drogi do końca, inaczej jechałoby na skos przez cudzą działkę.
  const [bx, by, kx, ky] = brama, k = doUlicy ? T.pkt.length - 3 : 0, d = Math.abs((T.pkt[k] - bx) * ky - (T.pkt[k + 1] - by) * kx);
  const P = [], m = Math.min(d > 2 ? 5 : 5 + 6 * d, T.L / 3), e = Math.min(3, m * 0.7);
  for (let i = 0; i < T.pkt.length; i += 3) if (doUlicy ? T.pkt[i + 2] < T.L - m : T.pkt[i + 2] > m) P.push([T.pkt[i], T.pkt[i + 1]]);
  naTorze(T, doUlicy ? T.L - m : m, _a);
  if (doUlicy) P.push([_a[0], _a[1]], [bx - kx * e, by - ky * e], [bx, by]); else P.unshift([bx, by], [bx + kx * e, by + ky * e], [_a[0], _a[1]]);
  return zPredkoscia(zlozTor([{ P, w: 0 }], 1.2));
}
/**
 * Droga wozu, który staje na drodze osiedla PRZED budynkiem, a nie w garażu: od punktu `brama` do podjazdu `q` (z `wjazdyBudynku`) i pół długości wozu dalej.
 */
export function torPostoju(O, q, brama, dl) {
  const kaw = odwroc(q.kaw), k = kaw[kaw.length - 1], L = dlugosc(O, k.nr);
  kaw[kaw.length - 1] = { ...k, doo: k.doo >= k.od ? Math.min(L, k.doo + dl / 2) : Math.max(0, k.doo - dl / 2) };
  return zBrama(zlozTor(kaw.map((w) => ({ P: lamana(O, w), w: odOsi(O.D.odcinki[w.nr], true) })), C.zakret, zakretOsiedla(dl)), false, brama);
}
/** Czy wóz stojący przed budynkiem kursem `kurs`, żeby odjechać wjazdem `q`, musi się najpierw obrócić. */
export function musiObrocic(O, q, kurs) { const k = q.kaw[0], a = punkt(O, k.nr, k.od), b = punkt(O, k.nr, k.doo >= k.od ? Math.min(k.doo, k.od + 3) : Math.max(k.doo, k.od - 3)); return (b[0] - a[0]) * Math.cos(kurs) + (b[1] - a[1]) * Math.sin(kurs) < 0; }
/** Ile dróg schodzi się w każdym węźle osiedla `O`. */
const ramiona = (O) => (O.ramiona ??= O.D.odcinki.reduce((m, o) => (o.rodzaj === 'droga' && o.klasa !== 'podjazd' ? m.set(o.a, (m.get(o.a) || 0) + 1).set(o.b, (m.get(o.b) || 0) + 1) : m), new Map()));
/**
 * Drogi (z `wjazdyBudynku`), którymi ciężarówka długości `dl` podjedzie pod bramę budynku `id` tak, że ma ją po prawej ręce, stanie przed nią przy krawężniku i odjedzie dalej prosto, bez zawracania,
 * a na długości wozu nie ma bocznej drogi ani przejścia.
 */
export function podBrama(O, id, dl) {
  const p = O.D.budynki[id]?.auto, l = p ? wjazdyBudynku(O, id, 'auto') : [];
  // kierunek wyjazdu spod bramy; ciężarówka przyjeżdża tą samą drogą z naprzeciwka
  const kier = ({ kaw: [k] }) => { const a = punkt(O, k.nr, k.od), b = punkt(O, k.nr, k.doo >= k.od ? Math.min(k.doo, k.od + 3) : Math.max(k.doo, k.od - 3)); return [b[0] - a[0], b[1] - a[1], a]; };
  // droga jest prosta na długość wozu i jeszcze kawałek, żeby po zakręcie zdążył się wyprostować
  const prosto = ({ kaw }) => {
    let zostalo = dl + 22, kx = 0, ky = 0;
    for (const k of kaw) {
      const zn = k.doo >= k.od ? 1 : -1, ile = Math.min(zostalo, Math.abs(k.doo - k.od));
      for (let s = 0; s + 2 <= ile; s += 4) { const a = punkt(O, k.nr, k.od + zn * s), b = punkt(O, k.nr, k.od + zn * (s + 2)), x = b[0] - a[0], y = b[1] - a[1], r = Math.sqrt(x * x + y * y) || 1; if (kx || ky) { if ((x * kx + y * ky) / r < 0.969) return false; } else { kx = x / r; ky = y / r; } }
      if ((zostalo -= ile) <= 0) return true;
      if (zostalo > 4 && ramiona(O).get(O.D.odcinki[k.nr][zn > 0 ? 'b' : 'a']) > 2) return false;      // boczna droga bliżej niż 28 m od bramy
    }
    return false;
  };
  return l.filter((q) => { const [ex, ey, a] = kier(q); return prosto(q) && (p.y - a[1]) * ex - (p.x - a[0]) * ey > 0 && l.some((w) => { const [x, y] = kier(w); return x * ex + y * ey < 0; }); });
}
/** Tor odjazdu wozu, który stoi w `poza` = { x, y, kurs }, wjazdem `q` do punktu `brama`: rusza wzdłuż własnej osi i dopiero dalej schodzi na swój pas. */
export function torOdjazdu(O, q, poza, brama, dl) {
  const ux = Math.cos(poza.kurs), uy = Math.sin(poza.kurs), h = dl / 2, przod = [poza.x + ux * h, poza.y + uy * h], cz = [{ P: [[poza.x - ux * h, poza.y - uy * h], przod], w: 0 }];
  // pierwsze metry drogi zajmuje sam wóz
  let ile = h + 6;
  for (const k of q.kaw) {
    const l = Math.abs(k.doo - k.od);
    if (ile >= l) { ile -= l; continue; }
    const od = k.doo >= k.od ? k.od + ile : k.od - ile; ile = 0;
    cz.push({ P: lamana(O, { ...k, od }), w: odOsi(O.D.odcinki[k.nr], true) });
  }
  // łącznik między przodem wozu a początkiem reszty drogi
  const dalej = cz.length > 1 ? zlozTor(cz.slice(1), 0) : null, cel = dalej ? [dalej.pkt[0], dalej.pkt[1]] : [brama[0] - brama[2] * 2, brama[1] - brama[3] * 2];
  cz.splice(1, 0, { P: [przod, cel], w: 0 });
  if (dalej) cz.length = 2;
  if (dalej) { const P = []; for (let i = 0; i < dalej.pkt.length; i += 3) P.push([dalej.pkt[i], dalej.pkt[i + 1]]); cz.push({ P, w: 0 }); }
  return zBrama(zlozTor(cz, C.zakret, zakretOsiedla(dl)), true, brama);
}
/** Dopisuje do toru prędkość w punktach (`v`): im ciaśniejszy zakręt, tym wolniej, aż wyjdzie z niego tył auta (kąt na 7,5 m drogi). */
function zPredkoscia(T) {
  const P = T.pkt, n = P.length / 3, v = T.v = new Float32Array(n).fill(C.v), kat = new Float32Array(n);
  for (let i = 1; i < n - 1; i++) { const a = Math.atan2(P[i * 3 + 1] - P[i * 3 - 2], P[i * 3] - P[i * 3 - 3]), b = Math.atan2(P[i * 3 + 4] - P[i * 3 + 1], P[i * 3 + 3] - P[i * 3]); kat[i] = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); }
  for (let i = 1; i < n - 1; i++) { let k = 0; for (let j = i; j > 0 && P[i * 3 + 2] - P[j * 3 + 2] < 6; j--) k += kat[j]; for (let j = i + 1; j < n - 1 && P[j * 3 + 2] - P[i * 3 + 2] < 1.5; j++) k += kat[j]; if (k > 0.05) v[i] = Math.max(1.4, Math.min(C.v, Math.sqrt((C.bok * 7.5) / k))); }
  T.zalK = new Float32Array(n); T.zalR = new Float32Array(n); T.luk = null;
  for (let i = 1; i < n - 1; i++) { const a = Math.atan2(P[i * 3 + 1] - P[i * 3 - 2], P[i * 3] - P[i * 3 - 3]), b = Math.atan2(P[i * 3 + 4] - P[i * 3 + 1], P[i * 3 + 3] - P[i * 3]), k = T.zalK[i] = Math.atan2(Math.sin(b - a), Math.cos(b - a)); T.zalR[i] = Math.min((P[i * 3 + 2] - P[i * 3 - 1]) / 2, (P[i * 3 + 5] - P[i * 3 + 2]) / 2, 4, 1.8 / (Math.abs(k) || 1e-9)); }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * C.b * (P[i * 3 + 5] - P[i * 3 + 2])));
  return T;
}
/** Najwyższa prędkość na torze w drodze `s` (hamuje przed zakrętem). */
export function predkoscToru(T, s) {
  const P = T.pkt, n = P.length / 3;
  let i = T.i || 0;
  if (P[i * 3 + 2] > s) i = 0;
  while (i < n - 2 && P[i * 3 + 5] < s) i++;
  return Math.min(C.v, Math.sqrt(T.v[i + 1] ** 2 + 2 * C.b * Math.max(0, P[i * 3 + 5] - s)));
}
/** Dojście pieszego między drzwiami a chodnikiem ulicy przy wjeździe `q` z `wjazdyBudynku(…, 'drzwi')`: [[x, y], …]. */
export function dojsciePieszego(O, q, doUlicy) {
  const s = odSciany(O, q.p, 0), cz = (doUlicy ? q.kaw : odwroc(q.kaw)).map((k) => ({ P: lamana(O, k), w: odOsi(O.D.odcinki[k.nr], false) }));
  if (doUlicy) { if (s) cz.unshift({ P: s, w: 0 }); } else if (s) cz.push({ P: s.reverse(), w: 0 });
  const T = zlozTor(cz, 0), out = [];
  if (T) for (let i = 0; i < T.pkt.length; i += 3) out.push([T.pkt[i], T.pkt[i + 1]]);
  return out;
}
/** Droga pieszego między dwoma budynkami tego samego osiedla, bez wychodzenia na ulicę: [[x, y], …]; null — nie ma takiej. */
export function dojscieWewnatrz(O, idA, idB) {
  const a = O.D.budynki[idA]?.drzwi, b = O.D.budynki[idB]?.drzwi;
  if (!a || !b) return null;
  const sa = odSciany(O, a, 0), sb = odSciany(O, b, 0);
  let kaw;
  if (a.odc === b.odc) kaw = [{ nr: a.odc, od: a.s, doo: b.s }]; else {
    const R = odMiejsca(O, a, false, true), o = O.D.odcinki[b.odc], L = dlugosc(O, b.odc), tA = R.T[o.a] + b.s, tB = R.T[o.b] + L - b.s;
    if (!(Math.min(tA, tB) < Infinity)) return null;
    kaw = [...doWezla(O, a, R, tA <= tB ? o.a : o.b), { nr: b.odc, od: tA <= tB ? 0 : L, doo: b.s }];
  }
  const cz = kaw.map((k) => ({ P: lamana(O, k), w: odOsi(O.D.odcinki[k.nr], false) }));
  if (sa) cz.unshift({ P: sa, w: 0 });
  if (sb) cz.push({ P: sb.reverse(), w: 0 });
  const T = zlozTor(cz, 0), out = [];
  if (T) for (let i = 0; i < T.pkt.length; i += 3) out.push([T.pkt[i], T.pkt[i + 1]]);
  return out.length > 1 ? out : null;
}

/** Punkt toru `T` w drodze `s` → o[0…3] = x, y i kierunek; `T.i` pamięta miejsce. */
function naTorze(T, s, o) {
  const P = T.pkt, n = P.length / 3;
  let i = T.i || 0;
  if (P[i * 3 + 2] > s) i = 0;
  while (i < n - 2 && P[i * 3 + 5] < s) i++;
  T.i = i;
  const j = i * 3, l = P[j + 5] - P[j + 2] || 1, ux = (P[j + 3] - P[j]) / l, uy = (P[j + 4] - P[j + 1]) / l, d = s - P[j + 2];
  o[0] = P[j] + ux * d; o[1] = P[j + 1] + uy * d; o[2] = ux; o[3] = uy;
  return o;
}
const _a = [0, 0, 0, 0], _b = [0, 0, 0, 0];
/**
 * Punkt toru `T` w drodze `s` bez załamań (jak `gladkoNaElemencie` na ulicy) → o[0], o[1], o[3], o[4] = x, y i kierunek. Przed początkiem toru auto jest jeszcze na łuku skrętu z ulicy (`T.luk`).
 */
export function gladkoNaTorze(T, s, o) {
  const P = T.pkt, L = T.luk;
  if (s < 0 && L) {
    // łuk skrętu z ulicy, liczony wstecz od bramy: prosto przez chodnik, ćwierć koła i prosto pasem
    const j = P[5] || 1, kx = (P[3] - P[0]) / j, ky = (P[4] - P[1]) / j, a = Math.min(-s, L.prosto), f = Math.max(0, -s - L.prosto) / L.r, g = Math.min(f, Math.PI / 2), c = Math.cos(g), z = Math.sin(g), q = a + L.r * z, w = L.r * (1 - c + f - g);
    o[0] = P[0] - kx * q - L.ux * w; o[1] = P[1] - ky * q - L.uy * w; o[3] = kx * c + L.ux * z; o[4] = ky * c + L.uy * z;
    return o;
  }
  naTorze(T, s, _a);
  let ux = _a[2], uy = _a[3], x = _a[0], y = _a[1];
  const i = T.i, a = s - P[i * 3 + 2], b = P[i * 3 + 5] - s, w = a < b ? i : i + 1, od = a < b ? a : b, r = T.zalR ? T.zalR[w] : 0;
  if (od < r && od >= 0) { const k = T.zalK[w], u = (r - od) / (2 * r), f = a < b ? -k * u : k * u, g = (k * (r - od) * u) / 2; x -= uy * g; y += ux * g; const vx = ux - uy * f, vy = uy + ux * f, q = Math.sqrt(vx * vx + vy * vy); ux = vx / q; uy = vy / q; }
  o[0] = x; o[1] = y; o[3] = ux; o[4] = uy;
  return o;
}
/** Gdzie na torze `T` ma być punkt prowadzący auta typu `typ`, którego przód jest w drodze `s`. */
export const celNaTorze = (T, s, typ, o) => gladkoNaTorze(T, s - odPrzodu(typ), o);
/** Poza auta na torze: `s` — droga przodu, `dl` — długość, `osie` — [przednia, tylna] od środka → o = [x, y, 0, kurs, skręt kół, NaN]. */
export function pozaNaTorze(T, s, dl, osie, o) {
  const h = dl / 2;
  naTorze(T, s - h + osie[0], _a); naTorze(T, s - h + osie[1], _b);
  const dx = _a[0] - _b[0], dy = _a[1] - _b[1], f = -osie[1] / (osie[0] - osie[1]);
  o[0] = _b[0] + dx * f; o[1] = _b[1] + dy * f; o[2] = 0; o[3] = Math.atan2(dy, dx); o[5] = NaN;
  o[4] = Math.max(-0.6, Math.min(0.6, Math.atan2(dx * _a[3] - dy * _a[2], dx * _a[2] + dy * _a[3])));
  return o;
}
