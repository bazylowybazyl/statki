// OBRAZ CIĄGU (TSL): ekran, którego treść wynika z metrów wzdłuż ringu, a nie z jednej planszy. Składa taśmę haseł (tasma.js), panoramę
// za szybą z paralaksą i flotę w szyku; alarm biegnie falą. Jeden graf na wszystkie nośniki, opis treści w tablicach uniformów.
// Atrybuty: `lico` (metry w stronę czytania, 0…1 w górę, wysokość obrazu [m]), instancja `osadzenie` (x, y, z, kąt) i `tresc`
// (współrzędna czytania środka względem początku sektora, znak kierunku, numer treści, ziarno) — src/game/propaganda/ukladCiagow.js.
// EKRANY TORU (src/game/propaganda/ukladToru.js) mają w miejscu ziarna rozciągnięcie liter ≥ 1 (ujemne = pod dachem), a w czwartej liczbie
// `lico` krycie liter; zwykłe moduły mają `lico` z trzech liczb, więc shader czyta tam 1.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, cos, dot, exp, float, fwidth, max, min, mix, normalGeometry, normalize, positionGeometry, sin, smoothstep, step, texture, uniform, uniformArray, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { szybaEkranu } from './materialy.js';
import { TASMA } from './tasma.js';
import { POLE_ZNAKU } from './kroj.js';

const obroc = (p, t) => vec3(p.x.mul(t.x).sub(p.y.mul(t.y)), p.x.mul(t.y).add(p.y.mul(t.x)), p.z);
/** Ile treści mieszczą tablice; `FLOTA.dl` — metrów na szerokość pliku z szykiem. Panorama 360° mieści się w 8,6 wysokości ekranu. */
export const TRESCI_MAX = 24, FLOTA = Object.freeze({ dl: 7200, proporcja: 5 / 64 });

/** Uniformy obrazu ciągu; wartości ustawia Ciagi3D. */
export function uniformyCiagow() {
  const tab = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)), w = { bieg: tab(TRESCI_MAX), pas: tab(TRESCI_MAX), tlo: tab(TRESCI_MAX), ruch: tab(TRESCI_MAX) }, b = (n) => uniform(new THREE.Vector3(...n));
  return {
    w, bieg: uniformArray(w.bieg, 'vec4').setName('ciBieg'), pas: uniformArray(w.pas, 'vec4').setName('ciPas'), tlo: uniformArray(w.tlo, 'vec4').setName('ciTlo'), ruch: uniformArray(w.ruch, 'vec4').setName('ciRuch'),
    krycie: uniform(1),                                                     // krycie napisów (przygasa na zmianę haseł)
    ped: uniform(0),                                                        // 0…1: treść toru jedzie z platformą, spoiny paneli ściany zlewają się w pędzie
    alarm: uniform(new THREE.Vector4(0, -1, 0, 0)),                         // miejsce względem sektora oka, promień fali [m] (< 0 — brak), rząd taśmy, wygaszanie
    biegAlarmu: uniform(new THREE.Vector4(0, 0, 0, 0)),
    noc: b([0, 0, 0]), glebia: b([0, 0, 0]), papier: b([1, 1, 1]), papierCien: b([1, 1, 1]), tusz: b([0, 0, 0]), kosc: b([1, 1, 1]), akcent: b([1, 1, 0]), czerwien: b([1, 0, 0]), pole: b([1, 0, 0]), oko: b([0, 0, 0])   // oko względem początku list
  };
}

/** Węzły obrazów wspólne dla wszystkich materiałów ciągów; zmiana frakcji podmienia ich `value`. */
export const obrazyCiagow = ({ tasma, pano, flota }) => ({ tasma: texture(tasma, vec2(0)), pano: texture(pano, vec2(0)), flota: texture(flota, vec2(0)) });

const PX = TASMA.rzad;

