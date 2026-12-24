// Umowne tło podglądu Palma Nova: grunt z `uklad.grunt`, lustra wody i kanał jako prosta siatka z prostym światłem. Tylko dla `miastoB-podglad.mjs`.
export function tlo(uklad, krok = 90) {
  const poz = [], idx = [], rodz = [], wy = {}, x0 = -900, g0 = -979, nx = Math.ceil(38600 / krok), ng = Math.ceil(12300 / krok);
  for (let j = 0; j <= ng; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * krok, g = g0 + j * krok, w = uklad.woda.poziom(x, g), h = w ?? uklad.grunt(x, g); uklad.rama(x, g, Number.isFinite(h) ? h : 14, wy); poz.push(wy.x, wy.y, wy.z); }
  const b = (i, j) => { const x = x0 + (i + .5) * krok, g = g0 + (j + .5) * krok; const br = uklad.woda.brzeg(x, g), w = uklad.woda.poziom(x, g), h = uklad.grunt(x, g); return w !== null && br < 0 ? 0 : w !== null ? 0 : h < -100 ? 4 : br < 75 ? 1 : h > 60 ? 2 : 3; };
  for (let j = 0; j < ng; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, c = a + nx + 1, r = b(i, j); idx.push(a, c + 1, a + 1, a, c, c + 1); rodz.push(r, r); }
  // kanał: dno i ściana miasta
  const sc = (P, r) => { const o = poz.length / 3; for (const p of P) { uklad.rama(...p, wy); poz.push(wy.x, wy.y, wy.z); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); rodz.push(r, r); };
  for (let x = -12000; x < 60000; x += 3000) { sc([[x, -620, -1650], [x + 3000, -620, -1650], [x + 3000, -3700, -1650], [x, -3700, -1650]], 5); if (x + 3000 <= 6000 || x >= 13000) { sc([[x, -620, 14], [x + 3000, -620, 14], [x + 3000, -620, -1650], [x, -620, -1650]], 6); sc([[x, -440, 16], [x + 3000, -440, 16], [x + 3000, -620, 16], [x, -620, 16]], 3); } sc([[x, -3700, 100], [x, -3700, -1650], [x + 3000, -3700, -1650], [x + 3000, -3700, 100]], 6); sc([[x, -7700, 100], [x, -3700, 100], [x + 3000, -3700, 100], [x + 3000, -7700, 100]], 6); }
  const BARWY = [[.02, .30, .36], [.62, .50, .33], [.075, .135, .045], [.33, .32, .25], [.15, .135, .12], [.10, .11, .125], [.52, .42, .22]];
  const P = Float32Array.from(poz), I = Uint32Array.from(idx);
  return { poz: P, idx: I, barwa(t, p, d, odl, wynik, o, { noc, S, L, los2 }) {
    const r = rodz[t], c = BARWY[r], a = I[t * 3] * 3, b_ = I[t * 3 + 1] * 3, e = I[t * 3 + 2] * 3, u = [P[b_] - P[a], P[b_ + 1] - P[a + 1], P[b_ + 2] - P[a + 2]], v = [P[e] - P[a], P[e + 1] - P[a + 1], P[e + 2] - P[a + 2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const ln = Math.hypot(...n) || 1; n = n.map((q) => q / ln); if (n[2] < 0 && r < 5) n = n.map((q) => -q);
    const nl = Math.max(0, n[0] * L.x + n[1] * L.y + n[2] * L.z) * S, E = noc ? .03 : .10 + .80 * nl, sz = 1 + (los2(Math.floor(p[0] / 26), Math.floor(p[1] / 26)) - .5) * (r === 2 ? .7 : .12); let m = E * sz; const w = r === 0 ? 1 : 0;
    for (let k = 0; k < 3; k++) wynik[o + k] = c[k] * m + (w ? [.004, .05, .062][k] * (noc ? 1.1 : 1.2) : 0); void odl; void d;
  } };
}
