// WIELOKĄTY KWARTAŁÓW (czyste): cięcie, cofanie ścian, zaokrąglanie naroży. Punkty [x, z] w metrach, obieg przeciwny do zegara (pole dodatnie).

export function poleWielokata(p) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; }
export function srodekWielokata(p) {
  let a = 0, x = 0, z = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const w = p[j][0] * p[i][1] - p[i][0] * p[j][1]; a += w; x += (p[j][0] + p[i][0]) * w; z += (p[j][1] + p[i][1]) * w; }
  return Math.abs(a) < 1e-6 ? p[0].slice() : [x / (3 * a), z / (3 * a)];
}
export function wSrodku(p, x, z) { let w = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) w = !w; return w; }
/** Odległość punktu od obrysu [m], w środku dodatnia. */
export function odObrysu(p, x, z) {
  let d = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ax = p[j][0], az = p[j][1], bx = p[i][0] - ax, bz = p[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))), qx = ax + bx * t - x, qz = az + bz * t - z; d = Math.min(d, qx * qx + qz * qz); }
  return Math.sqrt(d) * (wSrodku(p, x, z) ? 1 : -1);
}

/** Najciaśniejszy prostokąt: { kat, dl, sz, c } — dłuższy bok wzdłuż `kat`. */
export function prostokatWielokata(p) {
  let naj = null;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const dx = p[i][0] - p[j][0], dz = p[i][1] - p[j][1], l = Math.sqrt(dx * dx + dz * dz); if (l < 1) continue;
    const c = dx / l, s = dz / l; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const q of p) { const u = q[0] * c + q[1] * s, v = q[1] * c - q[0] * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const pole = (u1 - u0) * (v1 - v0); if (naj && pole >= naj.pole) continue;
    const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, o = { pole, dl: u1 - u0, sz: v1 - v0, kat: Math.atan2(s, c), c: [um * c - vm * s, um * s + vm * c] };
    if (o.sz > o.dl) { [o.dl, o.sz] = [o.sz, o.dl]; o.kat += Math.PI / 2; }
    naj = o;
  }
  return naj;
}

/** Część wielokąta po stronie n · (q − o) ≥ d. */
export function utnij(p, ox, oz, nx, nz, d) {
  const w = [];
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = (p[j][0] - ox) * nx + (p[j][1] - oz) * nz - d, b = (p[i][0] - ox) * nx + (p[i][1] - oz) * nz - d;
    if ((a >= 0) !== (b >= 0)) { const t = a / (a - b); w.push([p[j][0] + (p[i][0] - p[j][0]) * t, p[j][1] + (p[i][1] - p[j][1]) * t]); }
    if (b >= 0) w.push(p[i].slice());
  }
  return czysty(w);
}
export function ilePrzeciec(p, ox, oz, nx, nz) { let n = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((((p[j][0] - ox) * nx + (p[j][1] - oz) * nz) >= 0) !== (((p[i][0] - ox) * nx + (p[i][1] - oz) * nz) >= 0)) n++; return n; }

/** Bez punktów bliższych niż 2 m i bez punktów leżących na prostej. */
export function czysty(p, blisko = 2, prosto = .6) {
  let w = p.filter((q, i) => { const o = p[(i + p.length - 1) % p.length], dx = q[0] - o[0], dz = q[1] - o[1]; return dx * dx + dz * dz > blisko * blisko; });
  for (let i = 0; i < w.length && w.length > 3;) {
    const a = w[(i + w.length - 1) % w.length], b = w[i], c = w[(i + 1) % w.length], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.sqrt(dx * dx + dz * dz) || 1;
    if (Math.abs((b[0] - a[0]) * dz - (b[1] - a[1]) * dx) / l < prosto) w = w.filter((_, k) => k !== i); else i++;
  }
  return w;
}

