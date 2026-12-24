// ZAPADLISKO · obraz bez Blendera i bez karty: programowy rysownik na wątkach procesora. Scenę zapisuje podglad.py, kody powierzchni jak w grze.
//   node podglad.mjs <scena.bin> <wynik.png> [--noc] [--szer=1920] [--ss=2] [--watki=8] [--jasno=1] [--kod]
// Scena: 8 bajtów długości nagłówka, JSON { siatki: [{ n, od }], egzemplarze: [[nr, 12 liczb macierzy]…], kamera, slonce, tekstury }, dalej Float32: po siatce
// pozycje (n × 3), normalne (n × 3), barwy (n × 4), łuna lamp (n × 3). Osie sceny: X lot, Y kosmos, Z góra; trójkąty po trzy narożniki, przodem do iloczynu wektorowego.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';

const norm = (v) => { const d = Math.hypot(...v); return v.map((q) => q / d); };
const il = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Rasteryzacja pasa wierszy: bufor widoczności (głębia, numer egzemplarza, numer trójkąta). `P` — { o, f, r, u, W, H, sk, orto } */
function rasteruj(D, P, y0p, y1p, gl, kto, co) {
  const { o, f, r, u, W, H, sk, orto } = P, bliska = 4;
  for (let e = 0; e < D.egz.length; e++) {
    const [nr, ...m] = D.egz[e], s = D.siatki[nr], pos = D.pos[nr], S = s.kula;
    // kula obejmująca: szybki odsiew całego egzemplarza
    const sx = m[0] * S[0] + m[1] * S[1] + m[2] * S[2] + m[3] - o[0], sy = m[4] * S[0] + m[5] * S[1] + m[6] * S[2] + m[7] - o[1], sz = m[8] * S[0] + m[9] * S[1] + m[10] * S[2] + m[11] - o[2], R = S[3] * Math.sqrt(Math.max(m[0] ** 2 + m[4] ** 2 + m[8] ** 2, m[1] ** 2 + m[5] ** 2 + m[9] ** 2, m[2] ** 2 + m[6] ** 2 + m[10] ** 2));
    const d0 = sx * f[0] + sy * f[1] + sz * f[2]; if (!orto && d0 < -R) continue;
    const zz = orto ? 1 : Math.max(d0 - R, 1), py = H / 2 - (sx * u[0] + sy * u[1] + sz * u[2]) * sk / (orto ? 1 : Math.max(d0, 1));
    if (orto ? (py + R * sk < y0p || py - R * sk > y1p) : (d0 > R * 1.5 && (py + R * sk / zz * 1.3 < y0p || py - R * sk / zz * 1.3 > y1p))) continue;
    // macierz egzemplarza → przestrzeń kamery
    const A = [r, u, f].map((w) => [w[0] * m[0] + w[1] * m[4] + w[2] * m[8], w[0] * m[1] + w[1] * m[5] + w[2] * m[9], w[0] * m[2] + w[1] * m[6] + w[2] * m[10], w[0] * (m[3] - o[0]) + w[1] * (m[7] - o[1]) + w[2] * (m[11] - o[2])]);
    const [a, b, c] = A, n = s.n, V = new Float64Array(9);
    for (let t = 0; t < n; t += 3) {
      for (let k = 0; k < 3; k++) { const i = (t + k) * 3, x = pos[i], y = pos[i + 1], z = pos[i + 2]; V[k * 3] = a[0] * x + a[1] * y + a[2] * z + a[3]; V[k * 3 + 1] = b[0] * x + b[1] * y + b[2] * z + b[3]; V[k * 3 + 2] = c[0] * x + c[1] * y + c[2] * z + c[3]; }
      if (orto) { tr(V[0], V[1], V[2], V[3], V[4], V[5], V[6], V[7], V[8], e, t); continue; }
      const z0 = V[2] > bliska, z1 = V[5] > bliska, z2 = V[8] > bliska, ile = z0 + z1 + z2;
      if (ile === 3) { tr(V[0], V[1], V[2], V[3], V[4], V[5], V[6], V[7], V[8], e, t); continue; }
      if (!ile) continue;
      const Q = []; // przycięcie bliską płaszczyzną
      for (let k = 0; k < 3; k++) { const i = k * 3, j = (k + 1) % 3 * 3, wa = V[i + 2] > bliska, wb = V[j + 2] > bliska; if (wa) Q.push([V[i], V[i + 1], V[i + 2]]); if (wa !== wb) { const w = (bliska - V[i + 2]) / (V[j + 2] - V[i + 2]); Q.push([V[i] + (V[j] - V[i]) * w, V[i + 1] + (V[j + 1] - V[i + 1]) * w, bliska + 1e-6]); } }
      for (let k = 1; k + 1 < Q.length; k++) tr(...Q[0], ...Q[k], ...Q[k + 1], e, t);
    }
  }
  function tr(x0, y0, z0, x1, y1, z1, x2, y2, z2, e, t) {
    const w0 = orto ? 1 : 1 / z0, w1 = orto ? 1 : 1 / z1, w2 = orto ? 1 : 1 / z2, ax = W / 2 + x0 * sk * w0, ay = H / 2 - y0 * sk * w0, bx = W / 2 + x1 * sk * w1, by = H / 2 - y1 * sk * w1, cx = W / 2 + x2 * sk * w2, cy = H / 2 - y2 * sk * w2;
    const pole = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); const tyl = pole >= 0; if (tyl && (!D.tyl || pole === 0)) return;
    const X0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)), X1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - .5)), Y0 = Math.max(y0p, Math.ceil(Math.min(ay, by, cy) - .5)), Y1 = Math.min(y1p - 1, Math.floor(Math.max(ay, by, cy) - .5)); if (X0 > X1 || Y0 > Y1) return;
    const q = 1 / pole, za = orto ? z0 : -w0, zb = orto ? z1 : -w1, zc = orto ? z2 : -w2, dl0 = -(cy - by) * q, dl1 = -(ay - cy) * q;
    for (let y = Y0; y <= Y1; y++) {
      const py = y + .5, px = X0 + .5; let l0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * q, l1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * q, p = (y - y0p) * W + X0;
      for (let x = X0; x <= X1; x++, p++, l0 += dl0, l1 += dl1) { if (l0 < 0 || l1 < 0) continue; const l2 = 1 - l0 - l1; if (l2 < 0) continue; let z = l0 * za + l1 * zb + l2 * zc; if (tyl) z *= .9997; if (z < gl[p]) { gl[p] = z; kto[p] = tyl ? -2 - t : t; co[p] = e; } }
    }
  }
}

