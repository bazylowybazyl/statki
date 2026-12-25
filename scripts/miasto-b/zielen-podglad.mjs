// ZIELEŃ I ŻYCIE PALMA NOVA BEZ GRY I BEZ KARTY: promenady, plaże, ludzie i dzielnica ogrodów przy dawnym mieście, prawdziwym WGSL na procesorze.
//   python scripts/blender/tor21/miasto-b/morze/kamery.py                       raz: kamery projektu i obrazki drzew
//   node scripts/miasto-b/zielen-podglad.mjs promenada granica_wsch [noc=1] [szer=1280] [czas=12] [bez=podlogi] [zestaw=0] [planeta=ziemia] [katalog=…]
//   node scripts/miasto-b/zielen-podglad.mjs punkt:15760,157,50:18360,1960,215:56:nazwa
// Dawne miasto za granicą stoi tu jako proste bryły z jego planu. Obrazy: .tmp/miasto-b/etap2/zieleń-i-ludzie/<katalog>/<kadr>[-noc].png
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { utworzRysownik, naPng } from './rysownik.mjs';

const arg = process.argv.slice(2), K = Object.fromEntries(arg.filter((a) => /^\w+=/.test(a)).map((a) => a.split('='))), kadry = arg.filter((a) => !/^\w+=/.test(a)), KAT = new URL(`../../.tmp/miasto-b/etap2/zieleń-i-ludzie/${K.katalog ?? 'podglad'}/`, import.meta.url); mkdirSync(KAT, { recursive: true });
const plik = (n) => new URL('../../' + n, import.meta.url), kamery = JSON.parse(readFileSync(plik('.tmp/miasto-b/morze/kamery.json')));
globalThis.self ??= globalThis; globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const Ry = await utworzRysownik(), { THREE } = Ry, t0 = performance.now(), wez = (n) => import(plik(n));
const { utworzRameB } = await wez('src/3d/miastoB/ramaB.js'), { utworzUkladB } = await wez('src/game/miastoB/uklad.js'), { rozpakuj } = await wez('src/gra/miastoB/stanMiasta.js'), { planOrbity21 } = await wez('src/game/ringStocznia/orbita21.js'), { cienCialUniforms: C } = await wez('src/3d/slonce/cienCial.js'), { przesuniecieSwiatla } = await wez('src/data/kierunekSwiatlaSlonca.js'), { rozwiniecie21 } = await wez('src/game/ringStocznia/dzielnice21.js'), { odPalacu } = await wez('src/game/miastoB/granica.js');
const A = (n) => readFileSync(plik('assets/terra-nova/miasto-b/' + n)), J = (n) => JSON.parse(A(n)), RP = K.planeta === '21' ? 5675000 : 6371000, SL = { x: 5.9e7 + 3e6, y: 2.4e7 + 2e6 }, plan = planOrbity21({ x: 3e6, y: -2e6, R: RP }, SL, { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 });
const uklad = utworzUkladB({ orbita: plan.orbita, dane: J('uklad.json'), mapy: await rozpakuj(A('uklad-mapy.bin').buffer), osiedla: J('osiedla.json') }), W = utworzRameB(uklad), bez = (K.bez ?? '').split(','), czesci = [], dodaj = async (nazwa, f) => { if (bez.includes(nazwa)) return null; const t = performance.now(), O = await f(); czesci.push(O); console.log(nazwa, Math.round(performance.now() - t), 'ms'); return O; };
W.slonce.value.set(-.66, .36, .66).normalize();
let obrazki = null; const surowe = plik('.tmp/miasto-b/morze/obrazki.bin'); if (existsSync(surowe)) { const b = readFileSync(surowe), [w, h, kw, kh] = [0, 4, 8, 12].map((o) => b.readUInt32LE(o)), { poziomyDrzew } = await wez('src/3d/tor21/drzewaToru.js'), P = poziomyDrzew(b.subarray(16, 16 + w * h * 4), b.subarray(16 + w * h * 4, 16 + w * h * 4 + kw * kh * 4), w, h, 6), t = (p, f) => Object.assign(new THREE.DataTexture(p[0].data, w, h, f, THREE.UnsignedByteType), { mipmaps: p, generateMipmaps: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true }); obrazki = { opis: J('../tor21-drzewa/drzewa.json'), barwa: t(P.A, THREE.RGBAFormat), ksztalt: t(P.B, THREE.RGFormat) }; }
(await wez('src/3d/miastoB/zestawDrzewa.js')).podajObrazki?.(obrazki);
const z = K.zestaw === '0' ? null : await dodaj('zestaw', async () => (await wez('src/3d/miastoB/zestaw.js')).wczytajZestaw({ uklad, slonce: W.slonce, W })), ctx = z ? { miastoB: { czesci: [{ id: 'zestaw', O: z }] } } : null;
await dodaj('laguna', async () => (await wez('src/3d/miastoB/laguna.js')).wczytajLagune({ uklad, W, ctx, obrazki }));
await dodaj('podlogi', async () => (await wez('src/3d/miastoB/podlogi.js')).wczytajPodlogi({ uklad, W }));
if (existsSync(plik('src/3d/miastoB/zielen.js'))) await dodaj('zielen', async () => (await wez('src/3d/miastoB/zielen.js')).wczytajZielen({ uklad, W, ctx, slonce: W.slonce, obrazki }));
if (K.miasto !== '0') czesci.push(dawneMiasto());

