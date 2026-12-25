// ŚWIATŁO PORTU RINGU 21 BEZ GRY I BEZ KARTY: bramy, przęsła, kanał, doki i kadłub ringu nad Ziemią w kadrach gry, prawdziwym WGSL na procesorze.
//   node scripts/ring21-podglad-swiatla.mjs [start,brama,kanal,dok,hala] [szer=960] [stany=dawne,nowe] [noc=1] [katalog=.tmp/ring21-podglad]
// Kaskady cienia Słońca liczą się tak jak na karcie: te same siatki, to samo okno z harmonogramu, prawdziwy WGSL kernela pakującego. Różnica wobec gry:
// bez budynków miasta, okrętów, bloomu i MSAA. Wypisuje jasność kadru: ile pikseli ringu jest prawie czarnych i ile razy Słońce jest jaśniejsze od cienia.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BOK_KASKAD as N, kaskadyNaProcesorze } from '../tests/helpers/kaskady.mjs';

const poz = process.argv.slice(2).filter((a) => !a.includes('=')), K = Object.fromEntries(process.argv.slice(2).filter((a) => a.includes('=')).map((a) => a.split('=')));
globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const { utworzRysownik, naPng } = await import('./miasto-b/rysownik.mjs'), RY = await utworzRysownik(), { THREE: T, renderer } = RY, { uniform } = await import('three/tsl');
const imp = (p) => import(new URL('../src/' + p, import.meta.url)), glb = (n) => { const b = readFileSync(new URL('../assets/' + n + '.glb', import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const { zbudujDuzyUklad } = await imp('gra/duzyUklad.js'), { wejscieStoczni } = await imp('gra/stocznia/stanStoczni.js'), { ukladStoczni } = await imp('game/ringStocznia/ukladStoczni.js'), { lukBramy21 } = await imp('game/ringStocznia/bramy21.js');
// Core3D (przez klocki stoczni) wpina w każdy materiał rulon warpa: podgląd go nie rysuje, a rysownik nie zna funkcji WGSL z układem.
const hak = Object.getOwnPropertyDescriptors(T.NodeMaterial.prototype); await imp('3d/ringStocznia/klockiStoczni3D.js'); Object.defineProperties(T.NodeMaterial.prototype, hak);
const { wczytajPrzesla21 } = await imp('3d/ringStocznia/przesla21.js'), { wczytajPortyC, siatkiPortowC } = await imp('3d/ringStocznia/portyC.js'), { BARWY_STOCZNI, daneInstancji, geometria, materialBryl } = await imp('3d/ringStocznia/klockiStoczni3D.js'), { ustawPoleRingu, wczytajPoleRingu } = await imp('3d/ringStocznia/poleSwiatla21.js'), P21 = await imp('3d/ringStocznia/cienPortu21.js');
const { cienCialUniforms: C } = await imp('3d/slonce/cienCial.js'), { ustawSwiatloKanalu } = await imp('3d/swiatloKanalu.js'), { ustawSwiatloZrodel } = await imp('3d/swiatloZrodel.js'), { przesuniecieSwiatla } = await imp('data/kierunekSwiatlaSlonca.js'), { ALBEDO_CIAL } = await imp('data/swiatloCial.js');
const mapa = zbudujDuzyUklad(0), uk = ukladStoczni(wejscieStoczni(mapa, [], 'C')), o = uk.droga.orbita, c = uk.srodekRingu, slonce = uniform(new T.Vector3(0, 0, 1));
const P = await wczytajPrzesla21(uk, slonce, glb('terra-nova/orbita-21'), glb('terra-nova/frachtowiec-m03/M03-pokaz'), (p, l) => glb('ships3d/' + p + '_lod' + l));
const porty = await wczytajPortyC(uk.punkty.porty, glb('porty-c')), siatkiP = siatkiPortowC(porty, uk.poczatek, slonce, uk.droga.korpus, BARWY_STOCZNI), dok = porty.find((q) => q.kanal)?.p;
const klocki0 = materialBryl({ czas: uniform(0), droga: true, srodek: uniform(new T.Vector2(c.x - uk.poczatek.x, c.y - uk.poczatek.y)), slonce });
// Stacja C (`hala`): klocki i dach jako te same partie sześcianów co w grze, ze światłem z wypieku.
const klocki = poz[0]?.includes('hala') ? [['bryly', (b) => b.rola !== 'pole' && !b.dach], ['dach', (b) => b.dach]].map(([n, f]) => { const d = daneInstancji(uk.bryly, [], uk.poczatek, f), m = new T.Mesh(geometria(d.data, d.count), klocki0); m.name = 'RingStocznia:' + n; return m; }) : [];
if (klocki.length) await wczytajPoleRingu(new Uint8Array(readFileSync('assets/terra-nova/pole-swiatla-21.bin')), { zostaw: true });
const grupa = new T.Group(); grupa.position.set(uk.poczatek.x, uk.poczatek.y, 0); for (const m of [...P.siatki, ...siatkiP, ...klocki]) { m.visible = false; m.matrixAutoUpdate = false; m.updateMatrix(); grupa.add(m); } grupa.updateMatrixWorld(true);
// Skorupa miasta ma tekstury wypiekane na karcie: w podglądzie zastępuje je jedna szara barwa. miasto=mapa: cień dachu z kaskad zamiast ze wzoru.
const { swiatloPortu } = await imp('3d/swiatloKanalu.js'), { SLONCE_TARASU, widocznoscMiasta } = await imp('3d/ringStocznia/cienTarasu21.js'), { ustawPlanOka } = await imp('3d/ringStocznia/miejscePlanu.js'), { rozwiniecie21 } = await imp('game/ringStocznia/dzielnice21.js'), { Fn, cross, dFdx, dFdy, dot, float, max, mix, normalize, positionGeometry, step, vec3, vec4 } = await import('three/tsl'), { pozycjaWzglOka } = await imp('3d/slonce/cienCial.js');
const szary = new T.MeshBasicNodeMaterial({ side: T.DoubleSide }); szary.colorNode = Fn(() => { const V = pozycjaWzglOka().negate().toVar(), n = normalize(cross(dFdx(positionGeometry), dFdy(positionGeometry))).toVar(), N = vec3(0).toVar(); N.assign(n.mul(mix(float(-1), 1, step(0, dot(n, V))))); const r = pozycjaWzglOka(); return vec4(vec3(.42, .38, .31).mul(K.miasto === 'mapa' ? swiatloPortu(N, slonce, .72, float(.47), false) : widocznoscMiasta(r).mul(max(0, dot(N, slonce)).mul(.72).add(.02))), 1); })();
const skorupa = P.siatki.find((m) => m.name.endsWith('Skorupa miasta')); skorupa.material = szary;
const cien = P21.cienPortu21({ uklad: uk }), KK = cien.kaskady, kat = new URL('../' + (K.katalog ?? '.tmp/ring21-podglad') + '/', import.meta.url), szer = +(K.szer ?? 960), wys = Math.round(szer * 9 / 16); mkdirSync(kat, { recursive: true });
cien.ustawRzucajace(P21.rzucajacyPortu([...P.siatki, ...siatkiP, ...klocki]), P.stan);
// Kadry w osiach miejsca: [wzdłuż ringu, na zewnątrz od osi kanału, w górę] oka i celu.
const s0 = lukBramy21(o, 0), KADRY = { start: [s0, [-150, 22500, 1500], [0, 9000, -100]], brama: [s0, [0, 11200, 560], [0, 5000, -420]], kanal: [s0, [-3500, 60, 520], [4500, 0, -900]], zewn: [s0, [-7000, 17000, 5200], [500, 4000, -600]], dok: [0, null, null], taras: [s0 + 9000, [-9000, 9000, 4500], [3000, -9000, 1500]], orbita: [s0, [-60000, 60000, 45000], [20000, -4000, 0]], hala: [o.hala - 1800, [-1700, 0, 420], [3000, 0, -80]], huta: [o.porty.H02, [-6000, 15000, 2600], [0, 5000, 0]], ogrody: [-4.49 * o.krok, [-1500, -900, 1900], [2600, -3700, 100]] };
for (const n of poz[0]?.split(',') ?? ['start', 'brama', 'kanal', 'dok']) for (const noc of K.noc === '1' ? [1] : K.noc === '2' ? [0, 1] : [0]) {
  let [s, oko, cel] = KADRY[n]; const punkt = (v) => { const a = o.kat - s / o.r, ca = Math.cos(a), sa = Math.sin(a); return new T.Vector3(c.x + (o.r + v[1]) * ca + v[0] * sa, c.y + (o.r + v[1]) * sa - v[0] * ca, v[2]); };
  let O, Q; if (n === 'dok') { const k = Math.cos(dok.kurs), q = Math.sin(dok.kurs), w = (x, y, z) => new T.Vector3(dok.x + x * k - y * q, dok.y + x * q + y * k, z); O = w(3110, 13000, 900); Q = w(3110, 4000, -350); } else { O = punkt(oko); Q = punkt(cel); }
  const v = przesuniecieSwiatla(mapa.SUN.x - O.x, -mapa.SUN.y - O.y), L = slonce.value.set(...v).normalize(), kam = new T.PerspectiveCamera(50, 16 / 9, 5, 4e6); kam.up.set(0, 0, 1); kam.position.copy(O); kam.lookAt(Q); kam.updateMatrixWorld(true);
  const przod = new T.Vector3(0, 0, -1).transformDirection(kam.matrixWorld), pz = new T.Vector3(c.x - O.x, c.y - O.y, -O.z), RP = mapa.PLANETS?.find((p) => p.id === 'earth')?.r ?? 6371000, t0 = performance.now();
  uk.droga.pula.luk = (o.kat - Math.atan2(O.y - c.y, O.x - c.x)) * o.r; P.pozycja(O.x, O.y, O.z, 1, true, { position: O, fov: 50, aspect: 16 / 9, przod: przod.toArray() });
  for (const m of siatkiP) m.visible = m.name === 'RingStocznia:korpus' || Math.hypot(m.position.x + uk.poczatek.x - O.x, m.position.y + uk.poczatek.y - O.y) < 90000; for (const m of P.siatki) if (!m.userData.adresyTN && m !== skorupa && !m.name.includes(':ruch:')) m.visible = false; for (const m of klocki) m.visible = n === 'hala'; for (const m of grupa.children) m.updateMatrix(); grupa.updateMatrixWorld(true);
  const Sx = mapa.SUN.x - O.x, Sy = -mapa.SUN.y - O.y; C.wlaczony.value = 1; if (noc) C.slonce.value.copy(pz).multiplyScalar(1e3).setW?.(1e5); C.slonce.value.set(noc ? pz.x * 1e3 : Sx, noc ? pz.y * 1e3 : Sy, noc ? 0 : -O.z, mapa.SUN.r); C.cialo[0].value.set(pz.x, pz.y, pz.z, RP); C.zasieg[0].value.set(1e9, 2e9); C.poswiata.value.set(pz.x, pz.y, pz.z, RP); C.poswiataBarwa.value.set(...ALBEDO_CIAL.earth.map((a) => a * 1.45));
  ustawSwiatloKanalu(kam, uk); if (klocki.length) ustawPoleRingu(O.x - c.x, O.y - c.y, O.z, o, rozwiniecie21(o)); ustawSwiatloZrodel('nowe'); ustawPlanOka(O.x - c.x, O.y - c.y, O.z, o, rozwiniecie21(o)); SLONCE_TARASU.value.copy(L);
  cien.ustawOko(O, przod.toArray(), O.distanceTo(Q), L, 2 * Math.tan(25 * Math.PI / 180) / 1440, true); await KK.przygotuj(renderer);
  const w = kaskadyNaProcesorze(renderer, KK, { oko: O, przod: przod.toArray(), odleglosc: O.distanceTo(Q), L }); P21.RING_PORTU.jest.value = 1; KK.tekstura.mipmaps = w.warstwy.map((data) => ({ data, width: N, height: N }));
  console.log(n, noc ? 'noc' : 'dzień', 'kaskady', w.okien, 'okien', KK.licz.rysunkow, 'rysunków', KK.licz.trojkatow, 'trójkątów', Math.round(performance.now() - t0), 'ms', 'Słońce', L.toArray().map((q) => q.toFixed(2)).join(' '));
  const obrazy = {}; for (const stan of (K.stany ?? 'dawne,nowe').split(',')) {
    ustawSwiatloZrodel(stan); const t = performance.now(), ob = await RY.rysuj({ siatki: [], grupa, kamera: kam, szer, wys }), pl = new URL(`${n}${noc ? '-noc' : ''}-${stan}.png`, kat); obrazy[stan] = ob; writeFileSync(pl, naPng(ob.rgb, ob.W, ob.H));
    let ile = 0, ciemne = 0, suma = 0; for (let i = 0; i < ob.siatka.length; i++) if (ob.siatka[i]) { const q = .2126 * ob.rgb[3 * i] + .7152 * ob.rgb[3 * i + 1] + .0722 * ob.rgb[3 * i + 2]; ile++; suma += Math.min(1, q); if (q < .02) ciemne++; }
    console.log('  ', stan, 'średnia', (suma / ile).toFixed(3), 'prawie czarne', (100 * ciemne / ile).toFixed(1) + '%', Math.round(performance.now() - t), 'ms', ob.stat.nieliczby ? 'NIELICZBY ' + ob.stat.nieliczby : '', fileURLToPath(pl));
  }
}
process.exit(0);
