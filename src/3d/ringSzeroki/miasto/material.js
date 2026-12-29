// MATERIAŁY MIASTA WOJSKOWEGO: siatka stała (posadzka, tarasy, dachy, nabrzeża, wiadukty), modele z puli (domy, wieże, doki, statki) i pudła domów z daleka.
// Wspólne światło w `swiatlo.js`. Żadnych tekstur: barwy niosą wierzchołki i tabela kwartałów, a szczegół liczy się w pikselu z miejsca na ścianie.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, clamp, cos, dFdx, dFdy, dot, float, floor, length, max, min, mix, normalize, pow, select, sin, smoothstep, step, storage, uint, varyingProperty, vec2, vec3, vec4, vertexIndex, fract } from 'three/tsl';
import { pozycjaWzglOka } from '../../slonce/cienCial.js';
import { planetaWOdbiciu } from '../../tor21/materialToru.js';
import { POW } from '../../../game/ringSzeroki/miastoStale.js';
import { POWIERZCHNIE } from '../../../game/ringSzeroki/miastoModele.js';
import { BLOK } from '../../../game/ringSzeroki/miastoDomy.js';
import { CIEPLE, JASNE, ZIMNE, f1, f3, los1, naObreczy, pasCo, pasCoN, pasek, swiatloMiasta, ustepuje, wPowietrzu } from './swiatlo.js';
import { OKLADZINA, elewacjaWiezy, kopula, plyty, scianaTarasu, skorupa, technika } from './elewacje.js';
import { dach, dno, odczytOsi, posadzka, taras } from './dachy.js';
import { WODA, wodaMiasta } from './woda.js';

const nowy = (nazwa, o = {}) => { const m = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false, ...o }); m.name = nazwa; return m; };
const osmioscian = (u, v) => { const z = float(1).sub(abs(u)).sub(abs(v)).toVar(), t = max(z.negate(), 0).toVar(); return normalize(vec3(u.sub(select(u.greaterThanEqual(0), t, t.negate())), v.sub(select(v.greaterThanEqual(0), t, t.negate())), z)); };
const bajt = (b, o) => float(b.shiftRight(uint(o)).bitAnd(uint(255))), kwadrat = (v) => v.mul(v);
const czytaj = (a, typ, n) => storage(a, typ, a.count).toReadOnly().setName(n);
const pionW = (U, r, x) => { const t = x.div(r), a = sin(t).negate(), b = cos(t); return f3(vec3(U.baza.y.mul(a).sub(U.baza.x.mul(b)), U.baza.x.mul(a).negate().sub(U.baza.y.mul(b)), 0)); };
/** Szyby i lakier odbijają Ziemię: jedno miękkie odbicie, mocniejsze pod ostrym kątem. */
const zOdbiciem = (kolor, P, N, polysk) => { const V = f3(normalize(P).negate()), nv = f1(clamp(dot(N, V), 0, 1)), F = f1(pow(nv.oneMinus(), 5).mul(.85).add(.045)), R = f3(N.mul(nv.mul(2)).sub(V)); return kolor.add(planetaWOdbiciu(P, R, float(.35)).mul(F).mul(polysk)); };

/** Miejsca i modele w buforach: `a.v` uvec4, `a.idx` uint, `a.tab` vec4 (dwa na poziom modelu), `a.miejsca` vec4, `a.bloki` uint (kwartał + 1), `a.kwartaly` vec4 (sześć na kwartał), `a.osie` float, `a.pudla` vec4 (sześć na model). */
export function buforyMiasta(d) { const s = (t, k, n) => { const a = new THREE.StorageBufferAttribute(t, k); a.name = n; return a; }; return { v: s(d.v, 4, 'v'), idx: s(d.idx, 1, 'i'), tab: s(d.tab, 4, 't'), pudla: s(d.pudla, 4, 'p'), miejsca: s(d.miejsca, 4, 'm'), bloki: s(d.bloki, 1, 'b'), kwartaly: s(d.kwartaly, 4, 'k'), osie: s(d.osie, 1, 'o') }; }

