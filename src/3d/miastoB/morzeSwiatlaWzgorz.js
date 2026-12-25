// PALMA NOVA: NOC NA WZGÓRZACH. Serpentyny z latarniami od plaż pod grzbiet, domki w lesie na ich zakrętach, tarasy widokowe, czerwone światła
// masztów na grzbiecie i lampy przy domkach na atolach. Bez nich zbocza za laguną były w nocy czarną dziurą.
//
//   punktyWzgorz(D, uklad, czytaj)  miejsca świateł (czyste liczby, zawsze te same); `czytaj` to `czytajWarstwe` z `morzeDane.js`
//   utworzSwiatlaWzgorz({ … })      jeden rysunek: kwadraty zwrócone do oka, najmniej 1,3 piksela, energia zostaje ta sama, więc z daleka nie migoczą
//
// Te same miejsca wchodzą do mapy `belka.a` (`morzeSylwety.js`): z niej las bierze poświatę dookoła lamp, a woda ich odbicie.
import * as THREE from 'three/webgpu';
import { Fn, If, attribute, clamp, cross, exp, fract, length, max, normalize, renderGroup, sin, smoothstep, step, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { zagnij } from './ramaB.js';
import { z1, z3 } from './morzeSwiatlo.js';

/** Rodzaj światła: barwa, promień świecenia [m] i jasność. */
export const LAMPY = Object.freeze([
  { nazwa: 'latarnia', barwa: [1, .66, .34], r: 2.6, moc: 2.4 }, { nazwa: 'okno', barwa: [1, .54, .22], r: 2.9, moc: 3.0 }, { nazwa: 'taras', barwa: [1, .80, .56], r: 2.8, moc: 2.6 }, { nazwa: 'maszt', barwa: [1, .06, .03], r: 6.5, moc: 7 }
]);
const { sqrt, min, floor, cos: kos, sin: syn, PI } = Math;

/** Światła wzgórz i atoli: Float32 × 5 na sztukę — x, g, h, rodzaj, faza. */
export function punktyWzgorz(D, uklad, czytajWarstwe) {
  const M = D.mapy, w = []; let a = 71; const los = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const H = (x, g) => czytajWarstwe(M, M.grunt, x, g) * .1, las = (x, g) => czytajWarstwe(M, M.gory, x, g) / 255, poza = (x, g) => x < M.x0 + 60 || x > M.x0 + M.krok * (M.nx - 6) || g > M.g0 + M.krok * (M.ny - 6);
  const lampa = (x, g, nad, r) => { if (!poza(x, g)) w.push(x, g, H(x, g) + nad, r, los()); };
  // ── Serpentyny: droga idzie prawie po poziomicy, wznosi się 9 m na sto i zawraca na zakrętach ──
  for (let x0 = 500; x0 < 36800; x0 += 520 + 460 * los()) {
    let g = 2200; while (g < 10400 && !(las(x0, g) > .6 && H(x0, g) > 44)) g += 40; if (g >= 10400) continue; g += 60 + 420 * los() * los();
    let x = x0, strona = los() < .5 ? -1 : 1, prosta = 260 + 420 * los(), droga = 0, odZakretu = 0, dx = strona, dg = 0; const cel = 300 + 560 * los(), najdluzej = 1100 + 2900 * los();
    for (let s = 0; s < 420; s++) {
      const gx = (H(x + 30, g) - H(x - 30, g)) / 60, gg = (H(x, g + 30) - H(x, g - 30)) / 60, n = sqrt(gx * gx + gg * gg); if (n > .02) { const wz = min(.92, .10 / n), pl = sqrt(1 - wz * wz), ux = gx / n, ug = gg / n; dx = dx * .35 + (-ug * strona * pl + ux * wz) * .65; dg = dg * .35 + (ux * strona * pl + ug * wz) * .65; const l = sqrt(dx * dx + dg * dg) || 1; dx /= l; dg /= l; }
      x += dx * 14; g += dg * 14; droga += 14; odZakretu += 14; if (poza(x, g) || las(x, g) < .45 || H(x, g) > cel + 60 || droga > najdluzej) break;
      if (s % 4 === 0 && los() < .86) lampa(x - dg * 3, g + dx * 3, 6.5, 0);
      if (odZakretu > prosta) {      // zakręt: tuż za nim stoją domki
        strona = -strona; odZakretu = 0; prosta = 220 + 460 * los(); if (los() < .8) for (let k = 0, ile = 2 + floor(6 * los()), kx = x + (los() - .5) * 60, kg = g + 26 + 34 * los(); k < ile; k++) lampa(kx + (los() - .5) * 58, kg + (los() - .5) * 44, 3 + 8 * los(), 1);
      }
    }
    if (droga > 700) for (let k = 0; k < 9; k++) lampa(x + 19 * kos(k * PI / 4.5), g + 19 * syn(k * PI / 4.5), 7, 2);      // taras widokowy na końcu drogi
  }
  // ── Maszty na grzbiecie: światło na szczycie i w połowie ──
  for (let x = 900; x < 36800; x += 1900 + 700 * los()) { let naj = 0, gn = 0; for (let g = 5000; g < 10900; g += 60) { const h = H(x, g); if (las(x, g) > .5 && h > naj) { naj = h; gn = g; } } if (naj < 240) continue; const f = los(); for (const nad of [64, 34]) w.push(x, gn, naj + nad, 3, f); }
  // ── Atole: rząd lamp po wewnętrznej stronie pierścienia, przy pomostach domków ──
  for (const [[ax, ag], r, sz] of uklad?.dane?.atole ?? []) for (let k = 0, n = Math.round(2 * PI * r / 74); k < n; k++) { const f = 2 * PI * (k + .6 * los()) / n, R = r + (los() - .5) * sz * .7, x = ax + R * kos(f), g = ag + R * syn(f); if (czytajWarstwe(M, M.brzeg, x, g) > 260) lampa(x, g, 4.5, los() < .3 ? 1 : 0); }
  return Float32Array.from(w);
}
/** Te same światła jako wejście `mapySylwet`: x, g, moc. Maszty nie grzeją lasu. */
export function lampyDoMapy(P) { const w = []; for (let i = 0; i < P.length; i += 5) if (P[i + 3] < 2.5) w.push(P[i], P[i + 1], [.16, .24, .20][P[i + 3]]); return Float32Array.from(w); }

export function utworzSwiatlaWzgorz({ P, uklad, W }) {
  const n = P.length / 5, A = new Float32Array(n * 4), B = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const q = LAMPY[P[i * 5 + 3]]; A.set([P[i * 5] - uklad.X0, P[i * 5 + 1], P[i * 5 + 2], q.r], i * 4); B.set([P[i * 5 + 3], P[i * 5 + 4], q.moc, 0], i * 4); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('swA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('swB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const mat = blendAddytywnePremul(new THREE.MeshBasicNodeMaterial()), piksel = uniform(.001).setName('mbLampaPiksel').setGroup(renderGroup), vQ = varyingProperty('vec2', 'vLampaQ'), vK = varyingProperty('vec3', 'vLampaK'); Object.assign(mat, { name: 'Palma Nova / światła wzgórz', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  mat.positionNode = Fn(() => {
    const p = attribute('position', 'vec3'), a = attribute('swA', 'vec4'), b = attribute('swB', 'vec4'), S = z3(zagnij(W, vec3(a.x, a.y.negate().sub(2160), a.z.sub(419)))), ku = z3(W.oko.sub(S)), d = z1(max(length(ku), 1)), e = z3(ku.div(d)), prawo = z3(normalize(vec3(e.y.negate(), e.x, 0).add(vec3(1e-4, 0, 0)))), gora = z3(cross(e, prawo));
    const rozmiar = z1(max(a.w, d.mul(piksel).mul(1.3))), maszt = z1(step(2.5, b.x)), rytm = z1(smoothstep(.0, .35, sin(W.czas.mul(Math.PI / 2).add(b.y.mul(Math.PI * 2)))).mul(maszt).add(maszt.oneMinus()));      // światło masztu zapala się raz na cztery sekundy
    const okno = z1(step(.5, b.x).mul(step(b.x, 1.5))), barwa = z3(vec3(...LAMPY[0].barwa)); barwa.assign(barwa.mul(okno.oneMinus()).add(vec3(...LAMPY[1].barwa).mul(okno))); const taras = z1(step(1.5, b.x).mul(maszt.oneMinus())); barwa.assign(barwa.mul(taras.oneMinus()).add(vec3(...LAMPY[2].barwa).mul(taras))); barwa.assign(barwa.mul(maszt.oneMinus()).add(vec3(...LAMPY[3].barwa).mul(maszt)));
    const moc = z1(b.z.mul(a.w.div(rozmiar).pow2()).mul(rytm).mul(fract(b.y.mul(7.31)).mul(.5).add(.75)).mul(smoothstep(.02, .5, W.noc))); vQ.assign(p.xy); vK.assign(barwa.mul(moc));
    const wynik = vec3(0).toVar(); wynik.assign(S);
    If(moc.greaterThan(.004), () => { wynik.assign(S.add(prawo.mul(p.x).add(gora.mul(p.y)).mul(rozmiar.mul(2.2))).add(e.mul(d.mul(.003).add(4)))); });
    return wynik;
  })();
  // jasne jądro i słaba łuna dookoła; kwadrat jest 2,2 raza większy niż samo światło
  mat.colorNode = Fn(() => { const r = z1(length(vQ).mul(2.2)); return vec4(clamp(vK, 0, 40).mul(exp(r.mul(r).mul(-1.7)).add(exp(r.mul(-2.1)).mul(.10)).mul(smoothstep(.72, 1, r.div(2.2)).oneMinus())), 0); })();
  mat.map = mat.alphaMap = null;
  const m = new THREE.Mesh(g, mat); m.name = 'RingStocznia:B:morze:światła wzgórz'; m.renderOrder = 2.2; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; const stan = { trojkaty: n * 2, rysunki: 0, sztuk: n };
  return { siatki: [m], stan, klatka(oko, widok) { piksel.value = 2 * Math.tan(widok.fov * PI / 360) / Math.max(400, widok.wiersze); m.visible = widok.noc > .02; stan.rysunki = m.visible ? 1 : 0; }, ukryj() { m.visible = false; stan.rysunki = 0; }, dispose() { g.dispose(); mat.dispose(); } };
}
