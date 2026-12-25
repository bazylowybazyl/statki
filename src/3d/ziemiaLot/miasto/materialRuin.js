// Materiał ruin (TSL). Wierzchołek czyta czworokąty kwartału z bufora (`kwartaly.js`), a miejsce i odmianę egzemplarza z danych
// bloku (`miasto3D.js`). Beton, okna, ramy dalekich budynków i gruz rysuje piksel w metrach bryły, więc nic się nie rozciąga.
import { DoubleSide, MeshBasicNodeMaterial, NodeMaterial } from 'three/webgpu';
import { Discard, Fn, If, abs, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, frontFacing, instanceIndex, int, length, max, min, mix, normalize, sin, smoothstep, step, texture, uint, varyingProperty, vec2, vec3, vec4, vertexIndex } from 'three/tsl';
import { los } from './planTSL.js';
import { barwaNocy } from './swiatlaNocy.js';
import { PACZKA, R, SLOW, SPOD } from './kwartaly.js';

const cyfra = (a, i) => a.shiftRight(uint(i * 8)).bitAnd(uint(255));
const zeZnakiem = (a, i, bity) => int(a.shiftLeft(uint(32 - bity * (i + 1)))).shiftRight(uint(32 - bity));
const cienka = (x, pol, px) => smoothstep(pol.add(px), max(0, pol.sub(px)), abs(x));
/** Wzór drobniejszy od kilku pikseli gaśnie do średniej. */
const widac = (px, okres) => smoothstep(okres * 0.55, okres * 0.16, px);

const los2 = k => fract(sin(vec2(dot(k, vec2(127.1, 311.7)), dot(k, vec2(269.5, 183.3)))).mul(43758.5453));
/** Bryłki gruzu: vec4(szczelina 0…1, odcień, pochylenie ścianki x, y). Komórki Worleya, każda to jeden kamień. */
const kamienie = Fn(([q]) => {
  const k0 = floor(q).toVar(), f = q.sub(k0).toVar(), a = float(9).toVar(), b = float(9).toVar(), kto = vec2(0).toVar();
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const h = los2(k0.add(vec2(x, y))).toVar(), e = abs(vec2(x, y).add(h.mul(0.8).add(0.1)).sub(f)).toVar(), d = max(e.x.mul(h.x.mul(0.5).add(0.8)), e.y).add(e.x.add(e.y).mul(0.35)).toVar();
    const bliz = d.lessThan(a);
    b.assign(bliz.select(a, min(b, d))); kto.assign(bliz.select(h, kto)); a.assign(min(a, d));
  }
  return vec4(smoothstep(0.16, 0.02, b.sub(a)), kto.x, fract(kto.mul(7.3)).sub(0.5));
});

export const zmienneRuin = () => ({
  lok: varyingProperty('vec3', 'vRlok'), wzor: varyingProperty('vec3', 'vRwzor'), n: varyingProperty('vec3', 'vRn'), nb: varyingProperty('vec3', 'vRnb'),
  dane: varyingProperty('vec4', 'vRdane'), odm: varyingProperty('vec4', 'vRodm')
});