// ── Siatka stała ──
/** `dziura` — obrys próbnej dzielnicy (`OBRYS` z `miejsce.js`), w którym posadzki nie ma, bo leży tam grunt city buildera; null — cała posadzka. */
export function materialStaly({ A, U, r, osie, jednostka, s0, wieze, dziura = null }) {
  const lustro = wodaMiasta({ wieze }), m = nowy('Miasto wojskowe: tarasy i ulice', { side: THREE.DoubleSide }), vM = varyingProperty('vec3', 'vMiM'), vN = varyingProperty('vec3', 'vMiN'), vD = varyingProperty('vec4', 'vMiD');
  m.positionNode = Fn(() => {
    const p = attribute('position', 'vec3').toVar(), d = attribute('dane', 'uvec2').toVar(), n = osmioscian(bajt(d.x, 0).div(127.5).sub(1), bajt(d.x, 8).div(127.5).sub(1)).toVar(), q = naObreczy(U, r, p, n);
    vM.assign(p); vN.assign(q.N); vD.assign(vec4(float(d.y.bitAnd(uint(0xffff))).mul(.25), float(d.y.shiftRight(uint(16))).mul(.25), float(d.x.shiftRight(uint(16)).bitAnd(uint(31))), float(d.x.shiftRight(uint(21))))); return q.poz;
  })();
  m.colorNode = Fn(() => {
    const P = f3(pozycjaWzglOka()), N = f3(normalize(vN)), pion = pionW(U, r, vM.x), px = f1(clamp(max(length(dFdx(vM)), length(dFdy(vM))), .02, 4000)), pk = f1(clamp(max(length(dFdx(vM)), length(dFdy(vM))).mul(min(length(dFdx(vM)), length(dFdy(vM)))).sqrt().mul(1.15), .02, 4000)), tw = f1(floor(vD.z.add(.5))), u = f1(vD.x), v = f1(vD.y), x = f1(vM.x), y = f1(vM.y);
    const KW = czytaj(A.kwartaly, 'vec4', 'miastoKwartaly'), i = uint(floor(vD.w.add(.5))).mul(uint(6)).toVar(), w = (k) => { const q = vec4(0).toVar(); q.assign(KW.element(i.add(uint(k)))); return q; };
    const barwa = f3(vec3(.30, .295, .285)), swieci = f3(vec3(0)), polysk = f1(0), wys = f1(6), ulica = f1(0), zakryte = f1(.12), woda = f1(0), rodzajW = f1(WODA.staw), bokOsi = f1(0), nachyl = f1(0), daj = (q) => { barwa.assign(q.barwa); swieci.assign(q.swieci); if (q.polysk) polysk.assign(q.polysk); if (q.woda) woda.assign(q.woda); if (q.rodzajW) { rodzajW.assign(q.rodzajW); bokOsi.assign(q.bokOsi); nachyl.assign(q.nachylenie); } };
    if (dziura) Discard(tw.lessThan(.5).and(x.greaterThan(dziura.x0)).and(x.lessThan(dziura.x1)).and(y.lessThan(dziura.y1)).and(y.greaterThan(dziura.kolo[0])).and(length(vec2(x, y.sub(dziura.kolo[0]))).greaterThan(dziura.kolo[1])));
    If(tw.lessThan(.5), () => { daj(posadzka(x, y, px, odczytOsi(czytaj(A.osie, 'float', 'miastoOsie'), osie, jednostka, s0, 0), U.czas, v)); zakryte.assign(.35); })
      .ElseIf(tw.lessThan(1.5), () => { const K2 = w(2); daj(scianaTarasu(u, v, px, w(1).y, K2.w, K2.xyz, smoothstep(.30, .50, w(1).z))); wys.assign(v.sub(70)); ulica.assign(1); zakryte.assign(wys.max(0).div(-240).exp().mul(.52)); })
      .ElseIf(tw.lessThan(2.5), () => {
        const K = { kratka: w(0), opis: w(1), sciana: w(2), dach: w(3), swiatlo: w(4) }; const domy = f1(ustepuje(length(vec3(x, y, vM.z).sub(U.oko)), U).oneMinus()); const V = f3(P.negate()), wGore = f1(max(dot(V, pion), 1e-3)); daj(dach(x, y, px, pk, K, domy, f1(clamp(U.oko.x.sub(x).div(wGore), -9, 9)), f1(clamp(U.oko.y.sub(y).div(wGore), -9, 9))));
      })
      .ElseIf(tw.lessThan(3.5), () => { // mur nabrzeża: u góry biała belka z chłodną linią, niżej maszynownia, u stóp światło na dnie basenu
        daj(technika(u, v, px)); const belka = f1(pasek(v, float(181), float(400), px)), lampy = f1(pasek(v, float(176.5), float(179.5), px)); barwa.assign(mix(barwa, vec3(...OKLADZINA), belka)); swieci.assign(mix(swieci.add(barwa.mul(vec3(...ZIMNE)).mul(v.div(-34).exp().mul(.55).add(.06))), barwa.mul(vec3(...JASNE)).mul(.16), belka)); swieci.addAssign(vec3(...ZIMNE).mul(lampy).mul(1.1)); wys.assign(60); ulica.assign(.7); zakryte.assign(.3); })
      .ElseIf(tw.lessThan(4.5), () => { daj(dno(x, y, px, v)); zakryte.assign(.05); })
      .ElseIf(tw.greaterThan(6.5), () => { daj(taras(x, y, px, { opis: w(1), sciana: w(2) })); ulica.assign(.8); zakryte.assign(.25); })
      .ElseIf(tw.greaterThan(5.5), () => {      // tor na wiadukcie: dwie pary szyn, a po nich ciągi okien pociągu
        const e = f1(abs(v.sub(13))), kier = step(13, v).mul(2).sub(1), t = f1(fract(u.mul(kier).sub(U.czas.mul(62)).div(5200)).mul(5200)), sklad = f1(step(t, 640).mul(smoothstep(4.4, 3.8, abs(e.sub(6.5))))); barwa.assign(mix(vec3(.13, .13, .128), vec3(.30, .295, .285), pasCo(e.add(4.4), 4.6, .5, px))); barwa.assign(mix(barwa, vec3(.60, .58, .53), sklad)); swieci.assign(vec3(...CIEPLE).mul(sklad).mul(pasCo(u, 26, 21, px)).mul(.75).add(vec3(...ZIMNE).mul(smoothstep(.8, .3, abs(e.sub(12.6)))).mul(.6)));
      });
    const E = swiatloMiasta({ P, N, pion, wys, ulica, zakryte, y }), k = f3(zOdbiciem(barwa.mul(E).add(swieci), P, N, polysk.mul(zakryte.oneMinus())));
    If(woda.greaterThan(.004), () => { k.assign(mix(k, lustro({ P, U, r, m: vM, px, bok: bokOsi, nachyl, rodzaj: rodzajW }), woda)); });
    return vec4(max(wPowietrzu(k, { P, U, z: vM.z, pion }), vec3(0)), 1);
  })();
  return m;
}

