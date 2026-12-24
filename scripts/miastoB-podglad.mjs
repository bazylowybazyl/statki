#!/usr/bin/env node
// PODGLĄD ZESTAWU PALMA NOVA BEZ KARTY I BEZ CHROME: programowy obraz, w którym piksele liczy PRAWDZIWY shader materiału (WGSL z three
// przetłumaczony na JS), a listy, poziomy i progi daje kod gry (`src/3d/miastoB/zestaw.js`). Woda, grunt i kanał są tu umowne.
//   node scripts/miastoB-podglad.mjs model perla kaskada           — model z trzech stron, poziomy 0 / 1 / 2 obok siebie (--poziom=0: sam pełny)
//   node scripts/miastoB-podglad.mjs gra 1500 7500 --noc            — kadr gry z okrętem w x = 1500 i 7500 m planu
//   node scripts/miastoB-podglad.mjs punkt 3300,1750,800:12800,3300,120:50   — z punktu na punkt planu (x,g,h), kąt widzenia
//   node scripts/miastoB-podglad.mjs miara                         — tabela modeli: trójkąty, progi, sylwetka i barwa poziomów
// Parametry: --zestaw=<katalog> (domyślnie assets/terra-nova/miasto-b) --wy=<katalog> --szer=1920 --ss=1 --noc --watki=6 --dal=<razy: odległość modelu>
// Na żywo w grze i na karcie: `scripts/webgpu/miasto-b.mjs`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { encodePng } from './webgpu/png.mjs';

const TU = fileURLToPath(import.meta.url), KORZEN = path.resolve(path.dirname(TU), '..');
const par = isMainThread ? process.argv.slice(2) : [], opcja = (n, d) => { const q = par.find((a) => a === `--${n}` || a.startsWith(`--${n}=`)); return q === undefined ? d : q.includes('=') ? q.slice(n.length + 3) : true; };