/** Wierzchołek: `B` = { sciany, bloki, dzielnice } (bufory), `lista` — pary (blok, paczka). Zwraca położenie w osiach E, N, Z. */
export function wierzcholekRuin(B, lista, v) {
  const para = lista.element(instanceIndex).toVar(), baza = para.y.mul(uint(PACZKA)).add(vertexIndex.shiftRight(uint(2))).mul(uint(SLOW)).toVar();
  const rog = baza.add(vertexIndex.bitAnd(uint(3)).mul(uint(2))).toVar(), a = B.sciany.element(rog).toVar(), b = B.sciany.element(rog.add(uint(1))).toVar();
  const nw = B.sciany.element(baza.add(uint(8))).toVar(), cw = B.sciany.element(baza.add(uint(9))).toVar(), k = para.x.mul(uint(3)).toVar();
  const b0 = B.bloki.element(k).toVar(), b1 = B.bloki.element(k.add(uint(1))).toVar(), b2 = B.bloki.element(k.add(uint(2))).toVar();
  const p = vec3(float(zeZnakiem(a, 0, 16)).div(256), float(zeZnakiem(a, 1, 16)).div(256), float(b.bitAnd(uint(65535))).div(64).sub(SPOD)).toVar();
  const nb = vec3(float(zeZnakiem(nw, 0, 8)), float(zeZnakiem(nw, 1, 8)), float(zeZnakiem(nw, 2, 8))).div(127).toVar();
  const c = vec2(float(zeZnakiem(cw, 0, 8)), float(zeZnakiem(cw, 1, 8))).toVar(), nr = cyfra(cw, 2).toVar(), wspolny = float(nr).greaterThan(254).toVar();
  // Każdy budynek ma w każdym kwartale inną wysokość i odcień. Gruz i estakady jadą po gruncie, budynek stoi pionowo.
  const h = los(int(nr), int(b1.z.mul(60000)), int(5)).toVar();
  const wys = wspolny.select(float(1), h.mul(h).mul(0.75).add(0.62)).toVar();
  const xy = p.xy.mul(b1.xy).toVar(), z = p.z.mul(p.z.greaterThan(0).select(wys, float(1))).toVar(), sk = cos(b0.w).toVar(), ss = sin(b0.w).toVar();
  const obr = q => vec2(q.x.mul(sk).sub(q.y.mul(ss)), q.x.mul(ss).add(q.y.mul(sk)));
  const poziom = obr(xy).toVar(), odn = wspolny.select(poziom, obr(c.mul(b1.xy))).toVar();
  const D = uint(b2.z).mul(uint(4)).toVar(), naLok = q => B.dzielnice.element(D.add(uint(1))).xyz.mul(q.x).add(B.dzielnice.element(D.add(uint(2))).xyz.mul(q.y)).add(B.dzielnice.element(D.add(uint(3))).xyz.mul(q.z));
  const lok = B.dzielnice.element(D).xyz.add(naLok(vec3(b0.xy.add(poziom), b0.z.add(z).add(dot(odn, b2.xy))))).toVar();
  if (v) {
    const n2 = obr(nb.xy.mul(vec2(b1.x.lessThan(0).select(float(-1), float(1)), 1)));
    v.lok.assign(lok);
    v.wzor.assign(vec3(p.xy.sub(c).mul(abs(b1.xy)), p.z));
    v.n.assign(naLok(vec3(n2, nb.z)).mul(b1.x.lessThan(0).select(float(-1), float(1))));
    v.nb.assign(nb);
    v.dane.assign(vec4(float(cyfra(nw, 3)), float(cyfra(b, 2)).div(255), float(cyfra(cw, 3)).div(255), los(int(nr), int(b1.z.mul(60000)), int(9))));
    v.odm.assign(vec4(b1.w, b1.z, float(nr), h));
  }
  return lok;
}

/**
 * `T` — plan (`planTSL.js`), `cien` — `utworzCienMiasta`, `u` — { sun, wys } w osiach lokalnych, `pogoda` — chmury i mgła sceny.
 * Oświetlenie i mgła wspólne z maszynami: `swiatloPowierzchni`. Światło wybuchów liczy wierzchołek (`pogoda.walka.wierzcholek`), bo ściany
 * zasłaniają się po kilka razy.
 */