/** Które okna domu się palą: całe piętra naraz. Większość domów jest prawie ciemna, co czwarty pracuje i świeci na co trzeciej kondygnacji. */
const palaDomu = (u, v, px, los) => { const pracuje = f1(step(.74, los1(vec2(los, 21)))), ile = f1(pracuje.mul(.27).add(.07)); return f1(mix(step(ile.oneMinus(), los1(vec2(floor(v.div(7.2)), los.add(2)))), ile, smoothstep(2.5, 6.5, px))).mul(.9).add(.03); };
/** Z kilkudziesięciu kilometrów różnice między domami znikają (pudła niżej), bo ciemne kropki na jasnych dachach robiły z centrum szum. Barwa domu na dachu dzielnicy: większość z ciemnego kamienia i grafitu, nieliczne jasne. Płaski dach jest ciemniejszy od ścian, więc tarasy odcinają się od zabudowy. `gora` 0…1 — powierzchnia patrzy w górę. */
const tonDomu = (los, gora) => { const l = f1(los1(vec2(los, 17))); return f1(float(.40).add(smoothstep(.38, .42, l).mul(.17)).add(smoothstep(.68, .72, l).mul(.17)).add(smoothstep(.90, .92, l).mul(.27))).mul(mix(float(1), .60, gora)); };

