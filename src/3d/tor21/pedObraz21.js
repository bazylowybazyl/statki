// EFEKT PĘDU NA TORZE, obraz: smugi zjonizowanego pyłu przy szynach i w korytarzu, iskry hamulców, fala refrakcji przy kopie i światła,
// które przesuwają się po kadłubie. Stan liczy `src/gra/tor/pedToru.js`, cewki i szyny świecą w `swiatloToru.js` i `materialToru.js`.
//
// Wszystko jedzie w ramie okrętu: siatka stoi na osi toru pod nim, a smugi przesuwa droga przebyta (`bieg`). Rozsiane są losowo, więc nie
// mają rytmu, który przy 60 kl./s mógłby stanąć. Grupa NIE należy do `RingStocznia`: tamte przezroczyste rzeczy rozmywa post.
import * as THREE from 'three/webgpu';
import { Fn, attribute, clamp, cross, exp, float, fract, length, max, mix, normalize, positionGeometry, renderGroup, select, smoothstep, step, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { fxRandom } from '../fx/fxRandom.js';
import { FALA_KULISTA, utworzFaleKuliste } from '../bomby/falaKulista3D.js';

/** Pudło smug wzdłuż toru [m]: od `tyl` za okrętem (oko stoi ok. 3 km za nim). `ile`: przy szynie głównej, przy bocznych, w korytarzu, iskry. */
export const SMUGI_PEDU = Object.freeze({ pudlo: 32000, tyl: 5200, ile: Object.freeze([520, 220, 150, 320]) });
const u = (v, n) => uniform(v).setName(n).setGroup(renderGroup);

function geometria() {
  const S = SMUGI_PEDU, n = S.ile.reduce((a, b) => a + b, 0), A = new Float32Array(4 * n), B = new Float32Array(4 * n), r = () => fxRandom.next(), znak = () => (r() < .5 ? -1 : 1);
  let i = 0;
  const dodaj = (x, y, z, typ, szer, dl, los) => { A.set([x, y, z, typ], 4 * i); B.set([r(), szer, dl, los], 4 * i++); };
  for (let k = 0; k < S.ile[0]; k++) { const w = r(); dodaj(r(), znak() * (170 + 250 * Math.sqrt(r())), -462 + 230 * w * w, 0, 2.5 + 11 * r() * r(), .6 + .8 * r(), r()); }
  for (let k = 0; k < S.ile[1]; k++) { const w = r(); dodaj(r(), znak() * 1550 + 150 * (r() - .5), -262 + 150 * w * w, 1, 2.5 + 7 * r() * r(), .6 + .8 * r(), r()); }
  for (let k = 0; k < S.ile[2]; k++) { const a = 2 * Math.PI * r(), R = 720 + 2100 * r(); dodaj(r(), R * Math.cos(a), R * .8 * Math.sin(a) - 200, 2, 5 + 9 * r(), .5 + .9 * r(), r()); }
  // iskry spod czterech par szczęk: x to miejsce na platformie (−1…1), reszta prędkości z losu
  for (let k = 0; k < S.ile[3]; k++) dodaj((Math.floor(4 * r()) - 1.5) / 1.9 + .06 * (r() - .5), znak() * (228 + 40 * r()), -468, 3, 2.4 + 2.6 * r(), .4 + r(), r());
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -.5, 0, 1, -.5, 0, 1, .5, 0, 0, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('smugaA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('smugaB', new THREE.InstancedBufferAttribute(B, 4));
  g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return g;
}

/** U: `ruch` (droga, czas, dl. smugi, 1/(2·R ringu)), `moc` (smugi, iskry hamulców, iskry kopa, żar), `oko` (w osiach siatki, w = rozmiar piksela na metr), `plyta` (pół platformy). */
export function materialSmug(U) {
  const S = SMUGI_PEDU, mat = new THREE.MeshBasicNodeMaterial(); mat.name = 'Tor TN / smugi pędu';
  const vB = varyingProperty('vec4', 'vSmugaB'), vU = varyingProperty('vec2', 'vSmugaU');
  mat.positionNode = Fn(() => {
    const a = attribute('smugaA', 'vec4'), b = attribute('smugaB', 'vec4'), iskra = step(2.5, a.w).toVar(), powietrze = step(1.5, a.w).mul(iskra.oneMinus()).toVar();
    // smuga: fract idzie po drodze, więc pył stoi w świecie, a okręt go mija
    const x = fract(a.x.sub(U.ruch.x.div(S.pudlo))).mul(S.pudlo).sub(S.tyl).toVar(), dl = U.ruch.z.mul(b.z).toVar();
    const s0 = vec3(x, a.y, a.z).toVar(), s1 = vec3(x.add(dl), a.y, a.z).toVar();
    // iskra: wylatuje spod szczęki do tyłu, na bok i w górę; w próżni leci prosto
    const t = fract(U.ruch.y.mul(b.w.mul(1.1).add(1.5)).add(b.w.mul(17.3))).toVar(), l2 = fract(b.w.mul(91.7)), l3 = fract(b.w.mul(57.1)), zn = select(a.y.greaterThan(0), float(1), float(-1));
    const pred = vec3(b.z.mul(-2100).sub(700), zn.mul(l2.mul(620).sub(140)), l3.mul(l3).mul(620).add(30)).toVar(), start = vec3(a.x.mul(U.plyta), a.y, a.z).toVar();
    s0.assign(mix(s0, start.add(pred.mul(t.mul(.6))), iskra)); s1.assign(mix(s1, start.add(pred.mul(t.mul(.6).add(.055))), iskra));
    const srodek = s0.add(s1).mul(.5).sub(U.oko.xyz).toVar(), d = max(length(srodek), 1).toVar(), bok = cross(s1.sub(s0), srodek).toVar(), px = d.mul(U.oko.w).toVar(), w = max(b.y, px.mul(1.3)).toVar();
    const p = mix(s0, s1, positionGeometry.x).toVar(), odKreski = length(p.yz.sub(U.oko.yz)).toVar();
    // jasność: gęstość rośnie z mocą, przy samym oku i na końcu pudła smuga gaśnie, cieńsza od piksela blednie
    const gest = clamp(U.moc.x.mul(1.15).sub(b.x).div(.15), 0, 1), zakres = smoothstep(S.pudlo * .55, S.pudlo - S.tyl - 500, x).oneMinus().mul(smoothstep(-S.tyl, -S.tyl + 900, x));
    const przyOku = smoothstep(260, 900, odKreski).max(smoothstep(1800, 4200, x.sub(U.oko.x))), smuga = gest.mul(zakres).mul(przyOku).mul(mix(.72, .24, powietrze));
    const zarIskry = max(U.moc.y, U.moc.z).mul(smoothstep(0, .04, t)).mul(t.oneMinus().mul(t.oneMinus())).mul(step(b.x, max(U.moc.y, U.moc.z).mul(1.1)));
    const jasno = mix(smuga, zarIskry, iskra).mul(b.y.div(w)).toVar();
    // barwa: cyjan plazmy przy szynach, bladość w korytarzu, a na hamulcach bursztyn; iskra stygnie z bieli
    const plazma = mix(vec3(.62, 1.75, 2.1), vec3(1.0, 1.12, 1.3), powietrze), zar = mix(plazma, vec3(2.6, 1.0, .24), U.moc.w.mul(powietrze.oneMinus()));
    const iskrzy = mix(vec3(7, 4.6, 2.1), vec3(3.4, .9, .12), smoothstep(.05, .6, t)), kopa = vec3(2.2, 5.2, 6.4);
    vB.assign(vec4(mix(zar, mix(iskrzy, kopa, step(U.moc.y, U.moc.z)), iskra), jasno)); vU.assign(positionGeometry.xy);
    const q = p.add(bok.div(max(length(bok), 1e-3)).mul(w.mul(positionGeometry.y))).toVar();
    q.y.subAssign(q.x.mul(q.x).mul(U.ruch.w));      // ring zakręca, a smuga jest prosta
    return select(jasno.greaterThan(.004), q, U.oko.xyz);
  })();
  mat.colorNode = Fn(() => {
    const x = vU.x, y = vU.y.mul(2), kraj = smoothstep(0, .3, x).mul(smoothstep(.55, 1, x).oneMinus()), w = exp(y.mul(y).mul(-3.2)).sub(.04);
    return vec4(max(vB.xyz.mul(vB.w).mul(kraj).mul(w), vec3(0)), 1);
  })();
  // dokłada światło, alfy celu nie rusza (znaczniki Słońca)
  Object.assign(mat, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor, premultipliedAlpha: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false });
  return mat;
}

const FALA = Object.freeze({ czas: .85, od: 500, do: 7200, grubosc: 1300, px: 44 });
/** Światła nad kadłubem [m]: co `odstep`, na zmianę plazma cewek i złoto lamp toru. */
const SWIATLA = Object.freeze({ odstep: 800, ile: 6 });

const W = { x: 0, y: 0, z: 0, M: new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), moc: 0, P: null, siatka: null }, KW = new THREE.Matrix4();
/** Osie toru w scenie wierszami (przód, lewo, góra w kolumnach), z pochyleniem i przechyłem na obwodzie. */
function osieToru(q, M) {
  const c = Math.cos(q.kurs), s = Math.sin(q.kurs), ck = Math.cos(q.kat || 0), sk = Math.sin(q.kat || 0), cr = Math.cos(q.przechyl || 0), sr = Math.sin(q.przechyl || 0), gx = -c * sk, gy = -s * sk;
  M[0] = c * ck; M[1] = -s * cr + gx * sr; M[2] = gx * cr + s * sr; M[3] = s * ck; M[4] = c * cr + gy * sr; M[5] = gy * cr - c * sr; M[6] = sk; M[7] = ck * sr; M[8] = ck * cr;
}
/** Światło w osiach toru: x wzdłuż, y ku kosmosowi, z nad osią; świat gry ma oś y w dół. */
function daj(x, y, z, zasieg, cr, cg, cb, m) { const M = W.M; W.siatka.addWorld(W.x + x * M[0] + y * M[1] + z * M[2], -(W.y + x * M[3] + y * M[4] + z * M[5]), W.z + x * M[6] + y * M[7] + z * M[8], zasieg, cr * m, cg * m, cb * m, 0); }

