// Plan miasta — GEOMETRIA płaska (metry, x = wschód, y = północ). Czyste funkcje bez alokacji ponad wynik.

export const odl = (ax, ay, bx, by) => Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));

/** Rzut punktu na odcinek AB: { t 0…1, x, y, d }. */
export function rzutNaOdcinek(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const L2 = dx * dx + dy * dy;
  let t = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const x = ax + dx * t, y = ay + dy * t;
  return { t, x, y, d: odl(px, py, x, y) };
}

/** Odległość punktu od odcinka. */
export function odlOdOdcinka(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const L2 = dx * dx + dy * dy;
  let t = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const x = ax + dx * t - px, y = ay + dy * t - py;
  return Math.sqrt(x * x + y * y);
}

/**
 * Przecięcie odcinków AB i CD: { s (wzdłuż AB 0…1), t (wzdłuż CD 0…1), x, y } albo null (równoległe albo poza).
 * `eps` — luz parametrów (końce odcinków liczą się jako przecięcie).
 */
export function przeciecie(ax, ay, bx, by, cx, cy, dx, dy, eps = 1e-9) {
  const rx = bx - ax, ry = by - ay, qx = dx - cx, qy = dy - cy;
  const den = rx * qy - ry * qx;
  const L = Math.sqrt((rx * rx + ry * ry) * (qx * qx + qy * qy));
  if (Math.abs(den) <= 1e-9 * L) return null;
  const wx = cx - ax, wy = cy - ay;
  const s = (wx * qy - wy * qx) / den;
  const t = (wx * ry - wy * rx) / den;
  if (s < -eps || s > 1 + eps || t < -eps || t > 1 + eps) return null;
  return { s: Math.min(1, Math.max(0, s)), t: Math.min(1, Math.max(0, t)), x: ax + rx * s, y: ay + ry * s };
}

/** Długość łamanej [[x, y], …]. */
export function dlugoscLamanej(pts) {
  let L = 0;
  for (let k = 1; k < pts.length; k++) L += odl(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]);
  return L;
}

/** Punkt łamanej w odległości `s` od początku: [x, y, kąt kierunku]. */
export function punktNaLamanej(pts, s) {
  let acc = 0;
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
    const L = odl(ax, ay, bx, by);
    if (acc + L >= s || k === pts.length - 1) {
      const t = L > 0 ? Math.min(1, Math.max(0, (s - acc) / L)) : 0;
      return [ax + (bx - ax) * t, ay + (by - ay) * t, Math.atan2(by - ay, bx - ax)];
    }
    acc += L;
  }
  return [pts[0][0], pts[0][1], 0];
}

/** Łamana zagęszczona: żaden odcinek dłuższy niż `krok`. */
export function zageszczona(pts, krok) {
  const out = [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
    const n = Math.max(1, Math.ceil(odl(ax, ay, bx, by) / krok));
    for (let m = 1; m <= n; m++) out.push([ax + (bx - ax) * m / n, ay + (by - ay) * m / n]);
  }
  return out;
}

/** Usuwa punkty prawie współliniowe (odchyłka < `tol` m) i zdublowane. */
export function uproszczona(pts, tol = 0.5) {
  if (pts.length < 3) return pts.slice();
  const out = [pts[0]];
  for (let k = 1; k < pts.length - 1; k++) {
    const p = out[out.length - 1], q = pts[k], r = pts[k + 1];
    if (odl(p[0], p[1], q[0], q[1]) < 0.5) continue;
    if (odlOdOdcinka(q[0], q[1], p[0], p[1], r[0], r[1]) < tol) continue;
    out.push(q);
  }
  const last = pts[pts.length - 1];
  const p = out[out.length - 1];
  if (odl(p[0], p[1], last[0], last[1]) >= 0.5 || out.length === 1) out.push(last);
  return out;
}

/** Najmniejsza odległość łamanej od punktu. */
export function odlLamanejOdPunktu(pts, px, py) {
  let d = Infinity;
  for (let k = 1; k < pts.length; k++) d = Math.min(d, odlOdOdcinka(px, py, pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]));
  if (pts.length === 1) d = odl(px, py, pts[0][0], pts[0][1]);
  return d;
}

