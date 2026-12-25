// ŚWIATŁO PORTU RINGU 21 BEZ GRY I BEZ KARTY: bramy, przęsła, kanał, doki i kadłub ringu nad Ziemią w kadrach gry, prawdziwym WGSL na procesorze.
//   node scripts/ring21-podglad-swiatla.mjs [start,brama,kanal,dok] [szer=960] [stany=dawne,nowe] [noc=1] [katalog=.tmp/ring21-podglad]
// Kaskady cienia Słońca liczą się tak jak na karcie: te same siatki, to samo okno z harmonogramu, prawdziwy WGSL kernela pakującego. Różnica wobec gry:
// bez budynków miasta, okrętów, bloomu i MSAA. Wypisuje jasność kadru: ile pikseli ringu jest prawie czarnych i ile razy Słońce jest jaśniejsze od cienia.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tlumacz, srodowisko } from '../tests/helpers/wgslNaJs.mjs';

const N = 1536;
/** Rysunek głębi od Słońca: największe położenie wzdłuż promienia w środku teksela, jak test głębi na karcie. */
function rysujGlebie(rob, okno) {
  const { rzuca, kolejka, S } = rob, G = new Float32Array(N * N), O = okno.osie, e = okno.e, zakres = S.zakres.value, w = [0, 0, 0], p = new Float64Array(9);
  const ile = rob.ileRysunkow;
  for (let k = 0; k < ile; k++) {
    const r = rzuca[kolejka[k]], g = r.zrodlo, M = r.siatka.matrixWorld.elements, P = g.attributes.position, I = g.index, od = g.drawRange.start, ix = Math.min(I ? I.count : P.count, od + g.drawRange.count);
    const egz = r.wlasna ? r.wlasna.instanceCount : 1, os = g.attributes.osadzenie, iA = g.attributes.iA, iB = g.attributes.iB, iD = g.attributes.iD, dw = g.attributes.dw0;
    for (let q = 0; q < egz; q++) {
      let c = 1, s = 0, tx = 0, ty = 0, tz = 0, sx = 1, sy = 1, sz = 1, kz = 1, pz = 0, spad = 0;
      const a = os || dw || iA;
      if (a) { tx = a.getX(q); ty = a.getY(q); tz = a.getZ(q); c = Math.cos(a.getW(q)); s = Math.sin(a.getW(q)); }
      if (iA) { sx = 2 * iB.getX(q); sy = 2 * iB.getY(q); sz = 2 * iB.getZ(q); kz = iD.getX(q); pz = iD.getY(q); spad = iD.getZ(q); }
      for (let t = od; t < ix; t += 3) {
        for (let j = 0; j < 3; j++) {
          const i = I ? I.getX(t + j) : t + j; let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
          if (iA) { const f = y + .5; x = x * sx * (1 + (kz - 1) * f) + pz * (f - .5); y *= sy; z = z * sz + x * spad; }
          const X = x * c - y * s + tx + M[12], Y = x * s + y * c + ty + M[13], Z = z + tz + M[14];
          p[3 * j] = (O[0] * X + O[1] * Y + O[2] * Z - okno.u0) / e; p[3 * j + 1] = (O[3] * X + O[4] * Y + O[5] * Z - okno.v0) / e; p[3 * j + 2] = (O[6] * X + O[7] * Y + O[8] * Z - okno.w0) / zakres + .5;
        }
        const x0 = Math.max(0, Math.ceil(Math.min(p[0], p[3], p[6]) - .5)), x1 = Math.min(N - 1, Math.floor(Math.max(p[0], p[3], p[6]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(p[1], p[4], p[7]) - .5)), y1 = Math.min(N - 1, Math.floor(Math.max(p[1], p[4], p[7]) - .5));
        if (x0 > x1 || y0 > y1) continue;
        const d = (p[3] - p[0]) * (p[7] - p[1]) - (p[6] - p[0]) * (p[4] - p[1]); if (Math.abs(d) < 1e-12) continue;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const u = x + .5, v = y + .5; w[1] = ((u - p[0]) * (p[7] - p[1]) - (p[6] - p[0]) * (v - p[1])) / d; w[2] = ((p[3] - p[0]) * (v - p[1]) - (u - p[0]) * (p[4] - p[1])) / d; w[0] = 1 - w[1] - w[2];
          if (w[0] < 0 || w[1] < 0 || w[2] < 0) continue;
          const z = Math.min(1, Math.max(1 / 65535, w[0] * p[2] + w[1] * p[5] + w[2] * p[8])), i = y * N + x; if (z > G[i]) G[i] = z;
        }
      }
    }
  }
  return G;
}
/** Kaskady `K` (`kaskadySlonca`) policzone na procesorze: harmonogram, rysunek i kernel jak na karcie. Zwraca bajty warstw i podaje je materiałom. */
export function kaskadyNaProcesorze(renderer, K, { oko, przod, odleglosc, L }, warstw = 5) {
  const rob = K.robocze, warstwy = Array.from({ length: warstw }, () => new Uint8Array(new SharedArrayBuffer(N * N * 4))), H = K.harmonogram; let G = null, f = null, O = null, nr = 0;
  const cel = { load: (x, y) => [G[(N - 1 - y) * N + x], 0, 0, 1] }, wyj = { store([x, y, l], v) { const o = 4 * (y * N + x); for (let k = 0; k < 4; k++) warstwy[l][o + k] = Math.round(Math.min(1, Math.max(0, v[k])) * 255); } };
  H.reset(); H.odNowa();
  for (let z = H.krok(oko, przod, odleglosc, L, 0); z; z = H.nastepna()) {
    if (z.faza === 'rysunek') { if (z.pierwszy) { z.rysunkow = rob.ileRysunkow = rob.zaloz(z.okno, z.poziom); G = rysujGlebie(rob, z.okno); } continue; }
    rob.S.wiersz.value = z.pas * N / 4;
    if (!f) {
      renderer.compute(rob.kernel, [0, 1, 1]);
      ({ kod: f, O } = srodowisko(renderer, rob.kernel, new Map([[rob.cel.texture, cel], [K.tekstura, wyj]])));
      f = tlumacz(f.replace(/textureStore\( (\w+), (\w+), ([\w.]+), (\w+) \);/g, 'textureStore( $1, vec3<u32>( $2, u32( $3 ) ), $4 );'));
    }
    for (let i = 0; i < N * N / 4; i++) f(i, O);
    H.zamknij(); nr++;
  }
  rob.podajUniformy();
  return { warstwy, okien: nr / 4 };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const poz = process.argv.slice(2).filter((a) => !a.includes('=')), K = Object.fromEntries(process.argv.slice(2).filter((a) => a.includes('=')).map((a) => a.split('=')));
  globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
  const { utworzRysownik, naPng } = await import('./miasto-b/rysownik.mjs'), RY = await utworzRysownik(), { THREE: T, renderer } = RY, { uniform } = await import('three/tsl');
  const imp = (p) => import(new URL('../src/' + p, import.meta.url)), glb = (n) => { const b = readFileSync(new URL('../assets/' + n + '.glb', import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const { zbudujDuzyUklad } = await imp('gra/duzyUklad.js'), { wejscieStoczni } = await imp('gra/stocznia/stanStoczni.js'), { ukladStoczni } = await imp('game/ringStocznia/ukladStoczni.js'), { lukBramy21 } = await imp('game/ringStocznia/bramy21.js');
  // Core3D (przez klocki stoczni) wpina w każdy materiał rulon warpa: podgląd go nie rysuje, a rysownik nie zna funkcji WGSL z układem.
  const hak = Object.getOwnPropertyDescriptors(T.NodeMaterial.prototype); await imp('3d/ringStocznia/klockiStoczni3D.js'); Object.defineProperties(T.NodeMaterial.prototype, hak);
  const { wczytajPrzesla21 } = await imp('3d/ringStocznia/przesla21.js'), { wczytajPortyC, siatkiPortowC } = await imp('3d/ringStocznia/portyC.js'), { BARWY_STOCZNI } = await imp('3d/ringStocznia/klockiStoczni3D.js'), P21 = await imp('3d/ringStocznia/cienPortu21.js');
  const { cienCialUniforms: C } = await imp('3d/slonce/cienCial.js'), { ustawSwiatloKanalu } = await imp('3d/swiatloKanalu.js'), { ustawSwiatloZrodel } = await imp('3d/swiatloZrodel.js'), { przesuniecieSwiatla } = await imp('data/kierunekSwiatlaSlonca.js'), { ALBEDO_CIAL } = await imp('data/swiatloCial.js');
  const mapa = zbudujDuzyUklad(0), uk = ukladStoczni(wejscieStoczni(mapa, [], 'C')), o = uk.droga.orbita, c = uk.srodekRingu, slonce = uniform(new T.Vector3(0, 0, 1));
  const P = await wczytajPrzesla21(uk, slonce, glb('terra-nova/orbita-21'), glb('terra-nova/frachtowiec-m03/M03-pokaz'), (p, l) => glb('ships3d/' + p + '_lod' + l));
  const porty = await wczytajPortyC(uk.punkty.porty, glb('porty-c')), siatkiP = siatkiPortowC(porty, uk.poczatek, slonce, uk.droga.korpus, BARWY_STOCZNI), dok = porty.find((q) => q.kanal)?.p;
  const grupa = new T.Group(); grupa.position.set(uk.poczatek.x, uk.poczatek.y, 0); for (const m of [...P.siatki, ...siatkiP]) { m.visible = false; m.matrixAutoUpdate = false; m.updateMatrix(); grupa.add(m); } grupa.updateMatrixWorld(true);
  // Skorupa miasta ma tekstury wypiekane na karcie: w podglądzie zastępuje je jedna szara barwa w tym samym świetle.
  const { swiatloPortu } = await imp('3d/swiatloKanalu.js'), { Fn, cross, dFdx, dFdy, dot, float, mix, normalize, positionGeometry, step, vec3, vec4 } = await import('three/tsl'), { pozycjaWzglOka } = await imp('3d/slonce/cienCial.js');
  const szary = new T.MeshBasicNodeMaterial({ side: T.DoubleSide }); szary.colorNode = Fn(() => { const V = pozycjaWzglOka().negate().toVar(), n = normalize(cross(dFdx(positionGeometry), dFdy(positionGeometry))).toVar(), N = vec3(0).toVar(); N.assign(n.mul(mix(float(-1), 1, step(0, dot(n, V))))); return vec4(vec3(.42, .38, .31).mul(swiatloPortu(N, slonce, .72, float(.47), false)), 1); })();
  const skorupa = P.siatki.find((m) => m.name.endsWith('Skorupa miasta')); skorupa.material = szary;
  const cien = P21.cienPortu21({ uklad: uk }), KK = cien.kaskady, kat = new URL('../' + (K.katalog ?? '.tmp/ring21-podglad') + '/', import.meta.url), szer = +(K.szer ?? 960), wys = Math.round(szer * 9 / 16); mkdirSync(kat, { recursive: true });
  cien.ustawRzucajace(P21.rzucajacyPortu([...P.siatki, ...siatkiP]), P.stan);
  // Kadry w osiach miejsca: [wzdłuż ringu, na zewnątrz od osi kanału, w górę] oka i celu.
  const s0 = lukBramy21(o, 0), KADRY = { start: [s0, [-150, 22500, 1500], [0, 9000, -100]], brama: [s0, [0, 11200, 560], [0, 5000, -420]], kanal: [s0, [-3500, 60, 520], [4500, 0, -900]], zewn: [s0, [-7000, 17000, 5200], [500, 4000, -600]], dok: [0, null, null], huta: [o.porty.H02, [-6000, 15000, 2600], [0, 5000, 0]] };
  for (const n of poz[0]?.split(',') ?? ['start', 'brama', 'kanal', 'dok']) for (const noc of K.noc === '1' ? [1] : K.noc === '2' ? [0, 1] : [0]) {
    let [s, oko, cel] = KADRY[n]; const punkt = (v) => { const a = o.kat - s / o.r, ca = Math.cos(a), sa = Math.sin(a); return new T.Vector3(c.x + (o.r + v[1]) * ca + v[0] * sa, c.y + (o.r + v[1]) * sa - v[0] * ca, v[2]); };
    let O, Q; if (n === 'dok') { const k = Math.cos(dok.kurs), q = Math.sin(dok.kurs), w = (x, y, z) => new T.Vector3(dok.x + x * k - y * q, dok.y + x * q + y * k, z); O = w(3110, 13000, 900); Q = w(3110, 4000, -350); } else { O = punkt(oko); Q = punkt(cel); }
    const v = przesuniecieSwiatla(mapa.SUN.x - O.x, -mapa.SUN.y - O.y), L = slonce.value.set(...v).normalize(), kam = new T.PerspectiveCamera(50, 16 / 9, 5, 4e6); kam.up.set(0, 0, 1); kam.position.copy(O); kam.lookAt(Q); kam.updateMatrixWorld(true);
    const przod = new T.Vector3(0, 0, -1).transformDirection(kam.matrixWorld), pz = new T.Vector3(c.x - O.x, c.y - O.y, -O.z), RP = mapa.PLANETS?.find((p) => p.id === 'earth')?.r ?? 6371000, t0 = performance.now();
    uk.droga.pula.luk = (o.kat - Math.atan2(O.y - c.y, O.x - c.x)) * o.r; P.pozycja(O.x, O.y, O.z, 1, true, { position: O, fov: 50, aspect: 16 / 9, przod: przod.toArray() });
    for (const m of siatkiP) m.visible = m.name === 'RingStocznia:korpus' || Math.hypot(m.position.x + uk.poczatek.x - O.x, m.position.y + uk.poczatek.y - O.y) < 90000; for (const m of P.siatki) if (!m.userData.adresyTN && m !== skorupa && !m.name.includes(':ruch:')) m.visible = false; for (const m of grupa.children) m.updateMatrix(); grupa.updateMatrixWorld(true);
    const Sx = mapa.SUN.x - O.x, Sy = -mapa.SUN.y - O.y; C.wlaczony.value = 1; if (noc) C.slonce.value.copy(pz).multiplyScalar(1e3).setW?.(1e5); C.slonce.value.set(noc ? pz.x * 1e3 : Sx, noc ? pz.y * 1e3 : Sy, noc ? 0 : -O.z, mapa.SUN.r); C.cialo[0].value.set(pz.x, pz.y, pz.z, RP); C.zasieg[0].value.set(1e9, 2e9); C.poswiata.value.set(pz.x, pz.y, pz.z, RP); C.poswiataBarwa.value.set(...ALBEDO_CIAL.earth.map((a) => a * 1.45));
    ustawSwiatloKanalu(kam, uk); ustawSwiatloZrodel('nowe');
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
}
