// Materiały nośników propagandy (TSL): powierzchnia ekranu, konstrukcja nośnika i hologram. Graf raz na rodzaj, egzemplarze
// w atrybutach instancji: `osadzenie` (x, y, z, kąt) i `okno` (kanał w atlasie telebimu: u, v, szerokość, wysokość).
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, attribute, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, fwidth, length, max, min, mix, normalGeometry, normalize,
  positionGeometry, reflect, sin, smoothstep, step, texture, uv, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { sloncePunktu, swiatloPortu } from '../swiatloKanalu.js';
import { zeZrodel } from '../swiatloZrodel.js';
import { slonceRingu } from '../ringStocznia/cienPortu21.js';
import { luminancjaWidocznosci, pozycjaWzglOka, widocznoscSlonca3D } from '../slonce/cienCial.js';
import { biuraTN } from '../ringStocznia/biuraTN.js';
import { EKRAN, PROJEKTOR } from './wymiary.js';

const obroc = (p, t) => vec3(p.x.mul(t.x).sub(p.y.mul(t.y)), p.x.mul(t.y).add(p.y.mul(t.x)), p.z);
/** Pozycja egzemplarza: obrót wokół pionu i przesunięcie; (cos, sin) idzie do fragmentu. */
const osadz = (vOs) => Fn(() => { const t = attribute('osadzenie', 'vec4'); vOs.assign(vec2(cos(t.w), sin(t.w))); return obroc(positionGeometry, vOs).add(t.xyz); })();

/**
 * Szyba ekranu: raster diod i spoiny paneli z bliska, jasność dnia i nocy, odbicie nieba i Słońca. `c` — barwa obrazu (zmienna), `metry` — położenie
 * na ekranie [m], `mpp` — metry na piksel gracza (zmienna), `raster` i `panel` [m]. Raster ma średnią 1, więc z daleka znika bez zmiany jasności.
 * `niebo` — węzeł 0…1: ile Słońca dochodzi (0 pod dachem, gdzie cień planet nic nie mówi).
 */
export function szybaEkranu({ c, metry, mpp, raster, panel, N, V, U, niebo = null }) {
  const nv = max(dot(N, V), 0).toVar();
  const siatka = metry.div(raster), f = fract(siatka).sub(.5), dioda = exp(dot(f, f).mul(-9)).mul(2.72), bliski = smoothstep(.55, .16, mpp.div(raster));
  const sp = abs(fract(metry.div(panel).add(.5)).sub(.5)).mul(panel), spoina = float(1).sub(smoothstep(.12, .42, min(sp.x, sp.y))).mul(smoothstep(1.6, .25, mpp)).mul(.55);
  const pan = floor(metry.div(panel)), roz = fract(sin(dot(pan, vec2(12.99, 78.23))).mul(43758.5)).sub(.5).mul(.05).mul(smoothstep(4, 1, mpp));
  const slon = luminancjaWidocznosci(widocznoscSlonca3D(pozycjaWzglOka())).toVar(); if (niebo) slon.mulAssign(niebo); const moc = mix(U.noc, U.dzien, slon);
  // Odblask Słońca i szarość dnia na szybie: tylko tam, gdzie bramy i dachy ringu nie zasłaniają (`slonceRingu` — 1 poza ringiem i przy „dawne”).
  const c21 = slonceRingu(pozycjaWzglOka(), N, { kiedy: slon.greaterThan(.002) }), naSzybie = slon.mul(c21.s.mul(.7).add(c21.okolica.mul(.3))).toVar();
  // Jasne partie planszy świecą mocniej niż wynika z pliku (diody mają zapas), biel zostaje pod progiem blasku w nocy.
  const lum = max(c.r, max(c.g, c.b)), zar = mix(float(1), float(1.28), smoothstep(.55, 1, lum.sub(min(c.r, min(c.g, c.b)).mul(.5))));
  const swieci = c.mul(moc).mul(zar).mul(mix(float(.62), 1, smoothstep(.02, .55, nv))).mul(mix(float(1), dioda, bliski)).mul(roz.add(1)).mul(float(1).sub(spoina)).toVar();
  // Szyba: dzień kładzie na czerń szarość, ostry kąt odbija niebo i tarczę Słońca.
  const F = float(.03).add(float(1).sub(nv).pow(5).mul(.5)), odb = reflect(V.negate(), N), blik = max(dot(odb, U.slonce), 0).pow(220).mul(slon).mul(c21.s).mul(.7);
  return { barwa: swieci.add(vec3(.016, .019, .024).mul(naSzybie.add(zeZrodel(.12, .01)))).add(vec3(.10, .15, .22).mul(F).mul(naSzybie.mul(.8).add(zeZrodel(.2, 0)))).add(vec3(1, .86, .66).mul(blik)), slon, nv, bliski, dioda };
}