/** Ściany cofnięte do środka o `d` metrów. Bok, który przy cofaniu znika, wypada z obrysu. Pusta lista: nic nie zostało. */
export function cofnij(p, d) {
  let w = czysty(p); const krok = 40;
  for (let zostalo = d; zostalo > 1e-6;) {
    const e = Math.min(krok, zostalo); zostalo -= e;
    for (let proba = 0; ; proba++) {
      const n = w.length; if (n < 3 || proba > 40) return [];
      const L = w.map((a, i) => { const b = w[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz) || 1; return [dx / l, dz / l, a[0] - dz / l * e, a[1] + dx / l * e]; });
      const q = w.map((a, i) => { const k = L[(i + n - 1) % n], m = L[i], c = k[0] * m[1] - k[1] * m[0]; if (Math.abs(c) < .02) return [a[0] - (k[1] + m[1]) / 2 * e, a[1] + (k[0] + m[0]) / 2 * e]; const t = ((m[2] - k[2]) * m[1] - (m[3] - k[3]) * m[0]) / c; return [k[2] + k[0] * t, k[3] + k[1] * t]; });
      const zly = w.findIndex((_, i) => { const a = q[i], b = q[(i + 1) % n]; return (b[0] - a[0]) * L[i][0] + (b[1] - a[1]) * L[i][1] <= 0; });
      if (zly < 0) { w = q; break; }
      // Bok zwinął się: jego sąsiedzi spotykają się wprost.
      const a = L[(zly + n - 1) % n], b = L[(zly + 1) % n], c = a[0] * b[1] - a[1] * b[0], P = w[zly], Q = w[(zly + 1) % n];
      const R = Math.abs(c) < .05 ? [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2] : (() => { const t = ((Q[0] - P[0]) * b[1] - (Q[1] - P[1]) * b[0]) / c; return Math.abs(t) > 900 ? [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2] : [P[0] + a[0] * t, P[1] + a[1] * t]; })();
      w = w.map((v, i) => i === zly ? R : v).filter((_, i) => i !== (zly + 1) % n);
    }
    if (poleWielokata(w) < 4000) return [];
  }
  return czysty(w);
}

/** Naroża ścięte łukiem o promieniu `r` (mniejszym przy krótkich bokach), łuk co ok. 12°. */
export function zaokraglij(p, r, krok = .21) {
  const n = p.length, w = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], ux = a[0] - b[0], uz = a[1] - b[1], vx = c[0] - b[0], vz = c[1] - b[1], lu = Math.sqrt(ux * ux + uz * uz), lv = Math.sqrt(vx * vx + vz * vz);
    const cs = Math.max(-1, Math.min(1, (ux * vx + uz * vz) / (lu * lv))), kat = Math.acos(cs), skret = Math.PI - kat; if (skret < .06) { w.push(b.slice()); continue; }
    const t = Math.min(r / Math.tan(kat / 2), lu * .46, lv * .46), R = t * Math.tan(kat / 2), ax = b[0] + ux / lu * t, az = b[1] + uz / lu * t, bx = b[0] + vx / lv * t, bz = b[1] + vz / lv * t;
    const mx = ux / lu + vx / lv, mz = uz / lu + vz / lv, ml = Math.sqrt(mx * mx + mz * mz) || 1, D = R / Math.sin(kat / 2), ox = b[0] + mx / ml * D, oz = b[1] + mz / ml * D;
    const f0 = Math.atan2(az - oz, ax - ox); let df = Math.atan2(bz - oz, bx - ox) - f0; df -= Math.round(df / (2 * Math.PI)) * 2 * Math.PI; const m = Math.max(1, Math.ceil(Math.abs(df) / krok));
    for (let k = 0; k <= m; k++) w.push([ox + Math.cos(f0 + df * k / m) * R, oz + Math.sin(f0 + df * k / m) * R]);
  }
  return w;
}

/** Krzywa gładka przez punkty [t, v]: v(t), poza końcami stała. */
export function krzywaPrzez(pkt) {
  const n = pkt.length, m = pkt.map((_, i) => i === 0 ? (pkt[1][1] - pkt[0][1]) / (pkt[1][0] - pkt[0][0]) : i === n - 1 ? (pkt[n - 1][1] - pkt[n - 2][1]) / (pkt[n - 1][0] - pkt[n - 2][0]) : (pkt[i + 1][1] - pkt[i - 1][1]) / (pkt[i + 1][0] - pkt[i - 1][0]));
  return (t) => {
    if (t <= pkt[0][0]) return pkt[0][1]; if (t >= pkt[n - 1][0]) return pkt[n - 1][1];
    let i = 0; while (t > pkt[i + 1][0]) i++;
    const h = pkt[i + 1][0] - pkt[i][0], u = (t - pkt[i][0]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * pkt[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * pkt[i + 1][1] + (u3 - u2) * h * m[i + 1];
  };
}

/** Losowość z ziarna: ta sama kolejność liczb przy każdym uruchomieniu. */
export function losy(ziarno) { let a = ziarno >>> 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function skrot(a, b = 0, c = 0) { let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ Math.imul(c | 0, 0xc2b2ae3d); h = Math.imul(h ^ h >>> 15, 0x7feb352d); h = Math.imul(h ^ h >>> 13, 0x846ca68b); return (h ^ h >>> 16) >>> 0; }