// ── Wątek obrazu ──
async function watek() {
  const { scenaB, kadrGry, kadrPunkt, wgslSiatek } = await import('./miastoB-scena.mjs'), { tlumacz } = await import('../tests/helpers/wgslNaJs.mjs'), { CIEN_B, cienCpu, mapaCieniaB } = await import('../src/3d/miastoB/cienMiastaB.js'), { cienCialUniforms } = await import('../src/3d/slonce/cienCial.js'), { tabelaWzorow } = await import('../src/3d/miastoB/zestaw.js'), { DataUtils } = await import('three/webgpu');
  const { kat, noc } = workerData, S = await scenaB({ kat }), { z, uklad, W, pliki: Z } = S, E = z.egzemplarze, L = z.listy, M = z.modele, NZ = 'RingStocznia:B:zestaw:', { wyn } = await wgslSiatek(z.siatki.filter((m) => /:(bryły|ekrany|szkło)$/.test(m.name)), W, uklad);
  const mapa = mapaCieniaB(), H = (o) => DataUtils.fromHalfFloat(mapa.dane[o]), tex = { load: (x, y) => [H(y * CIEN_B.nx + x), 0, 0, 1] };
  /** Shader pikseli z WGSL jako funkcja JS: wejścia wierzchołków to pola `we`, wynik wraca przez textureStore. */
  function shader(nazwa) {
    const q = wyn[NZ + nazwa]; if (!q) return null; let f = q.f.replace(/^\/\/ .*$/gm, (w) => (w === '// flow' ? w : '')); const wej = [...f.matchAll(/@location\( \d+ \) (v\w+) : (vec\d<f32>|f32)/g)].map((m) => [m[1], m[2]]), i0 = f.indexOf('fn main'); let cialo = f.slice(i0);
    cialo = cialo.replace(/fn main\([\s\S]*?\) -> OutputStruct/, 'fn main() -> OutputStruct').replace(/\( render\.cameraWorldMatrix \* vec4<f32>\( v_positionView, 0\.0 \) \)\.xyz/g, 'we.wzglOka.xyz').replace(/dpdx\( vMbP\.xyz \)/g, 'we.pdx.xyz').replace(/dpdy\( vMbP\.xyz \)/g, 'we.pdy.xyz').replace(/dpd[xy]\( (\w+) \)/g, '( $1 * 0.0 )');      // pochodna normalnej w szkle tylko wygładza odblask
    for (const [n] of wej) cialo = cialo.replace(new RegExp(`\\b${n}\\b`, 'g'), `we.${n}`);
    cialo = cialo.replace(/\n\s*Output = [^;]+;/, '').replace(/output\.color = ([^;]+);/, 'textureStore(wynik, vec2<u32>( 0u, 0u ), $1);').replace(/return output;/, 'return;');
    f = f.slice(0, i0) + `struct weStruct {\n${wej.map(([n, t]) => `${n} : ${t}`).join(',\n')},\nwzglOka : vec3<f32>,\npdx : vec3<f32>,\npdy : vec3<f32>\n};\nvar<uniform> we : weStruct;\n` + cialo;
    const biegnij = tlumacz(f), we = Object.fromEntries([...wej.map(([n]) => n), 'wzglOka', 'pdx', 'pdy'].map((n) => [n, { x: 0, y: 0, z: 0, w: 0 }])), O = { uniformy: { ...we }, bufory: {}, tekstury: { wynik: { store: (_, c) => { KOLOR = c; } } } }, byly = new Set();
    for (const u of [...q.builder.uniforms.fragment, ...q.builder.uniforms.vertex]) if (!byly.has(u.name) && !(u.name in we)) { byly.add(u.name); Object.defineProperty(O.uniformy, u.name, { get: () => u.node.value ?? u.value, enumerable: true, configurable: true }); }
    for (const m of f.matchAll(/var (\w+) : texture_2d<f32>/g)) O.tekstury[m[1]] = tex;
    return { we, licz() { biegnij(0, O); return KOLOR; } };
  }
  /** Etap wierzchołków z WGSL: { licz(nr na liście, nr wierzchołka) → varyingi } — dla rzeczy ruchomych i szkła, których położenia nie zna procesor. */
  function wierzcholki(nazwa, geo, lista) {
    const q = wyn[NZ + nazwa]; if (!q) return null; const i0 = q.v.indexOf('fn main'), wej = [...q.v.slice(i0).matchAll(/@location\( \d+ \) (\w+) : vec(\d)<f32>/g)].map((m) => m[1]); let c = q.v.slice(i0).replace(/fn main\([\s\S]*?\) -> VaryingsStruct/, 'fn main() -> VaryingsStruct').replace(/\tpositionLocal = vec3<f32>\( 0\.0, 0\.0, 0\.0 \);/, '').replace(/\tpositionLocal = nodeVar[\s\S]*?\/\/ result/, '\t// result').replace(/varyings\.builtinClipSpace[^;]*;/, '').replace(/return varyings;/, 'return;');
    for (const n of wej) c = c.replace(new RegExp(`\\b${n}\\b`, 'g'), `we.${n}`); c = c.replace(/varyings\.(\w+) = ([^;]+);/g, 'textureStore(o_$1, vec2<u32>( 0u, 0u ), $2);');
    const biegnij = tlumacz(q.v.slice(0, i0) + `struct weStruct {\n${wej.map((n) => `${n} : vec${n === 'position' ? 3 : 4}<f32>`).join(',\n')}\n};\nvar<uniform> we : weStruct;\n` + c), W_ = {}, wx = Object.fromEntries(wej.map((n) => [n, { x: 0, y: 0, z: 0, w: 0 }])), O = { uniformy: { ...wx }, bufory: {}, tekstury: new Proxy({}, { get: (_, n) => ({ store: (__, w) => { W_[n.slice(2)] = w; } }) }) }, A = geo.attributes;
    for (const u of q.builder.uniforms.vertex) { const v = u.node.value; if (v?.isBufferAttribute || v?.array) O.bufory[u.name] = v.array; else if (!(u.name in wx)) Object.defineProperty(O.uniformy, u.name, { get: () => u.node.value, configurable: true, enumerable: true }); } O.bufory.mbLista = O.bufory.mbSzkloLista = lista; O.bufory.mbMiejsca = E.dane; O.bufory.mbWzory ??= WZORY;
    return (n, v) => { for (const k of wej) { const t = A[k], w = wx[k]; w.x = t.getX(v); w.y = t.getY(v); w.z = t.getZ(v); w.w = t.getW(v); } biegnij(n, O); return W_; };
  }
  const WZORY = tabelaWzorow(M), siatkaO = (n) => z.siatki.find((m) => m.name === NZ + n);
  let KOLOR = null; const SZ = shader('szkło'), wB = wierzcholki('bryły', siatkaO('bryły').geometry, L.lista), wS = SZ && wierzcholki('szkło', siatkaO('szkło').geometry, L.szkloLista), BR = shader('bryły'), EK = shader('ekrany'), we = BR.we;
  // planeta za ścianą miasta i Słońce: wartości jak w kadrze gry nad Ziemią
  const C = cienCialUniforms, ustawOko = (oko) => { W.oko.value.set(oko.x, oko.y, oko.z); W.noc.value = noc ? 1 : 0; const c = W.obrot.value.x, s = W.obrot.value.y, sc = (x, y) => [x * c - y * s, x * s + y * c], R = 6371000, [px, py] = sc(-oko.x, -(R + 350000) - oko.y), l = S.slonce.value; C.poswiata.value.set(px, py, -oko.z, R); { const m = noc ? .02 : 1; C.poswiataBarwa.value.set(.62 * m, .80 * m, 1.05 * m); } C.slonce.value.set(l.x * 1.5e11, l.y * 1.5e11, l.z * 1.5e11, 7e8); C.wlaczony.value = noc ? 1 : 0; C.cialo[0].value.set(l.x * 1e7, l.y * 1e7, l.z * 1e7, noc ? 7e6 : 0); C.zasieg[0].value.set(1e12, 2e12); };
  const grunt = workerData.bezTla ? null : (await import('./miastoB-tlo.mjs')).tlo(uklad);
  const los2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

  /** Obraz pasa wierszy [y0, y1): zwraca liniowe RGB. `zadanie`: { oko, przod, fov, W, H, wiersze, wymus? } */
  function obraz({ oko, widok, szer, wys, y0, y1, czas = 12, wymus = null }) {
    ustawOko(oko); z.odNowa(); if (!wymus) z.klatka(oko, czas, widok); const wier = y1 - y0, gl = new Float32Array(szer * wier).fill(Infinity), nr = new Int32Array(szer * wier).fill(-1), T = [], fw = widok.przod, u0 = [fw[1], -fw[0], 0], lu = Math.hypot(...u0) || 1, pr = u0.map((v) => v / lu), up = [pr[1] * fw[2] - pr[2] * fw[1], pr[2] * fw[0] - pr[0] * fw[2], pr[0] * fw[1] - pr[1] * fw[0]], fo = wys / 2 / Math.tan(widok.fov * Math.PI / 360);
    let cel = null; const lista = []; if (wymus) lista.push(...wymus); else for (const [R, zast] of [[L.pelne, 0], [L.zProgiem, 1]]) for (const b of R) { const r = b / 4, od = L.rekordy[r + 4], ile = L.rekordy[r + 1]; for (let i = od; i < od + ile; i++) { const e = L.lista[i], n = e & 0xfffff, p = e >>> 20; if (zast) { const m = M[E.model[n]], q = E.skala[n], a = n * 3, d = Math.max(0, Math.hypot(E.poz[a] - oko.x, E.poz[a + 1] - oko.y, E.poz[a + 2] - oko.z) - E.r[n]), wl = d < m.progi[0] * q ? 0 : d < m.progi[1] * q ? 1 : 2; if (p !== wl) continue; } lista.push([n, p, i]); } }
    const rysuj = (v, idx, od, ile, ref) => {      // v: w kamerze x, y, z(głąb)
      for (let t = od; t < od + ile; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, za = v[a + 2], zb = v[b + 2], zc = v[c + 2]; if (za < 4 || zb < 4 || zc < 4) { if (za < 4 && zb < 4 && zc < 4) continue; obetnij(v, a, b, c, ref + (t - od) / 3); continue; }
        trojkat(szer / 2 + v[a] / za * fo, wys / 2 - v[a + 1] / za * fo, 1 / za, szer / 2 + v[b] / zb * fo, wys / 2 - v[b + 1] / zb * fo, 1 / zb, szer / 2 + v[c] / zc * fo, wys / 2 - v[c + 1] / zc * fo, 1 / zc, ref + (t - od) / 3);
      }
    };
    const obetnij = (v, a, b, c, ref) => { const P = [a, b, c].map((o) => [v[o], v[o + 1], v[o + 2]]), Q = []; for (let i = 0; i < 3; i++) { const p = P[i], q = P[(i + 1) % 3]; if (p[2] >= 4) Q.push(p); if (p[2] >= 4 !== q[2] >= 4) { const s = (4 - p[2]) / (q[2] - p[2]); Q.push([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, 4]); } } const e = Q.map((p) => [szer / 2 + p[0] / p[2] * fo, wys / 2 - p[1] / p[2] * fo, 1 / p[2]]); for (let i = 1; i < e.length - 1; i++) trojkat(...e[0], ...e[i], ...e[i + 1], ref); };
    const trojkat = (ax, ay, aw, bx, by, bw, cx, cy, cw, ref) => {
      const pole = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (cel ? Math.abs(pole) < 1e-9 : pole >= 0) return;      // ekran ma y w dół: przód ma ujemne pole
      const ya = Math.max(y0, Math.ceil(Math.min(ay, by, cy) - .5)), yb = Math.min(y1 - 1, Math.floor(Math.max(ay, by, cy) - .5)); if (yb < ya) return; const xa = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)), xb = Math.min(szer - 1, Math.floor(Math.max(ax, bx, cx) - .5)), d = 1 / pole;
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const X = x + .5, Y = y + .5, l0 = ((bx - X) * (cy - Y) - (cx - X) * (by - Y)) * d; if (l0 < 0) continue; const l1 = ((cx - X) * (ay - Y) - (ax - X) * (cy - Y)) * d; if (l1 < 0 || l0 + l1 > 1) continue; const g = 1 / (l0 * aw + l1 * bw + (1 - l0 - l1) * cw), q = (y - y0) * szer + x, G = cel ? cel.gl : gl; if (g < G[q] && (!cel || g < gl[q])) { if (cel && G[q] === Infinity) cel.ruszone.push(q); G[q] = g; (cel ? cel.nr : nr)[q] = ref; } }
    };
    let BUF = new Float32Array(3e5), ref = 0; const zakresy = [];
    /** Siatka z etapem wierzchołków z shadera: rysuje w buforze głębi (`rys`) i zostawia varyingi do cieniowania. */
    const zShadera = (licz, wpis, g, idx, rys) => { const V = new Array(g.wierzcholki), w = new Float32Array(g.wierzcholki * 3); for (let v = 0; v < g.wierzcholki; v++) { const q = licz(wpis, g.baza + v), o = {}; for (const k in q) o[k] = [...q[k]]; V[v] = o; const P = o.vMbR ?? o.vMbSr; w[v * 3] = P[0]; w[v * 3 + 1] = P[1]; w[v * 3 + 2] = P[2]; } rys(wKamere(w), g); return { V, P: w }; };
    const wKamere = (v) => { const w = new Float32Array(v.length); for (let i = 0; i < v.length; i += 3) { const X = v[i] - oko.x, Y = v[i + 1] - oko.y, Q = v[i + 2] - oko.z; w[i] = X * pr[0] + Y * pr[1] + Q * pr[2]; w[i + 1] = X * up[0] + Y * up[1] + Q * up[2]; w[i + 2] = X * fw[0] + Y * fw[1] + Q * fw[2]; } return w; };
    for (const [n, p, wpis] of lista) {
      if (E.ruch[n] && wpis !== undefined) { const g = M[E.model[n]].poziomy[p], t = zShadera(wB, wpis, g, Z.indeksy, (w) => rysuj(w, Z.indeksy, g.od, g.ile, ref)); zakresy.push({ od: ref, g, zS: t }); ref += g.ile / 3; continue; }
      const m = M[E.model[n]], g = m.poziomy[p], D = E.dane, o = n * 16, R = obrotM(D, o), b = g.pudlo, s = [D[o + 8], D[o + 9], D[o + 10]], k = [0, 1, 2].map((i) => (b[i + 3] - b[i]) / 65535), U = new Uint16Array(Z.wierzcholki.buffer, Z.wierzcholki.byteOffset + g.baza * 16, g.wierzcholki * 8), a = n * 3, t = wymus ? [D[o], D[o + 1], D[o + 2]] : [E.poz[a] - E.sr[a], E.poz[a + 1] - E.sr[a + 1], E.poz[a + 2] - E.sr[a + 2]]; if (BUF.length < g.wierzcholki * 3) BUF = new Float32Array(g.wierzcholki * 6);
      for (let v = 0; v < g.wierzcholki; v++) { const x = (b[0] + U[v * 8] * k[0]) * s[0], y = (b[1] + U[v * 8 + 1] * k[1]) * s[1], h = (b[2] + U[v * 8 + 2] * k[2]) * s[2], X = R[0] * x + R[1] * y + R[2] * h + t[0] - oko.x, Y = R[3] * x + R[4] * y + R[5] * h + t[1] - oko.y, Q = R[6] * x + R[7] * y + R[8] * h + t[2] - oko.z; BUF[v * 3] = X * pr[0] + Y * pr[1] + Q * pr[2]; BUF[v * 3 + 1] = X * up[0] + Y * up[1] + Q * up[2]; BUF[v * 3 + 2] = X * fw[0] + Y * fw[1] + Q * fw[2]; }
      zakresy.push({ od: ref, n, p, m, g, R, t, s, k, U }); rysuj(BUF, Z.indeksy, g.od, g.ile, ref); ref += g.ile / 3;
    }
    const odEkranow = ref, TA = []; if (EK) for (const e of z.ekrany) { if (wymus && (e.id !== M[E.model[wymus[0][0]]].id || e.egzemplarz)) continue; TA.push({ od: ref, e }); rysuj(wKamere(e.siatka.pos), e.siatka.idx, 0, e.siatka.n, ref); ref += e.siatka.n / 3; }
    // drzewa: obrazków z karty tu nie ma, więc korona to dwa złożone rombem trójkąty w barwie gatunku
    const odDrzew = ref, LAS = z.las; if (LAS && !wymus) { const n = LAS.stan.widac, w = new Float32Array(n * 12), idx = new Uint32Array(n * 6), { a, b } = LAS.dane; for (let i = 0; i < n; i++) { const t = LAS.lista[i] * 4, h = a[t + 3], sz = Math.min(b[t] * .34, h * .55), pion = b[t + 1] >= 9 && b[t + 1] < 11 ? .42 : .12, X = a[t] - oko.x, Y = a[t + 1] - oko.y, Q = a[t + 2] - oko.z, P = [[0, h * pion], [-sz, h * .7], [0, h], [sz, h * .7]]; for (let k = 0; k < 4; k++) { const q = i * 12 + k * 3; w[q] = X * pr[0] + Y * pr[1] + Q * pr[2] + P[k][0]; w[q + 1] = X * up[0] + Y * up[1] + Q * up[2] + P[k][1]; w[q + 2] = X * fw[0] + Y * fw[1] + Q * fw[2]; } idx.set([i * 4, i * 4 + 3, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 1], i * 6); } rysuj(w, idx, 0, idx.length, ref); ref += n * 2; }
    const odTla = ref; if (grunt && !wymus) { const w = wKamere(grunt.poz); rysuj(w, grunt.idx, 0, grunt.idx.length, ref); }
    // ── Cieniowanie ──
    const wynik = new Float32Array(szer * wier * 3), promien = (x, y) => { const a = (x + .5 - szer / 2) / fo, b = (wys / 2 - y - .5) / fo; return [fw[0] + pr[0] * a + up[0] * b, fw[1] + pr[1] * a + up[1] * b, fw[2] + pr[2] * a + up[2] * b]; }, u = mapa.uniform.value, c = W.obrot.value.x, sn = W.obrot.value.y;
    let zk = null; const znajdz = (r) => { if (zk && r >= zk.od && r < zk.od + zk.g.ile / 3) return zk; let a = 0, b = zakresy.length - 1; while (a < b) { const m = a + b + 1 >> 1; if (zakresy[m].od <= r) a = m; else b = m - 1; } return (zk = zakresy[a]); };
    /** Piksel z varyingami interpolowanymi w trójkącie: pochodne z przecięcia sąsiednich promieni z jego płaszczyzną. */
    const zVaryingow = (sh, t, idx, g, ti, P, x, y) => {
      const I = [idx[ti], idx[ti + 1], idx[ti + 2]], A = I.map((v) => [t.P[v * 3], t.P[v * 3 + 1], t.P[v * 3 + 2]]), a1 = [0, 1, 2].map((j) => A[1][j] - A[0][j]), a2 = [0, 1, 2].map((j) => A[2][j] - A[0][j]), N = [a1[1] * a2[2] - a1[2] * a2[1], a1[2] * a2[0] - a1[0] * a2[2], a1[0] * a2[1] - a1[1] * a2[0]], dt = (m, n) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2], d11 = dt(a1, a1), d12 = dt(a1, a2), d22 = dt(a2, a2), dd = d11 * d22 - d12 * d12 || 1;
      const bary = (Q) => { const a3 = [0, 1, 2].map((j) => Q[j] - A[0][j]), d31 = dt(a3, a1), d32 = dt(a3, a2), m1 = (d22 * d31 - d12 * d32) / dd, m2 = (d11 * d32 - d12 * d31) / dd; return [1 - m1 - m2, m1, m2]; }, zPromienia = (dx, dy) => { const e = promien(x + dx, y + dy), l = dt(N, [0, 1, 2].map((j) => A[0][j] - [oko.x, oko.y, oko.z][j])) / (dt(N, e) || 1e-9); return bary([oko.x + e[0] * l, oko.y + e[1] * l, oko.z + e[2] * l]); }, b0 = bary(P), war_ = (n, b) => t.V[I[0]][n].map((q, j) => q * b[0] + t.V[I[1]][n][j] * b[1] + t.V[I[2]][n][j] * b[2]), ust = (n, w) => { const q = sh.we[n]; if (q) { q.x = w[0]; q.y = w[1] ?? 0; q.z = w[2] ?? 0; q.w = w[3] ?? 0; } };
      for (const n of Object.keys(t.V[I[0]])) if (n !== 'v_positionView') ust(n, war_(n, b0)); const np = 'vMbP' in t.V[I[0]] ? 'vMbP' : 'vMbSp', p0 = war_(np, b0), p1 = war_(np, zPromienia(1, 0)), p2 = war_(np, zPromienia(0, 1)); ust('pdx', p1.map((v, j) => v - p0[j])); ust('pdy', p2.map((v, j) => p0[j] - v)); const rx = P[0] - oko.x, ry = P[1] - oko.y; ust('wzglOka', [rx * c - ry * sn, rx * sn + ry * c, P[2] - oko.z]); return sh.licz();
    };
    const A8 = Z.wierzcholki, war = new Float64Array(24), pw = new Float64Array(3), px_ = new Float64Array(3), py_ = new Float64Array(3);
    for (let y = y0; y < y1; y++) for (let x = 0; x < szer; x++) {
      const q = (y - y0) * szer + x, r = nr[q], o = q * 3; if (r < 0) { tloNieba(promien(x, y), wynik, o); continue; }
      const d = promien(x, y), g = gl[q], P = [oko.x + d[0] * g, oko.y + d[1] * g, oko.z + d[2] * g];
      if (r >= odTla) { grunt.barwa(r - odTla, P, d, g, wynik, o, { noc, S: noc ? 0 : cienCpu(H, u.x, u.y, P[0], P[1], P[2], 0, 0, 1), L: W.slonce.value, czas, los2 }); continue; }
      if (r >= odDrzew) { const t = LAS.lista[r - odDrzew >> 1], g = Math.floor(LAS.dane.b[t * 4 + 1]), S_ = noc ? 0 : cienCpu(H, u.x, u.y, LAS.dane.a[t * 4], LAS.dane.a[t * 4 + 1], LAS.dane.a[t * 4 + 2] + 6, 0, 0, 1), m = (noc ? .16 : .30 + .75 * S_) * (.8 + .4 * los2(t, 3)), k = g === 9 || g === 10 ? [.105, .150, .045] : g === 8 ? [.30, .14, .16] : [.060, .110, .030]; for (let j = 0; j < 3; j++) wynik[o + j] = k[j] * m * (noc ? [1.3, .9, .5][j] : 1); continue; }
      if (r >= odEkranow) { let k = TA.length - 1; while (TA[k].od > r) k--; const { e, od } = TA[k], G = e.siatka, v = (r - od) * 3, A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => G.pos[(v + i) * 3 + j])), a1 = [0, 1, 2].map((j) => A[1][j] - A[0][j]), a2 = [0, 1, 2].map((j) => A[2][j] - A[0][j]), a3 = [0, 1, 2].map((j) => P[j] - A[0][j]), dt = (m, n) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2], d11 = dt(a1, a1), d12 = dt(a1, a2), d22 = dt(a2, a2), d31 = dt(a3, a1), d32 = dt(a3, a2), dd = d11 * d22 - d12 * d12 || 1, m1 = (d22 * d31 - d12 * d32) / dd, m2 = (d11 * d32 - d12 * d31) / dd, uv = (j) => G.uv[v * 2 + j] * (1 - m1 - m2) + G.uv[(v + 1) * 2 + j] * m1 + G.uv[(v + 2) * 2 + j] * m2; Object.assign(EK.we.vMbEu, { x: uv(0), y: uv(1), z: e.wysokosc, w: z.ekrany.indexOf(e) * .137 % 1 }); const c_ = EK.licz(); wynik[o] = c_[0]; wynik[o + 1] = c_[1]; wynik[o + 2] = c_[2]; continue; }
      const zz = znajdz(r); if (zz.zS) { const c_ = zVaryingow(BR, zz.zS, Z.indeksy, zz.g, zz.g.od + (r - zz.od) * 3, P, x, y); wynik[o] = c_[0]; wynik[o + 1] = c_[1]; wynik[o + 2] = c_[2]; continue; }
      const { R, t, s, k, U, m } = zz, b = zz.g.pudlo, ti = zz.g.od + (r - zz.od) * 3, I = [Z.indeksy[ti], Z.indeksy[ti + 1], Z.indeksy[ti + 2]], loc = (Q) => { const X = Q[0] - t[0], Y = Q[1] - t[1], H_ = Q[2] - t[2]; return [R[0] * X + R[3] * Y + R[6] * H_, R[1] * X + R[4] * Y + R[7] * H_, R[2] * X + R[5] * Y + R[8] * H_]; };
      const w = I.map((v) => [(b[0] + U[v * 8] * k[0]) * s[0], (b[1] + U[v * 8 + 1] * k[1]) * s[1], (b[2] + U[v * 8 + 2] * k[2]) * s[2]]), e1 = [w[1][0] - w[0][0], w[1][1] - w[0][1], w[1][2] - w[0][2]], e2 = [w[2][0] - w[0][0], w[2][1] - w[0][1], w[2][2] - w[0][2]], N = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], NN = N[0] ** 2 + N[1] ** 2 + N[2] ** 2 || 1, p = loc(P), ok = loc([oko.x, oko.y, oko.z]);
      const traf = (dx, dy, cel) => { const e = promien(x + dx, y + dy), dl = [R[0] * e[0] + R[3] * e[1] + R[6] * e[2], R[1] * e[0] + R[4] * e[1] + R[7] * e[2], R[2] * e[0] + R[5] * e[1] + R[8] * e[2]], m1 = N[0] * dl[0] + N[1] * dl[1] + N[2] * dl[2], l = (N[0] * (w[0][0] - ok[0]) + N[1] * (w[0][1] - ok[1]) + N[2] * (w[0][2] - ok[2])) / (Math.abs(m1) < 1e-9 ? 1e-9 : m1); for (let i = 0; i < 3; i++) cel[i] = ok[i] + dl[i] * l; return cel; };
      traf(1, 0, px_); traf(0, 1, py_); const v2 = [p[0] - w[0][0], p[1] - w[0][1], p[2] - w[0][2]], l1 = Math.min(1, Math.max(0, ((v2[1] * e2[2] - v2[2] * e2[1]) * N[0] + (v2[2] * e2[0] - v2[0] * e2[2]) * N[1] + (v2[0] * e2[1] - v2[1] * e2[0]) * N[2]) / NN)), l2 = Math.min(1 - l1, Math.max(0, ((e1[1] * v2[2] - e1[2] * v2[1]) * N[0] + (e1[2] * v2[0] - e1[0] * v2[2]) * N[1] + (e1[0] * v2[1] - e1[1] * v2[0]) * N[2]) / NN)), l0 = 1 - l1 - l2, wg = [l0, l1, l2];
      war.fill(0); for (let i = 0; i < 3; i++) { const v = I[i], cc = U[v * 8 + 3], h = Math.floor(cc / 256), ox = h / 127.5 - 1, oy = (cc - h * 256) / 127.5 - 1, nz = 1 - Math.abs(ox) - Math.abs(oy), t_ = Math.max(-nz, 0); let nx = (ox - (ox >= 0 ? t_ : -t_)) / s[0], ny = (oy - (oy >= 0 ? t_ : -t_)) / s[1], nzz = nz / s[2]; const ln = Math.hypot(nx, ny, nzz) || 1; nx /= ln; ny /= ln; nzz /= ln; war[0] += nx * wg[i]; war[1] += ny * wg[i]; war[2] += nzz * wg[i]; const a = (zz.g.baza + v) * 16 + 8; for (let j = 0; j < 3; j++) { const q1 = A8[a + j] / 255, q2 = A8[a + 5 + j] / 255; war[3 + j] += q1 * q1 * wg[i]; war[8 + j] += q2 * q2 * 4 * wg[i]; } war[6] += A8[a + 3] / 255 * wg[i]; war[7] += A8[a + 4] / 255 * wg[i]; }
      const ust = (n, a, b_, c_, d_ = 0) => { const q_ = we[n]; if (q_) { q_.x = a; q_.y = b_; q_.z = c_; q_.w = d_; } };
      ust('vMbP', p[0], p[1], p[2], (zz.n * .61803) % 1); ust('vMbN', war[0], war[1], war[2]); ust('vMbR', P[0], P[1], P[2]); ust('vMbNr', R[0] * war[0] + R[1] * war[1] + R[2] * war[2], R[3] * war[0] + R[4] * war[1] + R[5] * war[2], R[6] * war[0] + R[7] * war[1] + R[8] * war[2]);
      ust('vMbK', war[3], war[4], war[5], war[6]); ust('vMbL', war[7], war[8], war[9], war[10]); ust('vMbF', 1, 0, m.r > 60 ? 1 : 0, 1); const rx = P[0] - oko.x, ry = P[1] - oko.y, rz = P[2] - oko.z; ust('wzglOka', rx * c - ry * sn, rx * sn + ry * c, rz); ust('pdx', px_[0] - p[0], px_[1] - p[1], px_[2] - p[2]); ust('pdy', p[0] - py_[0], p[1] - py_[1], p[2] - py_[2]);
      BR.licz(); wynik[o] = KOLOR[0]; wynik[o + 1] = KOLOR[1]; wynik[o + 2] = KOLOR[2];
    }
    // ── Szkło i kilwatery: od najdalszych, mieszanie jak w grze (One, OneMinusSrcAlpha) ──
    const szk = { gl: new Float32Array(gl.length).fill(Infinity), nr: new Int32Array(gl.length), ruszone: [] };
    if (SZ && !wymus) for (const b of L.szklo) { const r = b / 4, od = L.szkloRek[r + 4], nr = b / 20, m = M[nr >> 1], g = m.szklo[nr & 1] ?? m.szklo[0]; for (let i = od; i < od + L.szkloRek[r + 1]; i++) {
      const n = L.szkloLista[i] & 0xfffff, dx = E.poz[n * 3] - oko.x, dy = E.poz[n * 3 + 1] - oko.y, dz = E.poz[n * 3 + 2] - oko.z, w_ = dx * fw[0] + dy * fw[1] + dz * fw[2], r_ = E.r[n] * 3 + 60; if (w_ > r_ * 1.5) { const v = wys / 2 - (dx * up[0] + dy * up[1] + dz * up[2]) / w_ * fo, p = r_ / (w_ - r_) * fo; if (v + p < y0 || v - p > y1) continue; }      // poza pasem wierszy
      const t = zShadera(wS, i, g, Z.indeksyS, (w) => { cel = szk; rysuj(w, Z.indeksyS, g.od, g.ile, 0); cel = null; });
      for (const q of szk.ruszone) { const x = q % szer, y = y0 + (q - x) / szer, d = promien(x, y), G = szk.gl[q], P = [oko.x + d[0] * G, oko.y + d[1] * G, oko.z + d[2] * G], c_ = zVaryingow(SZ, t, Z.indeksyS, g, g.od + szk.nr[q] * 3, P, x, y), a = c_[3] ?? 1, o = q * 3; for (let k = 0; k < 3; k++) wynik[o + k] = c_[k] + wynik[o + k] * (1 - a); szk.gl[q] = Infinity; } szk.ruszone.length = 0;
    } }
    return { wynik, stan: { trojkaty: ref, rekordy: z.stan.rekordy, instancje: lista.length, poziomy: [...z.stan.poziomy] } };
  }
  const tloNieba = (d, w, o) => { const l = Math.hypot(...d), y = d[1] / l, h = d[2] / l, s = los2(Math.floor(d[0] / l * 700), Math.floor(h * 700)) > .9985 ? .5 : 0, t = Math.max(0, -y); const planeta = t > .22 && !workerData.bezTla ? Math.min(1, (t - .22) * 18) : 0; const m = noc ? .04 : 1; w[o] = s + planeta * .10 * m; w[o + 1] = s + planeta * .19 * m; w[o + 2] = s + planeta * .42 * m; };
  /** Zadanie wyższego poziomu → kadr. */
  function kadr(q) {
    if (q.rodzaj === 'gra') return kadrGry(uklad, q.x, q); if (q.rodzaj === 'punkt') return kadrPunkt(uklad, q.oko, q.cel, q.fov);
    const nr = M.findIndex((m) => m.id === q.id); if (nr < 0) throw new Error(`nie ma modelu ${q.id}`); const n = E.model.indexOf(nr), a = n * 16, m = M[nr], s = [0, 1, 2].map((k) => E.dane[a + k] + E.sr[n * 3 + k]), k = q.kat * Math.PI / 180, e = q.gora * Math.PI / 180, w = 2 * Math.atan2(E.dane[a + 6], E.dane[a + 7]), d = E.r[n] * q.dal / Math.tan(q.fov * Math.PI / 360), f = [-Math.cos(e) * Math.cos(k + w), -Math.cos(e) * Math.sin(k + w), -Math.sin(e)];
    return { oko: { x: s[0] - f[0] * d, y: s[1] - f[1] * d, z: s[2] - f[2] * d }, widok: { przod: f, fov: q.fov, aspect: q.szer / q.wys, wiersze: q.wys, gotowe: true }, wymus: [[n, q.poziom]] };
  }
  parentPort.on('message', (q) => { try { const k = kadr(q), w = obraz({ ...k, szer: q.szer, wys: q.wys, y0: q.y0, y1: q.y1 }); parentPort.postMessage({ y0: q.y0, ...w }, [w.wynik.buffer]); } catch (e) { parentPort.postMessage({ blad: e.stack }); } });
  parentPort.postMessage({ gotowe: true, modele: M.map((m) => m.id) });
}
function obrotM(D, o) { const [x, y, z, w] = [D[o + 4], D[o + 5], D[o + 6], D[o + 7]]; return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]; }