function wczytaj(sab) {
  const dv = new DataView(sab), dl = dv.getUint32(0, true), nag = JSON.parse(Buffer.from(new Uint8Array(sab, 8, dl).slice()).toString('utf8')), od = 8 + dl + (4 - dl % 4) % 4, D = { ...nag, egz: nag.egzemplarze, pos: [], nor: [], kol: [], lun: [] };
  for (const s of nag.siatki) { const p = od + s.od * 4; D.pos.push(new Float32Array(sab, p, s.n * 3)); D.nor.push(new Float32Array(sab, p + s.n * 12, s.n * 3)); D.kol.push(new Float32Array(sab, p + s.n * 24, s.n * 4)); D.lun.push(new Float32Array(sab, p + s.n * 40, s.n * 3)); }
  D.tek = {}; for (const [k, t] of Object.entries(nag.tekstury ?? {})) { const p = od; D.tek[k] = { w: t.w, h: t.h, k: t.k, poziomy: t.poziomy.map(([o, w, h]) => ({ w, h, d: new Float32Array(sab, p + o * 4, w * h * t.k) })) }; }
  return D;
}

/** Próbka tekstury z mipmapą: u, v w powtórzeniach, `slad` — szerokość piksela w tekselach poziomu 0. */
function probka(T, u, v, slad, wy) {
  const q = Math.min(T.poziomy.length - 1, Math.max(0, Math.round(Math.log2(Math.max(slad, 1))))), L = T.poziomy[q], x = Math.floor((u - Math.floor(u)) * L.w), y = Math.floor((v - Math.floor(v)) * L.h), i = (Math.min(y, L.h - 1) * L.w + Math.min(x, L.w - 1)) * T.k; for (let k = 0; k < T.k; k++) wy[k] = L.d[i + k];
}