export function swiatloPowierzchni({ lok, n, ao, barwa, zar = null, polysk = null }, u, cien, pogoda) {
  const d = length(lok.sub(vec3(0, 0, u.wys))).toVar(), sl = cien.probkuj(lok, n).mul(pogoda.cien(lok)).toVar();
  const sw = max(0, dot(n, u.sun)).mul(sl).mul(1.38).toVar();
  // Niebo z góry, ciepłe odbicie od jasnego pyłu z dołu.
  const niebo = mix(vec3(0.115, 0.1, 0.083), vec3(0.19, 0.215, 0.265), n.z.mul(0.5).add(0.5)).mul(ao);
  const odbite = vec3(0.21, 0.165, 0.115).mul(max(0, u.sun.z).mul(0.75).add(0.25)).mul(float(1).sub(abs(n.z)).mul(0.62).add(max(0, n.z.negate()).mul(0.8))).mul(ao);
  const dzien = smoothstep(-0.14, 0.18, u.sun.z).toVar();
  const kolor = barwa.mul(niebo.add(odbite).add(vec3(1.17, 0.99, 0.77).mul(sw))).toVar();
  if (polysk) kolor.addAssign(polysk(sl));
  // Pył wisi nisko: spód miasta blednie szybciej i cieplej niż dachy, a z wysoka powietrze jest czyste.
  const nisko = exp(max(0, lok.z).div(-420)).mul(0.6).toVar();
  const mgla = exp(d.mul(mix(nisko.mul(-1 / 26000).add(-1 / 21000), float(-1 / 110000), smoothstep(0, 9300, u.wys)))).oneMinus().mul(0.88).toVar();
  // Po zachodzie mgłę daje powietrze silnika, jak na gruncie. Bez niej bryły odcinają się od ziemi jak wycinanka.
  const zmierzch = pogoda.powietrze(normalize(lok.sub(vec3(0, 0, u.wys)))).mul(vec3(0.62, 0.76, 0.96));
  const wynik = mix(kolor.mul(barwaNocy(dzien)), mix(zmierzch, mix(vec3(0.42, 0.47, 0.55), vec3(0.5, 0.465, 0.41), nisko), dzien), mgla).toVar();
  // Dalekie dachy dostają poświatę mapy nocy razem z gruntem (`swiatla` w `gruntMiasta`).
  wynik.addAssign(vec3(1.1, 0.57, 0.24).mul(smoothstep(7000, 26000, d).mul(dzien.oneMinus()).mul(0.045)));
  wynik.addAssign(barwa.mul(u.swiatla.probkuj(lok, n)).mul(ao.mul(0.7).add(0.3)).mul(mgla.oneMinus()));
  if (zar) wynik.addAssign(zar.mul(mgla.oneMinus()));
  return pogoda.widok(lok, wynik, pogoda.walka?.bryla({ n, barwa: barwa.mul(ao.mul(0.6).add(0.4)), reszta: wynik, zWierzcholka: true }).mul(mgla.oneMinus()));
}