// ── Post jak w grze: próg i rozlanie bloomu, ACES, sRGB ──
function wywolaj(lin, W, H, ss) {
  const w = W / ss, h = H / ss, m = new Float32Array(w * h * 3); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = (y * W + x) * 3, b = ((y / ss | 0) * w + (x / ss | 0)) * 3; for (let k = 0; k < 3; k++) m[b + k] += Math.min(lin[a + k], 12) / (ss * ss); }
  const jas = new Float32Array(w * h * 3); for (let i = 0; i < w * h; i++) { const l = Math.max(m[i * 3], m[i * 3 + 1], m[i * 3 + 2]), k = l > .9 ? (l - .9) / l : 0; for (let c = 0; c < 3; c++) jas[i * 3 + c] = m[i * 3 + c] * k; }
  let suma = null; for (const [r, moc] of [[2, .30], [8, .20], [26, .12]]) { const q = rozmyj(rozmyj(jas, w, h, Math.round(r * w / 1920) || 1, 1), w, h, Math.round(r * w / 1920) || 1, w); suma ??= new Float32Array(w * h * 3); for (let i = 0; i < suma.length; i++) suma[i] += q[i] * moc; }
  const b = Buffer.alloc(w * h * 4); for (let i = 0; i < w * h; i++) { for (let k = 0; k < 3; k++) { const x = m[i * 3 + k] + suma[i * 3 + k], v = Math.min(1, Math.max(0, x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14))); b[i * 4 + k] = Math.round((v <= .0031308 ? v * 12.92 : 1.055 * v ** .41666 - .055) * 255); } b[i * 4 + 3] = 255; } return { w, h, b };
}
function rozmyj(a, w, h, r, krok) { const o = new Float32Array(a.length), n = krok === 1 ? w : h, m = krok === 1 ? h : w, sk = krok === 1 ? w : 1; for (let przebieg = 0, s = a; przebieg < 2; przebieg++, s = o.slice()) for (let j = 0; j < m; j++) for (let c = 0; c < 3; c++) { let S = 0; const at = (i) => (j * sk + Math.min(n - 1, Math.max(0, i)) * krok) * 3 + c; for (let i = -r; i <= r; i++) S += s[at(i)]; for (let i = 0; i < n; i++) { o[at(i)] = S / (2 * r + 1); S += s[at(i + r + 1)] - s[at(i - r)]; } } return o; }