/** EKRAN: obraz z atlasu, panele, piksele diodowe z bliska, szkło. `U` — uniformy { slonce, zegar, noc, dzien }. */
export function materialEkranu({ atlas, U }) {
  const m = new THREE.MeshBasicNodeMaterial(); m.name = 'Propaganda / ekran'; m.side = THREE.DoubleSide;
  const vOs = varyingProperty('vec2', 'vPrOs'), vOk = varyingProperty('vec4', 'vPrOk'), vN = varyingProperty('vec3', 'vPrN');
  m.positionNode = Fn(() => { const t = attribute('osadzenie', 'vec4'); vOs.assign(vec2(cos(t.w), sin(t.w))); vOk.assign(attribute('okno', 'vec4')); vN.assign(obroc(normalGeometry, vOs)); return obroc(positionGeometry, vOs).add(t.xyz); })();
  const obraz = texture(atlas, vec2(0));
  m.colorNode = Fn(() => {
    const w = uv(), N = normalize(vN).toVar(), V = normalize(pozycjaWzglOka().negate()).toVar(), k = vec2(vOk.x.add(w.x.mul(vOk.z)), vOk.y.add(w.y.mul(vOk.w)));
    const g = vec2(0).toVar(); g.assign(fwidth(w));                         // ile obrazu mieści piksel ekranu gracza
    const c = obraz.sample(k).rgb.toVar(), metry = w.mul(vec2(EKRAN.szer, EKRAN.wys)), mpp = max(g.x.mul(EKRAN.szer), g.y.mul(EKRAN.wys)).toVar();
    const { barwa: wynik, slon } = szybaEkranu({ c, metry, mpp, raster: EKRAN.raster, panel: 50, N, V, U });
    return mix(vec3(.02, .023, .028).mul(slon.mul(max(dot(N, U.slonce), 0)).add(zeZrodel(.25, .03))), wynik, step(0, dot(normalize(vN), V)));
  })();
  Object.assign(m, { toneMapped: false, fog: false, lights: false });
  return m;
}

/**
 * NOŚNIK Terra Novy: kolor wierzchołka × światło portu i Słońce, blachy, okna biur, oprawy; `ekran` — łuna obrazu na ramie
 * i pylonach, liczona z tej samej planszy (niski poziom mipmap), więc zmienia barwę razem ze spotem.
 */
