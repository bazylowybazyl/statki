#!/usr/bin/env node
// WIELKA KOLEJKA W KADRZE GRY, BEZ KARTY I BEZ CHROME: listy i bufory daje kod gry (`src/3d/miastoB/kolejka.js`), a wierzchołki i piksele liczy
// jej prawdziwy WGSL przetłumaczony na JS. Podpory, dworzec i reszta miasta idą z zestawu z prostszym światłem, woda i grunt są umowne.
//   node scripts/miastoB-kolejka-rysunek.mjs gra 1500 7500 [--noc]              kadr za okrętem w x planu
//   node scripts/miastoB-kolejka-rysunek.mjs punkt 3300,1750,800:12800,3300,120:50    z punktu na punkt planu (x,g,h), kąt widzenia
//   node scripts/miastoB-kolejka-rysunek.mjs sklad 3 -40,60,25:0,0,-5:45        przy trzecim składzie: oko i cel w jego osiach (przód, bok, góra)
//   node scripts/miastoB-kolejka-rysunek.mjs sklad @69300 …                      tak samo, w chwili, gdy środek składu jest w metrze 69 300 trasy
// Parametry: --szer=1920 --ss=2 --czas=100 --noc --bez=zestaw,tlo --nazwa=plik    Wynik: .tmp/miasto-b/kolejka/<nazwa>.png
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { KORZEN, KATALOG, SLONCE_B, kadrGry, kadrPunkt, plikiZKatalogu, ukladTestowy, wgslSiatek } from './miastoB-scena.mjs';
import { tlumacz } from '../tests/helpers/wgslNaJs.mjs';
import { zmienneWMain } from '../tests/helpers/wgslZmienne.mjs';
import { utworzRameB } from '../src/3d/miastoB/ramaB.js';
import { wczytajKolejke } from '../src/3d/miastoB/kolejka.js';
import { CIEN_B, cienCpu, mapaCieniaB } from '../src/3d/miastoB/cienMiastaB.js';
import { cienCialUniforms } from '../src/3d/slonce/cienCial.js';
import { REKORD } from '../src/3d/miastoB/kolejkaListy.js';
import { Plotno, kamera, zapiszPng } from './blender/tor21/miasto-b/kolejka/plotno.mjs';

