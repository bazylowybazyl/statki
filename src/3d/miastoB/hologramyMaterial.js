// PALMA NOVA: MATERIAŁ HOLOGRAMÓW (TSL). Jeden graf na wszystkie hologramy, napisy, snopy, pył i neony; część wybiera RODZAJ wierzchołka.
//
//   · Hologram to światło na częściowo zasłoniętym tle: wynik ma barwę i KRYCIE (mieszanie One, 1 − alfa). Samo dodawanie na jasnej lagunie daje białą mgłę
//     bez barwy, dlatego płaty zasłaniają 70% tła, litery 94%, a dopiero na to kładzie się światło. Snopy, pył i odblask na wodzie tylko dodają (krycie 0).
//   · Ślad piksela liczy się z odległości (`U.px`, radiany na piksel), nie z pochodnych: gałęzie rodzajów mogą go używać bez pułapki 29.
//   · Bryła ma dwa przejścia: tył (ciemniejszy, od wewnątrz) i przód. Arkusze (karty, płetwy, wstęgi) świecą z obu stron tak samo.
//   · Linie obrazu mają stałą grubość na ekranie: okres podwaja się z odległością, a sąsiednie okresy przenikają się, więc nic nie migocze.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, abs, atan, attribute, clamp, cos, cross, dot, exp, exp2, float, floor, fract, int, length, log2, max, min, mix, normalize, renderGroup, sin, sqrt, step, texture, uniform, uniformArray, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { BARWY, HOLOGRAMY_MIASTA } from '../../data/reklamyMiastaB.js';
import { HOLO, LUNY, RAMKI, RODZAJ as R, SNOPY, WYMIARY, nrRamki } from './hologramyKsztalty.js';
import { MARGINES, ZASIEG } from './hologramyNapisy.js';

const TAU = Math.PI * 2, z1 = (x) => { const v = float(0).toVar(); v.assign(x); return v; }, z2 = (x) => { const v = vec2(0).toVar(); v.assign(x); return v; }, z3 = (x) => { const v = vec3(0).toVar(); v.assign(x); return v; }, z4 = (x) => { const v = vec4(0).toVar(); v.assign(x); return v; };
const b3 = (n, s = 1) => vec3(...BARWY[n].map((x) => x * s)), gladko = (a, b, x) => { const t = clamp(float(x).sub(a).div(float(b).sub(a)), 0, 1); return t.mul(t).mul(t.mul(-2).add(3)); };
/** 1, gdy a < b, z brzegiem szerokości `px` w jednostkach a. */
const mniej = (a, b, px) => clamp(float(b).sub(a).div(max(px, 1e-5)).add(.5), 0, 1);
/** Linia |a| < g, która cieńsza od piksela blednie zamiast migotać. */
const linia = (a, g, px) => { const s = max(px, 1e-5), w = max(float(g), s.mul(.6)); return clamp(w.sub(abs(a)).div(s).add(.5), 0, 1).mul(clamp(float(g).div(w), .18, 1)); };
const los = (x) => fract(sin(float(x).mul(91.35)).mul(47453.5)), los2 = (x, y) => fract(sin(float(x).mul(127.1).add(float(y).mul(311.7))).mul(43758.5453));
/** Reszta z dzielenia przez stałą (zawsze dodatnia). */
const mod = (x, m) => float(x).sub(floor(float(x).div(m)).mul(m));
const obwiednia = (x, w) => exp(x.div(w).mul(x.div(w)).negate());

/** Uniformy: tablice pisze raz na klatkę `hologramy.js` z wyniku `hologramyRuch.js`. */
export function uniformyHologramow() {
  const tab = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)), t = { ramki: tab(RAMKI.length * 4), stan: tab(HOLO.length), snopy: tab(SNOPY.length * 2), luny: tab(LUNY.length) }, u = (v, n) => uniform(v).setName('mbHolo' + n).setGroup(renderGroup);
  const boki = HOLO.map((n) => new THREE.Vector4(...(HOLOGRAMY_MIASTA[n]?.bok ?? BARWY.magenta), 0));
  return { t, ramki: uniformArray(t.ramki, 'vec4').setName('mbHoloRamki'), stan: uniformArray(t.stan, 'vec4').setName('mbHoloStan'), snopy: uniformArray(t.snopy, 'vec4').setName('mbHoloSnopy'), luny: uniformArray(t.luny, 'vec4').setName('mbHoloLuny'), boki: uniformArray(boki, 'vec4').setName('mbHoloBoki'),
    czas: u(0, 'Czas'), px: u(.00086, 'Px'), moc: u(1, 'Moc'), szczyt: u(1, 'Szczyt'), noc: u(0, 'Noc') };
}

export function materialHologramow({ W, U, atlas, rozmiar, strona = THREE.FrontSide, wspolny = null }) {
  const mat = new THREE.MeshBasicNodeMaterial(); mat.name = 'Palma Nova / hologramy' + (strona === THREE.BackSide ? ', wnętrze' : ''); mat.side = strona;
  if (wspolny) { mat.positionNode = wspolny.positionNode; mat.outputNode = wspolny.outputNode; } else { const g = graf(W, U, atlas, rozmiar); mat.positionNode = g.wierzcholek; mat.outputNode = g.piksel; }
  Object.assign(mat, { transparent: true, depthWrite: false, depthTest: true, toneMapped: false, fog: false, lights: false, forceSinglePass: true, map: null, alphaMap: null });
  // światło dokłada się do przygaszonego tła; alfa celu (znacznik Słońca) zostaje bez zmian
  mat.blending = THREE.CustomBlending; mat.blendEquation = THREE.AddEquation; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor; return mat;
}