/**
 * Łamana omija okręgi [{ x, y, r }]: fragment wewnątrz okręgu zastępuje łuk po okręgu (r × 1,02) od wejścia do
 * wyjścia, po tej stronie, po której łamana przechodziła (środek ciężkości wewnętrznych punktów). Początek albo koniec
 * w okręgu — łamana kończy się na okręgu; łamana cała w okręgu — wynik pusty. Okręgi nachodzące na siebie łączy okrąg je
 * obejmujący. `zamknieta` — pierwszy punkt = ostatni (obwodnica).
 */
export function ominOkregi(pts0, okregi0, { zamknieta = false, krok = 60 } = {}) {
  let pts = pts0.map((p) => [p[0], p[1]]);
  // okręgi nachodzące na siebie → okrąg je obejmujący (objazd jednego wchodziłby w drugi i odwrotnie)
  const okregi = okregi0.map((c) => ({ x: c.x, y: c.y, r: c.r }));
  for (let zmiana = true; zmiana;) {
    zmiana = false;
    for (let a = 0; a < okregi.length && !zmiana; a++) for (let b = a + 1; b < okregi.length && !zmiana; b++) {
      const p = okregi[a], q = okregi[b];
      const d = odl(p.x, p.y, q.x, q.y);
      if (d >= p.r + q.r) continue;
      let m;
      if (d + q.r <= p.r) m = p;
      else if (d + p.r <= q.r) m = q;
      else {
        const r = (d + p.r + q.r) / 2, t = (r - p.r) / d;
        m = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, r };
      }
      okregi.splice(b, 1); okregi.splice(a, 1, m);
      zmiana = true;
    }
  }
  for (let przebieg = 0; przebieg < 8; przebieg++) {
    let zmiana = false;
    for (const c of okregi) {
      const r = c.r;
      if (odlLamanejOdPunktu(pts, c.x, c.y) >= r) continue;
      let gesta = zageszczona(pts, Math.max(15, Math.min(krok, r / 5)));
      if (zamknieta) {
        // początek przenieś do punktu poza okręgiem
        let k0 = gesta.findIndex((p) => odl(p[0], p[1], c.x, c.y) >= r);
        if (k0 < 0) continue;
        const otw = gesta.slice(0, -1);
        gesta = otw.slice(k0).concat(otw.slice(0, k0));
        gesta.push(gesta[0]);
      }
      const wew = gesta.map((p) => odl(p[0], p[1], c.x, c.y) < r);
      const out = [];
      let k = 0;
      while (k < gesta.length) {
        if (!wew[k]) { out.push(gesta[k]); k++; continue; }
        let q = k;
        while (q + 1 < gesta.length && wew[q + 1]) q++;
        const wejscie = k > 0 ? naOkregu(gesta[k - 1], gesta[k], c) : null;
        const wyjscie = q + 1 < gesta.length ? naOkregu(gesta[q + 1], gesta[q], c) : null;
        if (wejscie && wyjscie) {
          let mx = 0, my = 0;
          for (let m = k; m <= q; m++) { mx += gesta[m][0]; my += gesta[m][1]; }
          mx = mx / (q - k + 1) - c.x; my = my / (q - k + 1) - c.y;
          const a0 = Math.atan2(wejscie[1] - c.y, wejscie[0] - c.x), a1 = Math.atan2(wyjscie[1] - c.y, wyjscie[0] - c.x);
          let dA = a1 - a0;
          while (dA > Math.PI) dA -= 2 * Math.PI;
          while (dA <= -Math.PI) dA += 2 * Math.PI;
          const alt = dA > 0 ? dA - 2 * Math.PI : dA + 2 * Math.PI;
          const mA = Math.atan2(my, mx);
          const blisko = (d) => { let x = (a0 + d / 2) - mA; while (x > Math.PI) x -= 2 * Math.PI; while (x <= -Math.PI) x += 2 * Math.PI; return Math.abs(x); };
          const dd = (Math.hypot(mx, my) < 1e-6 || blisko(dA) <= blisko(alt)) ? dA : alt;
          const rr = r * 1.02;
          const n = Math.max(3, Math.ceil(Math.abs(dd) * rr / Math.max(20, krok)));
          out.push(wejscie);
          for (let m = 1; m < n; m++) {
            const a = a0 + dd * m / n;
            out.push([c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr]);
          }
          out.push(wyjscie);
        } else if (wejscie) out.push(wejscie);
        else if (wyjscie) out.push(wyjscie);
        k = q + 1;
      }
      // (łamana cała w okręgu — nic nie zostaje)
      if (out.length < 2) return [];
      pts = uproszczona(out, 0.3); zmiana = true;
    }
    if (!zmiana) break;
  }
  return pts;
}