const gladko = (a, b, x) => { const q = Math.min(1, Math.max(0, (x - a) / (b - a))); return q * q * (3 - 2 * q); };

if (!isMainThread) {
  const { sab, P, Pc, noc, krok, wy, ss, szer, kodyTylko } = workerData, D = wczytaj(sab), W = P.W, H = P.H, cien = workerData.cien && new Float32Array(workerData.cien);
  const L = D.slonce, wynik = new Float32Array(wy);
  if (krok === 'cien') { const [a, b] = workerData.pas, gl = new Float32Array(W * (b - a)).fill(Infinity), kto = new Int32Array(gl.length), co = new Int32Array(gl.length); rasteruj(D, P, a, b, gl, kto, co); new Float32Array(workerData.cienWy).set(gl, a * W); parentPort.postMessage(0); }
  else {
    for (;;) {
      const nr = Atomics.add(new Int32Array(workerData.licznik), 0, 1); const a = nr * workerData.wys * ss; if (a >= H) break; const b = Math.min(H, a + workerData.wys * ss);
      const gl = new Float32Array(W * (b - a)).fill(Infinity), kto = new Int32Array(gl.length).fill(-1), co = new Int32Array(gl.length); rasteruj(D, P, a, b, gl, kto, co); cieniuj(a, b, gl, kto, co);
    }
    parentPort.postMessage(0);
  }
  function cieniuj(a, b, gl, kto, co) {
    const { o, f, r, u, sk } = P, w4 = [0, 0, 0, 0], q1 = 1 / (ss * ss);
    for (let y = a; y < b; y++) for (let x = 0; x < W; x++) {
      const p = (y - a) * W + x, t = kto[p], mm = (Math.floor(y / ss) * szer + Math.floor(x / ss)) * 3;
      const vx = (x + .5 - W / 2) / sk, vy = (H / 2 - y - .5) / sk; let dx = f[0] + r[0] * vx + u[0] * vy, dy = f[1] + r[1] * vx + u[1] * vy, dz = f[2] + r[2] * vx + u[2] * vy;
      if (t < -1) { wynik[mm] += .01 * q1; wynik[mm + 1] += 1.6 * q1; wynik[mm + 2] += .01 * q1; continue; }
      if (t < 0) { const g = Math.hypot(dx, dy, dz), n = Math.max(0, -dy / g); wynik[mm] += (.004 + .02 * n) * q1; wynik[mm + 1] += (.006 + .05 * n) * q1; wynik[mm + 2] += (.012 + .11 * n) * q1; continue; }
      const [nr, ...m] = D.egz[co[p]], pos = D.pos[nr], nor = D.nor[nr], kol = D.kol[nr], z = P.orto ? gl[p] : -1 / gl[p], X = o[0] + dx * z, Y = o[1] + dy * z, Z = o[2] + dz * z, i = t * 3;
      const q = (k) => { const e = i + k * 3, a0 = pos[e], a1 = pos[e + 1], a2 = pos[e + 2]; return [m[0] * a0 + m[1] * a1 + m[2] * a2 + m[3], m[4] * a0 + m[5] * a1 + m[6] * a2 + m[7], m[8] * a0 + m[9] * a1 + m[10] * a2 + m[11]]; }, A = q(0), B = q(1), C = q(2);
      const e1 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], w = [X - A[0], Y - A[1], Z - A[2]], d11 = e1[0] ** 2 + e1[1] ** 2 + e1[2] ** 2, d12 = e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2], d22 = e2[0] ** 2 + e2[1] ** 2 + e2[2] ** 2, w1 = w[0] * e1[0] + w[1] * e1[1] + w[2] * e1[2], w2 = w[0] * e2[0] + w[1] * e2[1] + w[2] * e2[2], dt = d11 * d22 - d12 * d12 || 1e-9; let l1 = (d22 * w1 - d12 * w2) / dt, l2 = (d11 * w2 - d12 * w1) / dt; l1 = Math.min(1, Math.max(0, l1)); l2 = Math.min(1 - l1, Math.max(0, l2)); const l0 = 1 - l1 - l2;
      const g3 = (T, k) => l0 * T[i + k] + l1 * T[i + 3 + k] + l2 * T[i + 6 + k], n0 = g3(nor, 0), n1 = g3(nor, 1), n2 = g3(nor, 2); let nx = m[0] * n0 + m[1] * n1 + m[2] * n2, ny = m[4] * n0 + m[5] * n1 + m[6] * n2, nz = m[8] * n0 + m[9] * n1 + m[10] * n2; const dn = Math.hypot(nx, ny, nz) || 1; nx /= dn; ny /= dn; nz /= dn;
      const j = t * 4, g4 = (k) => l0 * kol[j + k] + l1 * kol[j + 4 + k] + l2 * kol[j + 8 + k]; let cr = g4(0), cg = g4(1), cb = g4(2); const kod = kol[j + 3], odl = z * Math.hypot(dx, dy, dz), slad = odl / sk * 1.0;
      // Słońce z cieniem, wypełnienie od otwartej strony, planeta
      let ER = .017, EG = .017, EB = .017; const nl = nx * L[0] + ny * L[1] + nz * L[2], fil = Math.max(0, (nx * -.351 + ny * .802 + nz * .481) * .9 + .1);
      if (!noc) {
        let s = Math.max(0, nl);
        if (s > 0 && cien) { const cx = X + nx * 5 - Pc.o[0], cy = Y + ny * 5 - Pc.o[1], cz = Z + nz * 5 - Pc.o[2], hx = Pc.W / 2 + (cx * Pc.r[0] + cy * Pc.r[1] + cz * Pc.r[2]) * Pc.sk, hy = Pc.H / 2 - (cx * Pc.u[0] + cy * Pc.u[1] + cz * Pc.u[2]) * Pc.sk, hz = cx * Pc.f[0] + cy * Pc.f[1] + cz * Pc.f[2]; let sw = 0; for (let a1 = -1; a1 <= 1; a1++) for (let b1 = -1; b1 <= 1; b1++) { const X_ = Math.floor(hx + a1), Y_ = Math.floor(hy + b1); sw += (X_ < 0 || Y_ < 0 || X_ >= Pc.W || Y_ >= Pc.H || cien[Y_ * Pc.W + X_] > hz - 5) ? 1 : 0; } s *= sw / 9; }
        ER += s * .8 + fil * .143 + .046; EG += s * .776 + fil * .156 + .044; EB += s * .74 + fil * .17 + .040;
      } else { ER += .012 + fil * .010 + Math.max(0, -ny) * .012; EG += .013 + fil * .012 + Math.max(0, -ny) * .02; EB += .016 + fil * .016 + Math.max(0, -ny) * .035; }
      const lun = D.lun[nr]; ER += g3(lun, 0); EG += g3(lun, 1); EB += g3(lun, 2);
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), bu = az > Math.max(ax, ay) ? X : (ax > ay ? Y : X), bv = az > Math.max(ax, ay) ? Y : Z; let R, G, Bb; const V = 1 / Math.hypot(dx, dy, dz), nv = Math.min(1, Math.abs(nx * dx + ny * dy + nz * dz) * V), F = (1 - nv) ** 4;
      if (Math.abs(kod - .35) < .03) {                                           // szkło fasady: ciepłe pokoje z atlasu
        const l = Math.max(.001, Math.hypot(nx, ny)); probka(D.tek.biura, ((ny * X - nx * Y) / l + (nx * X + ny * Y + nz * Z) * .73) / 576, -Z / 448, slad / (576 / D.tek.biura.w), w4); const pi = (1 - gladko(.35, .76, Math.abs(nz))) * w4[3]; R = (.018 * ER + w4[0] * pi) + .05 * F; G = (.034 * EG + w4[1] * pi) + .07 * F; Bb = (.042 * EB + w4[2] * pi) + .1 * F; }
      else if (kod > .87 && kod < .89 && !kodyTylko) { R = cr * (.7 + ER); G = cg * (.7 + EG); Bb = cb * (.7 + EB); }
      else if (kod >= .55) { const moc = (kod > .77 ? 1.89 : .64) + (kod > .98 ? 1.05 : 0); R = cr * moc; G = cg * moc; Bb = cb * moc; if (Math.abs(kod - .57) < .008) { R += cr * .5 * ER; G += cg * .5 * EG; Bb += cb * .5 * EB; } }
      else if (Math.abs(kod - .52) < .008) { R = cr * (ER * .9 + (noc ? .35 : .1)) + .06 * F; G = cg * (EG * .9 + (noc ? .35 : .1)) + .09 * F; Bb = cb * (EB * .9 + (noc ? .35 : .1)) + .14 * F; }
      else { probka(D.tek.blacha, bu / 412, bv / 412, slad / (412 / D.tek.blacha.w), w4); const ark = w4[0] * .83 + .52; R = cr * ER * ark * 1.07 + .012 * F; G = cg * EG * ark * 1.07 + .016 * F; Bb = cb * EB * ark * 1.07 + .024 * F; }
      const mg = 1 - Math.exp(-Math.max(0, odl - 6000) / 90000);
      wynik[mm] += (R * (1 - mg) + .02 * mg) * q1; wynik[mm + 1] += (G * (1 - mg) + .03 * mg) * q1; wynik[mm + 2] += (Bb * (1 - mg) + .05 * mg) * q1;
    }
  }
} else {
  const arg = process.argv.slice(2), opc = Object.fromEntries(arg.filter((q) => q.startsWith('--')).map((q) => { const [k, v] = q.slice(2).split('='); return [k, v ?? '1']; })), [wej, wyj] = arg.filter((q) => !q.startsWith('--')), t0 = Date.now();
  const st = fs.statSync(wej).size, sab = new SharedArrayBuffer(st + 8), fd = fs.openSync(wej); { const b = new Uint8Array(sab); let o = 0; while (o < st) o += fs.readSync(fd, b, o, Math.min(1 << 28, st - o), o); } fs.closeSync(fd);
  const D = wczytaj(sab), szer = +(opc.szer ?? 1920), wys = Math.round(szer * 9 / 16), ss = +(opc.ss ?? 2), watki = +(opc.watki ?? 8), noc = !!opc.noc, tu = fileURLToPath(import.meta.url);
  for (const s of D.siatki) if (!s.kula) throw new Error('brak kuli');
  const k = D.kamera, f = norm(k.przod), r = norm(il(f, [0, 0, 1])), u = il(r, f), P = { o: k.oko, f, r, u, W: szer * ss, H: wys * ss, sk: k.orto ? szer * ss / k.orto : wys * ss / 2 / Math.tan(k.fov * Math.PI / 360), orto: !!k.orto };
  let cien = null, Pc = null; const N = 4096;
  const pusc = (dane) => new Promise((r_, x) => { const w = new Worker(tu, { workerData: dane, resourceLimits: { maxOldGenerationSizeMb: 1500 } }); w.on('message', r_); w.on('error', x); });
  if (!noc) {
    const L = D.slonce, fc = L.map((q) => -q), rc = norm(il(fc, [0, 0, 1])), uc = il(rc, fc), s = D.cien ?? [k.oko[0] + f[0] * 2500, k.oko[1] + f[1] * 2500, -800, 5200]; Pc = { o: [s[0] + L[0] * 20000, s[1] + L[1] * 20000, s[2] + L[2] * 20000], f: fc, r: rc, u: uc, W: N, H: N, sk: N / 2 / s[3], orto: true };
    cien = new SharedArrayBuffer(N * N * 4); await Promise.all(Array.from({ length: watki }, (_, i) => pusc({ sab, P: Pc, krok: 'cien', pas: [Math.floor(i * N / watki), Math.floor((i + 1) * N / watki)], cienWy: cien, wy: new SharedArrayBuffer(4) })));
  }
  const wy = new SharedArrayBuffer(szer * wys * 12), licznik = new SharedArrayBuffer(4); await Promise.all(Array.from({ length: watki }, () => pusc({ sab, P, Pc, cien, noc, krok: 'obraz', wy, ss, szer, wys: Math.ceil(wys / watki / 2), licznik })));
  const o = new Float32Array(wy), jas = +(opc.jasno ?? 1); if (jas !== 1) for (let i = 0; i < o.length; i++) o[i] *= jas;
  // blask jak w render.py: próg 0,9, trzy szerokości
  if (D.tyl) { let ile = 0; for (let i = 0; i < szer * wys; i++) if (o[i * 3] < .02 && o[i * 3 + 2] < .02 && o[i * 3 + 1] > 1.5) ile++; fs.writeFileSync(`${wyj}.json`, JSON.stringify({ tyly: ile / (szer * wys) })); }      // udział pikseli, w których widać tył ściany
  const sr = { w: szer >> 1, h: wys >> 1 }, j = new Float32Array(sr.w * sr.h * 3); for (let y = 0; y < sr.h; y++) for (let x = 0; x < sr.w; x++) for (let c = 0; c < 3; c++) { let s = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = ((y * 2 + b) * szer + x * 2 + a) * 3, l = Math.max(o[i], o[i + 1], o[i + 2]); s += l > .9 ? Math.min(o[i + c], 4) * (l - .9) / l : 0; } j[(y * sr.w + x) * 3 + c] = s / 4; }
  const rozmyj = (z, R) => { let a = z; for (let pr = 0; pr < 2; pr++) for (const poz of [true, false]) { const b = new Float32Array(a.length), n = poz ? sr.w : sr.h, m = poz ? sr.h : sr.w; for (let q = 0; q < m; q++) for (let c = 0; c < 3; c++) { let s = 0; const ix = (i) => (poz ? q * sr.w + Math.min(n - 1, Math.max(0, i)) : Math.min(n - 1, Math.max(0, i)) * sr.w + q) * 3 + c; for (let i = -R; i <= R; i++) s += a[ix(i)]; for (let i = 0; i < n; i++) { b[ix(i)] = s / (2 * R + 1); s += a[ix(i + R + 1)] - a[ix(i - R)]; } } a = b; } return a; };
  const sk_ = szer / 1920, B = [[2, .35], [7, .28], [20, .20]].map(([R, w]) => [rozmyj(j, Math.max(1, Math.round(R * sk_))), w]);
  const aces = (c) => Math.min(1, Math.max(0, c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14))), srgb = (c) => c <= .0031308 ? c * 12.92 : 1.055 * c ** .41666 - .055, raw = Buffer.alloc((szer * 3 + 1) * wys);
  for (let y = 0; y < wys; y++) for (let x = 0; x < szer; x++) for (let c = 0; c < 3; c++) { const q = (Math.min(sr.h - 1, y >> 1) * sr.w + Math.min(sr.w - 1, x >> 1)) * 3 + c; let v = o[(y * szer + x) * 3 + c]; for (const [b, w] of B) v += b[q] * w; raw[y * (szer * 3 + 1) + 1 + x * 3 + c] = Math.round(255 * srgb(aces(v))); }
  const crc = (b) => zlib.crc32(b) >>> 0, cz = (t, d) => { const h = Buffer.alloc(8), e = Buffer.alloc(4), q = Buffer.concat([Buffer.from(t), d]); h.writeUInt32BE(d.length); e.writeUInt32BE(crc(q)); return Buffer.concat([h.subarray(0, 4), q, e]); }, ih = Buffer.alloc(13); ih.writeUInt32BE(szer, 0); ih.writeUInt32BE(wys, 4); ih[8] = 8; ih[9] = 2;
  fs.mkdirSync(path.dirname(path.resolve(wyj)), { recursive: true }); fs.writeFileSync(wyj, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), cz('IHDR', ih), cz('IDAT', zlib.deflateSync(raw, { level: 5 })), cz('IEND', Buffer.alloc(0))])); console.log(`${wyj}  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