function graf(W, U, atlas, rozmiar) {
  const vP = varyingProperty('vec3', 'vHoP'), vN = varyingProperty('vec3', 'vHoN'), vD = varyingProperty('vec4', 'vHoD'), vE = varyingProperty('vec4', 'vHoE'), vK = varyingProperty('vec4', 'vHoK'), vL = varyingProperty('vec4', 'vHoL'), t = U.czas;

  const wierzcholek = Fn(() => {
    const p = z3(attribute('position', 'vec3')), n = z3(attribute('normal', 'vec3')), D = z4(attribute('hoD', 'vec4')), E = z4(attribute('hoE', 'vec4')), kz = D.x, nr = int(D.y.mul(4).add(.5)).toVar(), r0 = z4(U.ramki.element(nr)), r1 = z4(U.ramki.element(nr.add(1))), r2 = z4(U.ramki.element(nr.add(2))), r3 = z4(U.ramki.element(nr.add(3)));
    const w = vec3(0).toVar(), wn = vec3(0).toVar(), lok = z4(vec4(p, 0)), zycie = z1(r3.x), wprost = float(0).toVar(), otw = z1(U.stan.element(int(D.z.add(.5))).y), jest = (a, b = a) => kz.greaterThan(a - .5).and(kz.lessThan(b + .5));
    const wRamie = (q) => vec3(dot(r0.xyz, q).add(r0.w), dot(r1.xyz, q).add(r1.w), dot(r2.xyz, q).add(r2.w));
    /** Kwadracik zwrócony do oka: środek `c`, promień [m]; mniejszy od piksela rośnie do niego i blednie. */
    const kropka = (c, rs, sila) => { const ku = z3(W.oko.sub(c)), d = z1(max(length(ku), 1)), V = z3(ku.div(d)), Rx = z3(normalize(cross(vec3(0, 0, 1), V))), Uy = z3(cross(V, Rx)), px = d.mul(U.px), rr = z1(max(rs, px.mul(1.05))); w.assign(c.add(Rx.mul(p.x.mul(rr))).add(Uy.mul(p.y.mul(rr)))); wn.assign(V); zycie.assign(sila.mul(clamp(rs.div(rr).mul(rs.div(rr)).mul(1.6), .10, 1))); wprost.assign(1); };
    const snop = () => { const i = int(E.x.mul(2).add(.5)).toVar(), c0 = z4(U.snopy.element(i)), c1 = z4(U.snopy.element(i.add(1))), os = z3(c1.xyz.sub(c0.xyz)), a = z3(normalize(os)), h = z3(mix(vec3(0, 0, 1), vec3(0, 1, 0), step(.7, abs(a.z)))), b1 = z3(normalize(cross(h, a))), b2 = z3(cross(a, b1)); return { c0, c1, os, a, b1, b2 }; };
    If(D.y.greaterThan(nrRamki('ryba') - .5).and(D.y.lessThan(nrRamki('ryba') + .5)).and(jest(R.NAPIS).not()), () => {      // cała ryba: fala wzdłuż ciała, machnięcia płetw, ogon
      const s = E.x, th = z1(E.y.mul(sin(t.mul(2.4).sub(abs(E.y).mul(1.1))).mul(.21).add(.05))), c = cos(th), sn = sin(th), y0 = z1(p.y), zz = z1(p.z.sub(6)); p.y.assign(y0.mul(c).sub(zz.mul(sn)).add(sin(s.mul(5).sub(t.mul(3)).add(1)).mul(s).mul(s).mul(11)).add(sin(t.mul(3).add(E.w.mul(2))).mul(E.z).mul(10))); p.z.assign(y0.mul(sn).add(zz.mul(c)).add(6).add(sin(s.mul(5).sub(t.mul(3))).mul(s).mul(15)));
    }).ElseIf(jest(R.TARCZA), () => { const r = z1(length(p.xz)), k = z1(max(r, mix(float(WYMIARY.tarczaPola - 8), WYMIARY.tarczaOtwor, otw))).div(max(r, 1)); p.x.mulAssign(k); p.z.mulAssign(k); lok.assign(vec4(p, r)); });
    If(jest(R.DZWON), () => {
      const b = E.x, a = E.y, f = z1(sin(t.mul(TAU / 5).sub(b.mul(.6))).mul(.5).add(.5)), wn_ = E.z, RR = z1(f.mul(.22).add(.86).mul(WYMIARY.meduza).mul(mix(float(1), .45, wn_))), HH = z1(f.mul(-.22).add(1.10).mul(WYMIARY.meduzaH).mul(mix(float(1), .55, wn_))), zeb = z1(cos(a.mul(12)).mul(.5).add(.5).mul(wn_.oneMinus())), brzeg = z1(gladko(1.35, 1.79, b).mul(wn_.oneMinus())), sb = z1(sin(b)), rr = z1(RR.mul(sb).mul(zeb.mul(.03).add(1)).add(sin(a.mul(24).add(t.mul(1.3))).mul(brzeg).mul(5)));
      p.assign(vec3(rr.mul(cos(a)), rr.mul(sin(a)), HH.mul(cos(b)).sub(zeb.mul(brzeg).mul(12)))); n.assign(normalize(vec3(sb.mul(cos(a)).div(RR), sb.mul(sin(a)).div(RR), cos(b).div(HH)))); lok.assign(vec4(p, b));
    }).ElseIf(jest(R.RAMIE), () => {
      const s = z1(p.x), v = z1(p.y), a = E.x, i = E.y, d = z3(vec3(cos(a), sin(a), 0)), e = z3(vec3(d.y.negate(), d.x, 0)), f = sin(t.mul(TAU / 5).sub(1.3)), RR = f.mul(.11).add(.97).mul(WYMIARY.meduza), ust = E.z;
      const r = z1(mix(RR.mul(s.mul(-.34).add(.84)).add(sin(s.mul(7).sub(t.mul(1.9)).add(i)).mul(18).mul(s.mul(.8).add(.2))), sin(s.mul(3.2).add(i.mul(1.3)).sub(t.mul(.9))).mul(s).mul(30).add(36).add(sin(s.mul(21).add(i).sub(t.mul(1.5))).mul(v).mul(9)), ust)), bok = z1(mix(sin(s.mul(5).sub(t.mul(1.4)).add(i.mul(2))).mul(15).mul(s).add(v.mul(s.mul(-.78).add(1)).mul(12)), sin(s.mul(6).sub(t.mul(1.1)).add(i.mul(2))).mul(18).mul(s).add(v.mul(s.mul(-.55).add(1)).mul(27)), ust));
      p.assign(d.mul(r).add(e.mul(bok)).add(vec3(0, 0, E.w.negate().mul(s).mul(f.mul(-.06).add(1)).sub(6)))); lok.assign(vec4(p, s));
    }).ElseIf(jest(R.WSTEGA), () => {
      const u = z1(p.x), u2 = u.mul(u), sz = E.y.mul(sqrt(max(u2.mul(u2).oneMinus(), 0))), fa = z1(n.x); p.assign(vec3(u.mul(E.x), p.y.add(sin(u.mul(2.3).add(fa.mul(2)).sub(t.mul(.35))).mul(n.z)), p.z.add(sin(u.mul(E.w).sub(t.mul(1.5)).add(fa)).mul(E.z)).add(n.y.mul(sz)))); lok.assign(vec4(p, u)); n.assign(vec3(0, -1, 0));
    }).ElseIf(jest(R.SNOP), () => { const { c0, c1, os, b1, b2 } = snop(), k = z3(b1.mul(p.x).add(b2.mul(p.y))); w.assign(c0.xyz.add(os.mul(p.z)).add(k.mul(mix(c0.w, c1.w, p.z)))); wn.assign(k); wprost.assign(1); zycie.assign(1);
    }).ElseIf(jest(R.SOCZEWKA), () => { const { c0, a, b1, b2 } = snop(); w.assign(c0.xyz.add(b1.mul(p.x).add(b2.mul(p.y)).mul(c0.w.mul(1.35).add(6))).add(a.mul(1.5))); wn.assign(a); wprost.assign(1); zycie.assign(1);
    }).ElseIf(jest(R.LUNA), () => { const c = z4(U.luny.element(int(E.x.add(.5)))), q = z3(c.xyz.add(vec3(p.xy.mul(c.w), 0))), ku = z3(W.oko.sub(q)), d = z1(length(ku)); w.assign(q.add(ku.div(d).mul(d.mul(.0009).add(1.2)))); wn.assign(vec3(0, 0, 1)); wprost.assign(1); zycie.assign(1); lok.assign(vec4(q, 0));
    }).ElseIf(jest(R.STRZALKA), () => { const f = z1(fract(E.x.add(t.div(9)))); p.z.addAssign(f.oneMinus().mul(200)); zycie.assign(sin(f.mul(Math.PI)));
    }).ElseIf(jest(R.PYL), () => { const { c0, c1, os, b1, b2 } = snop(), b = z1(fract(E.y.add(t.mul(E.z.mul(.030).add(.016))))), a = z1(n.x.mul(TAU).add(t.mul(n.y.sub(.5).mul(.22))).add(b.mul(2))), rr = mix(c0.w, c1.w, b).mul(sqrt(E.w)).mul(.94), c = z3(c0.xyz.add(os.mul(b)).add(b1.mul(cos(a)).add(b2.mul(sin(a))).mul(rr))); kropka(c, n.z.mul(n.z).mul(n.z).mul(1.9).add(.7), sin(b.mul(Math.PI)).mul(sin(t.mul(n.y.mul(1.7).add(.6)).add(n.x.mul(40))).mul(.35).add(.65)));
    }).ElseIf(jest(R.KROPLA), () => {
      const wiek = z1(fract(E.x.add(t.div(2.6))).mul(2.6)), tf = z1(mod(t, 14).sub(wiek)), k = z1(tf.div(14).mul(1.24).sub(.62)), q = z1(k.mul(1.35)), c = z3(vec3(sin(k).mul(900).sub(cos(q).mul(215)), -260, cos(k).sub(.78).mul(570 / .22).add(sin(q).mul(215)))); c.addAssign(n.mul(wiek.mul(24).add(16))); c.z.subAssign(wiek.mul(wiek).mul(20)); kropka(z3(wRamie(c)), E.y.mul(2.6).add(1.5), wiek.div(2.6).oneMinus().mul(step(.4, tf)).mul(1.4));
    });
    If(wprost.lessThan(.5), () => { w.assign(wRamie(p)); wn.assign(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n))); });
    // napis: okno atlasu zamiast normalnej, a zamiast niej promień oka w osiach napisu (bok liter leży w głąb)
    If(jest(R.NAPIS), () => { lok.assign(vec4(attribute('normal', 'vec3'), D.w)); const q = z3(w.sub(W.oko)); wn.assign(vec3(r0.x.mul(q.x).add(r1.x.mul(q.y)).add(r2.x.mul(q.z)), r0.y.mul(q.x).add(r1.y.mul(q.y)).add(r2.y.mul(q.z)), r0.z.mul(q.x).add(r1.z.mul(q.y)).add(r2.z.mul(q.z)))); });
    vP.assign(w.sub(W.oko)); vN.assign(wn); vD.assign(vec4(kz, D.z, D.w, zycie)); vE.assign(E); vK.assign(attribute('hoK', 'vec4')); vL.assign(lok); return w;
  })();

  const obraz = texture(atlas, vec2(0)), piksel = Fn(() => {
    const rel = z3(vP), odl = z1(max(length(rel), 1)), V = z3(rel.div(odl).negate()), px = z1(odl.mul(U.px)), kz = z1(floor(vD.x.add(.5))), id = int(floor(vD.y.add(.5))).toVar(), H = z4(U.stan.element(id)), zycie = z1(clamp(vD.w, 0, 2)), K = z4(vK), E = z4(vE), L = z4(vL), N = z3(normalize(vN.add(vec3(0, 0, 1e-6)))), kat = z1(dot(N, V)), nv = z1(clamp(abs(kat), .03, 1)), pxs = z1(px.div(max(nv, .22))), brzeg = z1(nv.oneMinus().mul(nv.oneMinus())), rownik = z1(rel.z.add(W.oko.z));
    const kol = vec3(0).toVar(), kry = float(0).toVar(), bryla = float(0).toVar(), linieObrazu = float(1).toVar(), jest = (a, b = a) => kz.greaterThan(a - .5).and(kz.lessThan(b + .5));

    If(jest(R.GLADKI), () => { kol.assign(K.rgb.mul(K.w).mul(brzeg.mul(.95).add(.55).add(max(N.z, 0).mul(.25)))); kry.assign(clamp(K.w.mul(.14).add(.62), 0, .95)); bryla.assign(1);
    }).ElseIf(jest(R.ZETON), () => {      // spirala trzech ramion, pierścień i 24 pola na brzegu
      const r = z1(max(length(L.xz), .5)), w = z1(r.div(WYMIARY.zeton)), a = z1(atan(L.z, L.x)), pw = pxs.div(WYMIARY.zeton), pf = z1(pxs.mul(float(3 / TAU).div(max(r, 14)).add(2.2 / WYMIARY.zeton))), q = z1(fract(a.mul(3 / TAU).add(w.mul(2.2)))), ram = z1(mniej(abs(q.sub(.15)), .15, pf).mul(mniej(w, .66, pw))), kant = z1(max(linia(q, .012, pf), linia(q.sub(.30), .012, pf)).mul(mniej(w, .66, pw)));
      If(E.x.lessThan(.5), () => {
        const c = z3(mix(b3('fiolet'), b3('zloto', 1.1), ram.mul(.40))), ks = z1(fract(a.mul(12 / TAU))), pk = z1(pxs.mul(12 / TAU).div(max(r, 20))), pole = z1(mniej(abs(ks.sub(.25)), .25, pk)); c.assign(mix(c, b3('fiolet', .34), mniej(.68, w, pw).mul(mniej(w, .80, pw)))); c.assign(mix(c, b3('zloto', 2.4), linia(w.sub(.725), .024, pw))); const romb = z1(mniej(abs(ks.sub(.75).mul(TAU / 12).mul(r)).add(abs(r.sub(198)).mul(.8)), 8, pxs)); c.assign(mix(c, mix(mix(b3('fiolet', 1.05), b3('krem', 1.5), pole), b3('zloto', 2.2), romb), mniej(.80, w, pw)));
        kol.assign(c.mul(w.mul(.42).add(.52)).add(b3('krem').mul(max(linia(r.sub(207), 1.5, pxs), linia(r.sub(177), 1.3, pxs)).mul(1.6)))); kry.assign(.80); bryla.assign(1);
      }).Else(() => { const m = z1(max(ram, mniej(r, 15, pxs))); kol.assign(b3('zloto', 1.55).mul(m).mul(w.mul(-.45).add(1.05)).add(b3('krem', 1.9).mul(kant)).add(b3('krem', 2.2).mul(mniej(r, 9, pxs)))); kry.assign(max(m, kant).mul(.80)); });
    }).ElseIf(jest(R.RANT), () => { const ks = z1(fract(E.x.mul(12 / TAU))), pole = z1(mniej(abs(ks.sub(.25)), .25, pxs.mul(12 / TAU / WYMIARY.zeton))); kol.assign(mix(b3('fiolet', 1.05), b3('krem', 1.5), pole).mul(.95).add(b3('krem', 1.4).mul(linia(E.y.sub(.5).abs().sub(.47), .05, px.div(34))))); kry.assign(.80); bryla.assign(1);
    }).ElseIf(jest(R.TARCZA), () => {      // 24 pola loterii, zewnętrzny pas na przemian, kołeczki; środek zostaje pusty dla okrętu
      const r = z1(length(L.xz)), a = z1(atan(L.z, L.x).div(TAU)), k = z1(fract(a.add(1)).mul(24)), i = z1(floor(k)), f = z1(k.sub(i)), pk = z1(pxs.mul(24 / TAU).div(max(r, 60))), m6 = z1(mod(i, 6)), otw = H.y;
      const c = z3(b3('zloto', .92)); c.assign(mix(c, b3('koral'), step(m6, .5))); c.assign(mix(c, b3('fiolet', 1.1), step(abs(m6.sub(2)), .5))); c.assign(mix(c, b3('turkus', .95), step(abs(m6.sub(4)), .5)));
      const szew = z1(linia(f.sub(floor(f.add(.5))), .012, pk)), t01 = z1(clamp(r.sub(190).div(288), 0, 1)), pole = z1(mniej(r, WYMIARY.tarczaPola, pxs)); c.mulAssign(t01.mul(.50).add(.42).mul(f.sub(.5).abs().mul(-.35).add(1.1)));
      const pas = z3(mix(b3('krem', .98), b3('koral', .95), step(mod(i, 2), .5))); kol.assign(mix(pas.mul(otw.mul(.70).add(.25)), c.mul(otw), pole)); kol.addAssign(b3('krem').mul(szew.mul(1.5).mul(mix(otw.mul(.7).add(.2), otw, pole))));
      kol.addAssign(b3('zloto', 2.6).mul(max(linia(r.sub(563), 4, pxs), linia(r.sub(476), 3, pxs)).mul(otw.mul(.75).add(.25)))); kol.addAssign(b3('zloto', 2).mul(linia(r.sub(mix(float(WYMIARY.tarczaPola - 8), WYMIARY.tarczaOtwor + 3, otw)), 3, pxs))); kol.addAssign(b3('krem', .7).mul(linia(r.sub(262), 1.4, pxs)).mul(otw));
      kry.assign(mix(otw.mul(.45).add(.25), otw.mul(.72), pole)); bryla.assign(.8);
    }).ElseIf(jest(R.KARTA), () => {      // lico z kolorem i figurą, rewers w kratę z wachlarzem
      const x = z1(L.x), y = z1(L.z), qx = abs(x).sub(WYMIARY.kartaX - 16), qy = abs(y).sub(WYMIARY.kartaZ - 16), d = z1(length(vec2(max(qx, 0), max(qy, 0))).add(min(max(qx, qy), 0)).sub(16)), w = z1(mniej(d, 0, pxs)), przod = z1(step(0, kat)), kier = E.x;
      const serce = (X, Y, s) => { const a = z1(abs(X).div(s)), b = z1(Y.div(s).add(.55)), q = z1(max(a.add(b), 0).mul(.5)), g = length(vec2(a.sub(.25), b.sub(.75))).sub(.35355), h = min(length(vec2(a, b.sub(1))), length(vec2(a.sub(q), b.sub(q)))).mul(step(b, a).mul(2).sub(1)); return mix(h, g, step(1, a.add(b))).mul(s); }, karo = (X, Y, s) => abs(X).mul(1.32).add(abs(Y)).sub(s.mul(.62)).mul(.72);
      const znak = (X, Y, s) => mix(karo(X, Y, float(s)), serce(X, Y, float(s)), kier), dz = z1(znak(x, y.add(2), 84)), dm = z1(min(znak(x.add(67), y.sub(66), 24), znak(x.sub(67).negate(), y.add(66).negate(), 24)));
      const tlo = z3(mix(vec3(.030, .085, .20), vec3(.12, .30, .56), clamp(abs(x).div(210).add(abs(y).div(300)), 0, 1))), lico = z3(tlo); lico.addAssign(K.rgb.mul(mniej(dz, 0, pxs).mul(1.05).add(linia(dz.add(7), 1.4, pxs).mul(1.2)).add(exp(max(dz, 0).mul(-.055)).mul(.22)).add(mniej(dm, 0, pxs).mul(1.35)))); lico.addAssign(K.rgb.mul(linia(d.add(12), 1.1, pxs)).mul(.9));
      const kr = z2(vec2(x.add(y), x.sub(y)).div(22)), krata = z1(max(linia(fract(kr.x).sub(.5), .05, pxs.div(15)), linia(fract(kr.y).sub(.5), .05, pxs.div(15))).mul(mniej(d, -18, pxs))), rewers = z3(tlo.mul(.75).add(b3('lod', .95).mul(krata)).add(b3('zloto', 1.6).mul(linia(d.add(16), 1.6, pxs))));
      kol.assign(mix(rewers, lico, przod).add(mix(b3('lod'), b3('krem'), .5).mul(linia(d.add(2.2), 2.2, pxs).mul(2.1))).mul(w)); kry.assign(w.mul(.90));
    }).ElseIf(jest(R.STATEK), () => {      // kadłub z bulajami i pasem barwy; pokłady z oknami kabin
      const s = E.x, h = E.y, pokl = z1(step(.5, E.z)), jas = z3(K.rgb.mul(K.w).mul(brzeg.mul(.8).add(.62)));
      const kx = z1(s.div(9.5)), nrO = z1(floor(kx).add(E.z.mul(57))), fx = z1(abs(fract(kx).sub(.5))), okno = z1(mniej(fx, .34, pxs.div(9.5)).mul(mniej(abs(h.sub(9)), 4.2, pxs))), dal = z1(clamp(float(4.5).sub(pxs).div(3), 0, 1)), pali = z1(step(.22, los(nrO))), zar = z3(b3('zloto', 2.3).mul(mix(float(.33), okno.mul(pali), dal)).add(b3('krem', .10)));
      const bx = z1(fract(s.div(13)).sub(.5).mul(13)), bul = z1(min(length(vec2(bx, h.sub(43))), length(vec2(bx, h.sub(28)))).sub(2.3)), pasD = z1(linia(E.w.sub(6), 1.8, pxs)); const burta = z3(jas.mul(gladko(2, 60, h).mul(.55).add(.55)).add(b3('krem', 2).mul(mix(float(.05), mniej(bul, 0, pxs), dal))).add(b3('koral', 1.6).mul(pasD)).add(b3('krem', 1.3).mul(linia(E.w.sub(1), 1.2, pxs))));
      kol.assign(mix(burta, jas.mul(.72).add(zar).add(b3('krem', 1.2).mul(linia(E.w.sub(.6), .8, pxs))), pokl)); kry.assign(.76); bryla.assign(1);
    }).ElseIf(jest(R.RYBA), () => { const s = E.x, q = z1(atan(L.z, L.y.mul(1.4))), rz = z1(s.mul(30)), kol2 = z1(q.mul(18 / TAU).add(floor(rz).mul(.5))), lx = fract(kol2).sub(.5), ly = fract(rz), luska = z1(linia(length(vec2(lx.mul(1.25), ly.sub(.12))).sub(.62), .07, pxs.div(13))), bezGlowy = gladko(.18, .24, s), skrzela = linia(s.sub(.185).sub(cos(q).mul(.012)), .004, pxs.div(WYMIARY.ryba)); kol.assign(K.rgb.mul(K.w).mul(brzeg.mul(1.1).add(.62)).add(b3('lod', .55).mul(luska).mul(bezGlowy).mul(clamp(float(5).sub(pxs).div(4), 0, 1))).add(b3('krem', 1.1).mul(skrzela))); kry.assign(.78); bryla.assign(1);
    }).ElseIf(jest(R.SKRZYDLO), () => { const M = E.w, prom = z1(vD.z.mul(12)), pr = z1(linia(prom.sub(floor(prom.add(.5))), .045, pxs.mul(12).div(max(M.mul(330), 30)))), kant = linia(M.sub(.985), .014, pxs.div(300)); kol.assign(K.rgb.mul(K.w).mul(.85).add(b3('lod', 1.35).mul(pr).mul(M.mul(.7).add(.3))).add(b3('lod', 1.8).mul(kant))); kry.assign(K.w.mul(.42).add(.22));
    }).ElseIf(jest(R.DZWON), () => {
      const b = L.w, a = E.y, wn = E.z, u = z1(clamp(b.div(1.79), 0, 1)), zeb = z1(cos(a.mul(12)).mul(.5).add(.5)), kan = z1(a.mul(12 / TAU)), ln = z1(linia(kan.sub(floor(kan.add(.5))), .022, pxs.mul(12 / TAU).div(max(length(L.xy), 12)))), kor = z1(a.mul(36 / TAU)), nrK = z1(floor(kor.add(.5))), lamp = z1(obwiednia(vec2(kor.sub(nrK).mul(TAU / 36 * 185), b.sub(1.70).mul(150)).length(), max(pxs.mul(.8), 3.6))), bieg = z1(obwiednia(fract(nrK.div(36).mul(3).sub(t.div(4))).sub(.5), .22)), plam = z1(obwiednia(sin(b.mul(9).sub(1)).mul(.5).add(sin(a.mul(6)).mul(.5)).sub(.55), .16).mul(gladko(.25, .9, b)));
      const dzw = z3(mix(b3('turkus'), b3('lod', 1.2), zeb.mul(zeb).mul(zeb)).mul(u.mul(u).mul(u).mul(.70).add(.24).add(brzeg.mul(.85)))); dzw.addAssign(b3('lod', 1.1).mul(ln).mul(u.mul(.8).add(.2))); dzw.addAssign(b3('turkus', .22).mul(plam)); dzw.addAssign(b3('krem', 2.6).mul(lamp).mul(bieg.mul(.85).add(.30)));
      const puls = sin(t.mul(TAU / 5)).mul(.5).add(.5), srod = z3(K.rgb.mul(puls.mul(.35).add(.55)).mul(brzeg.mul(.9).add(.7)).add(b3('krem', .8).mul(ln))); kol.assign(mix(dzw, srod, wn)); kry.assign(mix(u.mul(.34).add(.40).add(brzeg.mul(.15)), .60, wn)); bryla.assign(.75);
    }).ElseIf(jest(R.RAMIE), () => { const s = L.w, v = vD.z, ust = E.z, puls = z1(obwiednia(fract(s.mul(2.5).sub(t.mul(.42)).add(E.y.mul(.37))).sub(.5), .16)), sred = linia(v, .10, pxs.div(10)); kol.assign(K.rgb.mul(K.w).mul(abs(v).mul(-.35).add(.95)).add(b3('krem', 1.2).mul(sred).mul(ust.oneMinus()).mul(puls.mul(1.1).add(.25))).add(K.rgb.mul(linia(abs(v).sub(.93), .07, pxs.div(18))).mul(ust).mul(1.3))); kry.assign(gladko(1, .82, s).mul(.72)); kol.mulAssign(gladko(1, .82, s));
    }).ElseIf(jest(R.WSTEGA), () => {      // prąd: smugi płyną wzdłuż wstęgi różnym tempem
      const u = L.w, v = vD.z, tor = z1(floor(v.mul(3).add(3.5))), sm = z1(fract(u.mul(E.x).div(230).sub(t.mul(los(tor.add(2)).mul(.12).add(.16))).add(los(tor)))), smuga = z1(gladko(.35, .95, sm).mul(gladko(1, .97, sm))), konc = gladko(1, .72, abs(u)); kol.assign(K.rgb.mul(K.w).mul(smuga.mul(.75).add(.58)).mul(abs(v).mul(-.45).add(1.05)).add(b3('krem', .9).mul(linia(abs(v).sub(.88), .10, pxs.div(max(E.y, 1)))).mul(K.w)).mul(konc)); kry.assign(konc.mul(.70));
    }).ElseIf(jest(R.SNOP), () => {      // stożek z rzutnika: promienie i unoszące się pierścienie światła
      const b = vD.z, a = z1(E.y.mul(44)), nrP = z1(mod(floor(a), 44)), f = z1(fract(a).sub(.5)), prom = z1(obwiednia(f, .24).mul(los(nrP).mul(.8).add(.2)).mul(sin(t.mul(.7).add(nrP.mul(2.4))).mul(.4).add(.6))), gas = z1(b.oneMinus().mul(b.oneMinus()).mul(.85).add(b.oneMinus().mul(.15))), fz = z1(fract(b.mul(2.4).sub(t.mul(.14))).sub(.5)), fala = obwiednia(fz, .055);
      kol.assign(K.rgb.mul(gas).mul(prom.mul(.50).add(.13).add(fala.mul(.22))).mul(gladko(.02, .55, nv)).mul(U.noc.mul(.25).add(.62))); linieObrazu.assign(.35);
    }).ElseIf(jest(R.SOCZEWKA), () => { const r = vD.z; kol.assign(K.rgb.mul(obwiednia(r.sub(.74), .06).mul(1.5).add(gladko(.74, 0, r).mul(.30)).add(obwiednia(r.sub(.74), .20).mul(.30))).add(b3('krem', .9).mul(obwiednia(r.sub(.74), .022)))); kry.assign(gladko(.80, .70, r).mul(.35)); linieObrazu.assign(0);
    }).ElseIf(jest(R.LUNA), () => {      // łuna w powietrzu nad wodą; samo odbicie bryły rysuje morze (`odbicia` w hologramy.js)
      const r = vD.z, f = exp(r.mul(r).mul(-3.6)).sub(.0273).max(0); kol.assign(K.rgb.mul(K.w).mul(f).mul(U.noc.mul(.060).add(.022)).mul(H.x)); linieObrazu.assign(0);
    }).ElseIf(jest(R.STRZALKA), () => { const g = vD.z; kol.assign(K.rgb.mul(g.mul(.7).add(.75)).add(b3('krem', .8).mul(linia(g.sub(1), .06, pxs.div(36)))).mul(zycie)); kry.assign(zycie.mul(.62));
    }).ElseIf(jest(R.PYL, R.KROPLA), () => { const r2 = dot(L.xy, L.xy); kol.assign(mix(K.rgb, vec3(1), .35).mul(exp(r2.mul(-3.2)).sub(.04).max(0)).mul(zycie).mul(1.7)); linieObrazu.assign(0);
    }).Else(() => { napis(); });

    function napis() {
      const tryb = floor(E.z.add(.5)), cap = E.w, capPx = z1(cap.div(px)), okH = 1 + MARGINES.dol + MARGINES.gora, texW = L.w.sub(L.z).mul(rozmiar.H), teksel = z1(texW.div(okH)), okW = z1(L.y.sub(L.x).mul(rozmiar.W).div(max(teksel, 1))), lod = z1(clamp(log2(max(teksel.div(max(capPx, .5)), 1e-3)).sub(.35), 0, 5)), pog = z1(clamp(float(20).sub(capPx).mul(.0016), 0, .022));
      const odl_ = (x, y) => obraz.sample(vec2(mix(L.x, L.y, clamp(x, .002, .998)), mix(L.w, L.z, clamp(y, .004, .996)))).level(lod).r.oneMinus().sub(.5).mul(2 * ZASIEG).sub(pog), P = z2(E.xy);
      If(tryb.lessThan(.5), () => {
        const dl = max(length(vN), 1), pat = z1(clamp(vN.y.div(dl), 0, 1)), nach = z2(clamp(vec2(vN.x, vN.z).div(max(vN.y, dl.mul(.2))), -2.4, 2.4)), s = z1(float(1).div(max(capPx, .5)).div(max(pat, .35)).mul(.95)), okno = vec2(okW, okH), GLAB = .30;
        // zryw obrazu: raz na kilkanaście sekund wąskie pasy liter uciekają w bok, bez migania
        const cz = z1(t.div(13).add(H.z.mul(7))), zr = z1(obwiednia(fract(cz).sub(.5), .012)), pasek = z1(floor(P.y.mul(13))), ucieka = z1(los2(pasek, floor(cz)).sub(.5).mul(step(.62, los2(pasek, floor(cz).add(3)))).mul(zr).mul(.55)); P.x.addAssign(ucieka.div(okW));
        const roz = z1(float(.010).add(s.mul(.22)).add(zr.mul(.06)).div(okW)), dG = z1(odl_(P.x, P.y)), dR = z1(odl_(P.x.sub(roz), P.y)), dB = z1(odl_(P.x.add(roz), P.y)), po = (d) => clamp(float(.5).sub(d.div(s)), 0, 1), lico = z3(vec3(po(dR), po(dG), po(dB))), m = z1(max(lico.x, max(lico.y, lico.z)));
        const bok = float(0).toVar(); Loop(6, ({ i }) => { const k = float(i).add(1).div(6), q = P.add(nach.mul(k.mul(GLAB)).div(okno)); bok.assign(max(bok, clamp(float(.5).sub(odl_(q.x, q.y).div(s.mul(1.4))), 0, 1).mul(k.mul(-.72).add(1)))); });
        const bk = z3(U.boki.element(id).rgb), h = z1(clamp(float(1).sub(max(dG, 0).div(ZASIEG)), 0, 1)), yL = z1(clamp(P.y.mul(okH).sub(MARGINES.dol), 0, 1)), rurka = z1(obwiednia(dG.add(.074), max(s.mul(.6), .020)).mul(gladko(9, 26, capPx)));
        const twarz = z3(K.rgb.mul(yL.mul(.36).add(1.26)).add(mix(K.rgb, vec3(1), .5).mul(rurka).mul(.55))), tytul = step(60, cap), wid = z1(gladko(mix(float(5), 3.4, tytul), mix(float(8.5), 6.2, tytul), capPx).mul(gladko(.05, .2, pat)));      // podpis znika, zanim zrobi się z niego kreska; tytuł widać dalej
        kol.assign(mix(bk.mul(bok).mul(.62), twarz, lico).add(bk.mul(h).mul(h).mul(.15))); 
        // miękka zasłona pod całym wierszem: na jasnej wodzie i porcelanie litery mają własne, ciemniejsze tło; z bliska znika, bo wielka litera czyta się sama
        const zas = z1(gladko(-.45, .25, min(P.x, P.x.oneMinus()).mul(okW)).mul(gladko(-.12, .30, min(P.y, P.y.oneMinus()).mul(okH))).mul(float(1).sub(U.noc.mul(.5))).mul(gladko(110, 34, capPx)).mul(.42));
        kry.assign(max(max(max(m.mul(.95), bok.mul(.86)), h.mul(h).mul(.76)), zas)); kol.mulAssign(wid); kry.mulAssign(wid); linieObrazu.assign(.55);
      }).ElseIf(tryb.lessThan(1.5), () => { const s = float(1).div(max(capPx, .5)), m = z1(clamp(float(.5).sub(odl_(P.x, P.y).div(s)), 0, 1).mul(gladko(2.5, 6, capPx))); kol.assign(K.rgb.mul(K.w).mul(m)); kry.assign(m.mul(.92)); linieObrazu.assign(.4);
      }).ElseIf(tryb.lessThan(2.5), () => {      // goły neon: rurka w osi litery i poświata na tablicy
        const d = z1(odl_(P.x, P.y)), s = z1(float(1).div(max(capPx, .5))), zyw = z1(sin(t.mul(.9).add(L.x.mul(733))).mul(.06).add(.94)), rura = z1(obwiednia(d.add(.074), max(s.mul(.75), .034)).mul(clamp(float(.045).div(max(s.mul(.75), .034)).add(.25), 0, 1))); kol.assign(mix(K.rgb, vec3(1), .55).mul(rura).mul(2.4).add(K.rgb.mul(clamp(float(.5).sub(d.div(s)), 0, 1)).mul(1.25)).add(K.rgb.mul(exp(max(d, 0).mul(-13)).sub(.074).max(0)).mul(.55)).mul(zyw)); linieObrazu.assign(0);
      }).Else(() => {      // tablica pod neonem: ciemna blacha w cienkiej ramce ze światła
        const pol = z2(L.xy.mul(.5)), q = z2(abs(E.xy).mul(pol).sub(pol).add(E.w.mul(.32))), d = z1(length(max(q, vec2(0))).add(min(max(q.x, q.y), 0)).sub(E.w.mul(.32))), w = z1(mniej(d, 0, pxs)); kol.assign(vec3(.012, .011, .016).add(K.rgb.mul(linia(d.add(E.w.mul(.16)), E.w.mul(.032), px).mul(1.7).add(exp(abs(d.add(E.w.mul(.16))).div(E.w).mul(-7)).mul(.10)))).mul(w)); kry.assign(w.mul(.93)); linieObrazu.assign(0);
      });
    }

    // ── Wspólne: wnętrze bryły ciemniejsze, linie obrazu, pasmo odświeżania, rozszczepienie barw na skraju ──
    const tyl = z1(step(kat, 0).mul(bryla)); kol.mulAssign(tyl.mul(-.62).add(1)); kry.mulAssign(tyl.mul(-.60).add(1));
    const lv = z1(log2(max(px.mul(5 / 6), 1))), pie = z1(floor(lv)), prz = z1(lv.sub(pie)), okres = z1(max(exp2(pie), 1).mul(6)), kreska = (o) => { const f = fract(rownik.div(o).sub(t.mul(.16))).sub(.5).abs(); return gladko(.10, .34, f); }, sk = z1(mix(kreska(okres), kreska(okres.mul(2)), prz)), wart = z1(linieObrazu); kol.mulAssign(sk.sub(.55).mul(.42).mul(wart).add(1)); kry.mulAssign(sk.sub(.55).mul(.16).mul(wart).add(1));
    const pasmo = z1(obwiednia(fract(rownik.div(1150).sub(t.mul(.075)).add(H.z)).sub(.5), .018)); kol.mulAssign(pasmo.mul(.55).mul(wart).add(1)); kol.mulAssign(sin(t.mul(3.1).add(H.z.mul(40))).mul(.018).add(1));
    const skraj = z1(brzeg.mul(bryla).mul(tyl.oneMinus()).mul(.42)), lewo = z1(dot(N, normalize(cross(vec3(0, 0, 1), V)))); kol.addAssign(vec3(1, .12, .22).mul(max(lewo, 0)).add(vec3(.10, .55, 1).mul(max(lewo.negate(), 0))).mul(skraj));
    // krzywa tonów gry wybiela jasne barwy: hologram oddaje jej trochę więcej nasycenia, niż ma mieć na ekranie
    const lum = z1(dot(kol, vec3(.25, .60, .15))); kol.assign(mix(vec3(lum), kol, 1.30));
    // przy samym oku hologram rozstępuje się, więc nie zalewa kadru
    const blisko = z1(gladko(25, 260, odl)), sila = z1(H.x.mul(min(zycie, 1)).mul(blisko));
    kol.assign(max(kol, vec3(0)).mul(U.moc)); const naj = z1(max(kol.x, max(kol.y, kol.z))); kol.mulAssign(mix(naj, min(naj, U.szczyt).add(max(naj.sub(U.szczyt), 0).mul(.34)), step(U.szczyt, naj)).div(max(naj, 1e-4)));
    return vec4(kol.mul(blisko).mul(mix(H.x.mul(min(zycie, 1)), H.x, step(R.STRZALKA - .5, kz).mul(step(kz, R.KROPLA + .5)))), clamp(kry.mul(sila), 0, 1));
  })();
  return { wierzcholek, piksel };
}