/** Dawne miasto: płyta tarasu i domy z planu jako pudła, z tym samym pytaniem `usuwa` co w ringu. */
function dawneMiasto() {
  const g0 = readFileSync(plik('assets/terra-nova/miasto-21.bin')), b = g0[0] === 0x1f ? gunzipSync(g0) : g0, n = b.readUInt32LE(12), k = b.readUInt32LE(16), D = new Float32Array(b.buffer.slice(b.byteOffset + 32, b.byteOffset + 32 + n * 32)), R = new Float32Array(b.buffer.slice(b.byteOffset + 32 + n * 32, b.byteOffset + 32 + n * 32 + k * 48)), u = rozwiniecie21(uklad.orbita), P = [], B = [], wy = {}, G = uklad.granica;
  const pkt = (x, t, h) => { uklad.rama(x, t, h, wy); return [wy.x, wy.y, wy.z]; }, kw = (a, q, c, d, bar) => { for (const v of [a, q, c, a, c, d]) { P.push(...v); B.push(...bar); } };
  for (const [x0, x1] of [[-9000, 200], [36800, 47000]]) for (let x = x0; x < x1; x += 100) for (let t = 0; t < 8800; t += 100) if (G.odleglosc(x + 50, t + 50) > -90) kw(pkt(x, t, 0), pkt(x, t + 100, 0), pkt(x + 100, t + 100, 0), pkt(x + 100, t, 0), [.055, .05, .046]);
  const dom = (x, t, kat, a, q, h, bar) => { const c = Math.cos(kat), s = Math.sin(kat), r = [[-a, -q], [a, -q], [a, q], [-a, q]].map(([i, j]) => [x + i * c - j * s, t + i * s + j * c]), d = r.map((v) => pkt(v[0], v[1], 0)), g = r.map((v) => pkt(v[0], v[1], h)); kw(g[0], g[3], g[2], g[1], bar.map((v) => v * 1.5)); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; kw(d[i], g[i], g[j], d[j], bar.map((v) => v * (.55 + .2 * i))); } };
  for (let q = Math.floor((uklad.s0 - 9000) / u.okres) - 1; q <= Math.ceil((uklad.s0 + 47000) / u.okres) + 1; q++) {
    for (let j = 0; j < D.length; j += 8) { const x = q * u.okres + D[j] * u.skala - uklad.s0, t = D[j + 1], typ = D[j + 3]; if (!(x > -9000 && x < 1000 || x > 36000 && x < 47000) || t > 8700) continue; const pal = typ >= 270 && typ < 280; if (pal ? G.usuwaPalac(x, t) : G.usuwa(x, t, Math.max(D[j + 4], D[j + 5]) * .55)) continue; if (pal) { for (let i = -8; i <= 8; i++) for (let e = -4; e <= 4; e++) if (odPalacu(typ - 270, 0, i * 100, e * 90) < 0) dom(x + i * 100, t + e * 90, 0, 50, 45, 300, [.10, .09, .08]); continue; } dom(x, t, -D[j + 2], D[j + 4] * .42, D[j + 5] * .42, typ >= 256 ? 210 : 18 + (j * 7 % 41), [.13, .095, .075]); }
    for (let j = 0; j < R.length; j += 12) { const x0 = q * u.okres + R[j] * u.skala - uklad.s0, x1 = q * u.okres + R[j + 3] * u.skala - uklad.s0, t0 = R[j + 1], t1 = R[j + 4], xs = (x0 + x1) / 2, ts = (t0 + t1) / 2; if (!(xs > -6000 && xs < 200 || xs > 36800 && xs < 43000) || ts > 8700 || G.usuwa(xs, ts, R[j + 8] * .5)) continue; const l = Math.hypot(x1 - x0, t1 - t0) || 1, a = -(t1 - t0) / l * R[j + 8] / 2, c = (x1 - x0) / l * R[j + 8] / 2; kw(pkt(x0 - a, t0 - c, .6), pkt(x0 + a, t0 + c, .6), pkt(x1 + a, t1 + c, .6), pkt(x1 - a, t1 - c, .6), [.03, .032, .036]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicNodeMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.frustumCulled = false; m.name = 'dawne miasto'; return { siatki: [m], klatka() { m.visible = K.noc !== '1'; } };
}
console.log('wczytanie', Math.round(performance.now() - t0), 'ms');
const kurs = uklad.kurs0, ck = Math.cos(kurs), sk = Math.sin(kurs), grupa = new THREE.Group(), szer = +(K.szer ?? 1280), wys = Math.round(szer * 9 / 16); grupa.rotation.z = kurs; for (const c of czesci) grupa.add(...c.siatki);
const doSceny = (v) => new THREE.Vector3(v[0] * ck - v[1] * sk, v[0] * sk + v[1] * ck, v[2]);
for (const n0 of kadry) for (const noc of K.noc === '2' ? [0, 1] : [+(K.noc ?? 0)]) {
  let k = kamery[n0], n = n0; if (n0.startsWith('punkt:')) { const [, o, c, f, nz] = n0.split(':'), a = {}, b = {}, [x, g, h] = o.split(',').map(Number); uklad.rama(x, g, h, a); uklad.rama(...c.split(',').map(Number), b); const v = [b.x - a.x, b.y - a.y, b.z - a.z], l = Math.hypot(...v); k = { x, g, h, przod: v.map((q) => q / l), fov: +(f || 50) }; n = nz ?? o.replace(/,/g, '_'); }
  if (!k) { console.log('nie ma kadru', n, Object.keys(kamery).join(' ')); continue; }
  const t = performance.now(), p = uklad.rama(k.x, k.g, k.h, {}), cam = new THREE.PerspectiveCamera(k.fov, 16 / 9, +(K.blisko ?? 6), 4e5), czas = +(K.czas ?? 12), o = doSceny([p.x, p.y, p.z]);
  cam.up.set(0, 0, 1); cam.position.copy(o); cam.lookAt(o.clone().add(doSceny(k.przod))); cam.updateMatrixWorld(true);
  const ring = uklad.doRingu(p.x, p.y, p.z, {}), d = przesuniecieSwiatla(SL.x - 3e6 - ring.x, SL.y - 2e6 - ring.y), Lk = new THREE.Vector3(...d).normalize(), planeta = new THREE.Vector3(-ring.x, -ring.y, -ring.z), doSl = noc ? planeta.clone().normalize().multiplyScalar(6e7) : new THREE.Vector3(SL.x - 3e6 - ring.x, SL.y - 2e6 - ring.y, -p.z);
  W.oko.value.set(p.x, p.y, p.z); W.slonce.value.set(Lk.x * ck + Lk.y * sk, Lk.y * ck - Lk.x * sk, Lk.z); W.czas.value = czas; W.noc.value = noc; C.wlaczony.value = 1; C.slonce.value.set(doSl.x, doSl.y, doSl.z, 2e5); C.cialo[0].value.set(planeta.x, planeta.y, planeta.z, RP); C.zasieg[0].value.set(1e9, 2e9); C.poswiata.value.set(planeta.x, planeta.y, planeta.z, RP); C.poswiataBarwa.value.set(.18, .30, .52);
  const widok = { przod: k.przod, fov: k.fov, aspect: 16 / 9, wiersze: wys, gotowe: true, noc }, oko = { x: p.x, y: p.y, z: p.z, px: k.x, g: k.g, h: k.h }; for (const c of czesci) c.klatka(oko, czas, widok);
  const f = new THREE.Vector3(...k.przod), prawo = new THREE.Vector3(...k.przod).cross(new THREE.Vector3(0, 0, 1)).normalize(), gora = prawo.clone().cross(f), pl = [-p.x, -(uklad.r + p.y), -p.z], tg = Math.tan(k.fov * Math.PI / 360);
  const tlo = (T, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = (2 * (x + .5) / w - 1) * tg * 16 / 9, b = (1 - 2 * (y + .5) / h) * tg, v = f.clone().addScaledVector(prawo, a).addScaledVector(gora, b).normalize(), s = v.x * pl[0] + v.y * pl[1] + v.z * pl[2], q = pl[0] ** 2 + pl[1] ** 2 + pl[2] ** 2 - RP ** 2, D = s * s - q, i = (y * w + x) * 3; if (D > 0 && s > 0) { const m = noc ? .06 : .6; T[i] = m * .10; T[i + 1] = m * .16; T[i + 2] = m * .30; } } };
  const ob = await Ry.rysuj({ siatki: [], grupa, kamera: cam, szer, wys, tlo, watki: +(K.watki ?? 6) }), cel = new URL(n + (noc ? '-noc' : '') + '.png', KAT); writeFileSync(cel, naPng(ob.rgb, ob.W, ob.H));
  console.log(n, noc ? 'noc' : 'dzień', Math.round(performance.now() - t), 'ms', 'fragmenty', ob.stat.fragmenty, ob.stat.nieliczby ? 'NIELICZBY ' + ob.stat.nieliczby : '', ob.stat.siatki.map((s) => `${s.nazwa.split(':').pop()} ${s.trojkaty}/${s.widoczne}`).join(', '), fileURLToPath(cel));
}
process.exit(0);
