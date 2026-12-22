// OBRAZ CIĄGU (TSL): ekran, którego treść wynika z metrów wzdłuż ringu, a nie z jednej planszy. Składa taśmę haseł (tasma.js), panoramę
// za szybą z paralaksą i flotę w szyku; alarm biegnie falą. Jeden graf na wszystkie nośniki, opis treści w tablicach uniformów.
// Atrybuty: `lico` (metry w stronę czytania, 0…1 w górę, wysokość obrazu [m]), instancja `osadzenie` (x, y, z, kąt) i `tresc`
// (współrzędna czytania środka względem początku sektora, znak kierunku, numer treści, ziarno) — src/game/propaganda/ukladCiagow.js.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, cos, dot, exp, float, floor, fract, fwidth, max, min, mix, mod, normalGeometry, normalize, positionGeometry, sin, smoothstep, step, texture, uniform, uniformArray, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { szybaEkranu } from './materialy.js';
import { TASMA } from './tasma.js';
import { POLE_ZNAKU } from './kroj.js';

const obroc = (p, t) => vec3(p.x.mul(t.x).sub(p.y.mul(t.y)), p.x.mul(t.y).add(p.y.mul(t.x)), p.z);
/** Ile treści i haseł mieszczą tablice; skale obrazów: panorama 360° na `PANO.H` wysokości ekranu, flota `FLOTA.dl` metrów na szerokość pliku. */
export const TRESCI_MAX = 8, HASEL_MAX = 16, FLOTA = Object.freeze({ dl: 7200, proporcja: 5 / 64 });

/** Uniformy obrazu ciągu; wartości ustawia Ciagi3D. */
export function uniformyCiagow() {
  const tab = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)), w = { bieg: tab(TRESCI_MAX), pas: tab(TRESCI_MAX), tlo: tab(TRESCI_MAX), ruch: tab(TRESCI_MAX), hasla: tab(HASEL_MAX) }, b = (n) => uniform(new THREE.Vector3(...n));
  return {
    w, bieg: uniformArray(w.bieg, 'vec4').setName('ciBieg'), pas: uniformArray(w.pas, 'vec4').setName('ciPas'), tlo: uniformArray(w.tlo, 'vec4').setName('ciTlo'), ruch: uniformArray(w.ruch, 'vec4').setName('ciRuch'), hasla: uniformArray(w.hasla, 'vec4').setName('ciHasla'),
    zmianaHasla: uniform(new THREE.Vector4(0, 1, 1, 0)),                    // numer hasła, liczba haseł, krycie hasła, krycie taśm
    alarm: uniform(new THREE.Vector4(0, -1, 0, 0)),                         // miejsce względem sektora oka, promień fali [m] (< 0 — brak), rząd taśmy, wygaszanie
    biegAlarmu: uniform(new THREE.Vector4(0, 0, 0, 0)),
    noc: b([0, 0, 0]), glebia: b([0, 0, 0]), papier: b([1, 1, 1]), papierCien: b([1, 1, 1]), tusz: b([0, 0, 0]), kosc: b([1, 1, 1]), akcent: b([1, 1, 0]), czerwien: b([1, 0, 0]), oko: b([0, 0, 0])   // oko względem początku list
  };
}

const RZAD = 1 / TASMA.rzedow, PX = TASMA.rzad;

/**
 * Barwa obrazu w punkcie. `r` — metry w stronę czytania względem sektora oka, `v` — 0…1, `H` — wysokość [m], `T` — wektor `tresc`,
 * `skos` — (w stronę czytania, w górę) przesunięcie promienia patrzenia na metr głębi za szybą. `mpp` — metry na piksel.
 */