export function materialNosnika({ atlas = null, blacha, biura, U, ekran = false, soczewka = false, obrazCiagu = null }) {
  const m = new THREE.MeshBasicNodeMaterial(); m.name = obrazCiagu ? 'Propaganda / rama ciągu' : ekran ? 'Propaganda / wieża' : 'Propaganda / projektor';
  const vOs = varyingProperty('vec2', 'vPrOs'), vOk = varyingProperty('vec4', 'vPrOk');
  m.positionNode = ekran || obrazCiagu ? Fn(() => { const t = attribute('osadzenie', 'vec4'); vOs.assign(vec2(cos(t.w), sin(t.w))); vOk.assign(attribute(obrazCiagu ? 'tresc' : 'okno', 'vec4')); return obroc(positionGeometry, vOs).add(t.xyz); })() : osadz(vOs);
  const obraz = atlas && ekran ? texture(atlas, vec2(0)) : null;
  m.colorNode = Fn(() => {
    const k = attribute('color', 'vec4'), p = positionGeometry, n = normalize(normalGeometry).toVar(), N = vec3(0).toVar(); N.assign(obroc(n, vOs));
    const V = normalize(pozycjaWzglOka().negate()).toVar(), v = vec3(dot(V.xy, vOs), V.y.mul(vOs.x).sub(V.x.mul(vOs.y)), V.z), F = float(1).sub(clamp(dot(N, V), 0, 1)).pow(4).toVar();
    const dx = vec3(0).toVar(), dy = vec3(0).toVar(); dx.assign(dFdx(p)); dy.assign(dFdy(p));
    const a = abs(n), gora = step(max(a.x, a.y), a.z), q = mix(mix(p.xz, p.yz, step(a.y, a.x)), p.xy, gora), bl = texture(blacha, q.div(190)).toVar();
    const punkt = sloncePunktu(N), wyp = float(.5).add(n.z.mul(.34)), energia = vec3(0).toVar(); energia.assign(swiatloPortu(N, U.slonce, .92, wyp, true, { punkt }));
    // Reflektory z placu na porcelanie i własne ciepłe światło cokołu.
    const dol = obrazCiagu ? float(.16) : exp(max(p.z, 0).div(-150)), lampy = vec3(1, .62, .30).mul(dol.mul(.34).mul(float(1).sub(gora.mul(.45)))).add(vec3(1, .74, .46).mul(zeZrodel(.055, .012))).toVar();
    if (ekran) {
      // Łuna: punkt planszy najbliższy tej powierzchni, kierunek i odległość od lica ekranu.
      const u = clamp(float(.5).sub(p.x.div(EKRAN.szer)), .02, .98), w = clamp(p.z.sub(EKRAN.dol).div(EKRAN.wys), .02, .98);
      const lice = vec3(clamp(p.x, -EKRAN.szer / 2, EKRAN.szer / 2), 24, clamp(p.z, EKRAN.dol, EKRAN.dol + EKRAN.wys)), d = lice.sub(p).toVar(), od = length(d).toVar();
      const przod = smoothstep(-26, 14, p.y), ku = clamp(dot(n, d.div(max(od, 1))).mul(.7).add(.3), 0, 1), c = obraz.sample(vec2(vOk.x.add(u.mul(vOk.z)), vOk.y.add(w.mul(vOk.w)))).level(6.5).rgb;
      const sr = obraz.sample(vec2(vOk.x.add(vOk.z.mul(.5)), vOk.y.add(vOk.w.mul(.5)))).level(9).rgb;
      lampy.addAssign(c.mul(przod).mul(ku).mul(float(1.5).div(od.mul(od).div(1500).add(1))).mul(U.noc));
      lampy.addAssign(sr.mul(max(0, n.y).mul(.5).add(max(0, n.z).mul(.5))).mul(smoothstep(-60, 60, p.y)).mul(step(p.z, EKRAN.dol)).mul(.30));
    }
    if (obrazCiagu) lampy.addAssign(obrazCiagu(vOk).mul(U.noc));            // łuna liczona w Blenderze razy średnia barwa obrazu obok
    if (soczewka) { const r = length(p.xy); lampy.addAssign(U.holo.mul(exp(r.div(-150)).mul(.5)).mul(max(0, n.z).add(.3))); }
    const odb = max(0, dot(N, normalize(V.add(U.slonce)))).pow(mix(float(26), 90, step(.10, k.a).mul(step(k.a, .2)))).mul(.26);
    const kol = k.rgb.mul(energia.add(lampy).add(zeZrodel(.02, 0))).mul(bl.r.mul(.62).add(.62)).add(energia.mul(odb).mul(zeZrodel(1, punkt.s.mul(punkt.lum)))).add(vec3(.05, .063, .086).mul(F).mul(punkt.niebo)).toVar();
    If(abs(k.a.sub(.35)).lessThan(.03), () => { kol.assign(biuraTN(p, n, v, F, energia.add(punkt.niebo.mul(.087)), biura, dx, dy)); });
    If(k.a.greaterThan(.55), () => { kol.assign(k.rgb.mul(mix(float(.7), 1.75, step(.77, k.a)).add(step(.98, k.a).mul(.9)).sub(step(abs(k.a.sub(.89)), .02).mul(.62)))); });   // godło niżej — duża plama
    return kol;
  })();
  Object.assign(m, { toneMapped: false, fog: false, lights: false });
  return m;
}

/** Wspólne ustawienia warstw hologramu: emisja dokładana do obrazu, w dzień lekko przyciemnia tło; alfy celu nie rusza. */
function swietlny(m) {
  Object.assign(m, { transparent: true, depthWrite: false, depthTest: true, toneMapped: false, fog: false, lights: false, forceSinglePass: true });
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  return m;
}
const szumPaska = (x) => fract(sin(x.mul(91.35)).mul(47453.5));

/**
 * HOLOGRAM bryły. Kolor wierzchołka: odległości od twardych krawędzi trójkąta (metry / 64), alfa 1 — światła modelu.
 * `U`: zegar, obrot (cos, sin), barwa, akcent, wejscie 0…1 (budowa od dołu).
 */