/** `r` — promień ringu. `polowa` — pół platformy gracza, `szer` — pół szerokości kadłuba. */
export function utworzPedObraz({ r, polowa = 925, szer = 300 }) {
  const U = { ruch: u(new THREE.Vector4(0, 0, 1, .5 / r), 'pedRuch'), moc: u(new THREE.Vector4(0, 0, 0, 0), 'pedMoc'), oko: u(new THREE.Vector4(0, 0, 0, .001), 'pedOko'), plyta: u(polowa, 'pedPlyta') };
  const grupa = new THREE.Group(), siatka = new THREE.Mesh(geometria(), materialSmug(U)); grupa.name = 'PedToru'; siatka.name = 'PedToru:smugi';
  siatka.frustumCulled = false; siatka.renderOrder = 6; siatka.visible = false; grupa.add(siatka); grupa.matrixAutoUpdate = siatka.matrixAutoUpdate = false;
  const fale = utworzFaleKuliste(grupa, 1);
  return { grupa, siatka, fale, uniformy: U,
    /**
     * Klatka: `q` { x, y, z, kurs, kat?, przechyl? } — punkt osi toru pod okrętem w SCENIE, `P` — stan z `pedToru.js`, `moc` — siła z przełącznika × 0, gdy
     * tor jest pod dachem, `cam` — kamera klatki, `wiersze` — wysokość bufora, `gotowe` — po rozgrzewce.
     */
    klatka(q, P, moc, cam, wiersze, gotowe) {
      const M = W.M, dx = cam.position.x - q.x, dy = cam.position.y - q.y, dz = cam.position.z - q.z, szum = P.pchniecie;
      W.x = q.x; W.y = q.y; W.z = q.z; osieToru(q, M); W.moc = moc; W.P = P;
      grupa.position.set(q.x, q.y, q.z); grupa.quaternion.setFromRotationMatrix(KW.set(M[0], M[1], M[2], 0, M[3], M[4], M[5], 0, M[6], M[7], M[8], 0, 0, 0, 0, 1)); grupa.updateMatrix(); grupa.updateMatrixWorld(true);
      U.moc.value.set(moc * Math.min(1, P.ped + .35 * szum), moc * P.hamulec, moc * szum * .8, P.hamulec);
      U.ruch.value.x = P.bieg % SMUGI_PEDU.pudlo; U.ruch.value.y = P.czas % 1000; U.ruch.value.z = 260 + P.v * .017;
      U.oko.value.set(dx * M[0] + dy * M[3] + dz * M[6], dx * M[1] + dy * M[4] + dz * M[7], dx * M[2] + dy * M[5] + dz * M[8], 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, wiersze));
      siatka.visible = gotowe && moc > 0 && (P.ped > .01 || P.hamulec > .01 || szum > .01);
      fale.poczatek();
      const w = P.kopWiek / FALA.czas;
      if (gotowe && moc > 0 && w < 1) { const g = 1 - (1 - w) * (1 - w), R = FALA.od + (FALA.do - FALA.od) * g; fale.ustaw(-900 * w, 0, 0, R, FALA.grubosc * (.4 + .6 * w), moc * FALA.px * wiersze / 1080 * Math.min(1, w * 9) * (1 - w) * (1 - w), FALA_KULISTA.rodzaj.POWLOKA, .12, P.kopy); }
    },
    /** Światła klatki do siatki gry (`Core3D.fx.grid`, krok `lights`): widzą je kadłub, platforma, szyny i mijane konstrukcje. */
    swiatla(grid) {
      const P = W.P; if (!P || !(W.moc > 0) || P.ped + P.pchniecie + P.hamulec < .02) return 0;
      W.siatka = grid;
      const O = SWIATLA.odstep, caly = O * SWIATLA.ile, sila = W.moc * Math.min(1.3, P.ped + .8 * P.pchniecie);
      for (let i = 0; i < SWIATLA.ile; i++) {
        const x = caly / 2 - ((P.swiatlo + i * O) % caly), kraj = Math.max(0, 1 - Math.abs(x) / (caly / 2)), zimne = i % 2 === 0, strona = i % 3 === 0 ? -1 : 1;
        const m = SILY.kadlub * sila * Math.min(1, kraj * 2.2); if (m < .01) continue;
        if (zimne) daj(x, strona * (szer + 60), 260, 900, .35, .85, 1, m); else daj(x, strona * (szer * .5), 420, 850, 1, .72, .34, m);
      }
      // cewki na tym, co okręt właśnie mija: błysk idzie po konstrukcji od przodu do tyłu, a przy kopie zapala całe otoczenie
      const g = SILY.tor * W.moc * P.ped;
      for (let i = 0; i < 3 && g > .01; i++) { const x = 4200 - ((P.swiatlo * 2.5 + i * 2800) % 8400), k = 1 - Math.abs(x) / 4200; daj(x, i === 1 ? 900 : -900, -120, 2300, .25, .82, 1, g * k * k); }
      if (P.pchniecie > .01) daj(-200, 0, -200, 4600, .3, .85, 1, SILY.kop * W.moc * P.pchniecie);
      if (P.hamulec > .01) { daj(-300, 0, -440, 2600, 1, .42, .1, SILY.hamulec * W.moc * P.hamulec); daj(900, 0, -440, 1800, 1, .42, .1, SILY.hamulec * .6 * W.moc * P.hamulec); }
      return 1;
    },
    get czynny() { return fale.n > 0; },
    dispose() { siatka.geometry.dispose(); siatka.material.dispose(); } };
}
/** Moc świateł (jednostki siatki świateł gry), dobrana w grze. */
export const SILY = { kadlub: 14, tor: 3.2, kop: 1.6, hamulec: 3 };