/**
 * Barwa obrazu w punkcie. `r` — metry w stronę czytania względem sektora oka, `v` — 0…1, `H` — wysokość [m], `T` — wektor `tresc`,
 * `skos` — (w stronę czytania, w górę) przesunięcie promienia patrzenia na metr głębi za szybą. `mpp` — metry na piksel.
 */
function obrazCiagu({ tasma, pano, flota, C, zegar, RZAD }, { r, v, H, T, skos, mpp, gasnie }) {
  const nr = T.z.add(.5).toInt(), B = C.bieg.element(nr).toVar(), P = C.pas.element(nr).toVar(), G = C.tlo.element(nr).toVar(), R = C.ruch.element(nr).toVar(), znak = T.y, rozciag = max(abs(T.w), 1), tor = step(1, abs(T.w));
  const napis = step(P.w, .5), widok = step(1.5, P.w), kosmos = step(0, znak);                 // P.w: 0 — taśma, 1 — cisza (sama plansza), 2 — widok
  // TAŚMA: metry w stronę czytania → długość rzędu, pas napisu → wysokość rzędu
  const u = r.mul(B.z).add(mix(B.x, B.y, kosmos)).toVar(), wysPasa = float(PX / TASMA.W).div(B.z.mul(rozciag)), srodek = P.y.add(P.z).mul(.5).mul(H), q = v.mul(H).sub(srodek).div(wysPasa).add(.5).toVar(), wPasie = step(0, q).mul(step(q, 1)).mul(napis);
  const wiersz = (rz, y) => rz.add(float(1).sub(clamp(y, .004, .996))).mul(RZAD), t = tasma.sample(vec2(u, wiersz(P.x, q))).toVar();
  // na torze piksel obejmuje w poziomie kilka razy więcej taśmy niż w pionie, więc miękkość krawędzi bierze się z szerszej strony
  const piks = max(fwidth(q).mul(PX), fwidth(u).mul(TASMA.W * .8).mul(tor)), kr = clamp(piks.mul(1 / (2 * POLE_ZNAKU.zasieg * TASMA.wersalik)), .012, .6).toVar(), pokr = (x) => smoothstep(kr.negate(), kr, x.sub(.5)), krycie = C.krycie.mul(wPasie).mul(gasnie), lit = pokr(t.r).mul(krycie).toVar(), akc = pokr(t.g).mul(krycie).toVar();
  // PLANSZA: granat z promieniami godła albo porcelana
  const por = t.b.mul(napis).toVar(), pr = t.a.mul(krycie), g1 = smoothstep(.0, 1.0, abs(v.sub(.52)).mul(1.7));
  const granat = mix(C.noc, C.glebia, g1.mul(.72)).mul(pr.mul(.95).add(1)), papier = mix(C.papier, C.papierCien, g1.mul(.65)).mul(float(1).sub(pr.mul(.10)));
  const plansza = mix(granat, papier, por);
  // PANORAMA leży `G.y` metrów za szybą: przy locie wzdłuż ściany przesuwa się jak prawdziwy krajobraz za oknem
  const Lp = H.mul(8.6), rp = r.add(skos.x.mul(G.y)), wyc = mix(vec2(.07, .93), vec2(P.y, P.z), widok), pion = clamp(skos.y.mul(G.y).mul(.16).div(H), -.09, .09);     // w pionie tylko tyle, ile obrazu zostaje poza szybą
  const pan = pano.sample(vec2(rp.div(Lp).add(mix(G.z, G.w, kosmos)), mix(wyc.x, wyc.y, v).add(pion))).rgb.mul(mix(float(1), B.w, widok)).toVar();
  // pod hasłem ciemniejszy pas powietrza, żeby jasne litery czytały się na chmurach
  const cien = smoothstep(P.z.add(.16), P.z.sub(.10), v).mul(napis).mul(.80);
  const c = mix(plansza, mix(pan.mul(1.04), C.glebia, cien), G.x).toVar();
  // FLOTA: nosem w kierunku lotu (rosnące s), pół głębi panoramy przed nią
  const sf = r.add(skos.x.mul(G.y).mul(.45)).mul(znak), dlF = float(FLOTA.dl).mul(R.z), hf = dlF.mul(FLOTA.proporcja), qf = v.mul(H).sub(H.mul(R.w)).div(hf).add(.5);
  const fl = flota.sample(vec2(sf.div(dlF).add(R.x), clamp(qf, .01, .99))).toVar(), kf = fl.a.mul(step(0, qf)).mul(step(qf, 1)).mul(R.y);
  c.assign(mix(c, fl.rgb, kf));
  c.assign(mix(c, mix(C.kosc, C.tusz, por.mul(G.x.oneMinus())), lit)); c.assign(mix(c, C.akcent, akc));
  // lamówka u góry i u dołu: z daleka cały ciąg trzyma się w jednej spokojnej kresce
  const lam = max(smoothstep(.030, .018, v), smoothstep(.970, .982, v)).toVar();
  // pas toru jest wysoki na kilkadziesiąt pikseli, więc lamówka ma mniej niż piksel: liczy się jej udział w pikselu, inaczej rwie się w kreski
  const kraw = fwidth(v).max(1e-5), brzegT = min(v, v.oneMinus()); lam.assign(mix(lam, clamp(float(.028).sub(brzegT).div(kraw).add(.5), 0, 1), tor)); lam.mulAssign(widok.oneMinus().mul(G.x.oneMinus())); c.assign(mix(c, C.akcent.mul(.85), lam));
  c.mulAssign(mix(B.w, float(1), widok));
  // ALARM: fala od miejsca zdarzenia w obie strony; za czołem plansza alarmowa z własną taśmą
  const od = abs(r.mul(znak).sub(C.alarm.x)), za = C.alarm.y.sub(od).toVar(), jest = step(0, za).mul(step(0, C.alarm.y)).mul(C.alarm.w).toVar();
  // na torze alarm jedzie razem z hasłami: ta sama faza i ten sam pas
  const uA = mix(r.mul(C.biegAlarmu.x).add(mix(C.biegAlarmu.y, C.biegAlarmu.z, kosmos)), u, tor), qa = mix(v.mul(H).sub(H.mul(.5)).mul(C.biegAlarmu.x).mul(TASMA.W / PX).add(.5), q, tor), rA = mix(r, u.div(B.z), tor), ta = tasma.sample(vec2(uA, wiersz(C.alarm.z, qa))).r;
  const la = pokr(ta).mul(step(0, qa)).mul(step(qa, 1)), pulsA = sin(zegar.mul(5.2).sub(od.mul(.0016))).mul(.5).add(.5), brzeg = max(smoothstep(.10, .085, v), smoothstep(.90, .915, v));
  const pasyA = smoothstep(-.06, .06, sin(rA.add(v.mul(H)).mul(.055).sub(zegar.mul(1.6)))), alarmowa = mix(mix(C.glebia, C.pole.mul(.42), pulsA.mul(.7).add(.3)), C.kosc, la), a2 = mix(alarmowa, mix(C.glebia, C.czerwien, pasyA), brzeg);
  c.assign(mix(c, a2, jest)); c.addAssign(C.pole.mul(exp(za.div(-420)).mul(jest).mul(1.4)));
  return c;
}