function obrazCiagu({ tasma, pano, flota, C, zegar }, { r, v, H, T, skos, mpp }) {
  const nr = T.z.add(.5).toInt(), B = C.bieg.element(nr).toVar(), P = C.pas.element(nr).toVar(), G = C.tlo.element(nr).toVar(), R = C.ruch.element(nr).toVar(), znak = T.y;
  const haslo = step(.5, P.w).mul(step(P.w, 1.5)), widok = step(1.5, P.w), kosmos = step(0, znak);
  // HASŁO na module: numer z zegara i ziarna, skala z długości; TAŚMA: metry → długość rzędu
  const nrH = mod(C.zmianaHasla.x.add(floor(T.w.mul(37))), C.zmianaHasla.y), h = C.hasla.element(nrH.toInt()).toVar(), doSrodka = r.sub(T.x);
  const uM = mix(B.z, h.z, haslo), u = mix(r.mul(B.z).add(mix(B.x, B.y, kosmos)), doSrodka.mul(h.z).add(h.x), haslo).toVar();
  const wysPasa = float(PX / TASMA.W).div(uM), srodek = P.y.add(P.z).mul(.5).mul(H), q = v.mul(H).sub(srodek).div(wysPasa).add(.5).toVar();
  const wPasie = step(0, q).mul(step(q, 1)).mul(mix(float(1), step(abs(doSrodka.mul(h.z)), h.y.add(.012)), haslo)).mul(widok.oneMinus());
  const rzad = mix(P.x, h.w, haslo), wiersz = (rz, y) => rz.add(float(1).sub(clamp(y, .004, .996))).mul(RZAD);
  const t = tasma.sample(vec2(u, wiersz(rzad, q))).toVar(), kr = clamp(fwidth(q).mul(PX / (2 * POLE_ZNAKU.zasieg * TASMA.wersalik)), .012, .6).toVar(), pokr = (x) => smoothstep(kr.negate(), kr, x.sub(.5));
  const krycie = mix(C.zmianaHasla.w, C.zmianaHasla.z, haslo).mul(wPasie), lit = pokr(t.r).mul(krycie).toVar(), akc = pokr(t.g).mul(krycie).toVar();
  // PLANSZA: granat z promieniami godła albo porcelana
  const por = t.b.mul(haslo.oneMinus()).toVar(), pr = t.a.mul(krycie), g1 = smoothstep(.0, 1.0, abs(v.sub(.52)).mul(1.7));
  const granat = mix(C.noc, C.glebia, g1.mul(.72)).mul(pr.mul(.95).add(1)), papier = mix(C.papier, C.papierCien, g1.mul(.65)).mul(float(1).sub(pr.mul(.10)));
  const plansza = mix(granat, papier, por);
  // PANORAMA leży `G.y` metrów za szybą: przy locie wzdłuż ściany przesuwa się jak prawdziwy krajobraz za oknem
  const rp = r.add(skos.x.mul(G.y)), vp = clamp(v.add(skos.y.mul(G.y).mul(.22).div(H)), .01, .99), Lp = H.mul(8.6);
  const pan = pano.sample(vec2(rp.div(Lp).add(mix(G.z, G.w, kosmos)), float(1).sub(vp.mul(.86).add(.07)))).rgb.toVar();
  // pod hasłem ciemniejszy pas powietrza, żeby jasne litery czytały się na chmurach
  const cien = smoothstep(P.z.add(.16), P.z.sub(.10), v).mul(haslo).mul(C.zmianaHasla.z).mul(.80);
  const c = mix(plansza, mix(pan.mul(1.04), C.glebia, cien), G.x).toVar();
  // FLOTA: nosem w kierunku lotu (rosnące s), pół głębi panoramy przed nią
  const sf = r.add(skos.x.mul(G.y).mul(.45)).mul(znak), dlF = float(FLOTA.dl).mul(R.z), hf = dlF.mul(FLOTA.proporcja), qf = v.mul(H).sub(H.mul(R.w)).div(hf).add(.5);
  const fl = flota.sample(vec2(sf.div(dlF).add(R.x), float(1).sub(clamp(qf, .01, .99)))).toVar(), kf = fl.a.mul(step(0, qf)).mul(step(qf, 1)).mul(R.y);
  c.assign(mix(c, fl.rgb, kf));
  c.assign(mix(c, mix(C.kosc, C.tusz, por.mul(G.x.oneMinus())), lit)); c.assign(mix(c, C.akcent, akc));
  // lamówka u góry i u dołu: z daleka cały ciąg trzyma się w jednej spokojnej kresce
  const lam = max(smoothstep(.030, .018, v), smoothstep(.970, .982, v)).mul(haslo.oneMinus()).mul(widok.oneMinus()); c.assign(mix(c, C.akcent.mul(.85), lam));
  // ALARM: fala od miejsca zdarzenia w obie strony; za czołem plansza alarmowa z własną taśmą
  const od = abs(r.mul(znak).sub(C.alarm.x)), za = C.alarm.y.sub(od).toVar(), jest = step(0, za).mul(step(0, C.alarm.y)).mul(C.alarm.w).toVar();
  const uA = r.mul(C.biegAlarmu.x).add(mix(C.biegAlarmu.y, C.biegAlarmu.z, kosmos)), qa = v.mul(H).sub(H.mul(.5)).mul(C.biegAlarmu.x).mul(TASMA.W / PX).add(.5), ta = tasma.sample(vec2(uA, wiersz(C.alarm.z, qa))).r;
  const la = pokr(ta).mul(step(0, qa)).mul(step(qa, 1)), pulsA = sin(zegar.mul(5.2).sub(od.mul(.0016))).mul(.5).add(.5), brzeg = max(smoothstep(.10, .085, v), smoothstep(.90, .915, v));
  const pasyA = smoothstep(-.06, .06, sin(r.add(v.mul(H)).mul(.055).sub(zegar.mul(1.6)))), alarmowa = mix(mix(C.glebia, C.czerwien.mul(.42), pulsA.mul(.7).add(.3)), C.kosc, la), a2 = mix(alarmowa, mix(C.glebia, C.czerwien, pasyA), brzeg);
  c.assign(mix(c, a2, jest)); c.addAssign(C.czerwien.mul(exp(za.div(-420)).mul(jest).mul(1.4)));
  return c;
}