// ── Główny wątek ──
async function main() {
  const [co, ...reszta] = par.filter((a) => !a.startsWith('--')), kat = path.resolve(opcja('zestaw', path.join(KORZEN, 'assets/terra-nova/miasto-b'))), wy = path.resolve(opcja('wy', path.join(KORZEN, '.tmp/miasto-b/zestaw/obrazy'))), noc = !!opcja('noc', false), szer = Number(opcja('szer', co === 'model' ? 960 : 1920)), wys = Math.round(szer * 9 / 16), ss = Number(opcja('ss', 1)), ile = Number(opcja('watki', 6)); fs.mkdirSync(wy, { recursive: true });
  if (co === 'miara') { const M = JSON.parse(fs.readFileSync(path.join(kat, 'miasto-b.json'), 'utf8')); for (const [id, m] of Object.entries(M.modele)) if (!reszta.length || reszta.includes(id)) console.log(`${id.padEnd(26)} ${m.trojkaty.join(' / ').padEnd(22)} progi ${m.progi.join(' / ').padEnd(22)} sylwetka ${m.kontrola.slice(1).map((k) => (k.obrys * 100).toFixed(0)).join(' / ')}%  tyłem ${m.kontrola.map((k) => (k.tylem * 100).toFixed(1)).join(' / ')}%  barwa ${m.kontrola.map((k) => k.barwa.map((v) => v.toFixed(2)).join(' ')).join(' | ')}`); return; }
  const W = szer * ss, H = wys * ss, zad = [];
  if (co === 'model') for (const id of reszta) { const p = opcja('poziom', null), poz = p === null ? [0, 1, 2] : [Number(p)]; zad.push({ nazwa: `${id}${noc ? '-noc' : ''}`, kafle: [[-125, 14], [35, 24], [150, 55]].flatMap(([k, g]) => poz.map((q) => ({ rodzaj: 'model', id, kat: Number(opcja('kat', k)), gora: Number(opcja('gora', g)), poziom: q, dal: Number(opcja('dal', .74)), fov: 36 }))), kol: poz.length }); }
  else if (co === 'gra') for (const x of reszta) zad.push({ nazwa: `gra-${x}${noc ? '-noc' : ''}`, kafle: [{ rodzaj: 'gra', x: Number(x), kat: Number(opcja('kat', 22)), d: Number(opcja('d', 3654)), obrot: Number(opcja('obrot', 0)) * Math.PI / 180, bok: Number(opcja('bok', 0)) }], kol: 1 });
  else if (co === 'punkt') reszta.forEach((p, i) => { const [a, b, f] = p.split(':'); zad.push({ nazwa: `${opcja('nazwa', 'punkt')}${i || ''}${noc ? '-noc' : ''}`, kafle: [{ rodzaj: 'punkt', oko: a.split(',').map(Number), cel: b.split(',').map(Number), fov: Number(f ?? 50) }], kol: 1 }); });
  else { console.log('model <id…> | gra <x…> | punkt x,g,h:x,g,h:fov | miara [id…]'); return; }
  const watki = await Promise.all(Array.from({ length: ile }, () => new Promise((ok, zle) => { const w = new Worker(TU, { workerData: { obraz: true, kat, noc, bezTla: co === 'model' } }); w.once('message', () => ok(w)); w.on('error', zle); })));
  for (const z of zad) {
    const t0 = performance.now(), kol = z.kol, rzedy = Math.ceil(z.kafle.length / kol), plotno = Buffer.alloc(szer * kol * wys * rzedy * 4); let stan = null;
    for (const [nr, k] of z.kafle.entries()) {
      const lin = new Float32Array(W * H * 3), pas = Math.max(8, Math.ceil(H / (ile * 4))), kolejka = []; for (let y = 0; y < H; y += pas) kolejka.push([y, Math.min(H, y + pas)]);
      await Promise.all(watki.map((w) => new Promise((ok, zle) => { const dalej = () => { const q = kolejka.shift(); if (!q) { w.removeAllListeners('message'); ok(); return; } w.postMessage({ ...k, szer: W, wys: H, y0: q[0], y1: q[1] }); }; w.on('message', (m) => { if (m.blad) { zle(new Error(m.blad)); return; } lin.set(m.wynik, m.y0 * W * 3); stan = m.stan; dalej(); }); dalej(); })));
      const o = wywolaj(lin, W, H, ss), x0 = nr % kol * szer, y0 = Math.floor(nr / kol) * wys; for (let y = 0; y < wys; y++) o.b.copy(plotno, ((y0 + y) * szer * kol + x0) * 4, y * szer * 4, (y + 1) * szer * 4);
    }
    const plik = path.join(wy, `${z.nazwa}.png`); fs.writeFileSync(plik, encodePng({ width: szer * kol, height: wys * rzedy, data: plotno })); console.log(`${plik}  ${JSON.stringify(stan)}  ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  }
  await Promise.all(watki.map((w) => w.terminate()));
}
if (!isMainThread && workerData?.obraz) await watek(); else if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === TU) { try { await main(); } catch (e) { console.error(e); process.exit(1); } }