/** `zCieciem` — kwartały na granicy pokosu. Reszta miasta nie ma `Discard`, bo wyłącza on wczesny test głębi. */
export function materialRuin(B, lista, T, szum, cien, u, pogoda, zCieciem = false) {
  const v = zmienneRuin(), mat = new MeshBasicNodeMaterial({ toneMapped: false, side: DoubleSide });
  mat.name = 'Ziemia — ruiny' + (zCieciem ? ' na granicy pokosu' : ''); mat.forceSinglePass = true;
  mat.positionNode = Fn(() => { const lok = wierzcholekRuin(B, lista, v); pogoda.walka?.wierzcholek(lok); return lok; })();
  mat.colorNode = Fn(() => {
    const rodzaj = floor(v.dane.x.add(0.5)).toVar(), jest = (...r) => r.map(q => rodzaj.equal(q)).reduce((a, b) => a.or(b));
    // Numer po interpolacji to 2,9999…: bez zaokrąglenia hasz zmieniałby się co piksel.
    const nr = floor(v.odm.z.add(0.5)).toVar(), p = v.wzor.toVar(), lok = v.lok.toVar(), d = length(lok.sub(vec3(0, 0, u.wys))).toVar(), px = max(length(dFdx(p)), length(dFdy(p))).toVar();
    if (zCieciem) ciecie(v, T, szum, lok);
    const strona = frontFacing.select(float(1), float(-1)), n = normalize(v.n).mul(strona).toVar(), pion = abs(v.nb.z).lessThan(0.6).toVar();
    const wzdluz = mix(p.x, p.y, step(abs(v.nb.y), abs(v.nb.x))).toVar(), co = pion.select(vec2(wzdluz, p.z), p.xy).toVar(), z0 = v.odm.y.mul(17).add(nr.mul(0.37)).toVar();
    const s1 = texture(szum, co.div(43).add(z0)).toVar(), s2 = texture(szum, co.div(7.9).add(z0)).toVar(), s3 = texture(szum, co.div(1.45)).toVar(), smuga = texture(szum, vec2(wzdluz.div(5.3).add(z0), p.z.div(74))).toVar();
    const bliz = widac(px, 1.4).toVar(), ao = v.dane.y.toVar();
    // Beton: odcień budynku, plamy, zacieki pod krawędziami i drobne ziarno.
    const q = v.dane.w, odc = fract(q.mul(7.31)), beton = mix(vec3(0.22, 0.208, 0.19), vec3(0.4, 0.38, 0.345), odc).toVar();
    // Co któryś budynek ma resztki tynku, cegłę, biel albo sadzę po pożarze.
    beton.assign(mix(beton, mix(vec3(0.4, 0.31, 0.2), vec3(0.45, 0.39, 0.29), odc), step(0.5, q).mul(0.85)));
    beton.assign(mix(beton, mix(vec3(0.235, 0.15, 0.115), vec3(0.3, 0.205, 0.16), odc), step(0.74, q).mul(0.8)));
    beton.assign(mix(beton, vec3(0.5, 0.48, 0.44), step(0.84, q).mul(0.9)));
    beton.assign(mix(beton, vec3(0.105, 0.096, 0.088), step(0.91, q).mul(0.9)));
    beton.mulAssign(s1.g.mul(0.62).add(s2.r.mul(0.32)).add(0.5));
    // Konstrukcja pod elewacją to zawsze goły beton.
    beton.assign(mix(beton, vec3(0.32, 0.3, 0.268).mul(s1.g.mul(0.4).add(s2.r.mul(0.4)).add(0.6)), jest(R.SLUP, R.TRZON, R.PODLOGA, R.STROP).select(float(0.62), float(0))));
    beton.mulAssign(mix(1, s3.g.mul(0.36).add(0.82), bliz));
    beton.mulAssign(pion.select(float(1).sub(smoothstep(0.5, 0.78, smuga.g).mul(0.34)), float(1)));
    const barwa = beton.toVar();
    const pyl = vec3(0.315, 0.262, 0.2).mul(s2.g.mul(0.4).add(0.8)).toVar();

    If(jest(R.PODLOGA, R.DACH), () => {
      // Pył zebrał się płatami, gołe miejsca pokazują płytę.
      barwa.assign(mix(beton.mul(0.92), pyl, smoothstep(0.34, 0.66, s1.r.mul(0.6).add(s2.b.mul(0.4)))));
      If(jest(R.DACH), () => {
        // Papa, zapadnięte pola i kratownica stropu. Z daleka to dachy odróżniają się od ścian.
        const kom = floor(p.xy.div(6.9)).toVar(), dziura = step(0.8, los(kom.x, kom.y, nr.add(floor(v.odm.y.mul(900).add(0.5))))).mul(widac(px, 9));
        barwa.assign(mix(barwa, vec3(0.13, 0.122, 0.112).mul(s2.a.mul(0.7).add(0.65)), smoothstep(0.62, 0.42, s1.r).mul(0.75)));
        barwa.assign(mix(barwa, vec3(0.03, 0.028, 0.026), dziura.mul(0.8)));
        // Hala: świetliki w rzędach, zardzewiałe połacie i zapadnięte pola z wiązarami nad ciemnym wnętrzem.
        If(v.dane.z.greaterThan(0.5), () => {
          const pole = vec2(floor(p.xy.div(vec2(11, 5.5)))).toVar(), f = fract(p.xy.div(vec2(11, 5.5))).toVar(), h = los(pole.x, pole.y, nr.add(17)).toVar(), kepa = texture(szum, p.xy.div(83).add(z0)).r.toVar(), w = widac(px, 14).toVar();
          const zapad = step(h.mul(0.5).add(0.27), kepa).toVar(), swietlik = step(0.62, fract(pole.y.mul(0.25).add(0.1))).mul(step(abs(f.x.sub(0.5)), 0.36));
          const blacha = mix(vec3(0.22, 0.205, 0.185), vec3(0.2, 0.125, 0.085), smoothstep(0.42, 0.7, s1.b)).mul(s2.r.mul(0.5).add(0.72)).mul(mix(1, step(0.16, fract(p.x.div(0.92))).mul(0.12).add(0.88), widac(px, 0.9)));
          const wiazar = max(cienka(f.x.sub(0.5), float(0.035), px.div(11)), cienka(fract(p.y.div(1.83).add(p.x.div(5.5))).sub(0.5), float(0.07), px.div(1.8)).mul(widac(px, 1.8)).mul(0.7));
          barwa.assign(mix(blacha, vec3(0.045, 0.05, 0.055), swietlik.mul(w).mul(0.75)));
          barwa.assign(mix(barwa, mix(vec3(0.032, 0.029, 0.027), vec3(0.16, 0.1, 0.07), wiazar), zapad.mul(w)));
          barwa.assign(mix(barwa, pyl, smoothstep(0.55, 0.8, s1.r).mul(0.5).mul(zapad.oneMinus())));
        });
      });
    }).ElseIf(jest(R.STROP), () => { barwa.mulAssign(0.72); })
      .ElseIf(jest(R.TRZON), () => {
        // Styki deskowania, na każdej kondygnacji ciemny otwór drzwi windy.
        const f = p.z.div(3.8), otwor = step(abs(fract(wzdluz.div(4.2)).sub(0.5)), 0.17).mul(step(fract(f), 0.6)).mul(step(0.3, los(floor(wzdluz.div(4.2)), floor(f), nr)));
        barwa.mulAssign(float(1).sub(cienka(fract(p.z.div(1.27)).sub(0.5), float(0.012), px.mul(0.8)).mul(0.3).mul(bliz)));
        barwa.assign(mix(barwa, vec3(0.02, 0.019, 0.018), otwor.mul(widac(px, 3))));
      }).ElseIf(jest(R.USYP), () => {
        // Usypisko: bryłki w dwóch skalach z ciemnymi szczelinami, z daleka plamy szumu. Rzeźbę daje pochylenie normalnej.
        const h = q => texture(szum, q.div(17)).b.mul(3.4).add(texture(szum, q.div(5.7)).r.mul(1.5)), e = 0.4;
        const g = vec2(h(p.xy.add(vec2(e, 0))).sub(h(p.xy.sub(vec2(e, 0)))), h(p.xy.add(vec2(0, e))).sub(h(p.xy.sub(vec2(0, e))))).div(2 * e).mul(widac(px, 5)).toVar();
        const k1 = vec4(0, 0.5, 0, 0).toVar(), k2 = vec4(0, 0.5, 0, 0).toVar(), w1 = widac(px, 1.8).toVar(), w2 = widac(px, 0.5).toVar();
        If(w1.greaterThan(0.01), () => { k1.assign(kamienie(co.div(1.5).add(s1.rb.mul(0.9)))); });
        If(w2.greaterThan(0.01), () => { k2.assign(kamienie(co.div(0.4).add(s2.rb.mul(0.7)))); });
        const pochyl = clamp(g.mul(0.3), -0.5, 0.5).add(k1.zw.mul(0.55).mul(w1)).add(k2.zw.mul(0.6).mul(w2)).toVar();
        n.assign(normalize(n.sub(pion.select(vec3(pochyl.x.mul(0.6), pochyl.x.mul(0.6), pochyl.y), vec3(pochyl, 0)))));
        // Ciemne szczeliny i jasne odłamki w trzech skalach. Drobniejsze gasną, gdy są mniejsze niż kilka pikseli.
        const t1 = texture(szum, p.xy.div(31)).toVar(), t2 = texture(szum, p.xy.div(5.7)).toVar();
        const szczel = smoothstep(0.42, 0.24, t2.r).mul(widac(px, 5)).mul(0.35).add(k1.x.mul(w1).mul(0.8)).add(k2.x.mul(w2).mul(0.55)).toVar();
        const odlam = smoothstep(0.6, 0.74, t2.a).mul(widac(px, 4)).mul(0.5).add(step(0.78, k1.y).mul(w1).mul(0.9)).add(k2.y.sub(0.5).mul(w2).mul(0.7)).toVar();
        barwa.assign(mix(vec3(0.17, 0.15, 0.127), vec3(0.29, 0.262, 0.225), t1.r.mul(0.7).add(s2.r.mul(0.5)).sub(0.08)).mul(float(1).sub(min(szczel, 1).mul(0.62))));
        barwa.assign(mix(barwa, vec3(0.4, 0.375, 0.33), clamp(odlam, 0, 1).mul(0.6)));
        // Z daleka hałda ma plamy po kilkadziesiąt metrów: ceglany pył, sadzę i jasny beton.
        const plama = texture(szum, p.xy.div(71).add(z0)).toVar();
        barwa.mulAssign(mix(0.66, 1.22, smoothstep(0.3, 0.68, plama.g)));
        barwa.assign(mix(barwa, vec3(0.21, 0.14, 0.105), smoothstep(0.58, 0.74, plama.r).mul(0.5)));
        barwa.assign(mix(barwa, vec3(0.17, 0.092, 0.06), smoothstep(0.66, 0.74, s2.g).mul(0.4)));
        barwa.assign(mix(barwa, pyl, smoothstep(0.55, 0.85, t1.g).mul(0.5)));
        // Cienki brzeg usypiska przechodzi w ziemię podwórza.
        barwa.assign(mix(vec3(0.265, 0.236, 0.2).mul(s2.g.mul(0.3).add(0.85)), barwa, smoothstep(0.05, 1.1, p.z)));
      }).ElseIf(jest(R.PLYTA), () => {
        // Kawałek stropu: spękany, ze śladami kruszywa i przyklejoną posadzką.
        const rysa = cienka(s2.b.sub(0.5), float(0.02), px.mul(0.05)).mul(widac(px, 0.6)), kr = smoothstep(0.5, 0.7, s3.r.mul(0.6).add(s3.a.mul(0.4))).mul(widac(px, 0.35));
        barwa.assign(mix(vec3(0.3, 0.282, 0.252), vec3(0.37, 0.345, 0.305), s2.g).mul(s1.r.mul(0.5).add(0.7)).mul(float(1).sub(rysa.mul(0.55))).mul(float(1).sub(kr.mul(0.3))));
        barwa.assign(mix(barwa, vec3(0.22, 0.15, 0.115), step(0.62, s1.a).mul(0.35)));
        barwa.assign(mix(barwa, pyl, smoothstep(0.5, 0.75, s2.g).mul(max(n.z, 0)).mul(0.5)));
      }).ElseIf(jest(R.STAL), () => { barwa.assign(vec3(0.1, 0.055, 0.036)); })
      .ElseIf(jest(R.SZYBA), () => { barwa.assign(mix(vec3(0.016, 0.018, 0.022), vec3(0.1, 0.105, 0.1), smoothstep(0.35, 0.7, s2.g))); })
      .ElseIf(jest(R.JEZDNIA), () => {
        barwa.assign(mix(vec3(0.115, 0.112, 0.11).mul(s2.g.mul(0.6).add(0.7)), pyl, smoothstep(0.36, 0.6, s1.r.mul(0.7).add(s2.b.mul(0.3)))));
        const os = min(abs(p.y), abs(abs(p.y).sub(6)));
        barwa.assign(mix(barwa, vec3(0.45, 0.43, 0.38), cienka(os, float(0.12), px).mul(step(0.4, fract(p.x.div(11)))).mul(0.4).mul(widac(px, 1.6))));
      }).ElseIf(jest(R.FASADA), () => {
        // Średni plan: te same okna co w geometrii z bliska. Parametr niesie wzór elewacji.
        const f = fract(p.z.div(3.8)).toVar(), wst = v.dane.z.greaterThan(0.25).and(v.dane.z.lessThan(0.75)), pas = wst.select(float(6.9), float(3.45)), a = fract(wzdluz.div(pas)).sub(0.5).toVar();
        const okno = cienka(f.sub(0.53), float(0.255), px.div(3.8)).mul(cienka(a, float(wst.select(float(0.4), float(0.33))), px.div(pas))).toVar();
        const cale = step(0.7, los(floor(wzdluz.div(pas)), floor(p.z.div(3.8)), nr.add(60)));
        const glab = mix(vec3(0.02, 0.019, 0.018), vec3(0.075, 0.08, 0.082), cale);
        barwa.assign(mix(barwa, glab, mix(0.36, okno, widac(px, 2.6))));
      }).ElseIf(jest(R.SZKIELET), () => {
        // Daleki plan: ściana złożona z ram, stropów i resztek elewacji (udział w parametrze).
        const f = fract(p.z.div(3.8)).toVar(), a = fract(wzdluz.div(6.9)).sub(0.5).toVar(), kom = vec2(floor(wzdluz.div(6.9)), floor(p.z.div(3.8))).toVar();
        const strop = smoothstep(0.8, 0.86, f), slup = cienka(a, float(0.07), px.div(6.9)), rama = max(strop, slup).toVar();
        const pokr = texture(szum, kom.div(vec2(21, 34)).add(z0)).toVar(), stoi = step(pokr.g.mul(0.7).add(pokr.b.mul(0.3)), v.dane.z.mul(0.62).add(0.19)).mul(step(0.03, v.dane.z)).toVar();
        const okno = cienka(f.sub(0.5), float(0.25), px.div(3.8)).mul(cienka(abs(a).sub(0.25), float(0.17), px.div(6.9)));
        const wnetrze = mix(vec3(0.028, 0.026, 0.024), vec3(0.15, 0.13, 0.105), smoothstep(0.4, 0.02, f)).toVar();
        const szkiel = mix(wnetrze, beton, rama), fas = mix(beton, vec3(0.03, 0.03, 0.03), okno);
        const srednia = mix(beton.mul(0.42), beton.mul(0.72), v.dane.z);
        barwa.assign(mix(srednia, mix(szkiel, fas, stoi), widac(px, 4.6)));
      });
    // Podnóże zasypane pyłem.
    barwa.assign(mix(barwa, pyl, smoothstep(5.5, 0, p.z.add(s1.r.mul(7)).sub(1.5)).mul(pion.select(float(0.7), float(0.25)))));
    // Niżej między budynkami jest mniej nieba.
    ao.mulAssign(mix(1, smoothstep(-6, 42, p.z).mul(0.45).add(0.55), pion.select(float(1), float(0.7))));
    return swiatloPowierzchni({ lok, n, ao, barwa }, u, cien, pogoda);
  })();
  return mat;
}
/** Skoszony pas odcina ruiny równo do czoła maszyny, a fundamenty pokazuje tylko za nim. Flaga bloku: 1 ruiny, 2 fundamenty. */
function ciecie(v, T, szum, lok) {
  If(v.odm.x.greaterThan(0.5), () => {
    // Brzeg rwie się w kawały wielkości pokoju, a przy czole im wyżej, tym więcej brakuje.
    const rw = texture(szum, v.wzor.xy.div(47).add(v.wzor.z.div(61))).r.sub(0.5).mul(26).add(texture(szum, v.wzor.xy.div(13).add(v.wzor.z.div(17))).g.sub(0.5).mul(7)).toVar();
    const ruina = v.odm.x.lessThan(1.5), P = T.naPlan(lok.add(vec3(rw.mul(0.25), rw.mul(0.2), 0))), m = T.pokos(P, ruina.select(max(0, v.wzor.z).mul(0.42).add(rw), float(0))).z;
    Discard(v.odm.x.lessThan(1.5).select(m.greaterThan(0.5), m.lessThan(0.5)));
  });
}
/** Ta sama siatka w mapie cienia `nr`. */
export function materialCieniaRuin(B, lista, T, szum, cien, nr) {
  const v = zmienneRuin(), mat = new NodeMaterial(), z = varyingProperty('float', 'vRcien');
  mat.name = 'Ziemia — cień ruin ' + nr; mat.side = DoubleSide; mat.forceSinglePass = true; mat.lights = false; mat.fog = false;
  mat.vertexNode = Fn(() => { const r = cien.rzut(nr, wierzcholekRuin(B, lista, v)); z.assign(r.wartosc); return r.clip; })();
  mat.fragmentNode = Fn(() => { ciecie(v, T, szum, v.lok); return vec4(z, 0, 0, 1); })();
  return mat;
}
