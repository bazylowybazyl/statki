// WODA MIASTA WOJSKOWEGO: kanały alei, pierścienie placu i stawy. Odbicie liczy piksel z kierunku patrzenia, bez luster, celów i passów: tarcza Ziemi z pasmami chmur i niebieską
// poświatą, a przed nią to, co stoi najbliżej wody. Nad kanałem są to tarasy z pylonami, nad placem kopuła dworca, wieże i bramy.
import { If, Loop, abs, clamp, dot, exp, float, floor, fract, length, max, min, mix, normalize, pow, sin, smoothstep, sqrt, step, uniformArray, vec2, vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { cienCialUniforms } from '../../slonce/cienCial.js';
import { KOPULA_H, KOPULA_R, PYLON_H } from '../../../game/ringSzeroki/miastoBryly.js';
import { TOR_Z } from '../../../game/ringSzeroki/miastoWojsko.js';
import { f1, f2, f3, los1, naObreczy } from './swiatlo.js';

/** Co otacza wodę: staw w parku, kanał alei wzdłuż y, kanał alei przydokowej wzdłuż x, plac. */
export const WODA = Object.freeze({ staw: 0, aleja: 1, doki: 2, plac: 3 });
/** Pylony: co ile stoją wzdłuż osi, ile od niej i z jakim przesunięciem [m] (`miastoDomy.js: aleje`, pilnuje test). Tarasy zaczynają się `DO_TARASOW` od osi. */
export const PYLONY = Object.freeze({ co: 1500, bok: 1262, faza: Object.freeze({ aleja: 100, dokiG: 1200, dokiD: 700 }) }), DO_TARASOW = 1560;
const WIEZ = 16;
/** Tarcza Ziemi na niebie gry jest jaśniejsza niż światło, które daje na powierzchnie. Odbicie ma pasować do tego, co widać nad miastem. */
const JAK_NA_NIEBIE = 2.8;
/** Gładki szum z czterech losów: fala wody bez powtarzalnego wzoru. */
const gladkiLos = (p) => { const i = f2(floor(p)), f = f2(fract(p)), w = f2(f.mul(f).mul(vec2(3).sub(f.mul(2)))); return f1(mix(mix(los1(i), los1(i.add(vec2(1, 0))), w.x), mix(los1(i.add(vec2(0, 1))), los1(i.add(vec2(1, 1))), w.x), w.y)); };

/** Wieże i bramy najbliższe placowi: [x, y od środka placu, promień, wierzch nad wodą]. Brama to dwa słupy. */
export function wiezePrzyPlacu(M, szczyt) {
  const w = M.wieze.flatMap((q) => { const g = (q.kwartal < 0 ? q.g : q.g + szczyt(M.kwartaly[q.kwartal])) + q.h - M.hPlacu, y = q.z - TOR_Z; return q.rodzaj === 'brama' ? [-1, 1].map((z) => [q.x + z * (q.r - 180), y, 230, g]) : [[q.x, y, q.r * .8, g]]; });
  return w.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2).slice(0, WIEZ);
}

/** Światło planety w odbiciu: ostra tarcza, chmury i lądy jako pasma, na brzegu niebieska poświata. `R` w scenie, `rozmyj` 0…1 — drobna fala z daleka. */
function ziemia(P, R, rozmyj) {
  const C = cienCialUniforms, doB = C.poswiata.xyz.sub(P), r = max(C.poswiata.w, 1), o = f3(doB.div(r)), wzdluz = f1(dot(o, R)), bok = f3(o.sub(R.mul(wzdluz))), h = f1(length(bok)), jest = f1(smoothstep(0, .1, wzdluz).mul(step(.5, C.poswiata.w))), sl = f3(normalize(C.slonce.xyz.sub(C.poswiata.xyz).add(vec3(0, 0, 1e-3)))), n = f3(bok.negate().sub(R.mul(sqrt(max(float(1).sub(h.mul(h)), 0))))), dzien = f1(smoothstep(-.35, .55, dot(n, sl)).mul(.85).add(.15));
  const fala = f1(sin(n.x.mul(23).add(sin(n.z.mul(31)).mul(1.9))).mul(sin(n.z.mul(37).add(sin(n.y.mul(19)).mul(2.3))))), chmury = f1(mix(smoothstep(-.35, .55, fala), .55, rozmyj.mul(.6))), miekko = f1(rozmyj.mul(.010).add(.0015)), kula = f1(smoothstep(float(1).add(miekko), float(1).sub(miekko), h));
  const barwa = mix(vec3(.30, .44, .62), vec3(1, .98, .94), chmury), brzeg = f1(exp(max(h.sub(1), 0).div(-.0045)).mul(kula.oneMinus()).add(exp(max(float(1).sub(h), 0).div(-.012)).mul(kula).mul(.75)));
  return C.poswiataBarwa.mul(JAK_NA_NIEBIE / Math.PI).mul(jest).mul(dzien).mul(barwa.mul(kula).add(vec3(.10, .40, 1.05).mul(brzeg)));
}

