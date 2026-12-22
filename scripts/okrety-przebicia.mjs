// Przebicia szkieletu przez poszycie (reguła gra-3d): belki fizyki RYSOWANE przez obraz (bez niewidocznych stężeń obiektów
// rzadkiego), z połową grubości, względem prawdziwych płyt i części z GLB. Dwie miary (te same co `sprawdz.py` narzędzia
// eksportu w `.tmp/blender/fizyka-wspolne/` — `przebicia.py` i `wnetrze.py`; zmiana definicji = zmiana w obu miejscach):
//  1) NAD / POD — mapa wysokości wszystkich trójkątów (komórka 4 j.; każdy trójkąt próbkowany gęsto, kolumna = cała komórka wokół
//     punktu siatki, odczyt round jak `kolumna()` w fizyka/pole.js), belka próbkowana co 2 j.: wierzch belki > wierzch kolumny + 1 j.
//     (nad poszyciem) albo spód < spód kolumny − 1 j. (pod dnem);
//  2) WYSTAJE — wnętrze okrętu z wokseli (1,5 j. modelu): powierzchnia płyt i części (bez obiektów `parametry.brylaPomin` danych
//     rzadkich: broń, wieża główna, kontenery, pokrywy), domknięcie morfologiczne o 2 woksele (zewnętrze = widoczne z brzegu siatki
//     wzdłuż y i z + 6 kroków zalewania), tylko między najniższą a najwyższą powierzchnią kolumny; belka wystaje, gdy jakaś próbka
//     osi jest bliżej zewnętrza niż połowa grubości (luz pół woksela; wierzch / spód kolumny z otoczenia 3 × 3 kolumn). Łapie to, czego mapa wysokości nie widzi: belkę w powietrzu pod nawisem
//     (wysięgnik dźwigu, przestrzeń między silnikami a stępką) i wystającą bokiem przez burtę.
// Dawna miara (raster punktowy `mapaWysokosci` + odczyt floor — wpadała w szczeliny między płytami pokładu i czytała komórkę
// przesuniętą o pół oczka; liczby sprzed 2026-12-13b): `--stara`. Obraz = fizyka: belek się nie chowa — wynik to lista do poprawy danych.
//   node scripts/okrety-przebicia.mjs [--stara] [--bez-wokseli]
import { readFileSync, existsSync } from 'node:fs';
import { daneModelu, wariantRzadki } from '../src/okrety-szkielet/scena.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
import { mapaWysokosci } from '../src/okrety-szkielet/fizyka/pole.js';
const STARA = process.argv.includes('--stara'), WOKSELE = !process.argv.includes('--bez-wokseli');
const rd = (p) => readFileSync('.' + p);
const POMIN = ['czesc__bron-', 'czesc__wieza-glowna', 'czesc__kontener-', 'czesc__pokrywa-'];
const WN = { h: 1.5, r: 2, zalew: 6, gMax: 10 };            // jak wnetrze.py (H_WOKSEL, R_DOMKNIECIA, ZALEW, G_MAX)

/** Mapa wysokości „pole” (przebicia.py, tryb 'pole'): trójkąty próbkowane co ≤ pół komórki, punkt do komórki round. */
function mapaPole(pos, tri, cell = 4) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pos.length; i += 3) { x0 = Math.min(x0, pos[i]); x1 = Math.max(x1, pos[i]); y0 = Math.min(y0, pos[i + 1]); y1 = Math.max(y1, pos[i + 1]); }
  const W = Math.max(1, Math.ceil((x1 - x0) / cell) + 1), H = Math.max(1, Math.ceil((y1 - y0) / cell) + 1);
  const top = new Float64Array(W * H).fill(-Infinity), bot = new Float64Array(W * H).fill(Infinity);
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    const L = Math.max(Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]), Math.hypot(pos[c] - pos[b], pos[c + 1] - pos[b + 1], pos[c + 2] - pos[b + 2]),
      Math.hypot(pos[a] - pos[c], pos[a + 1] - pos[c + 1], pos[a + 2] - pos[c + 2]));
    const k = Math.min(400, Math.max(1, Math.ceil(L / (cell * 0.5))));
    for (let i = 0; i <= k; i++) for (let j = 0; i + j <= k; j++) {
      const u = i / k, v = j / k, w = 1 - u - v;
      const x = pos[a] * w + pos[b] * u + pos[c] * v, y = pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v, z = pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v;
      const ix = Math.floor((x - x0) / cell + 0.5), iy = Math.floor((y - y0) / cell + 0.5);
      if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
      const p = iy * W + ix; if (z > top[p]) top[p] = z; if (z < bot[p]) bot[p] = z;
    }
  }
  return { x0, y0, cell, W, H, top, bot, odczyt: 0.5 };
}

