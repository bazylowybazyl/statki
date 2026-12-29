#!/usr/bin/env node
// HOLOGRAMY PALMA NOVA BEZ KARTY I BEZ CHROME: siatki i ruch daje kod gry (`src/3d/miastoB/hologramy.js`), a wierzchołki i piksele liczy prawdziwy WGSL
// przetłumaczony na JS. Tłem może być zrzut z gry w tym samym kadrze (`--tlo=plik.png`), wtedy budowle zestawu zasłaniają hologramy swoją głębią.
//   node scripts/miastoB-hologramy-rysunek.mjs gra 1500 7500 [--noc] [--tlo=<png>]           kadr za okrętem w x planu
//   node scripts/miastoB-hologramy-rysunek.mjs punkt 15560,330,600:17850,1470,470:50          z punktu na punkt planu (x,g,h), kąt widzenia
//   node scripts/miastoB-hologramy-rysunek.mjs holo zeton [--odl=900] [--z=przod|tyl|bok]     jeden hologram z bliska
// Parametry: --szer=1920 --ss=1 --czas=12 --noc --bez=zestaw --ekrany --nazwa=plik    Wynik: .tmp/miasto-b/etap2/hologramy/<nazwa>.png
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three/webgpu';
import { KORZEN, SLONCE_B, kadrGry, kadrPunkt, scenaB, wgslSiatek } from './miastoB-scena.mjs';
import { tlumacz } from '../tests/helpers/wgslNaJs.mjs';
import { zmienneWMain } from '../tests/helpers/wgslZmienne.mjs';
import { Plotno, kamera, zapiszPng } from './blender/tor21/miasto-b/kolejka/plotno.mjs';
import { wczytajHologramy } from '../src/3d/miastoB/hologramy.js';
import { decodePng } from './webgpu/png.mjs';
import { cienCialUniforms } from '../src/3d/slonce/cienCial.js';

/** Piksel obrazu po krzywej tonów gry → światło liniowe (odwrotność ACES z three). */
function odTonow(r, g, b) {
  const l = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), R = Math.min(.985, l(r)), G = Math.min(.985, l(g)), B = Math.min(.985, l(b)), x = .64303825 * R + .31118675 * G + .04577546 * B, y = .05926869 * R + .93143649 * G + .00929492 * B, z = .00596199 * R + .06392890 * G + .93011838 * B;
  const o = (v) => { const a = 1 - .983729 * v, p = .0245786 - .432951 * v, c = -.000090537 - .238081 * v; return Math.max(0, (-p + Math.sqrt(Math.max(0, p * p - 4 * a * c))) / (2 * a)); }, u = o(x), w = o(y), q = o(z); return [1.7647411 * u - .6757779 * w - .0889632 * q, -.1470276 * u + 1.1602515 * w - .0132239 * q, -.0363367 * u - .1624364 * w + 1.1987731 * q].map((v) => Math.max(0, v * .6));
}