/**
 * Kolor wody z odbiciem. `m` — punkt w osiach miasta, `bok` — metry od osi alei, `nachyl` — jej nachylenie na planie (przy placu nieużywane), `rodzaj` — `WODA`.
 * Wołać tylko tam, gdzie jest woda: pętla po wieżach idzie wyłącznie na placu.
 */
export function wodaMiasta({ wieze }) {
  const T = uniformArray(wieze.map((w) => new THREE.Vector4(...w)), 'vec4').setName('miastoWiezeWWodzie');
  return ({ P, U, r, m, px, bok, nachyl, rodzaj }) => {
    // drobna fala: z bliska łamie odbicie, z daleka zostaje z niej tylko miękki brzeg
    const daleko = f1(smoothstep(3, 26, px)), t = U.czas, p1 = f2(m.xy.div(11).add(vec2(t.mul(.10), t.mul(-.07)))), p2 = f2(m.xy.div(37).add(vec2(t.mul(-.035), t.mul(.05)))), fx = f1(gladkiLos(p1).sub(.5).add(gladkiLos(p2).sub(.5).mul(1.3))), fy = f1(gladkiLos(p1.add(71)).sub(.5).add(gladkiLos(p2.add(43)).sub(.5).mul(1.3)));
    const n = f3(normalize(vec3(fx, fy, 0).mul(daleko.mul(-.7).add(1).mul(.0095)).add(vec3(0, 0, 1)))), N = f3(normalize(naObreczy(U, r, m, n).N)), D = f3(normalize(P)), nv = f1(clamp(dot(N, D).negate(), 0, 1)), R = f3(D.add(N.mul(nv.mul(2)))), F = f1(pow(nv.oneMinus(), 4.5).mul(.95).add(.05));
    const d = f3(normalize(m.sub(U.oko))), q = f3(d.sub(n.mul(dot(d, n).mul(2)))), rz = f1(max(q.z, .002)), niebo = f3(ziemia(P, R, daleko)), obraz = f3(niebo);
    // Kanał: promień trafia w ścianę tarasów po tej stronie, w którą leci. Na jej tle świecą pylony.
    If(rodzaj.greaterThan(.5).and(rodzaj.lessThan(2.5)), () => {
      const wA = f1(step(rodzaj, 1.5)), k = f1(float(1).div(sqrt(nachyl.mul(nachyl).add(1)))), wPop = f1(mix(q.y, q.x, wA)), wzd = f1(mix(q.x, q.y, wA)), rb = f1(wPop.sub(wzd.mul(nachyl)).mul(k)), ru = f1(wPop.mul(nachyl).add(wzd).mul(k)), u = f1(mix(m.x, m.y, wA).add(bok.mul(nachyl).mul(k).mul(k))), faza = f1(mix(mix(float(PYLONY.faza.dokiD), PYLONY.faza.dokiG, step(TOR_Z, m.y)), PYLONY.faza.aleja, wA)), zn = f1(step(0, rb).mul(2).sub(1)), wBok = f1(max(abs(rb), .004)), doS = f1(zn.mul(DO_TARASOW).sub(bok).mul(zn).div(wBok)), hs = f1(rz.mul(doS)), us = f1(u.add(ru.mul(doS)));
      const grzbiet = f1(los1(vec2(floor(us.div(430)), zn)).mul(170).add(los1(vec2(floor(us.div(95)), zn.add(3))).mul(110)).add(90)), mgla = f1(px.mul(2).add(12)), sciana = f1(smoothstep(grzbiet.add(mgla), grzbiet.sub(mgla), hs)), pietro = f1(mix(step(.30, fract(hs.div(70))), .7, smoothstep(10, 60, px)));
      obraz.assign(mix(niebo, vec3(.150, .146, .135).mul(pietro.mul(.75).add(.25)).mul(exp(doS.div(-26000))), sciana));
      const doP = f1(zn.mul(PYLONY.bok).sub(bok).mul(zn).div(wBok)), hp = f1(rz.mul(doP)), up = f1(abs(fract(u.add(ru.mul(doP)).sub(faza).div(PYLONY.co).add(.5)).sub(.5)).mul(PYLONY.co)), sz = f1(px.mul(1.5).add(5)), pyl = f1(clamp(sz.sub(up).div(sz).mul(1.6), 0, 1).mul(float(9).div(sz.add(4)).min(1)).mul(smoothstep(PYLON_H + 14, PYLON_H - 14, hp)));
      obraz.addAssign(vec3(.10, .74, .86).mul(pyl).mul(1.9));
    });
    If(rodzaj.greaterThan(2.5), () => {
      const p = f2(vec2(m.x, m.y.sub(TOR_Z))), l = f1(max(length(q.xy), 1e-3)), k = f2(q.xy.div(l)), wys = f1(rz.div(l)), naTle = f3(vec3(0)), ile = f1(0);
      // zabudowa dookoła placu, a przed nią wieże: pionowe smugi ze świetlną krawędzią
      const b0 = f1(dot(p, k)), doM = f1(b0.negate().add(sqrt(max(b0.mul(b0).sub(dot(p, p)).add(2420 * 2420), 0)))), kto = f1(floor(p.x.add(k.x.mul(doM)).div(210)).add(floor(p.y.add(k.y.mul(doM)).div(210)).mul(7))), dom = f1(los1(vec2(kto, 5)).mul(180).add(230)); naTle.assign(vec3(.150, .146, .135)); ile.assign(smoothstep(dom.add(30), dom.sub(30), wys.mul(doM)));
      Loop(wieze.length, ({ i }) => { const w = T.element(i), c = f2(w.xy.sub(p)), wz = f1(dot(c, k)), od = f1(abs(c.x.mul(k.y).sub(c.y.mul(k.x))).div(w.z)), tu = f1(step(0, wz).mul(smoothstep(1.03, .99, od)).mul(smoothstep(w.w.add(40), w.w.sub(40), wys.mul(wz.sub(w.z))))); naTle.assign(mix(naTle, vec3(.19, .175, .15).add(vec3(1, .74, .42).mul(smoothstep(.80, .97, od).mul(1.5).add(smoothstep(.10, .02, abs(od.sub(.35))).mul(.8)))), tu)); ile.assign(max(ile, tu)); });
      obraz.assign(mix(niebo, naTle, ile));
      const wz = f1(dot(p, k).negate()), od = f1(abs(p.x.mul(k.y).sub(p.y.mul(k.x))).div(KOPULA_R)), brzeg = f1(sqrt(max(float(1).sub(od.mul(od)), 0))), hk = f1(wys.mul(wz.sub(brzeg.mul(KOPULA_R * .7)))), kop = f1(step(0, wz).mul(step(od, 1)).mul(smoothstep(brzeg.mul(KOPULA_H).add(10), brzeg.mul(KOPULA_H).sub(10), hk))); obraz.assign(mix(obraz, vec3(1, .66, .36).mul(brzeg.mul(.55).add(.12)), kop));
    });
    return vec3(.0016, .0055, .0085).add(obraz.mul(F));
  };
}