/** Wnętrze z wokseli (wnetrze.py) w jednostkach modelu: { o, n, h, g } — g: głębokość (1 = warstwa brzegowa, 0 = zewnątrz). */
function wnetrze(Pm, tri, triStart, nazwy, pomin, { h, r, zalew, gMax }) {
  const uzyte = []; for (let o = 0; o < nazwy.length; o++) if (!pomin.some((p) => nazwy[o].startsWith(p))) uzyte.push(o);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const o of uzyte) for (let t = triStart[o]; t < triStart[o + 1]; t++) { const v = tri[t] * 3; for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], Pm[v + q]); hi[q] = Math.max(hi[q], Pm[v + q]); } }
  const pad = (r + 3) * h; for (let q = 0; q < 3; q++) { lo[q] -= pad; hi[q] += pad; }
  const ym = Math.max(Math.abs(lo[1]), Math.abs(hi[1]));
  const n = [Math.ceil((hi[0] - lo[0]) / h), Math.ceil(2 * ym / h), Math.ceil((hi[2] - lo[2]) / h)]; n[1] += n[1] % 2;
  const og = [lo[0], -n[1] * h / 2, lo[2]], [nx, ny, nz] = n, sx = ny * nz, N = nx * sx;
  const pow = new Uint8Array(N), kt = new Float64Array(nx * ny).fill(-Infinity), kb = new Float64Array(nx * ny).fill(Infinity);
  for (const o of uzyte) for (let t = triStart[o]; t < triStart[o + 1]; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    const L = Math.max(Math.hypot(Pm[b] - Pm[a], Pm[b + 1] - Pm[a + 1], Pm[b + 2] - Pm[a + 2]), Math.hypot(Pm[c] - Pm[b], Pm[c + 1] - Pm[b + 1], Pm[c + 2] - Pm[b + 2]),
      Math.hypot(Pm[a] - Pm[c], Pm[a + 1] - Pm[c + 1], Pm[a + 2] - Pm[c + 2]));
    const k = Math.min(600, Math.max(1, Math.ceil(L / (h * 0.5))));
    for (let i = 0; i <= k; i++) for (let j = 0; i + j <= k; j++) {
      const u = i / k, v = j / k, w = 1 - u - v;
      const x = Pm[a] * w + Pm[b] * u + Pm[c] * v, y = Pm[a + 1] * w + Pm[b + 1] * u + Pm[c + 1] * v, z = Pm[a + 2] * w + Pm[b + 2] * u + Pm[c + 2] * v;
      const I = Math.floor((x - og[0]) / h), J = Math.floor((y - og[1]) / h), K = Math.floor((z - og[2]) / h);
      pow[I * sx + J * nz + K] = 1; const kc = I * ny + J; if (z > kt[kc]) kt[kc] = z; if (z < kb[kc]) kb[kc] = z;
    }
  }
  const dyl = (m) => {                                     // 6-sąsiedztwo
    const out = m.slice();
    for (let p = 0; p < nx * ny; p++) { const b = p * nz; for (let k = 1; k < nz; k++) { out[b + k] |= m[b + k - 1]; out[b + k - 1] |= m[b + k]; } }
    for (let i = 0; i < nx; i++) for (let j = 1; j < ny; j++) { const b1 = i * sx + j * nz, b0 = b1 - nz; for (let k = 0; k < nz; k++) { out[b1 + k] |= m[b0 + k]; out[b0 + k] |= m[b1 + k]; } }
    for (let i = 1; i < nx; i++) { const b1 = i * sx, b0 = b1 - sx; for (let q = 0; q < sx; q++) { out[b1 + q] |= m[b0 + q]; out[b0 + q] |= m[b1 + q]; } }
    return out;
  };
  const brzeg = (o) => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const b = i * sx + j * nz; if (i === 0 || i === nx - 1 || j === 0 || j === ny - 1) o.fill(0, b, b + nz); else { o[b] = 0; o[b + nz - 1] = 0; } }
    return o;
  };
  const erozja = (m, pelna) => {
    if (!pelna) {
      const out = m.slice();
      for (let p = 0; p < nx * ny; p++) { const b = p * nz; for (let k = 1; k < nz; k++) { out[b + k] &= m[b + k - 1]; out[b + k - 1] &= m[b + k]; } }
      for (let i = 0; i < nx; i++) for (let j = 1; j < ny; j++) { const b1 = i * sx + j * nz, b0 = b1 - nz; for (let k = 0; k < nz; k++) { out[b1 + k] &= m[b0 + k]; out[b0 + k] &= m[b1 + k]; } }
      for (let i = 1; i < nx; i++) { const b1 = i * sx, b0 = b1 - sx; for (let q = 0; q < sx; q++) { out[b1 + q] &= m[b0 + q]; out[b0 + q] &= m[b1 + q]; } }
      return brzeg(out);
    }
    let cur = m;                                            // sześcian 3×3×3 = trzy odcinki: x, y, z po kolei
    { const out = cur.slice(); for (let i = 1; i < nx; i++) { const b1 = i * sx, b0 = b1 - sx; for (let q = 0; q < sx; q++) { out[b1 + q] &= cur[b0 + q]; out[b0 + q] &= cur[b1 + q]; } } cur = out; }
    { const out = cur.slice(); for (let i = 0; i < nx; i++) for (let j = 1; j < ny; j++) { const b1 = i * sx + j * nz, b0 = b1 - nz; for (let k = 0; k < nz; k++) { out[b1 + k] &= cur[b0 + k]; out[b0 + k] &= cur[b1 + k]; } } cur = out; }
    { const out = cur.slice(); for (let p = 0; p < nx * ny; p++) { const b = p * nz; for (let k = 1; k < nz; k++) { out[b + k] &= cur[b + k - 1]; out[b + k - 1] &= cur[b + k]; } } cur = out; }
    return brzeg(cur);
  };
  let zam = pow; for (let q = 0; q < r; q++) zam = dyl(zam);
  const ext = new Uint8Array(N);
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {            // widoczność wzdłuż y
    for (let j = 0; j < ny; j++) { const p = i * sx + j * nz + k; if (zam[p]) break; ext[p] = 1; }
    for (let j = ny - 1; j >= 0; j--) { const p = i * sx + j * nz + k; if (zam[p]) break; ext[p] = 1; }
  }
  for (let p = 0; p < nx * ny; p++) {                                   // wzdłuż z
    const b = p * nz;
    for (let k = 0; k < nz; k++) { if (zam[b + k]) break; ext[b + k] = 1; }
    for (let k = nz - 1; k >= 0; k--) { if (zam[b + k]) break; ext[b + k] = 1; }
  }
  let e = ext, ile = e.reduce((s, v) => s + v, 0);
  for (let q = 0; q < zalew; q++) {
    const e2 = dyl(e); let s = 0; for (let p = 0; p < N; p++) { e2[p] &= zam[p] ^ 1; s += e2[p]; }
    if (s === ile) break; e = e2; ile = s;
  }
  for (let q = 0; q < r; q++) e = dyl(e);
  {                                                        // wierzch / spód kolumny z otoczenia 3 × 3 (ściana na granicy woksela)
    const t2 = kt.slice(), b2 = kb.slice();
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= nx || c >= ny) continue;
      const q = a * ny + c; if (kt[q] > t2[i * ny + j]) t2[i * ny + j] = kt[q]; if (kb[q] < b2[i * ny + j]) b2[i * ny + j] = kb[q];
    }
    kt.set(t2); kb.set(b2);
  }
  const wn = new Uint8Array(N);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const kc = i * ny + j, b = i * sx + j * nz;
    for (let k = 0; k < nz; k++) { const zc = og[2] + (k + 0.5) * h; wn[b + k] = (e[b + k] ^ 1) & (zc <= kt[kc] && zc >= kb[kc] ? 1 : 0); }
  }
  const g = new Uint8Array(N); let cur = wn;
  for (let kk = 1; kk <= gMax; kk++) {
    let jest = 0; for (let p = 0; p < N; p++) if (cur[p]) { g[p] = kk; jest = 1; }
    if (!jest) break; cur = erozja(cur, kk % 2 === 0);
  }
  return { o: og, n, h, g, nz, sx };
}
function odlWn(W, x, y, z) {
  const I = Math.floor((x - W.o[0]) / W.h), J = Math.floor((y - W.o[1]) / W.h), K = Math.floor((z - W.o[2]) / W.h);
  if (I < 0 || J < 0 || K < 0 || I >= W.n[0] || J >= W.n[1] || K >= W.n[2]) return -W.h;
  const g = W.g[I * W.sx + J * W.nz + K];
  return g > 0 ? (g - 0.5) * W.h : -W.h;
}

