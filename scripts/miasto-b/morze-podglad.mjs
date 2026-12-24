// MORZE PALMA NOVA BEZ GRY I BEZ KARTY: grunt, laguna, wodospady i podłogi świetlne w kadrach projektu, prawdziwym WGSL na procesorze.
//   python scripts/blender/tor21/miasto-b/morze/kamery.py                                  raz: kamery projektu w osiach gry
//   node scripts/miasto-b/morze-podglad.mjs po_rampie,laguna [noc=1] [szer=960] [czas=12] [bez=podlogi] [katalog=…] [zestaw=1]
// Obrazy: .tmp/miasto-b/morze/<kadr>[-noc].png; zestaw=1 rysuje też modele miasta (kilka razy dłużej).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { utworzRysownik, naPng } from './rysownik.mjs';

const K = Object.fromEntries(process.argv.slice(3).map((a) => a.split('='))), KAT = new URL(`../../.tmp/miasto-b/morze/${K.katalog ? K.katalog + '/' : ''}`, import.meta.url), kamery = JSON.parse(readFileSync(new URL('../../.tmp/miasto-b/morze/kamery.json', import.meta.url)));
globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const R = await utworzRysownik(), { THREE, renderer } = R, t0 = performance.now();
const { utworzRameB } = await import('../../src/3d/miastoB/ramaB.js'), { utworzUkladB } = await import('../../src/game/miastoB/uklad.js'), { rozpakuj } = await import('../../src/gra/miastoB/stanMiasta.js'), { planOrbity21 } = await import('../../src/game/ringStocznia/orbita21.js'), { cienCialUniforms: C } = await import('../../src/3d/slonce/cienCial.js'), { przesuniecieSwiatla } = await import('../../src/data/kierunekSwiatlaSlonca.js');
const A = new URL('../../assets/terra-nova/miasto-b/', import.meta.url), J = (n) => JSON.parse(readFileSync(new URL(n, A)));
const SL = { x: 5.9e7 + 3e6, y: 2.4e7 + 2e6 }, plan = planOrbity21({ x: 3e6, y: -2e6, R: 5675000 }, SL, { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 });
const uklad = utworzUkladB({ orbita: plan.orbita, dane: J('uklad.json'), mapy: await rozpakuj(readFileSync(new URL('uklad-mapy.bin', A)).buffer), osiedla: J('osiedla.json') }), W = utworzRameB(uklad), bez = (K.bez ?? '').split(','), czesci = [];
// zestaw=1 rysuje też budynki, palmę i Zapadlisko; bez niego ich bryły i tak odsuwają drzewa
const ZP = await (await import('../../src/3d/miastoB/zestawPliki.js')).wczytajPlikiZestawu(), { ustawEgzemplarze } = await import('../../src/3d/miastoB/zestawListy.js'); let zestaw = { modele: ZP.modele, egzemplarze: ustawEgzemplarze(ZP.modele, ZP.miejsca, uklad), wierzcholki: ZP.wierzcholki, indeksy: ZP.indeksy };
if (K.zestaw === '1') { W.slonce.value.set(-.66, .36, .66).normalize(); czesci.push(await (await import('../../src/3d/miastoB/zestaw.js')).wczytajZestaw({ uklad, slonce: W.slonce, W, pliki: ZP })); }
// obrazki drzew: `python` rozpakowuje webp do surowych pikseli (`kamery.py`)
let obrazki = null; const surowe = new URL('../../.tmp/miasto-b/morze/obrazki.bin', import.meta.url); if (existsSync(surowe)) { const b = readFileSync(surowe), [w, h, kw, kh] = [0, 4, 8, 12].map((o) => b.readUInt32LE(o)), { poziomyDrzew } = await import('../../src/3d/tor21/drzewaToru.js'), P = poziomyDrzew(b.subarray(16, 16 + w * h * 4), b.subarray(16 + w * h * 4, 16 + w * h * 4 + kw * kh * 4), w, h, 6), t = (p, f) => Object.assign(new THREE.DataTexture(p[0].data, w, h, f, THREE.UnsignedByteType), { mipmaps: p, generateMipmaps: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true }); obrazki = { opis: JSON.parse(readFileSync(new URL('../../assets/terra-nova/tor21-drzewa/drzewa.json', import.meta.url))), barwa: t(P.A, THREE.RGBAFormat), ksztalt: t(P.B, THREE.RGFormat) }; }
if (!bez.includes('laguna')) czesci.push(await (await import('../../src/3d/miastoB/laguna.js')).wczytajLagune({ uklad, W, zestaw, obrazki }));
if (!bez.includes('podlogi') && existsSync(new URL('../../src/3d/miastoB/podlogi.js', import.meta.url))) czesci.push(await (await import('../../src/3d/miastoB/podlogi.js')).wczytajPodlogi({ uklad, W }));
console.log('wczytanie', Math.round(performance.now() - t0), 'ms');
const kurs = uklad.kurs0, ck = Math.cos(kurs), sk = Math.sin(kurs), grupa = new THREE.Group(), szer = +(K.szer ?? 960), wys = Math.round(szer * 9 / 16); grupa.rotation.z = kurs; for (const c of czesci) grupa.add(...c.siatki);
const doSceny = (v) => new THREE.Vector3(v[0] * ck - v[1] * sk, v[0] * sk + v[1] * ck, v[2]), rama = uklad.rama(uklad.X0, -2160, 0, {}), sr = uklad.doRingu(0, 0, 0, {}); void rama;
for (const n of process.argv[2].split(',')) for (const noc of K.noc === '2' ? [0, 1] : [+(K.noc ?? 0)]) {
  const k = kamery[n]; if (!k) { console.log('nie ma kadru', n, Object.keys(kamery).join(' ')); continue; }
  const t = performance.now(), p = uklad.rama(k.x, k.g, k.h, {}), cam = new THREE.PerspectiveCamera(k.fov, 16 / 9, 10, 4e5), czas = +(K.czas ?? 12), o = doSceny([p.x, p.y, p.z]);
  cam.up.set(0, 0, 1); cam.position.copy(o); cam.lookAt(o.clone().add(doSceny(k.przod))); cam.updateMatrixWorld(true);
  const ring = uklad.doRingu(p.x, p.y, p.z, {}), d = przesuniecieSwiatla(SL.x - 3e6 - ring.x, SL.y - 2e6 - ring.y), L = new THREE.Vector3(...d).normalize(), planeta = new THREE.Vector3(-ring.x, -ring.y, -ring.z), doSl = noc ? planeta.clone().normalize().multiplyScalar(6e7) : new THREE.Vector3(SL.x - 3e6 - ring.x, SL.y - 2e6 - ring.y, -p.z);
  void sr; W.oko.value.set(p.x, p.y, p.z); W.slonce.value.set(L.x * ck + L.y * sk, L.y * ck - L.x * sk, L.z); W.czas.value = czas; W.noc.value = noc; C.wlaczony.value = 1; C.slonce.value.set(doSl.x, doSl.y, doSl.z, 2e5); C.cialo[0].value.set(planeta.x, planeta.y, planeta.z, 5675000); C.zasieg[0].value.set(1e9, 2e9); C.poswiata.value.set(planeta.x, planeta.y, planeta.z, 5675000); C.poswiataBarwa.value.set(.18, .30, .52);
  const widok = { przod: k.przod, fov: k.fov, aspect: 16 / 9, wiersze: wys, gotowe: true, noc }, oko = { x: p.x, y: p.y, z: p.z, px: k.x, g: k.g, h: k.h }; for (const c of czesci) c.klatka(oko, czas, widok);
  const f = new THREE.Vector3(...k.przod), prawo = new THREE.Vector3(...k.przod).cross(new THREE.Vector3(0, 0, 1)).normalize(), gora = prawo.clone().cross(f), pl = [-(p.x * 0) - 0, -(uklad.r + p.y), -p.z], tg = Math.tan(k.fov * Math.PI / 360), S = W.slonce.value, sP = new THREE.Vector3(L.x * ck + L.y * sk, L.y * ck - L.x * sk, 0).normalize(); pl[0] = -p.x;
  // tło: czarne niebo i tarcza planety, żeby kadr miał swoje światło odniesienia
  const tlo = (T, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = (2 * (x + .5) / w - 1) * tg * 16 / 9, b = (1 - 2 * (y + .5) / h) * tg, v = f.clone().addScaledVector(prawo, a).addScaledVector(gora, b).normalize(), s = v.x * pl[0] + v.y * pl[1] + v.z * pl[2], q = pl[0] ** 2 + pl[1] ** 2 + pl[2] ** 2 - 5675000 ** 2, D = s * s - q, i = (y * w + x) * 3; if (D > 0 && s > 0) { const l = s - Math.sqrt(D), n = [(v.x * l - pl[0]) / 5675000, (v.y * l - pl[1]) / 5675000, (v.z * l - pl[2]) / 5675000], m = noc ? .06 : Math.max(.02, n[0] * sP.x + n[1] * sP.y + n[2] * sP.z), c = .5 + .5 * Math.sin(n[2] * 90 + Math.sin(n[0] * 70) * 3) * Math.sin(n[0] * 130 + 4 * Math.sin(n[2] * 60)); T[i] = m * (.03 + .35 * c ** 4); T[i + 1] = m * (.09 + .38 * c ** 4); T[i + 2] = m * (.28 + .42 * c ** 4); } } }; void S;
  const ob = await R.rysuj({ siatki: [], grupa, kamera: cam, szer, wys, tlo }), plik = new URL(n + (noc ? '-noc' : '') + '.png', KAT); writeFileSync(plik, naPng(ob.rgb, ob.W, ob.H));
  console.log(n, noc ? 'noc' : 'dzień', Math.round(performance.now() - t), 'ms', 'cieniowanie', ob.stat.cieniowanie, 'fragmenty', ob.stat.fragmenty, ob.stat.nieliczby ? 'NIELICZBY ' + ob.stat.nieliczby : '', ob.stat.siatki.map((s) => `${s.nazwa.split(':').pop()} ${s.trojkaty}/${s.widoczne}`).join(', '), fileURLToPath(plik));
}
void renderer; process.exit(0);