/** Shader z budowy three → funkcja JS: wejścia to pola `we`, wyjścia `wy`; `bufory` — tablice uniformów i pola storage po nazwie, `tekstury` tak samo. */
export function shaderNaJs(q, etap, { bufory = {}, tekstury = {} } = {}) {
  let f = zmienneWMain(etap === 'v' ? q.v : q.f).replace(/^[ \t]*\/\/ .*$/gm, (w) => (w.includes('// flow') ? w : '')); const i0 = f.indexOf('fn main'), wej = [...f.slice(i0).matchAll(/@location\( \d+ \) (\w+) : (vec\d<f32>|f32)/g)].map((m) => [m[1], m[2]]); let c = f.slice(i0).replace(/fn main\([\s\S]*?\) -> \w+/, 'fn main() -> X').replace(/var \w+ : mat4x4<f32>;/g, '');
  if (etap === 'v') c = c.replace(/\tpositionLocal = position[^;]*;/, '').replace(/\tmodelViewMatrix = [\s\S]*?(?=\s*varyings\.builtinClipSpace)/, '').replace(/varyings\.builtinClipSpace = [^;]+;/, '').replace(/varyings\.(\w+) = ([^;]+);/g, 'textureStore(o_$1, vec2<u32>( 0u, 0u ), $2);').replace(/return varyings;/, 'return;');
  else c = c.replace(/\( render\.cameraWorldMatrix \* vec4<f32>\( v_positionView, 0\.0 \) \)\.xyz/g, 'we.wzglOka.xyz').replace(/\n\s*Output = [^;]+;/, '').replace(/output\.color = ([^;]+);/, 'textureStore(o_kolor, vec2<u32>( 0u, 0u ), $1);').replace(/return output;/, 'return;').replace(/reflect\( \( ?- ?(\w+) \), (\w+) \)/g, '( ( - $1 ) + $2 * ( 2.0 * dot( $1, $2 ) ) )');
  const pola = [...wej, ...(etap === 'f' ? [['wzglOka', 'vec3<f32>']] : [])]; for (const [n] of wej) c = c.replace(new RegExp(`(?<![.\\w])${n}\\b`, 'g'), `we.${n}`); f = f.slice(0, i0) + `struct weStruct {\n${pola.map(([n, t]) => `${n} : ${t}`).join(',\n')}\n};\nvar<uniform> we : weStruct;\n` + c;
  const biegnij = tlumacz(f), we = Object.fromEntries(pola.map(([n]) => [n, { x: 0, y: 0, z: 0, w: 0 }])), wy = {}, O = { uniformy: { ...we }, bufory: { ...bufory }, tekstury: new Proxy(tekstury, { get: (T, n) => (String(n).startsWith('o_') ? { store: (_, w) => { wy[String(n).slice(2)] = w; } } : T[n] ?? T.kazda) }) };
  for (const u of [...q.builder.uniforms.vertex, ...q.builder.uniforms.fragment]) { const w = () => u.node?.value ?? u.value, v = w(); if (v?.isStorageBufferAttribute || v?.isBufferAttribute) O.bufory[u.name] ??= v.array; else if (!(u.name in we) && !(u.name in O.uniformy)) Object.defineProperty(O.uniformy, u.name, { get: w, enumerable: true, configurable: true }); }
  return { we, wy, licz: (i = 0) => biegnij(i, O) };
}