/** Punkt na okręgu c między punktem zewnętrznym a i wewnętrznym b. */
function naOkregu(a, b, c) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const fx = a[0] - c.x, fy = a[1] - c.y;
  const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - c.r * c.r;
  const D = Math.max(0, B * B - 4 * A * C);
  const t = A > 0 ? Math.min(1, Math.max(0, (-B - Math.sqrt(D)) / (2 * A))) : 0;
  // (lekko na zewnątrz, żeby punkt nie liczył się jako wewnętrzny)
  const px = a[0] + dx * t - c.x, py = a[1] + dy * t - c.y;
  const l = Math.hypot(px, py) || 1;
  return [c.x + px / l * c.r * 1.02, c.y + py / l * c.r * 1.02];
}

/** Wielokąt zamknięty (pierwszy = ostatni) obcięty półpłaszczyzną n·p ≤ d (Sutherland–Hodgman). */
export function obetnijPolplaszczyzna(poly, nx, ny, d) {
  const otw = poly.slice(0, -1);
  const out = [];
  const w = (p) => p[0] * nx + p[1] * ny - d;
  for (let k = 0; k < otw.length; k++) {
    const p = otw[k], q = otw[(k + 1) % otw.length];
    const wp = w(p), wq = w(q);
    if (wp <= 0) out.push(p);
    if ((wp <= 0) !== (wq <= 0)) {
      const t = wp / (wp - wq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  if (out.length) out.push(out[0]);
  return out;
}

/**
 * Prostokąt z zaokrąglonymi rogami w układzie siatki (osie u, v): boki u = up / um, v = vp / vm (um, vm < 0), promień
 * rogu `rc`. Zamknięta łamana w (x, y).
 */
export function prostokatZaokraglony(u, v, up, um, vp, vm, rc, nLuk = 10) {
  const pts = [];
  const P = (a, b) => pts.push([a * u[0] + b * v[0], a * u[1] + b * v[1]]);
  const rog = (cu, cv, a0) => { for (let m = 0; m <= nLuk; m++) { const a = a0 + (Math.PI / 2) * m / nLuk; P(cu + Math.cos(a) * rc, cv + Math.sin(a) * rc); } };
  P(up, vm + rc);
  rog(up - rc, vp - rc, 0);
  rog(um + rc, vp - rc, Math.PI / 2);
  rog(um + rc, vm + rc, Math.PI);
  rog(up - rc, vm + rc, 1.5 * Math.PI);
  pts.push(pts[0].slice());
  return pts;
}

/** Wszystkie przecięcia dwóch łamanych: [{ sA (odległość wzdłuż A), x, y }] posortowane wzdłuż A. */
export function przecieciaLamanych(A, B) {
  const out = [];
  let acc = 0;
  for (let k = 1; k < A.length; k++) {
    const [ax, ay] = A[k - 1], [bx, by] = A[k];
    const L = odl(ax, ay, bx, by);
    for (let m = 1; m < B.length; m++) {
      const X = przeciecie(ax, ay, bx, by, B[m - 1][0], B[m - 1][1], B[m][0], B[m][1], 0);
      if (X) out.push({ sA: acc + X.s * L, x: X.x, y: X.y });
    }
    acc += L;
  }
  out.sort((p, q) => p.sA - q.sA);
  return out;
}

/** Łamana przycięta do odcinka [s0, s1] (odległości od początku). */
export function wycinekLamanej(pts, s0, s1) {
  const out = [];
  let acc = 0;
  const a = punktNaLamanej(pts, s0);
  out.push([a[0], a[1]]);
  for (let k = 1; k < pts.length; k++) {
    acc += odl(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]);
    if (acc > s0 + 1e-6 && acc < s1 - 1e-6) out.push([pts[k][0], pts[k][1]]);
  }
  const b = punktNaLamanej(pts, s1);
  out.push([b[0], b[1]]);
  return out;
}

/** Odległość odcinka od okręgu (od jego środka). */
export const odlOdcinkaOdSrodka = (ax, ay, bx, by, c) => odlOdOdcinka(c.x, c.y, ax, ay, bx, by);
