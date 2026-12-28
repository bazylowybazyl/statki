// KONSTRUKCJA RINGU BEZ GRY I BEZ KARTY: te same siatki, materiały i kamery co w porównaniu z renderami, prawdziwy WGSL na procesorze.
//   node scripts/ring-konstrukcja/podglad.mjs [c,d,e,f] [szer=960] [katalog=.tmp/konstrukcja] [bez=wieze] [lad=0]
// Różnica wobec gry: bez portu, szyn, okrętów, bloomu ekranu i MSAA.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { KADRY, wOsiachSceny } from './kadry.mjs';
const poz = process.argv.slice(2).filter((a) => !a.includes('=')), K = Object.fromEntries(process.argv.slice(2).filter((a) => a.includes('=')).map((a) => a.split('=')));
globalThis.fetch = async (u) => { try { return new Response(readFileSync(new URL(u))); } catch { return new Response('', { status: 404 }); } };
const { utworzRysownik, naPng } = await import('../miasto-b/rysownik.mjs'), RY = await utworzRysownik(), { THREE: T } = RY, imp = (p) => import(new URL('../../src/' + p, import.meta.url));
const hak = Object.getOwnPropertyDescriptors(T.NodeMaterial.prototype);
const { zbudujDuzyUklad } = await imp('gra/duzyUklad.js'), { ustawTrybCieniCial3D } = await imp('3d/sunShadowMask.js'), { cienCialUniforms: C } = await imp('3d/slonce/cienCial.js'), { ALBEDO_CIAL } = await imp('data/swiatloCial.js'); ustawTrybCieniCial3D(true);
const mapa = zbudujDuzyUklad(21), ziemia = mapa.planets.find((p) => p.id === 'earth'), ring = ziemia.ringTN, o = ring.plan.orbita, c = ring.plan.srodek, { ladKonstrukcji } = await imp('game/ringSzeroki/ladKonstrukcji.js'), lad = ladKonstrukcji(o, { obraz: true }), { utworzKonstrukcje } = await imp('3d/ringSzeroki/konstrukcja.js'), { wczytajZestawWiez } = await imp('3d/wieze21/zestaw.js');
await imp('3d/ringSzeroki/obraz.js');
// Core3D wpina w każdy materiał rulon warpa: podgląd go nie rysuje, a rysownik nie zna funkcji WGSL z układem.
Object.defineProperties(T.NodeMaterial.prototype, hak);
const wieze = K.bez?.includes('wieze') ? null : (await wczytajZestawWiez()).modele, O3 = utworzKonstrukcje({ lad, srodek: c, swiatlo: new Uint8Array(readFileSync('assets/terra-nova/konstrukcja/swiatlo.bin')), wieze }), grupa = new T.Group(); grupa.add(...O3.siatki);
let gleba = null; if (K.lad === '1') { const { obrazLadu } = await imp('3d/ringSzeroki/obraz.js'), siec = await imp('game/ringSzeroki/siatka.js'), { mapaPodloza } = await import('../../dema/planeta-seamless/podloze.js'); gleba = obrazLadu({ scene: grupa, warmup: { add() {} } }, lad, c, siec, mapaPodloza(true), null);
  // materiał lądu ma tekstury liczone na karcie: podgląd pokazuje sam kształt w szarej zieleni
  const { Fn, cross, dFdx, dFdy, dot, max, normalize, vec3, vec4 } = await import('three/tsl'), { pozycjaWzglOka } = await imp('3d/slonce/cienCial.js'); for (const m of grupa.children) if (m.name.startsWith('Terra Nova: ląd')) m.material.fragmentNode = Fn(() => { const P = pozycjaWzglOka().toVar(), N = normalize(cross(dFdx(P), dFdy(P))).toVar(); return vec4(vec3(.16, .20, .10).mul(max(dot(N, normalize(C.slonce.xyz.sub(P))), 0).add(.10)), 1); })(); }
const szer = +(K.szer ?? 960), wys = Math.round(szer * 9 / 16), kat = new URL('../../' + (K.katalog ?? '.tmp/konstrukcja') + '/', import.meta.url); mkdirSync(kat, { recursive: true }); console.log('Pula', (O3.pula.bajty / 1e6).toFixed(1), 'MB, wypiek', O3.pula.wypiek, 'Słońce', mapa.SUN.x, mapa.SUN.y);
for (const n of (poz[0] ?? 'c,d,e,f').split(',')) {
  const q = KADRY[n], v = wOsiachSceny(q, o, c), kam = new T.PerspectiveCamera(50, 16 / 9, 60, 3e7); kam.up.set(...v.pion); kam.position.set(...v.oko); kam.lookAt(...v.cel); kam.updateMatrixWorld(true); const przod = new T.Vector3(0, 0, -1).transformDirection(kam.matrixWorld);
  C.wlaczony.value = 1; C.slonce.value.set(mapa.SUN.x - v.oko[0], -mapa.SUN.y - v.oko[1], -v.oko[2], mapa.SUN.r); C.cialo[0].value.set(c.x - v.oko[0], c.y - v.oko[1], -v.oko[2], 6371000); C.zasieg[0].value.set(1e9, 2e9); C.poswiata.value.set(c.x - v.oko[0], c.y - v.oko[1], -v.oko[2], 6371000); C.poswiataBarwa.value.set(...ALBEDO_CIAL.earth.map((a) => a * 1.45));
  const t0 = performance.now(); O3.ustaw(kam.position, { przod: przod.toArray(), fov: 50, aspect: 16 / 9, viewH: 1080 }); const t1 = performance.now(); gleba?.ustaw(kam.position);
  if (K.tylko) for (const m of O3.siatki) m.visible = m.visible && m.name.includes(K.tylko);
  const ob = await RY.rysuj({ siatki: [], grupa, kamera: kam, szer, wys }); for (let i = 0; i < ob.rgb.length; i++) ob.rgb[i] *= +(K.eksp ?? 1) === 0 ? q.eksp : +(K.eksp ?? 1); const pl = new URL(n + '.png', kat); writeFileSync(pl, naPng(ob.rgb, ob.W, ob.H, { swiecenie: .3 })); console.log(n, JSON.stringify(O3.stan), 'lista', (t1 - t0).toFixed(1), 'ms, obraz', Math.round((performance.now() - t1) / 1000), 's', ob.stat.nieliczby ? 'NIELICZBY ' + ob.stat.nieliczby : '', K.stat ? JSON.stringify(ob.stat.siatki) : '');
}
process.exit(0);