/** Hologramy i ekrany jak w grze, na prawdziwym zestawie: { S (miasto), H (część), Q (WGSL), VS, FS, FE — shadery w JS, fazy }. `atlas(H)` — próbki napisów, `kadry` — próbki zdjęć. */
export async function scenaHologramow({ kadry = null } = {}) {
  const kadryT = new THREE.DataTexture(new Uint8Array(16), 2, 2); Object.assign(kadryT, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  const S = await scenaB(), { uklad, W, z } = S, ctx = { miastoB: { czesci: [{ id: 'zestaw', O: z }], ekrany: z.ekrany } }, H = await wczytajHologramy({ uklad, slonce: S.slonce, ctx, W, kadry: kadryT }), Q = await wgslSiatek(H.siatki, W, uklad), napisy = probkiAtlasu(H.atlas), R = H.ruch.wy, fazy = new Float32Array(64);
  const siatki = H.siatki.filter((m) => !/ekrany$/.test(m.name)), q = Q.wyn[siatki[1].name], qE = Q.wyn[H.reklamy.siatka.name], plaska = (t) => Float32Array.from(t.array.flatMap((v) => v.toArray())), bufory = { mbHoloRamki: R.ramki, mbHoloStan: R.stan, mbHoloSnopy: R.snopy, mbHoloLuny: R.luny, mbHoloBoki: plaska(H.uniformy.boki) }, nazwaKadrow = qE.builder.uniforms.fragment.find((u) => u.node?.value === kadryT)?.name;
  return { S, H, Q, q, qE, siatki, fazy, ctx, VS: shaderNaJs(q, 'v', { bufory }), FS: shaderNaJs(q, 'f', { bufory, tekstury: { kazda: napisy } }), FE: shaderNaJs(qE, 'f', { bufory: { mbReklamaTab: plaska(H.reklamy.uniformy.tab), mbReklamaFazy: fazy }, tekstury: { [nazwaKadrow]: kadry ?? { sample: () => [.2, .3, .4, 1] }, kazda: napisy } }) };
}
/** Napisy z atlasu z mipmapami, jak je czyta karta. */
export function probkiAtlasu(A) {
  const poziomy = [{ d: A.dane, w: A.W, h: A.H }]; while (poziomy.length < 7) { const p = poziomy.at(-1), w = p.w >> 1, h = p.h >> 1, d = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = (p.d[2 * y * p.w + 2 * x] + p.d[2 * y * p.w + 2 * x + 1] + p.d[(2 * y + 1) * p.w + 2 * x] + p.d[(2 * y + 1) * p.w + 2 * x + 1]) >> 2; poziomy.push({ d, w, h }); }
  const probka = (l, u, v) => { const p = poziomy[l], x = Math.min(p.w - 1.001, Math.max(0, u * p.w - .5)), y = Math.min(p.h - 1.001, Math.max(0, v * p.h - .5)), i = x | 0, j = y | 0, a = x - i, b = y - j, o = j * p.w + i; return ((p.d[o] * (1 - a) + p.d[o + 1] * a) * (1 - b) + (p.d[o + p.w] * (1 - a) + p.d[o + p.w + 1] * a) * b) / 255; };
  return { sample: (u, v, l = 0) => { const q = Math.min(6, Math.max(0, l)), i = Math.min(5, q | 0), f = q - i; return [probka(i, u, v) * (1 - f) + (f ? probka(i + 1, u, v) * f : 0), 0, 0, 1]; }, load: () => [0, 0, 0, 1] };
}
export const POLA = [['vHoP', 3], ['vHoN', 3], ['vHoD', 4], ['vHoE', 4], ['vHoK', 4], ['vHoL', 4]];
/** Wierzchołek `i` siatki przez WGSL → tablica `POLA` po kolei. */
export function wierzcholek(VS, g, i) { for (const n of ['position', 'normal', 'hoK', 'hoD', 'hoE']) { const we = VS.we[n], a = g.attributes[n]; we.x = a.getX(i); we.y = a.getY(i); we.z = a.getZ(i); if (a.itemSize > 3) we.w = a.getW(i); } VS.licz(0); const w = []; for (const [n, r] of POLA) for (let c = 0; c < r; c++) w.push(VS.wy[n][c] ?? 0); return w; }
/** Piksel hologramu z wartości `POLA` → [r, g, b, krycie]. */
export function pikselHolo(FS, a, od = 0) { let i = od; for (const [n, m] of POLA) { const u = FS.we[n]; u.x = a[i]; u.y = a[i + 1]; u.z = a[i + 2]; if (m > 3) u.w = a[i + 3]; i += m; } FS.licz(); return FS.wy.kolor; }

async function main() {
const par = process.argv.slice(2), opcja = (n, d) => { const q = par.find((a) => a === `--${n}` || a.startsWith(`--${n}=`)); return q === undefined ? d : q.includes('=') ? q.slice(n.length + 3) : true; }, arg = par.filter((a) => !a.startsWith('--')), noc = !!opcja('noc', false), szer = +opcja('szer', 1920), wys = Math.round(szer * 9 / 16), ss = +opcja('ss', 1), czas = +opcja('czas', 12), bez = String(opcja('bez', '')).split(',');
const WY = path.join(KORZEN, '.tmp/miasto-b/etap2/hologramy');

// plansza kadrów miasta: plik PNG obok WebP (`reklamy.py podglad=<png>`), bo Node nie czyta WebP
const plikKadrow = path.join(WY, 'kadry.png'), IK = fs.existsSync(plikKadrow) ? decodePng(fs.readFileSync(plikKadrow)) : null, liniowo = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), kadry = IK && { sample: (u, v) => { const k = IK.data.length / IK.width / IK.height, x = Math.min(IK.width - 1, Math.max(0, u * IK.width | 0)), y = Math.min(IK.height - 1, Math.max(0, v * IK.height | 0)), i = (y * IK.width + x) * k; return [liniowo(IK.data[i] / 255), liniowo(IK.data[i + 1] / 255), liniowo(IK.data[i + 2] / 255), 1]; } };
const K = await scenaHologramow({ kadry }), { S, H, siatki, VS, FS, FE, fazy } = K, { uklad, W, z } = S; console.log('siatka', H.geometria.poz.length / 3, 'wierzchołków,', H.geometria.idx.length / 3, 'trójkątów,', (H.stan.pamiec / 1e6).toFixed(1), 'MB');
if (opcja('wgsl')) { fs.writeFileSync(path.join(WY, 'v.wgsl'), K.q.v); fs.writeFileSync(path.join(WY, 'f.wgsl'), K.q.f); fs.writeFileSync(path.join(WY, 'e.wgsl'), K.qE.f); }
/** Ekrany z reklamami: nieprzezroczyste, z głębią. */
function rysujEkrany(P, cam, oko) {
  const g = H.reklamy.siatka.geometry.attributes, n = g.position.count, V = new Float64Array(n * 12), we = FE.we, co = W.obrot.value.x, si = W.obrot.value.y; H.reklamy.uniformy.fazy.array.forEach((v, i) => fazy.set(v.toArray(), i * 4));
  for (let i = 0; i < n; i++) V.set([g.position.getX(i) - oko.x, g.position.getY(i) - oko.y, g.position.getZ(i) - oko.z, g.normal.getX(i), g.normal.getY(i), g.normal.getZ(i), g.uv.getX(i), g.uv.getY(i), g.ekA.getX(i), g.ekA.getY(i), g.ekA.getZ(i), g.ekA.getW(i)], i * 12);
  P.trojkaty(cam, V, 9, n / 3, (p, w) => { const a = p.a; Object.assign(we.vReP, { x: p.x, y: p.y, z: p.z }); Object.assign(we.vReN, { x: a[0], y: a[1], z: a[2] }); Object.assign(we.vReU, { x: a[3], y: a[4] }); Object.assign(we.vReE, { x: a[5], y: a[6], z: a[7], w: a[8] }); Object.assign(we.wzglOka, { x: p.x * co - p.y * si, y: p.x * si + p.y * co, z: p.z }); FE.licz(); const c = FE.wy.kolor; w[0] = c[0]; w[1] = c[1]; w[2] = c[2]; });
}

/** Rekordy siatki → trójkąty po kolei rysowania; `odwroc` — wnętrza: przodem staje tył. */
function trojkaty(m, oko, odwroc) {
  const g = m.geometry, I = g.index.array, R = g.indirect.array, L = g.indirectOffset, szerW = 3 + POLA.reduce((s, [, n]) => s + n, 0), pam = new Map(), ile = L.reduce((s, b) => s + R[b / 4], 0), V = new Float64Array(ile * szerW); let o = 0;
  const wierz = (i) => { let w = pam.get(i); if (!w) { const q = wierzcholek(VS, g, i); pam.set(i, w = Float64Array.from([q[0], q[1], q[2], ...q])); } return w; };
  for (const b of L) { const n = R[b / 4], od = R[b / 4 + 2]; for (let j = od; j < od + n; j += 3) for (const k of odwroc ? [0, 2, 1] : [0, 1, 2]) { V.set(wierz(I[j + k]), o); o += szerW; } } void oko; return { V, ile: ile / 3, A: szerW - 3 };
}

/** Budowle zestawu tylko do głębi. */
function glebiaZestawu(P, cam, oko, widok) {
  const E = z.egzemplarze, L = z.listy, M = z.modele, U = S.pliki.wierzcholki, I = S.pliki.indeksy; z.odNowa(); z.klatka(oko, czas, { ...widok, gotowe: true }); let V = new Float64Array(4e6), n = 0; const byl = new Set();
  for (const R of [L.pelne, L.zProgiem]) for (const b of R) { const r = b / 4, od = L.rekordy[r + 4]; for (let i = od; i < od + L.rekordy[r + 1]; i++) { const e = L.lista[i], nr = e & 0xfffff; if (byl.has(nr)) continue; byl.add(nr); const m = M[E.model[nr]], g = m.poziomy[e >>> 20], D = E.dane, o = nr * 16, [qx, qy, qz, qw] = [D[o + 4], D[o + 5], D[o + 6], D[o + 7]], u16 = new Uint16Array(U.buffer, U.byteOffset + g.baza * 16, g.wierzcholki * 8), bb = g.pudlo, T = new Float64Array(g.wierzcholki * 4);
    for (let v = 0; v < g.wierzcholki; v++) { const [x, y, zz] = [0, 1, 2].map((c) => (bb[c] + (bb[c + 3] - bb[c]) * u16[v * 8 + c] / 65535) * D[o + 8 + c]), tx = 2 * (qy * zz - qz * y), ty = 2 * (qz * x - qx * zz), tz = 2 * (qx * y - qy * x); T[v * 4] = x + qw * tx + qy * tz - qz * ty + D[o] - oko.x; T[v * 4 + 1] = y + qw * ty + qz * tx - qx * tz + D[o + 1] - oko.y; T[v * 4 + 2] = zz + qw * tz + qx * ty - qy * tx + D[o + 2] - oko.z; }
    if ((n + g.ile) * 4 > V.length) { const w = new Float64Array(Math.max(V.length * 2, (n + g.ile) * 4)); w.set(V); V = w; } for (let j = g.od; j < g.od + g.ile; j++) { V.set(T.subarray(I[j] * 4, I[j] * 4 + 4), n * 4); n++; } } }
  const byla = P.kol.slice(), l = W.slonce.value; void l; P.trojkaty(cam, V, 1, n / 3, (p, w) => { const s = noc ? .02 : .30; w[0] = s; w[1] = s * .95; w[2] = s * .9; }); if (opcja('tlo')) P.kol.set(byla);
}

/** Słońce i cień planety jak w kadrze gry nad Ziemią. */
function oswietl(oko) { const C = cienCialUniforms, c0 = W.obrot.value.x, s0 = W.obrot.value.y, R = 6371000, x = -oko.x, y = -(R + 350000) - oko.y, l = S.slonce.value; C.poswiata.value.set(x * c0 - y * s0, x * s0 + y * c0, -oko.z, R); C.poswiataBarwa.value.set(.09, .13, .22).multiplyScalar(noc ? .15 : 1); C.wlaczony.value = noc ? 1 : 0; C.slonce.value.set(l.x * 1.5e11, l.y * 1.5e11, l.z * 1.5e11, 7e8); if (noc) { C.cialo[0].value.set(l.x * 5e10, l.y * 5e10, l.z * 5e10, 1e10); C.atm[0].value.set(0, 1, 1, 1); C.zasieg[0].value.set(1e30, 2e30); } else C.cialo[0].value.set(0, 0, 0, 0); }

function kadr(nazwa, { oko, widok }, plikTla) {
  const t0 = Date.now(); W.oko.value.set(oko.x, oko.y, oko.z); W.noc.value = noc ? 1 : 0; W.czas.value = czas; W.slonce.value.set(...SLONCE_B).normalize(); Object.assign(widok, { wiersze: wys * ss, gotowe: true, noc: noc ? 1 : 0, aspect: 16 / 9 }); H.klatka(oko, czas, widok); oswietl(oko);
  const cam = kamera({ oko: [oko.x, oko.y, oko.z], cel: [oko.x + widok.przod[0], oko.y + widok.przod[1], oko.z + widok.przod[2]], fov: widok.fov, w: szer, h: wys }), P = new Plotno(szer, wys, ss);
  if (plikTla) { const I = decodePng(fs.readFileSync(plikTla)), k = I.data.length / I.width / I.height; P.tlo((x, y, o) => { const i = (Math.min(I.height - 1, y * I.height / wys | 0) * I.width + Math.min(I.width - 1, x * I.width / szer | 0)) * k, c = odTonow(I.data[i] / 255, I.data[i + 1] / 255, I.data[i + 2] / 255); o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; }); } else P.tlo((x, y, o) => { const g = y / wys, n = noc ? .08 : 1; o[0] = (.05 + .02 * g) * n; o[1] = (.10 + .16 * g) * n; o[2] = (.16 + .16 * g) * n; });
  if (!bez.includes('zestaw')) glebiaZestawu(P, cam, oko, widok);
  if (!bez.includes('ekrany')) rysujEkrany(P, cam, oko);
  const cien = (p, w) => { const c = pikselHolo(FS, p.a); if (!Number.isFinite(c[0] + c[1] + c[2] + c[3])) { zle++; return false; } w[0] = c[0]; w[1] = c[1]; w[2] = c[2]; return 1 - c[3]; }; let zle = 0;
  for (const [m, odw] of [[siatki[0], true], [siatki[1], false]]) { const T = trojkaty(m, oko, odw); P.trojkaty(cam, T.V, T.A, T.ile, cien, { dodaj: true }); }
  const plik = path.join(WY, `${opcja('nazwa', nazwa)}${noc ? '-noc' : ''}.png`); zapiszPng(plik, P.obraz({ poswiata: plikTla ? .4 : .55 }), szer, wys); console.log(path.relative(KORZEN, plik), H.stan, `${((Date.now() - t0) / 1000).toFixed(1)} s`, zle ? `NIESKOŃCZONE PIKSELE: ${zle}` : '');
}

if (arg[0] === 'gra') for (const x of arg.slice(1)) kadr(`gra_${x}`, kadrGry(uklad, +x), opcja('tlo'));
else if (arg[0] === 'punkt') arg.slice(1).forEach((a, i) => { const [o, c, f = '50'] = a.split(':'); kadr(`punkt_${i}`, kadrPunkt(uklad, o.split(',').map(Number), c.split(',').map(Number), +f), opcja('tlo')); });
else if (arg[0] === 'holo') for (const n of arg.slice(1)) {
  const { HOLO } = await import('../src/3d/miastoB/hologramyKsztalty.js'), R = H.ruch.wy, i = HOLO.indexOf(n); H.ruch.klatka(czas, { x: 0, y: 0, z: 0 }); const cel = R.srodki[i], N = R.napisy[i], d = +opcja('odl', 1100), kat = { przod: 0, tyl: Math.PI, bok: Math.PI / 2 }[opcja('z', 'przod')] ?? +opcja('z') * Math.PI / 180, c = Math.cos(kat), s = Math.sin(kat), e = N ? [N.e[0] * c + N.r[0] * s, N.e[1] * c + N.r[1] * s] : [-1, 0], C = [cel[0], cel[1], cel[2] + +opcja('dz', -200)], oko = { x: C[0] + e[0] * d, y: C[1] + e[1] * d, z: C[2] + d * +opcja('gora', .15) }, f = [C[0] - oko.x, C[1] - oko.y, C[2] - oko.z], l = Math.hypot(...f); kadr('holo_' + n, { oko, widok: { przod: f.map((v) => v / l), fov: +opcja('fov', 50) } });
}
}
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) await main();