// ── Modele z puli ──
export const KAWALEK = 64;
export function materialModeli({ A, U, r }) {
  const m = nowy('Miasto wojskowe: domy i doki'), vM = varyingProperty('vec3', 'vMoM'), vN = varyingProperty('vec3', 'vMoN'), vB = varyingProperty('vec4', 'vMoB'), vE = varyingProperty('vec4', 'vMoE'), vL = varyingProperty('vec4', 'vMoL');
  m.positionNode = Fn(() => {
    const V = czytaj(A.v, 'uvec4', 'miastoWierzch'), I = czytaj(A.idx, 'uint', 'miastoIndeksy'), T = czytaj(A.tab, 'vec4', 'miastoModele'), M = czytaj(A.miejsca, 'vec4', 'miastoMiejsca'), B = czytaj(A.bloki, 'uint', 'miastoBloki'), KW = czytaj(A.kwartaly, 'vec4', 'miastoKwartaly');
    const para = attribute('para', 'uvec2').toVar(), nr = para.y.bitAnd(uint(0xffffff)).toVar(), q = M.element(nr).toVar(), rz = uint(q.w).toVar(), kat = f1(float(rz.bitAnd(uint(1023))).mul(2 * Math.PI / 1024)), model = rz.shiftRight(uint(10)).bitAnd(uint(255)), t = model.mul(uint(2)).add(para.y.shiftRight(uint(24))).mul(uint(2)).toVar(), lo = T.element(t).toVar(), sk = T.element(t.add(uint(1))).toVar();
    const vi = uint(vertexIndex).toVar(), tr = vi.div(uint(3)).toVar(), ile = para.x.shiftRight(uint(24)).add(uint(1)), od = para.x.bitAnd(uint(0xffffff)), jest = tr.lessThan(ile), i0 = od.add(tr).mul(uint(3)).toVar(), w = V.element(I.element(select(jest, i0.add(vi.sub(tr.mul(uint(3)))), od.mul(uint(3))))).toVar(), pierwszy = V.element(I.element(i0)).z.shiftRight(uint(24)).toVar();
    const skalaZ = T.element(model.mul(uint(4)).add(uint(1))).w.toVar(), los6 = f1(fract(float(rz.shiftRight(uint(18))).mul(.61803)).sub(.35)), rosnie = select(skalaZ.greaterThan(1.5), vec3(los6.mul(.55).add(1)), vec3(1, 1, los6.mul(.62).mul(skalaZ).add(1))), loc = lo.xyz.add(vec3(float(w.x.bitAnd(uint(0xffff))), float(w.x.shiftRight(uint(16))), float(w.y.bitAnd(uint(0xffff)))).mul(sk.xyz)).mul(rosnie).toVar(), nl = osmioscian(bajt(w.y, 16).div(127.5).sub(1), bajt(w.y, 24).div(127.5).sub(1)).toVar(), c = f1(cos(kat)), s = f1(sin(kat)), ob = (a) => vec3(a.x.mul(c).sub(a.y.mul(s)), a.x.mul(s).add(a.y.mul(c)), a.z);
    const p = ob(loc).add(q.xyz).toVar(), o = naObreczy(U, r, p, ob(nl).toVar()), K = float(pierwszy).toVar(), uv = K.greaterThan(127.5).and(abs(K.sub(129)).greaterThan(.5)), kw = B.element(nr.shiftRight(uint(6))).toVar(), ton = select(kw.greaterThan(uint(0)), KW.element(kw.sub(uint(1)).mul(uint(6)).add(uint(5))).xyz, vec3(1));
    vM.assign(p); vN.assign(o.N); vB.assign(vec4(vec3(kwadrat(bajt(w.z, 0).div(255)), kwadrat(bajt(w.z, 8).div(255)), kwadrat(bajt(w.z, 16).div(255))).mul(ton), K)); vE.assign(select(uv, vec4(float(w.w.bitAnd(uint(0xffff))).mul(.25), float(w.w.shiftRight(uint(16))).mul(.25), 0, 0), vec4(kwadrat(bajt(w.w, 0).div(255)), kwadrat(bajt(w.w, 8).div(255)), kwadrat(bajt(w.w, 16).div(255)), 0).mul(4)));
    vL.assign(vec4(loc.x.add(loc.y), loc.z, float(rz.shiftRight(uint(18))), kw.greaterThan(uint(0)).select(float(1), float(0)).add(abs(skalaZ.sub(1)).lessThan(.5).select(float(2), float(0))))); return o.poz;
  })();
  m.colorNode = Fn(() => {
    const P = f3(pozycjaWzglOka()), N = f3(normalize(vN)), pion = pionW(U, r, vM.x), px = f1(clamp(max(length(dFdx(vM)), length(dFdy(vM))), .02, 400)), K = f1(floor(vB.w.add(.5))), los = f1(floor(vL.z.add(.5))), barwa = f3(vB.xyz), swieci = f3(vE.xyz), polysk = f1(K.div(127).oneMinus().clamp(0, 1).mul(.8)), wys = f1(select(floor(vL.w.add(.5)).mod(2).greaterThan(.5), vL.y.max(0), abs(vL.y).add(26)));
    const daj = (q) => { barwa.assign(q.barwa); swieci.assign(q.swieci); polysk.assign(q.polysk); }, kod = f1(K.sub(128)), jest = (n) => abs(kod.sub(n)).lessThan(.5);
    If(K.greaterThan(127.5), () => {
      If(jest(POWIERZCHNIE.FASADA), () => daj(elewacjaWiezy(vE.x, vE.y, px, los))).ElseIf(jest(POWIERZCHNIE.SKORUPA), () => daj(skorupa(vE.x, vE.y, px, los))).ElseIf(jest(POWIERZCHNIE.TECHNIKA), () => daj(technika(vE.x, vE.y, px)))
        .ElseIf(jest(POWIERZCHNIE.KOPULA), () => daj(kopula(vE.x, vE.y, px, f1(abs(dot(N, normalize(P)))))))
        .ElseIf(jest(POWIERZCHNIE.okna), () => { const okno = f1(pasCo(vE.x.mul(3.4), 3.4, 2.3, px).mul(pasCo(vE.y.mul(4), 4, 2.5, px))); barwa.assign(mix(barwa, vec3(.022, .036, .044), okno.mul(.9))); swieci.assign(mix(vec3(1, .96, .88), vec3(...CIEPLE), .55).mul(okno).mul(palaDomu(vE.x.mul(3.4), vE.y.mul(4), px, los)).mul(.62)); polysk.assign(okno); })
        .Else(() => { const okno = f1(pasCo(vL.y, 3.6, 2.4, px).mul(pasCo(vL.x.add(4000), 5, 3.8, px))); swieci.assign(vec3(...CIEPLE).mul(okno).mul(palaDomu(vL.x.add(4000), vL.y, px, los)).mul(.62)); barwa.assign(mix(barwa, vec3(.022, .036, .044), okno.mul(.7))); polysk.assign(okno.mul(.8)); });
    }).Else(() => { const jasne = f1(max(swieci.x, max(swieci.y, swieci.z))), [s, t] = plyty(vL.x.add(4000), vL.y.add(300), 9, 4.5, .15, px), plaski = f1(step(jasne, .02).mul(smoothstep(.10, .30, barwa.y))); barwa.mulAssign(t.mul(.09).add(1).mul(s.mul(.20).oneMinus()).sub(1).mul(plaski).add(1)); });
    // Białe części budowli miejskich mają własne reflektory. W domach pali się mniej okien i każdy dom świeci trochę inaczej.
    const dom = f1(step(1.5, vL.w)), naDachu = f1(floor(vL.w.add(.5)).mod(2)); If(dom.greaterThan(.5), () => { const szkla = f1(smoothstep(.07, .16, barwa.y)); barwa.assign(mix(barwa, vec3(.375, .378, .362), szkla.mul(smoothstep(.4, 2.2, px).mul(.45).add(.30)))); barwa.mulAssign(tonDomu(los, smoothstep(.6, .9, dot(N, pion)))); });      // jeden dom to jeden kamień: drobne jasne płaszczyzny dawały szum
     swieci.assign(mix(swieci.add(barwa.mul(vec3(...JASNE)).mul(smoothstep(.26, .5, barwa.y)).mul(step(K, 127.5)).mul(.13)), swieci.mul(los1(vec2(los, 11)).mul(.60).add(.22)), naDachu));
    // Domy na dachach oświetlają lampy ulic dachu; u stóp ściana jest ciemniejsza, bo stoi blisko sąsiadów.
    const stopy = f1(wys.div(-22).exp().mul(naDachu)), E = swiatloMiasta({ P, N, pion, wys, ulica: naDachu.mul(.25).add(.65), zakryte: stopy.mul(.45), y: vM.y });
    const k = f3(zOdbiciem(barwa.mul(E).add(swieci), P, N, polysk.mul(stopy.oneMinus()).mul(.8))); return vec4(max(wPowietrzu(k, { P, U, z: vM.z, pion }), vec3(0)), 1);
  })();
  return m;
}