export function materialHologramu({ U, glebia = false }) {
  const m = swietlny(new THREE.MeshBasicNodeMaterial()); m.name = glebia ? 'Propaganda / hologram (głębia)' : 'Propaganda / hologram'; m.side = THREE.FrontSide;
  const vP = varyingProperty('vec3', 'vHoP'), vN = varyingProperty('vec3', 'vHoN'), vZ = varyingProperty('vec2', 'vHoZ');
  m.positionNode = Fn(() => {
    const t = attribute('osadzenie', 'vec4'), p = positionGeometry, kat = t.w.add(mix(U.obrot, sin(U.zegar.mul(.11)).mul(.42).add(Math.PI - .45), attribute('okno', 'vec4').z)).toVar(), os = vec2(cos(kat), sin(kat)).toVar();
    // Zerwanie: co kilka sekund wąski plaster bryły ucieka w bok.
    const takt = floor(U.zegar.mul(9)), czy = step(.955, szumPaska(floor(U.zegar.mul(.7)).add(3))), pl = floor(p.z.div(26)), skok = szumPaska(pl.add(takt.mul(7.7))).sub(.5).mul(step(.72, szumPaska(pl.mul(1.7).add(takt)))).mul(czy).mul(70);
    vP.assign(p); vZ.assign(attribute('okno', 'vec4').xy); vN.assign(obroc(normalGeometry, os));
    return obroc(p.add(vec3(0, skok, 0)), os).add(t.xyz).add(vec3(0, 0, sin(U.zegar.mul(.42)).mul(7).add(PROJEKTOR.srodekHologramu)));
  })();
  const wysokosc = () => vP.z.sub(vZ.x).div(vZ.y.sub(vZ.x));                    // dół i góra bryły z atrybutu instancji `okno`
  if (glebia) {
    // Sama głębia bryły przed właściwym rysunkiem: widać przednie ściany, a nie sumę wszystkich. Barwy nie pisze.
    m.maskNode = wysokosc().lessThan(U.wejscie.mul(1.15)); m.outputNode = vec4(0); m.colorWrite = false; m.depthWrite = true; m.transparent = true; return m;
  }
  m.outputNode = Fn(() => {
    const k = attribute('color', 'vec4'), V = normalize(pozycjaWzglOka().negate()), N = normalize(vN), nv = clamp(abs(dot(N, V)), 0, 1).toVar(), brzeg = float(1).sub(nv).pow(2.4).toVar();
    const mz = float(0).toVar(); mz.assign(max(fwidth(vP.z), .001)); const mp = float(0).toVar(); mp.assign(max(length(fwidth(vP)), .01));
    // linie konstrukcji: co najmniej ~1,3 piksela, dalekie i gęste bledną zamiast zlewać się w plamę
    const kr = k.rgb.mul(64).toVar(), linia = (d, g) => float(1).sub(smoothstep(g.mul(.5), g, d)), gr = max(float(1.3), mp.mul(.9)).toVar(), wid = clamp(float(4).div(mp), .16, 1);
    const ln = max(linia(kr.x, gr), max(linia(kr.y, gr), linia(kr.z, gr))).mul(wid).toVar();
    // linie skanu co 8 m w górę, wyrównane do średniej, gdy schodzą poniżej piksela
    const sk = fract(vP.z.div(8).sub(U.zegar.mul(.55))), ostre = smoothstep(.0, .18, sk).mul(smoothstep(.62, .42, sk)), skan = mix(ostre.mul(1.5).add(.32), float(.95), smoothstep(1.6, 4.2, mz));
    const wys = wysokosc().toVar(), fz = fract(wys.mul(.55).sub(U.zegar.mul(.085))), fala = exp(fz.sub(.5).mul(fz.sub(.5)).mul(-900));
    const front = U.wejscie.mul(1.15).sub(wys).toVar(), jest = smoothstep(0, .012, front), zar = exp(max(front, 0).mul(-26)).mul(float(1).sub(smoothstep(.98, 1.0, U.wejscie)));
    const mig = float(.94).add(sin(U.zegar.mul(31)).mul(.02)).add(szumPaska(floor(U.zegar.mul(24))).mul(.05)), swiatla = step(.9, k.a);
    const slon = luminancjaWidocznosci(widocznoscSlonca3D(pozycjaWzglOka())).toVar(), moc = mix(float(1), 1.2, slon);
    const bryla = float(.028).add(max(N.z, 0).mul(.13)).add(max(dot(N.xy, vec2(.6, .5)), 0).mul(.17)).add(brzeg.mul(.50)).mul(mix(float(.55), 1.25, clamp(wys, 0, 1)));   // dół ciemniejszy, nadbudówka jaśniejsza — czytelna bryła z daleka
    const c = U.barwa.mul(bryla.mul(skan)).add(mix(U.barwa, vec3(1), .22).mul(ln.mul(.70))).add(U.barwa.mul(fala.mul(.5))).add(U.akcent.mul(swiatla.mul(.95).add(zar.mul(1.8)))).mul(moc).mul(mig).mul(jest);
    return vec4(c, slon.mul(.40).add(.34).mul(jest));
  })();
  return m;
}