globalThis.self ??= globalThis;
export function plikiKolejki(kat = KATALOG) { const ab = (n) => { const b = fs.readFileSync(path.join(kat, n)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }; return { opis: JSON.parse(fs.readFileSync(path.join(kat, 'kolejka.json'), 'utf8')), tor: ab('kolejka-tor.bin'), modele: ab('kolejka-modele.bin') }; }

/** Układ, rama i kolejka jak w grze; `zZestawem` dokłada budowle razem z mapą cienia miasta. */
export async function scenaKolejki({ zZestawem = false, uklad = ukladTestowy() } = {}) {
  const W = utworzRameB(uklad), l = new THREE.Vector3(...SLONCE_B).normalize(); W.slonce.value.copy(l); const c = W.obrot.value.x, s = W.obrot.value.y, slonce = uniform(new THREE.Vector3(l.x * c - l.y * s, l.x * s + l.y * c, l.z));
  let z = null, pliki = null; if (zZestawem) { const { wczytajZestaw } = await import('../src/3d/miastoB/zestaw.js'); pliki = await plikiZKatalogu(KATALOG); z = await wczytajZestaw({ uklad, slonce, W, pliki }); }
  return { uklad, W, slonce, z, pliki, k: await wczytajKolejke({ uklad, slonce, ctx: null, W, pliki: plikiKolejki() }) };
}

/** Shader z budowy three → funkcja JS. Wejścia są polami `we`, wynik wraca zapisem do tekstury. */
export function shaderNaJs(q, etap, dodaj = {}) {
  let f = zmienneWMain(etap === 'v' ? q.v : q.f).replace(/^[ \t]*\/\/ .*$/gm, (w) => (w.includes('// flow') ? w : '')); const i0 = f.indexOf('fn main'), wej = [...f.slice(i0).matchAll(/@location\( \d+ \) (\w+) : (vec\d<f32>|f32)/g)].map((m) => [m[1], m[2]]); let c = f.slice(i0).replace(/fn main\([\s\S]*?\) -> \w+/, 'fn main() -> X').replace(/var \w+ : mat4x4<f32>;/g, '');
  if (etap === 'v') c = c.replace(/\tpositionLocal = position[^;]*;/, '').replace(/\tmodelViewMatrix = [\s\S]*?(?=\s*varyings\.builtinClipSpace)/, '').replace(/varyings\.builtinClipSpace = [^;]+;/, '').replace(/varyings\.(\w+) = ([^;]+);/g, 'textureStore(o_$1, vec2<u32>( 0u, 0u ), $2);').replace(/return varyings;/, 'return;');
  else c = c.replace(/\( render\.cameraWorldMatrix \* vec4<f32>\( v_positionView, 0\.0 \) \)\.xyz/g, 'we.wzglOka.xyz').replace(/- dpdy\( vKolR \)/g, 'we.pdy.xyz').replace(/dpdx\( vKolR \)/g, 'we.pdx.xyz').replace(/\n\s*Output = [^;]+;/, '').replace(/output\.color = ([^;]+);/, 'textureStore(o_kolor, vec2<u32>( 0u, 0u ), $1);').replace(/return output;/, 'return;');
  const dod = etap === 'f' ? [['wzglOka', 'vec3<f32>'], ['pdx', 'vec3<f32>'], ['pdy', 'vec3<f32>']] : [], pola = [...wej, ...dod]; for (const [n] of wej) c = c.replace(new RegExp(`(?<![.\\w])${n}\\b`, 'g'), `we.${n}`); f = f.slice(0, i0) + `struct weStruct {\n${pola.map(([n, t]) => `${n} : ${t}`).join(',\n')}\n};\nvar<uniform> we : weStruct;\n` + c;
  const biegnij = tlumacz(f), we = Object.fromEntries(pola.map(([n]) => [n, { x: 0, y: 0, z: 0, w: 0 }])), wy = {}, O = { uniformy: { ...we }, bufory: {}, tekstury: new Proxy(dodaj, { get: (T, n) => T[n] ?? (String(n).startsWith('o_') ? { store: (_, w) => { wy[String(n).slice(2)] = w; } } : dodaj.mapa) }) };
  for (const u of [...q.builder.uniforms.vertex, ...q.builder.uniforms.fragment]) { const w = () => u.node?.value ?? u.value, v = w(); if (v?.isStorageBufferAttribute || v?.isBufferAttribute) O.bufory[u.name] = v.array; else if (!(u.name in we) && !(u.name in O.uniformy)) Object.defineProperty(O.uniformy, u.name, { get: w, enumerable: true, configurable: true }); }
  return { we, wy, licz: (i = 0) => biegnij(i, O) };
}

/** Wierzchołki rekordów `lista` (numery wzorów) z WGSL → trójkąty dla płótna: [punkt względem oka, ...`pola` varyingów]. */
export function trojkatyKolejki(k, S, lista, oko, pola) {
  const L = k.listy.wynik, g = k.siatki[0].geometry, A = ['position', 'kolA', 'kolK', 'kolL'].filter((n) => S.we[n]).map((n) => [S.we[n], g.attributes[n]]), I = g.index.array, ile = lista.reduce((s, w) => s + L.rekordy[w * REKORD] * L.rekordy[w * REKORD + 1], 0), szer = 3 + pola.reduce((s, [, n]) => s + n, 0), V = new Float64Array(ile * szer); let o = 0;
  for (const w of lista) {
    const [ileI, sztuk, od, baza, pierw] = L.rekordy.subarray(w * REKORD, w * REKORD + 5), n = L.wzory[w].n, T = new Float64Array(n * szer);
    for (let e = pierw; e < pierw + sztuk; e++) {
      for (let v = 0; v < n; v++) {
        const i = baza + v; for (const [we, a] of A) { we.x = a.getX(i); we.y = a.getY(i); we.z = a.getZ(i); we.w = a.getW(i); }
        S.licz(e); let q = v * szer; const P = S.wy.vKolR ?? S.wy.vKolSq; T[q++] = P[0] - oko.x; T[q++] = P[1] - oko.y; T[q++] = P[2] - oko.z; for (const [p, m] of pola) for (let c = 0; c < m; c++) T[q++] = S.wy[p][c] ?? 0;
      }
      for (let j = od; j < od + ileI; j++) { const q = I[j] * szer; for (let c = 0; c < szer; c++) V[o++] = T[q + c]; }
    }
  }
  return { V, ile: ile / 3, szer };
}

async function main() {
  const par = process.argv.slice(2), opcja = (n, d) => { const q = par.find((a) => a === `--${n}` || a.startsWith(`--${n}=`)); return q === undefined ? d : q.includes('=') ? q.slice(n.length + 3) : true; }, arg = par.filter((a) => !a.startsWith('--')), noc = !!opcja('noc', false), szer = +opcja('szer', 1920), wys = Math.round(szer * 9 / 16), ss = +opcja('ss', 2); let czas = +opcja('czas', 100); const bez = String(opcja('bez', '')).split(','), WY = path.join(KORZEN, '.tmp/miasto-b/kolejka');
  let t0 = Date.now(); const S = await scenaKolejki({ zZestawem: !bez.includes('zestaw') }), { uklad, W, k, z } = S, Q = await wgslSiatek(k.siatki, W, uklad), mapa = mapaCieniaB(), H = (o) => THREE.DataUtils.fromHalfFloat(mapa.dane[o]), tex = { load: (x, y) => [H(y * CIEN_B.nx + x), 0, 0, 1] };
  const N = 'RingStocznia:B:kolejka:', VB = shaderNaJs(Q.wyn[N + 'bryły'], 'v'), FB = shaderNaJs(Q.wyn[N + 'bryły'], 'f', { mapa: tex }), VS = shaderNaJs(Q.wyn[N + 'światła'], 'v'), FS = shaderNaJs(Q.wyn[N + 'światła'], 'f', { mapa: tex }); console.log(`scena i shadery ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const kadry = arg[0] === 'gra' ? arg.slice(1).map((x) => [`gra_${x}`, kadrGry(uklad, +x)]) : arg[0] === 'punkt' ? arg.slice(1).map((a, i) => { const [o, c, f = '50'] = a.split(':'); return [`punkt_${i}`, kadrPunkt(uklad, o.split(',').map(Number), c.split(',').map(Number), +f)]; }) : [[`sklad_${arg[1].replace('@', 's')}`, null]];
  for (let [nazwa, K] of kadry) {
    t0 = Date.now();
    if (!K) {      // przy składzie: osie środkowego wagonu w tej chwili
      const [o, c, f = '45'] = arg[2].split(':'), R = new Float64Array(12), wMetrze = arg[1].startsWith('@'), nr = wMetrze ? 0 : +arg[1]; if (wMetrze) { const d = +arg[1].slice(1), t = k.kolejka.chwila(d); czas = d > 325 ? t + k.kolejka.opis.postoj : t; } const s = k.kolejka.droga(czas, nr); k.kolejka.ramka(s, R, k.kolejka.torSkladu(czas, nr)); const { naRameMiasta } = await import('../src/game/miastoB/kolejka.js'); naRameMiasta(uklad, R); const p = (t) => { const v = t.split(',').map(Number); return [0, 1, 2].map((i) => R[i] + R[3 + i] * v[0] + R[6 + i] * v[1] + R[9 + i] * v[2]); }, a = p(o), b = p(c), d = [0, 1, 2].map((i) => b[i] - a[i]), l = Math.hypot(...d); K = { oko: { x: a[0], y: a[1], z: a[2] }, widok: { przod: d.map((v) => v / l), fov: +f, aspect: 16 / 9, wiersze: 1080, gotowe: true } };
    }
    const { oko, widok } = K; W.oko.value.set(oko.x, oko.y, oko.z); W.noc.value = noc ? 1 : 0; W.czas.value = czas % 3600; W.slonce.value.set(...SLONCE_B).normalize(); widok.wiersze = wys * 1;
    const C = cienCialUniforms, c0 = W.obrot.value.x, s0 = W.obrot.value.y, sc = (x, y) => [x * c0 - y * s0, x * s0 + y * c0], R = 6371000, [px, py] = sc(-oko.x, -(R + 350000) - oko.y); C.poswiata.value.set(px, py, -oko.z, R); C.poswiataBarwa.value.set(.09, .13, .22).multiplyScalar(noc ? .15 : 1); C.wlaczony.value = noc ? 1 : 0; const ls = S.slonce.value; C.slonce.value.set(ls.x * 1.5e11, ls.y * 1.5e11, ls.z * 1.5e11, 7e8);
    if (noc) { C.cialo[0].value.set(ls.x * 5e10, ls.y * 5e10, ls.z * 5e10, 1e10); C.atm[0].value.set(0, 1, 1, 1); C.zasieg[0].value.set(1e30, 2e30); } else C.cialo[0].value.set(0, 0, 0, 0);
    k.klatka(oko, czas, widok); const cam = kamera({ oko: [oko.x, oko.y, oko.z], cel: [oko.x + widok.przod[0], oko.y + widok.przod[1], oko.z + widok.przod[2]], fov: widok.fov, w: szer, h: wys }), P = new Plotno(szer, wys, ss); P.tlo((x, y, o) => { o[0] = .0015; o[1] = .002; o[2] = .004; });
    const L = W.slonce.value, los2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }, u = mapa.uniform.value, wCieniu = (x, y, zz, nx, ny, nz) => (u.z > .5 ? cienCpu(H, u.x, u.y, x, y, zz, nx, ny, nz) : 1);
    if (!bez.includes('tlo')) {
      const { tlo } = await import('./miastoB-tlo.mjs'), T = tlo(uklad), n = T.idx.length, V = new Float64Array(n * 4); for (let i = 0; i < n; i++) { const a = T.idx[i] * 3; V[i * 4] = T.poz[a] - oko.x; V[i * 4 + 1] = T.poz[a + 1] - oko.y; V[i * 4 + 2] = T.poz[a + 2] - oko.z; V[i * 4 + 3] = Math.floor(i / 3); }
      const wy = [0, 0, 0]; P.trojkaty(cam, V, 1, n / 3, (q, w) => { const p = [q.x + oko.x, q.y + oko.y, q.z + oko.z]; T.barwa(Math.round(q.a[0]), p, 0, q.d, wy, 0, { noc, S: wCieniu(p[0], p[1], p[2], 0, 0, 1), L, los2 }); w[0] = wy[0]; w[1] = wy[1]; w[2] = wy[2]; }, { odTylu: true });
    }
    if (z) rysujZestaw(P, cam, S, oko, widok, czas, noc, wCieniu);
    const pB = [['vKolP', 4], ['vKolN', 3], ['vKolNr', 3], ['vKolK', 4], ['vKolL', 4], ['vKolS', 4]], B = trojkatyKolejki(k, VB, [...k.listy.wynik.bryly.subarray(0, k.listy.wynik.ileBryl)], oko, pB), we = FB.we, czytaj = (w, a, i, n) => { w.x = a[i]; if (n > 1) w.y = a[i + 1]; if (n > 2) w.z = a[i + 2]; if (n > 3) w.w = a[i + 3]; };
    const wOsieSceny = (w, q) => { w.x = q.x * c0 - q.y * s0; w.y = q.x * s0 + q.y * c0; w.z = q.z; }, slad = (w, v, q, n) => { const m = q.piksel / Math.max(.3, Math.abs(n)); w.x = m; w.y = w.z = 0; v.x = m; v.y = v.z = 0; };
    P.trojkaty(cam, B.V, B.szer - 3, B.ile, (q, w) => { let i = 0; for (const [n, m] of pB) { czytaj(we[n], q.a, i, m); i += m; } we.vKolR.x = q.x + oko.x; we.vKolR.y = q.y + oko.y; we.vKolR.z = q.z + oko.z; wOsieSceny(we.wzglOka, q); const nr = we.vKolNr; slad(we.pdx, we.pdy, q, (nr.x * q.x + nr.y * q.y + nr.z * q.z) / Math.hypot(q.x, q.y, q.z)); FB.licz(); const c = FB.wy.kolor; w[0] = c[0]; w[1] = c[1]; w[2] = c[2]; });
    if (k.listy.wynik.ileSwiatel) { const pS = [['vKolSa', 4], ['vKolSb', 4]], F = trojkatyKolejki(k, VS, [...k.listy.wynik.swiatla.subarray(0, k.listy.wynik.ileSwiatel)], oko, pS), wS = FS.we; P.trojkaty(cam, F.V, F.szer - 3, F.ile, (q, w) => { czytaj(wS.vKolSa, q.a, 0, 4); czytaj(wS.vKolSb, q.a, 4, 4); if (wS.vKolSq) { wS.vKolSq.x = q.x + oko.x; wS.vKolSq.y = q.y + oko.y; wS.vKolSq.z = q.z + oko.z; } wOsieSceny(wS.wzglOka, q); FS.licz(); const c = FS.wy.kolor; w[0] = c[0]; w[1] = c[1]; w[2] = c[2]; return 1 - c[3]; }, { odTylu: true, dodaj: true }); }
    const plik = path.join(WY, `${opcja('nazwa', nazwa)}${kadry.length > 1 && opcja('nazwa') ? '_' + nazwa : ''}${noc ? '-noc' : ''}.png`); zapiszPng(plik, P.obraz(), szer, wys); console.log(path.relative(KORZEN, plik), { ...k.stan }, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
}

/** Budowle zestawu (także podpory i dworzec) z poziomów, które wybrała gra; światło uproszczone, barwa, kod i zacienienie z wierzchołków. */
function rysujZestaw(P, cam, S, oko, widok, czas, noc, wCieniu) {
  const { z, pliki: Z, W } = S, E = z.egzemplarze, L = z.listy, M = z.modele, l = W.slonce.value; z.odNowa?.(); z.klatka(oko, czas, widok); const byl = new Set(), U = Z.wierzcholki; let V = new Float64Array(3e6), n = 0; const A = 9, szer = 3 + A;
  for (const R of [L.pelne, L.zProgiem]) for (const b of R) { const r = b / 4, od = L.rekordy[r + 4]; for (let i = od; i < od + L.rekordy[r + 1]; i++) {
    const e = L.lista[i], nr = e & 0xfffff, p = e >>> 20; if (byl.has(nr)) continue; byl.add(nr); const m = M[E.model[nr]], g = m.poziomy[p], D = E.dane, o = nr * 16, [qx, qy, qz, qw] = [D[o + 4], D[o + 5], D[o + 6], D[o + 7]], u16 = new Uint16Array(U.buffer, U.byteOffset + g.baza * 16, g.wierzcholki * 8), u8 = new Uint8Array(U.buffer, U.byteOffset + g.baza * 16, g.wierzcholki * 16), bb = g.pudlo, T = new Float64Array(g.wierzcholki * szer), obr = (x, y, zz) => { const tx = 2 * (qy * zz - qz * y), ty = 2 * (qz * x - qx * zz), tz = 2 * (qx * y - qy * x); return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, zz + qw * tz + qx * ty - qy * tx]; };
    for (let v = 0; v < g.wierzcholki; v++) { const a = v * 8, q = v * szer, w = obr(...[0, 1, 2].map((c) => (bb[c] + (bb[c + 3] - bb[c]) * u16[a + c] / 65535) * D[o + 8 + c])), h = u16[a + 3], ox = (h >> 8) / 127.5 - 1, oy = (h & 255) / 127.5 - 1, nz = 1 - Math.abs(ox) - Math.abs(oy), t = Math.max(-nz, 0), N = obr(ox - (ox >= 0 ? t : -t), oy - (oy >= 0 ? t : -t), nz); for (let c = 0; c < 3; c++) { T[q + c] = w[c] + D[o + c] - oko['xyz'[c]]; T[q + 3 + c] = N[c]; T[q + 6 + c] = (u8[v * 16 + 8 + c] / 255) ** 2; } T[q + 9] = u8[v * 16 + 11] / 255; T[q + 10] = u8[v * 16 + 12] / 255; T[q + 11] = u8[v * 16 + 13] / 255; }
    if ((n + g.ile) * szer > V.length) { const w = new Float64Array(Math.max(V.length * 2, (n + g.ile) * szer)); w.set(V); V = w; } for (let j = g.od; j < g.od + g.ile; j++) { V.set(T.subarray(Z.indeksy[j] * szer, (Z.indeksy[j] + 1) * szer), n * szer); n++; }
  } }
  const dz = noc ? 0 : 1; P.trojkaty(cam, V, A, n / 3, (q, w) => { const a = q.a, d = 1 / Math.hypot(a[0], a[1], a[2]), nx = a[0] * d, ny = a[1] * d, nz = a[2] * d, kod = a[6]; if (kod > .55) { const m = (kod > .77 ? 1.89 : .64) * (Math.abs(kod - .88) < .01 ? .5 : 1); w[0] = a[3] * m; w[1] = a[4] * m; w[2] = a[5] * m; return; } const nl = Math.max(0, nx * l.x + ny * l.y + nz * l.z) * dz, sl = nl > 0 ? nl * .84 * wCieniu(q.x + oko.x, q.y + oko.y, q.z + oko.z, nx, ny, nz) : 0, g = nz * .5 + .5, ao = a[7], lu = a[8] ** 2 * (noc ? 4.2 : 2.2); for (let c = 0; c < 3; c++) w[c] = a[3 + c] * (sl * [1, .97, .925][c] + ao * (dz * ([.115, .15, .2][c] * (g * .75 + .25) + [.07, .15, .155][c] * (1 - g)) + [.026, .029, .04][c] + [.052, .036, .023][c] * (1 - g)) + lu * [1, .7, .4][c]) + (Math.abs(kod - .35) < .03 ? [.03, .02, .012][c] * (1 + noc) : 0); });
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) await main();