/** EKRAN CIĄGU. `obrazy` — z `obrazyCiagow`; `elewacja` — szkło budynku: obraz kładzie się na okna i trochę je przepuszcza (mieszanie, alfa celu bez zmian); `rzedow` — ile rzędów ma taśma. */
export function materialCiagu({ obrazy: ob, C, U, elewacja = false, rzedow = TASMA.rzedow }) {
  const m = new THREE.MeshBasicNodeMaterial(); m.name = elewacja ? 'Propaganda / elewacja' : 'Propaganda / ciąg'; m.side = THREE.FrontSide;
  const vOs = varyingProperty('vec2', 'vCiOs'), vL = varyingProperty('vec4', 'vCiL'), vT = varyingProperty('vec4', 'vCiT'), vN = varyingProperty('vec3', 'vCiN');
  m.positionNode = Fn(() => {
    const t = attribute('osadzenie', 'vec4'), n = normalGeometry; vOs.assign(vec2(cos(t.w), sin(t.w))); vL.assign(attribute('lico', 'vec4')); vT.assign(attribute('tresc', 'vec4')); vN.assign(obroc(n, vOs)); const p = positionGeometry.toVar();
    // dalekie modele pałaców mają rzadszy łuk, którego cięciwa wychodzi przed szkło: z daleka ekran staje kilka metrów przed nią
    if (elewacja) p.addAssign(vec3(n.xy, 0).mul(smoothstep(3500, 9000, t.xyz.sub(C.oko).length()).mul(11)));
    return obroc(p, vOs).add(t.xyz);
  })();
  const obrazy = { ...ob, C, zegar: U.zegar, RZAD: 1 / rzedow };
  m.colorNode = Fn(() => {
    const N = normalize(vN).toVar(), V = normalize(pozycjaWzglOka().negate()).toVar(), H = vL.z, r = vL.x.add(vT.x).toVar(), v = vL.y.toVar(), mpp = float(0).toVar(); mpp.assign(max(max(fwidth(vL.x), fwidth(v).mul(H)), .001));
    // promień patrzenia w układzie szyby: oś czytania = −X modułu, wgłąb = −normalna
    const prawo = vec3(vOs.x.negate(), vOs.y.negate(), 0), D = V.negate(), wglab = max(dot(D, N.negate()), .16), skos = vec2(clamp(dot(D, prawo).div(wglab), -4, 4), clamp(D.z.div(wglab), -2.5, 2.5));
    const c = obrazCiagu(obrazy, { r, v, H, T: vT, skos, mpp, gasnie: vL.w }).toVar(), metry = vec2(r, v.mul(H)), zlane = mpp.add(C.ped.mul(step(1, abs(vT.w))).mul(60)).toVar();
    const { barwa, bliski, dioda } = szybaEkranu({ c, metry, mpp: zlane, niebo: step(-.5, vT.w), raster: elewacja ? 1.75 : 1.05, panel: elewacja ? 17.5 : 37, N, V, U });
    if (!elewacja) return vec4(barwa, 1);
    // diody siedzą na żaluzjach przed szybą: między rzędami widać okna pokoi
    const a = mix(float(.84), clamp(dioda.mul(.62), .16, .95), bliski); return vec4(barwa.mul(a), a);
  })();
  Object.assign(m, { toneMapped: false, fog: false, lights: false });
  if (elewacja) {
    Object.assign(m, { transparent: true, depthWrite: true, forceSinglePass: true, premultipliedAlpha: false }); m.outputNode = m.colorNode; m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  }
  return m;
}

/** Średnia barwa obrazu obok punktu ramy — razy łuna z wypieku (`lico.x`), do `materialNosnika({ obrazCiagu })`. */
export function lunaCiagu({ obrazy: { tasma: T1, pano: P1 }, C }) {
  return (T) => {
    const l = attribute('lico', 'vec3'), nr = T.z.add(.5).toInt(), B = C.bieg.element(nr), P = C.pas.element(nr), G = C.tlo.element(nr), r = l.y.add(T.x), kosmos = step(0, T.y);
    const t = T1.sample(vec2(r.mul(B.z).add(mix(B.x, B.y, kosmos)), P.x.add(.5).mul(1 / TASMA.rzedow))).level(4.5), k = mix(mix(C.noc, C.papier, t.b), mix(C.kosc, C.tusz, t.b), t.r.mul(.5)), p = P1.sample(vec2(r.div(5000).add(G.z), .6)).level(7).rgb;
    const za = C.alarm.y.sub(abs(r.mul(T.y).sub(C.alarm.x))), jest = step(0, za).mul(step(0, C.alarm.y)).mul(C.alarm.w);
    return mix(mix(k, p, G.x), C.pole.mul(.5), jest).mul(l.x).mul(1.25);
  };
}