const wynik = {};
for (const [k, m] of Object.entries(MODELE_SZKIELETU)) {
  if (m.probny) continue;
  const p = plikiModelu(k), glb = rd(p.glb);
  const rz = existsSync('.' + p.rzadki.szkielet) ? { sj: JSON.parse(rd(p.rzadki.szkielet)), pj: JSON.parse(rd(p.rzadki.plyty)) } : null;
  const d0 = daneModelu(JSON.parse(rd(p.szkielet)), JSON.parse(rd(p.plyty)), parsujGlb(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length)), { uklad: m.uklad, klucz: k, nazwa: m.nazwa, rzadki: rz });
  const tr = d0.glb.trafienia, us = m.uklad?.s || 1, ud = [m.uklad?.dx || 0, m.uklad?.dy || 0, 0], com = d0.com;
  const mpPole = mapaPole(tr.pos, tr.tri), mpStara = STARA ? Object.assign(mapaWysokosci(tr.pos, tr.tri, 4), { odczyt: 0 }) : null;
  let Wx = null;
  if (WOKSELE) {
    const Pm = new Float64Array(tr.pos.length);                        // rama gry (− com) → jednostki modelu
    for (let i = 0; i < tr.pos.length; i += 3) for (let q = 0; q < 3; q++) Pm[i + q] = (tr.pos[i + q] + com[q] - ud[q]) / us;
    const par = rz?.sj?.parametry || {};
    Wx = wnetrze(Pm, tr.tri, tr.triStart, d0.pj.obiekty.map((o) => o.nazwa), par.brylaPomin || POMIN, { ...WN, ...(par.wnetrze || {}) });
  }
  for (const [wariant, d] of [['pelny', d0], ['rzadki', wariantRzadki(d0)]]) {
    const sz = d.szS;
    const licz = (mp) => {
      const top = (x, y) => { const i = Math.floor((x - mp.x0) / mp.cell + mp.odczyt), j = Math.floor((y - mp.y0) / mp.cell + mp.odczyt); if (i < 0 || j < 0 || i >= mp.W || j >= mp.H) return [NaN, NaN]; return [mp.top[j * mp.W + i], mp.bot[j * mp.W + i]]; };
      let nad = 0, pod = 0, pozaObrysem = 0, maksNad = 0, maksPod = 0; const najgorsze = [], klasy = {};
      for (let e = 0; e < sz.a.length; e++) {
        if (sz.niewid && sz.niewid[e]) continue;                         // obraz tej belki nie rysuje (stężenie obiektu w rzadkim)
        const a = sz.a[e], b = sz.b[e];
        const ax = sz.pos[a * 3] - com[0], ay = sz.pos[a * 3 + 1] - com[1], az = sz.pos[a * 3 + 2] - com[2];
        const bx = sz.pos[b * 3] - com[0], by = sz.pos[b * 3 + 1] - com[1], bz = sz.pos[b * 3 + 2] - com[2];
        const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.ceil(L / 2)), pol = 0.5 * Math.sqrt(sz.przekroj[e]);
        let wNad = 0, wPod = 0, poza = false;
        for (let s = 0; s <= n; s++) {
          const t = s / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
          const [tp, bt] = top(x, y);
          if (!Number.isFinite(tp)) { poza = true; continue; }
          wNad = Math.max(wNad, z + pol - tp); wPod = Math.max(wPod, bt - (z - pol));
        }
        if (poza) pozaObrysem++;
        if (wNad > 1) { nad++; klasy[sz.klasa[e]] = (klasy[sz.klasa[e]] || 0) + 1; najgorsze.push({ e, nad: +wNad.toFixed(1), klasa: sz.klasa[e], srodek: [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2].map((v) => Math.round(v)) }); }
        if (wPod > 1) pod++;
        maksNad = Math.max(maksNad, wNad); maksPod = Math.max(maksPod, wPod);
      }
      najgorsze.sort((p_, q) => q.nad - p_.nad);
      return { nadKlasy: klasy, nadPoszyciem: nad, podDnem: pod, pozaObrysem, maksNad: +maksNad.toFixed(1), maksPod: +maksPod.toFixed(1), top5: najgorsze.slice(0, 5) };
    };
    const w = { belki: sz.a.length, rysowane: sz.a.length - (sz.niewid ? sz.niewid.reduce((s, v) => s + v, 0) : 0), ...licz(mpPole) };
    if (STARA) { const st = licz(mpStara); w.staraMiara = { nadPoszyciem: st.nadPoszyciem, podDnem: st.podDnem, maksNad: st.maksNad, maksPod: st.maksPod }; }
    if (Wx) {                                                            // wnętrze z wokseli (jednostki modelu: węzły z JSON)
      const sj = wariant === 'rzadki' ? d.sjWariantu : d.sj, Wz = sj.wezly; let wyst = 0, maks = 0; const role = {}, najg = [];
      for (const bl of sj.belki) {
        if (wariant === 'rzadki' ? bl.obiekt != null : false) continue;
        const A = Wz[bl.a], B = Wz[bl.b], pol = 0.5 * Math.sqrt((bl.przekroj?.w || 3) * (bl.przekroj?.h || 3));
        const L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), n = Math.max(2, Math.ceil(L / (Wx.h * 0.5)) + 1);
        let mn = Infinity;
        for (let s = 0; s < n; s++) { const t = s / (n - 1); mn = Math.min(mn, odlWn(Wx, A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t)); }
        const zap = (mn - pol) * us;
        // luz pół woksela (błąd dyskretyzacji, jak sprawdz.py)
        if (mn - pol < -0.5 * Wx.h) { wyst++; const r = bl.rola || bl.klasa; role[r] = (role[r] || 0) + 1; maks = Math.max(maks, -zap); najg.push({ zap: +zap.toFixed(1), rola: r, srodek: [0, 1, 2].map((q) => Math.round(us * (A[q] + B[q]) / 2 + ud[q] - com[q])) }); }
      }
      najg.sort((p_, q) => p_.zap - q.zap);
      w.wystaje = wyst; w.wystajeRole = role; w.wystajeMaks = +maks.toFixed(1); w.wystajeTop5 = najg.slice(0, 5);
    }
    wynik[`${k}/${wariant}`] = w;
  }
}
for (const [k, w] of Object.entries(wynik)) {
  console.log(k.padEnd(22), JSON.stringify({ ...w, top5: undefined, wystajeTop5: undefined }));
  if (w.top5.length) console.log('   nad:', w.top5.map((t) => `${t.nad} j. kl${t.klasa} @${t.srodek}`).join(' | '));
  if (w.wystajeTop5?.length) console.log('   wystaje:', w.wystajeTop5.map((t) => `${t.zap} j. ${t.rola} @${t.srodek}`).join(' | '));
}