/** SNOP z soczewki pod bryłę: stożek z promieniami i opadającym pyłem światła. uv.y — wzdłuż snopa, uv.x — dookoła. */
export function materialSnopa({ U }) {
  const m = swietlny(new THREE.MeshBasicNodeMaterial()); m.name = 'Propaganda / snop'; m.side = THREE.DoubleSide; const vOs = varyingProperty('vec2', 'vPrOs');
  m.positionNode = osadz(vOs);
  m.outputNode = Fn(() => {
    const w = uv(), V = normalize(pozycjaWzglOka().negate()), N = normalize(obroc(normalGeometry, vOs)), nv = abs(dot(N, V)), kat = w.x.mul(96), nr = floor(kat), f = fract(kat).sub(.5);
    const prom = exp(f.mul(f).mul(-26)).mul(szumPaska(nr).mul(.8).add(.2)).mul(float(.55).add(sin(U.zegar.mul(.7).add(nr.mul(2.4))).mul(.45)));
    const h = w.y, gas = float(1).sub(h).pow(1.7), pierz = fract(h.mul(2.2).sub(U.zegar.mul(.16))), fala = exp(pierz.sub(.5).mul(pierz.sub(.5)).mul(-240)).mul(.35);
    const slon = luminancjaWidocznosci(widocznoscSlonca3D(pozycjaWzglOka()));
    const c = U.barwa.mul(gas.mul(prom.mul(.42).add(.075)).add(fala.mul(gas).mul(.35))).mul(smoothstep(.0, .55, nv)).mul(mix(float(1), 1.35, slon)).mul(U.wejscie);
    return vec4(c, float(0));
  })();
  return m;
}

/** OBRĘCZ: napis z kroju propagandy i podziałka na walcu wokół hologramu. Atrybut `pole` — prostokąt znaku w atlasie, w = 0 → kreska podziałki. */
export function materialObreczy({ U, sdf, zasieg }) {
  const m = swietlny(new THREE.MeshBasicNodeMaterial()); m.name = 'Propaganda / obręcz'; m.side = THREE.DoubleSide; const vZ = varyingProperty('vec2', 'vObZ');
  m.positionNode = Fn(() => { const t = attribute('osadzenie', 'vec4'), a = t.w.sub(U.zegar.mul(.032)), os = vec2(cos(a), sin(a)).toVar(); vZ.assign(obroc(positionGeometry, os).xy); return obroc(positionGeometry, os).add(t.xyz); })();
  const T = texture(sdf, vec2(0));
  m.outputNode = Fn(() => {
    const w = attribute('pole', 'vec4'), znak = step(.5, w.w), zew = smoothstep(-.12, .12, dot(normalize(vZ), normalize(pozycjaWzglOka().negate()).xy)), g = float(0).toVar(); g.assign(max(fwidth(w.z), .0001));
    const d = float(.5).sub(T.sample(w.xy).level(0).r).mul(2 * zasieg), lit = clamp(float(.5).sub(d.div(g)), 0, 1);
    const slon = luminancjaWidocznosci(widocznoscSlonca3D(pozycjaWzglOka()));
    const k = mix(float(.5), lit, znak).mul(U.wejscie).mul(mix(float(1), 1.7, slon)).mul(mix(float(.20), 1, zew)).toVar();
    return vec4(mix(U.barwa.mul(.8), mix(U.akcent, vec3(1, .9, .74), .35).mul(1.15), znak).mul(k), slon.mul(.3).mul(k));
  })();
  return m;
}