// ── Pudła domów ──
/** Geometria jednego bloku: 64 miejsca × pudła × pięć ścian. `kto` — numer miejsca w bloku, pudło i ściana. Pudło 3 to cała bryła naraz: wystarcza ponad 20 km od oka. */
export function geometriaPudel(pudla = [0, 1, 2]) {
  const ile = pudla.length, n = BLOK * ile * 20, p = new Float32Array(3 * n), k = new Float32Array(4 * n), idx = new Uint16Array(BLOK * ile * 30), S = [[[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [[1, 1, 0], [0, 1, 0], [0, 1, 1], [1, 1, 1]], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]]; let v = 0, i = 0;
  for (let d = 0; d < BLOK; d++) for (const b of pudla) S.forEach((q, s) => { q.forEach((c, j) => { p.set(c, 3 * (v + j)); k.set([d, b, s, 0], 4 * (v + j)); }); idx.set([v, v + 1, v + 2, v, v + 2, v + 3], i); v += 4; i += 6; });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('kto', new THREE.BufferAttribute(k, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); return g;
}
export function materialPudel({ A, U, r }) {
  const m = nowy('Miasto wojskowe: domy z daleka'), vM = varyingProperty('vec3', 'vPuM'), vN = varyingProperty('vec3', 'vPuN'), vB = varyingProperty('vec4', 'vPuB'), vE = varyingProperty('vec3', 'vPuE'), vL = varyingProperty('vec4', 'vPuL');
  m.positionNode = Fn(() => {
    const M = czytaj(A.miejsca, 'vec4', 'miastoMiejsca'), T = czytaj(A.tab, 'vec4', 'miastoModele'), D = czytaj(A.pudla, 'vec4', 'miastoPudla'), B = czytaj(A.bloki, 'uint', 'miastoBloki'), KW = czytaj(A.kwartaly, 'vec4', 'miastoKwartaly'), blok = attribute('blok', 'uint').toVar(), wysokie = blok.shiftRight(uint(31)).toVar(), b = blok.bitAnd(uint(0x7fffffff)).toVar(), kto = attribute('kto', 'vec4').toVar(), q = M.element(b.mul(uint(BLOK)).add(uint(kto.x))).toVar();
    const rz = uint(max(q.w, 0)).toVar(), kat = f1(float(rz.bitAnd(uint(1023))).mul(2 * Math.PI / 1024)), model = rz.shiftRight(uint(10)).bitAnd(uint(255)).toVar(), zasieg = T.element(model.mul(uint(4))).w.mul(U.progi.x), odl = f1(length(q.xyz.sub(U.okoL))), stale = b.lessThan(uint(U.stale)), ciezki = T.element(model.mul(uint(4)).add(uint(2))).w, koniec = T.element(model.mul(uint(4)).add(uint(3))).w, prog = f1(los1(q.xy.mul(.013)));
    // Zwykły dom kurczy się do ziemi przy własnym progu. Ciężka bryła stoi do końca zasięgu, a dalej przejmuje ją lista `wysokie`.
    const zostalo = f1(select(stale.or(ciezki.greaterThan(.5)), float(1), prog.sub(ustepuje(odl, U)).mul(5).clamp(0, 1))), widac = q.z.greaterThan(-1e5).and(odl.greaterThan(zasieg)).and(zostalo.greaterThan(0)).and(select(wysokie.greaterThan(uint(0)), odl.greaterThan(U.progi.y), odl.lessThan(select(stale, koniec, U.progi.y))));
    const o = model.mul(uint(6)).toVar(), nr = uint(kto.y).mod(uint(3)).toVar(), i0 = nr.mul(uint(6)).toVar(), liczba = (k) => { const a = i0.add(uint(k)).toVar(), w = D.element(o.add(a.shiftRight(uint(2)))).toVar(), s = a.bitAnd(uint(3)); return select(s.equal(uint(0)), w.x, select(s.equal(uint(1)), w.y, select(s.equal(uint(2)), w.z, w.w))); }, c0 = attribute('position', 'vec3');
    const x0 = f1(liczba(0)), y0 = f1(liczba(1)), x1 = f1(liczba(2)), y1 = f1(liczba(3)), z0 = f1(liczba(4)), z1 = f1(select(kto.y.greaterThan(2.5), D.element(o.add(uint(4))).y, liczba(5))), skalaZ = T.element(model.mul(uint(4)).add(uint(1))).w, los6 = f1(fract(float(rz.shiftRight(uint(18))).mul(.61803)).sub(.35)), loc = vec3(mix(x0, x1, c0.x), mix(y0, y1, c0.y), mix(z0, z1, c0.z).mul(los6.mul(.62).mul(skalaZ.min(1)).add(1)).mul(zostalo)).toVar(), c = f1(cos(kat)), s = f1(sin(kat)), ob = (a) => vec3(a.x.mul(c).sub(a.y.mul(s)), a.x.mul(s).add(a.y.mul(c)), a.z);
    const sc = kto.z, nl = select(sc.lessThan(.5), vec3(0, -1, 0), select(sc.lessThan(1.5), vec3(0, 1, 0), select(sc.lessThan(2.5), vec3(1, 0, 0), select(sc.lessThan(3.5), vec3(-1, 0, 0), vec3(0, 0, 1))))).toVar(), p = ob(loc).add(q.xyz).toVar(), g = naObreczy(U, r, p, ob(nl).toVar()), kw = B.element(b).toVar(), ton = select(kw.greaterThan(uint(0)), KW.element(kw.sub(uint(1)).mul(uint(6)).add(uint(5))).xyz, vec3(1)), k4 = D.element(o.add(uint(4))).toVar(), k5 = D.element(o.add(uint(5))).toVar();
    vM.assign(p); vN.assign(g.N); vB.assign(vec4(vec3(k4.z, k4.w, k5.x).mul(ton), sc)); vE.assign(k5.yzw); vL.assign(vec4(select(sc.lessThan(1.5), loc.x, loc.y).add(2000), loc.z, float(rz.shiftRight(uint(18))), abs(skalaZ.sub(1)).lessThan(.5).select(float(1), float(0)))); return select(widac, g.poz, vec3(0, 0, 0));
  })();
  m.colorNode = Fn(() => {
    const P = f3(pozycjaWzglOka()), N = f3(normalize(vN)), pion = pionW(U, r, vM.x), px = f1(clamp(max(length(dFdx(vM)), length(dFdy(vM))), .02, 400)), los = f1(floor(vL.z.add(.5))), gora = f1(step(3.5, vB.w)), zGory = f1(smoothstep(9, 32, px)), barwa = f3(vB.xyz.mul(mix(los1(vec2(los, 3)).mul(.24).add(.88), mix(tonDomu(los, gora), float(.92), zGory), vL.w)).mul(mix(vec3(1), vec3(.94, 1, 1.02), vL.w))), okap = f1(pasCo(vL.y, 14, 4.5, px)), wys = f1(vL.y.max(0)), szklany = f1(step(.52, los1(vec2(los, 31)))), okno = f1(max(pasCoN(vL.y, float(3.6), mix(float(2.1), 2.75, szklany), px).mul(pasCo(vL.x, 5, 3.4, px)), pasCo(vL.y, 3.6, 2.75, px).mul(pasCo(vL.x, 11, 10.3, px)).mul(szklany)).mul(gora.oneMinus()).mul(vL.w).mul(zGory.mul(-.7).add(1))), pali = f1(palaDomu(vL.x, vL.y, px, los).mul(okno));
    const swieci = f3(max(vE.mul(1.1), vec3(.060, .049, .033)).mul(los1(vec2(los, 11)).mul(.9).add(.30)).mul(okno.mul(.75).oneMinus()).mul(gora.oneMinus()).add(vec3(1, .84, .62).mul(pali).mul(.30)));      // spokojna poświata ściany i całe zapalone piętra
    barwa.mulAssign(mix(okap.mul(.22).add(.80), float(.92), gora)); barwa.assign(mix(barwa, vec3(.020, .033, .040), okno.mul(.92))); barwa.assign(mix(barwa, vec3(.045, .085, .030), gora.mul(vL.w).mul(zGory.oneMinus()).mul(step(.70, los1(vec2(los, 41))))));      // co trzeci dach to ogród
    const stopy = f1(wys.div(-22).exp()), E = swiatloMiasta({ P, N, pion, wys, ulica: float(.9), zakryte: stopy.mul(.45), y: vM.y }), k = f3(barwa.mul(E).add(swieci)); return vec4(max(wPowietrzu(k, { P, U, z: vM.z, pion }), vec3(0)), 1);
  })();
  return m;
}