/** EKRAN CIĄGU. `elewacja` — szkło budynku: obraz kładzie się na okna i trochę je przepuszcza (mieszanie, alfa celu bez zmian). */
export function materialCiagu({ tasma, pano, flota, C, U, elewacja = false }) {
  const m = new THREE.MeshBasicNodeMaterial(); m.name = elewacja ? 'Propaganda / elewacja' : 'Propaganda / ciąg'; m.side = THREE.FrontSide;
  const vOs = varyingProperty('vec2', 'vCiOs'), vL = varyingProperty('vec3', 'vCiL'), vT = varyingProperty('vec4', 'vCiT'), vN = varyingProperty('vec3', 'vCiN');
  m.positionNode = Fn(() => {
    const t = attribute('osadzenie', 'vec4'), n = normalGeometry; vOs.assign(vec2(cos(t.w), sin(t.w))); vL.assign(attribute('lico', 'vec3')); vT.assign(attribute('tresc', 'vec4')); vN.assign(obroc(n, vOs)); const p = positionGeometry.toVar();
    // dalekie modele pałaców mają rzadszy łuk, którego cięciwa wychodzi przed szkło: z daleka ekran staje kilka metrów przed nią
    if (elewacja) p.addAssign(vec3(n.xy, 0).mul(smoothstep(3500, 9000, t.xyz.sub(C.oko).length()).mul(11)));
    return obroc(p, vOs).add(t.xyz);
  })();
  const obrazy = { tasma: texture(tasma, vec2(0)), pano: texture(pano, vec2(0)), flota: texture(flota, vec2(0)), C, zegar: U.zegar };
  m.colorNode = Fn(() => {
    const N = normalize(vN).toVar(), V = normalize(pozycjaWzglOka().negate()).toVar(), H = vL.z, r = vL.x.add(vT.x).toVar(), v = vL.y.toVar(), mpp = float(0).toVar(); mpp.assign(max(max(fwidth(vL.x), fwidth(v).mul(H)), .001));
    // promień patrzenia w układzie szyby: oś czytania = −X modułu, wgłąb = −normalna
    const prawo = vec3(vOs.x.negate(), vOs.y.negate(), 0), D = V.negate(), wglab = max(dot(D, N.negate()), .16), skos = vec2(clamp(dot(D, prawo).div(wglab), -4, 4), clamp(D.z.div(wglab), -2.5, 2.5));
    const c = obrazCiagu(obrazy, { r, v, H, T: vT, skos, mpp }).toVar(), metry = vec2(r, v.mul(H));
    const { barwa, bliski, dioda } = szybaEkranu({ c, metry, mpp, raster: elewacja ? 1.75 : 1.05, panel: elewacja ? 17.5 : 37, N, V, U });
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
export function lunaCiagu({ tasma, pano, C }) {
  const T1 = texture(tasma, vec2(0)), P1 = texture(pano, vec2(0));
  return (T) => {
    const l = attribute('lico', 'vec3'), nr = T.z.add(.5).toInt(), B = C.bieg.element(nr), P = C.pas.element(nr), G = C.tlo.element(nr), r = l.y.add(T.x), kosmos = step(0, T.y);
    const t = T1.sample(vec2(r.mul(B.z).add(mix(B.x, B.y, kosmos)), P.x.add(.5).mul(RZAD))).level(4.5), k = mix(mix(C.noc, C.papier, t.b), mix(C.kosc, C.tusz, t.b), t.r.mul(.5)), p = P1.sample(vec2(r.div(5000).add(G.z), .6)).level(7).rgb;
    const za = C.alarm.y.sub(abs(r.mul(T.y).sub(C.alarm.x))), jest = step(0, za).mul(step(0, C.alarm.y)).mul(C.alarm.w);
    return mix(mix(k, p, G.x), C.czerwien.mul(.5), jest).mul(l.x).mul(1.25);
  };
}
