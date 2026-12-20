// Wspólny fragment nawierzchni ringu. Oznakowanie poziome i wyposażenie
// pomostów mieszczą się na jednej bryle na odcinek. xy w metrach, x wzdłuż
// drogi, y od jej osi. Wywoływać wewnątrz Fn fragmentu PRZED gałęziami.
import { If, abs, clamp, float, floor, fract, fwidth, length, max, min, mix, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { GRUNT as G } from './grunt.js';
import { haloHash12 } from '../haloRingTSL.js';

// Całka prostokątnego pasa na śladzie piksela, również dla kresek < 1 px.
function linia(d, szer, px) {
  const a = float(szer).mul(0.5).sub(abs(d));
  return clamp(a.div(px).add(0.5), 0, min(float(1), float(szer).div(px)));
}

// Periodyczna kreska odleglejsza niż rozdzielczość przechodzi w średnią.
function pasy(u, okres, szer, px) {
  const d = fract(u.div(okres).add(0.5)).sub(0.5).mul(okres);
  return mix(linia(d, szer, px), float(szer).div(okres), smoothstep(float(okres).mul(0.27), float(okres).mul(0.69), px));
}

const zlacze = k => step(0.5, k).mul(7).add(step(1.5, k).mul(6)).add(step(2.5, k).mul(8));

// Kruszywo zostaje też na skrzyżowaniach. Gaśnie poniżej rozdzielczości.
function ziarna(xy, fw) {
  const blisko = smoothstep(0.13, 0.63, max(fw.x, fw.y)).oneMinus();
  return haloHash12(floor(xy.mul(4.2))).sub(0.5).mul(blisko);
}

function asfalt(xy, fw, kolor, pas, odPasa, od, brzeg, trasa, drobiny) {
  const px = max(fw.x, fw.y).toVar();
  const slady = smoothstep(0.55, 2.4, fw.y).oneMinus().mul(smoothstep(0, 5, od)).toVar();
  const tor = abs(fract(odPasa.div(pas)).sub(0.5)).mul(pas).toVar();
  const koleiny = abs(tor.sub(0.82));
  const opony = smoothstep(0.03, fw.y.mul(0.35).add(0.51), koleiny).oneMinus().mul(slady).toVar();
  const olej = smoothstep(0, 0.84, tor).oneMinus().mul(slady);
  const laty = haloHash12(floor(xy.mul(vec2(0.081, 0.37))).add(21.3)).sub(0.5)
    .mul(smoothstep(0.9, 3.8, px).oneMinus());
  const pyl = haloHash12(floor(xy.mul(vec2(0.41, 2.3)))).sub(0.5)
    .mul(smoothstep(0.23, 1.15, px).oneMinus()).toVar();
  const nacisk = smoothstep(4, 17, od).oneMinus().mul(0.19).add(0.23);
  const ton = float(1.08).add(laty.mul(0.19)).add(pyl.mul(0.22)).add(drobiny.mul(0.48))
    .sub(opony.mul(nacisk)).add(olej.mul(0.12));
  // Poprzeczne szczeliny estakad, cień przy rancie jezdni i wpusty
  // deszczowe. Zamiast migotania szczelin zostaje średni ton żeliwa.
  const dylatacje = pasy(xy.x.add(6.7), 27, 0.18, fw.x).mul(trasa);
  const sciek = linia(brzeg.add(0.48), 0.62, fw.y).mul(slady);
  const wpust = pasy(xy.x.add(5.2), 21, 1.74, fw.x).mul(sciek).toVar();
  const kratka = pasy(xy.x, 0.21, 0.072, fw.x);
  const k = kolor.mul(ton).mul(float(1).sub(dylatacje.mul(0.77)).sub(sciek.mul(0.32)));
  return mix(k, vec3(0.116, 0.127, 0.13).mul(kratka.mul(0.85).add(0.08)), wpust);
}

export function nawierzchnia({ xy, z = float(0), rozmiar, normalna, typ, kolor, noc, ziarno }) {
  const fw = vec2(0).toVar();
  fw.assign(max(fwidth(xy), vec2(0.025)));
  const pion = float(0).toVar();
  pion.assign(max(fwidth(z), 0.025));
  const kod = floor(typ.add(0.5)).toVar();
  const wezly = floor(kod.div(16)).toVar();
  const rodzaj = kod.sub(wezly.mul(16)).toVar();
  const jest = id => step(abs(rodzaj.sub(id)), 0.1);
  const albedo = vec3(0).toVar(), emisja = vec3(0).toVar();
  albedo.assign(kolor);
  const gora = step(0.64, normalna.z).toVar();
  const r = rozmiar.mul(0.5).toVar(), ax = abs(xy).toVar();
  const cieply = vec3(1, 0.58, 0.27), zimny = vec3(0.42, 0.81, 1);
  const chodnik = vec3(0.31, 0.312, 0.285);

  If(rodzaj.equal(G.forum), () => {
    // W module 4,5 m są trzy szyby. Rolety i oświetlenie grupujemy
    // według sal, kolor odbitego nieba zmienia się od posadzki do sufitu.
    const u = xy.x.add(xy.y).toVar(), px = max(fw.x, fw.y).toVar();
    const daleko = smoothstep(0.77, 3.2, max(px, pion)).toVar();
    // Nawet stała po interpolacji perspektywicznej może różnić się o ULP.
    // Hasz ma dostawać jeden dokładnie całkowity adres na całą salę.
    const modul = floor(ziarno.mul(197).add(0.5)).toVar();
    const pokoj = floor(vec2(u.div(4.5), z.div(3.5))).add(modul).toVar();
    const sala = mix(haloHash12(pokoj), 0.5, daleko).toVar();
    const szyba = floor(vec2(u.div(1.5), z.div(3.5))).add(modul.mul(3));
    const zaluzje = mix(haloHash12(szyba), 0.5, smoothstep(0.25, 1.1, px)).toVar();
    const pionowe = max(pasy(u, 4.5, 0.21, px), pasy(u, 1.5, 0.065, px));
    const pietra = pasy(z, 3.5, 0.63, pion).toVar();
    const szyby = max(pionowe, pietra).oneMinus().toVar();
    const szklo = kolor.mul(smoothstep(0, 14, z).mul(0.62).add(0.53))
      .mul(sala.mul(0.58).add(zaluzje.mul(0.54)).add(0.57));
    const lustro = pasy(z.add(0.88), 3.5, 0.87, pion.add(0.56));
    const odbicie = vec3(0.085, 0.16, 0.21).mul(lustro).mul(zaluzje.add(0.31));
    const spoina = pasy(z, 3.5, 0.17, pion);
    const rama = mix(vec3(0.28, 0.41, 0.48), vec3(0.044, 0.083, 0.105), pietra)
      .add(vec3(0.51, 0.55, 0.57).mul(spoina));
    albedo.assign(mix(rama, szklo.add(odbicie), szyby));
    const aktywne = mix(smoothstep(0.47, 0.61, sala), 0.46, daleko);
    const swiatlo = mix(vec3(0.23, 0.71, 1), cieply, smoothstep(0.63, 0.92, haloHash12(pokoj.add(73))));
    const okna = zaluzje.mul(0.83).add(0.25).mul(aktywne).add(0.032).mul(szyby);
    const led = pasy(z.add(0.48), 7, 0.24, pion).mul(pasy(u, 4.5, 3.9, px));
    emisja.assign(swiatlo.mul(okna).add(zimny.mul(led.mul(1.65))).mul(0.55).mul(noc).mul(gora.oneMinus()));
  }).ElseIf(rodzaj.greaterThanEqual(G.dojazd), () => {
    // Pasy ruchu wg cityPlan/grunt/przekroje.js. Na wstędze aleja ma
    // węższy pas dzielący i po 6,5 m na chodniki (42 m łącznie).
    const aleja = jest(G.aleja), auto = jest(G.autostrada), lacz = jest(G.lacznica);
    const trasa = auto.add(lacz).toVar();
    const pas = float(3.5).add(auto.mul(0.25)).sub(jest(G.dojazd).mul(0.25)).toVar();
    const srodek = aleja.mul(3.5).add(auto.mul(1.5)).toVar();
    const skraj = r.y.sub(jest(G.dojazd).mul(3.5)).sub(jest(G.ulica).mul(5.5))
      .sub(aleja.mul(6.5)).sub(trasa.mul(0.65)).toVar();
    const brzeg = ax.y.sub(skraj).toVar();
    const b = floor(wezly.mul(0.25)).toVar();
    const a = wezly.sub(b.mul(4)).toVar();
    const od1 = r.x.add(xy.x).sub(zlacze(a)).add(step(a, 0.5).mul(1000));
    const od2 = r.x.sub(xy.x).sub(zlacze(b)).add(step(b, 0.5).mul(1000));
    const od = min(od1, od2).toVar();
    const poza = smoothstep(0, 3.8, od).toVar();
    const p = ax.y.sub(srodek).toVar();
    const odPasa = p.sub(0.25).sub(auto.mul(0.5)).toVar();
    const drobiny = ziarna(xy, fw).toVar();
    const jezdnia = asfalt(xy, fw, kolor, pas, odPasa, od, brzeg, trasa, drobiny);
    const naChodniku = smoothstep(fw.y.negate().mul(0.5), fw.y.mul(0.5), brzeg).mul(poza);
    const kraweznik = linia(brzeg, 0.4, fw.y).mul(poza);
    const plyty = max(pasy(xy.x, 2.4, 0.084, fw.x), pasy(brzeg, 1.8, 0.058, fw.y));
    const ton = haloHash12(floor(vec2(xy.x.div(2.4), brzeg.div(1.8)))).sub(0.5)
      .mul(smoothstep(0.45, 2, max(fw.x, fw.y)).oneMinus()).toVar();
    const odwodnienie = linia(brzeg.sub(0.59), 0.18, fw.y);
    const beton = chodnik.mul(float(1).add(ton.mul(0.2)).add(drobiny.mul(0.24))
      .sub(plyty.mul(0.55)).sub(odwodnienie.mul(0.66)));
    const k = mix(jezdnia, beton, naChodniku).toVar();
    const fuga = pasy(xy.x, 1.2, 0.073, fw.x);
    k.assign(mix(k, vec3(0.56, 0.55, 0.5).mul(float(1).sub(fuga.mul(0.68))), kraweznik));
    const dzielacy = smoothstep(fw.y.mul(-0.5), fw.y.mul(0.5), p.negate()).mul(poza).mul(aleja.add(auto));
    const darn = vec3(0.074, 0.146, 0.043).mul(float(1).add(drobiny.mul(0.53))
      .add(ton.mul(0.26)).sub(smoothstep(-1.3, 0, p).mul(0.36)));
    k.assign(mix(k, mix(vec3(0.25, 0.25, 0.24), darn, aleja), dzielacy));
    k.assign(mix(k, vec3(0.4, 0.39, 0.34), linia(p.add(0.21), 0.36, fw.y).mul(aleja).mul(poza)));
    // Linia na krawędzi i podwójna na osi. Łącznica jest jednokierunkowa.
    const os = linia(odPasa, 0.22, fw.y).mul(float(1).sub(lacz));
    const skrajna = linia(brzeg.add(0.77).add(auto.mul(2.48)).add(lacz.mul(0.44)), 0.25, fw.y);
    const przerywana = pasy(odPasa, pas, 0.2, fw.y).mul(pasy(xy.x, 11, 4, fw.x))
      .mul(step(1, p)).mul(step(brzeg, -1)).mul(float(1).sub(lacz));
    const pasyPieszych = linia(od.sub(3.5), 3.6, fw.x).mul(pasy(xy.y, 1.4, 0.7, fw.y))
      .mul(step(brzeg, -0.5)).mul(step(0.4, p));
    const farba = max(pasyPieszych, max(os, max(skrajna, przerywana)).mul(smoothstep(5.4, 6, od)));
    k.assign(mix(k, vec3(0.74, 0.7, 0.59), farba.mul(drobiny.mul(0.25).add(0.91))));
    albedo.assign(mix(vec3(0.16, 0.185, 0.196), k, gora));

    // Plamy latarń na asfalcie zostają po odcięciu słupków, z daleka
    // przechodzą w ciągły ślad. Główna trasa ma własny chłodny pas LED.
    const barwa = mix(cieply, zimny, trasa).toVar();
    const plama = pasy(xy.x, 42, 16, fw.x.add(19)).mul(float(1).sub(smoothstep(0, 17, abs(brzeg))));
    const sila = float(0.45).add(aleja.mul(0.33)).add(trasa.mul(0.32));
    const lampy = k.mul(plama.add(0.26)).mul(sila);
    const led = linia(brzeg.add(0.26), 0.48, fw.y).mul(trasa.mul(2.65).add(aleja.mul(0.52))).mul(poza);
    const oprawa = linia(brzeg.sub(1.7), 1.2, fw.y).mul(pasy(xy.x, 40, 1.2, fw.x)).mul(poza);
    emisja.assign(barwa.mul(lampy.add(led).add(oprawa.mul(4.5))).mul(gora).mul(noc));
  }).ElseIf(rodzaj.equal(G.kolej), () => {
    const lin = abs(ax.y.sub(r.y.mul(0.5))).toVar();
    const prowadnice = linia(lin.sub(1.22), 0.43, fw.y);
    const stopki = pasy(xy.x, 3.4, 0.85, fw.x).mul(step(lin, 1.9));
    albedo.assign(mix(kolor.mul(stopki.mul(0.45).add(0.58)), vec3(0.59, 0.68, 0.7), prowadnice.mul(gora)));
    emisja.assign(zimny.mul(linia(ax.y.sub(r.y).add(0.45), 0.6, fw.y)).mul(noc).mul(2.25));
  }).ElseIf(rodzaj.equal(G.fundament).or(rodzaj.equal(G.plac)).or(rodzaj.equal(G.nabrzeze)), () => {
    const spoiny = max(pasy(xy.x, 3.6, 0.094, fw.x), pasy(xy.y, 3.6, 0.094, fw.y));
    const kraw = r.sub(ax).toVar();
    const od = min(kraw.x, kraw.y).toVar();
    // Załamanie światła pod cokołem i przy murze oporowym.
    const styk = smoothstep(0, 1.25, od).mul(jest(G.fundament));
    const px = max(fw.x, fw.y).toVar();
    const sciana = pasy(z, 1.25, 0.12, pion).mul(-0.15).add(0.59);
    const ao = mix(sciana, float(0.97).sub(styk.mul(0.55)), gora);
    const pasek = linia(od.sub(0.48), 0.28, px).toVar();
    const rowek = linia(od.sub(1.08), 0.42, px).toVar();
    const ton = haloHash12(floor(xy.div(3.6))).sub(0.5).mul(smoothstep(0.5, 2.5, px).oneMinus());
    const kostka = max(pasy(xy.x, 1.2, 0.038, fw.x), pasy(xy.y, 1.2, 0.038, fw.y));
    const plyta = float(1).sub(spoiny.mul(0.41)).add(pasek.mul(0.32))
      .sub(kostka.mul(0.34)).add(ziarna(xy, fw).mul(0.21)).sub(rowek.mul(0.39)).add(ton.mul(0.21));
    albedo.assign(kolor.mul(ao).mul(plyta));
    const led = pasek.mul(jest(G.nabrzeze).mul(1.8).add(jest(G.plac).mul(0.38)));
    const punkt = rowek.mul(pasy(xy.x.add(xy.y), 8, 0.78, px)).mul(jest(G.plac));
    emisja.assign(cieply.mul(led.add(punkt.mul(2.5)).add(0.025)).mul(0.7).mul(gora).mul(noc));
  }).ElseIf(kod.equal(G.bryla + 16), () => {
    const listwy = mix(pasy(z, 0.105, 0.017, pion), pasy(xy.y, 0.105, 0.017, fw.y), gora);
    const uchwyt = linia(ax.x.sub(1.56), 0.095, fw.x);
    const deska = kolor.mul(listwy.mul(-0.74).add(ziarna(xy, fw).mul(0.13)).add(1));
    albedo.assign(mix(deska, vec3(0.076, 0.099, 0.113), uchwyt));
  }).ElseIf(rodzaj.equal(G.boisko), () => {
    const px = max(fw.x, fw.y);
    const obrys = max(ax.x.sub(r.x), ax.y.sub(r.y)).add(0.55);
    const obwod = min(abs(length(xy).sub(3)), abs(obrys));
    const lin = linia(min(ax.x, obwod), 0.17, px);
    albedo.assign(mix(kolor, vec3(0.73, 0.81, 0.84), lin));
    emisja.assign(zimny.mul(lin.mul(1.8).add(0.026)).mul(noc));
  }).ElseIf(rodzaj.equal(G.lampa), () => {
    emisja.assign(kolor.mul(noc.mul(2.52).add(0.24)));
  }).ElseIf(rodzaj.equal(G.szklo), () => {
    const ramy = max(pasy(xy.x, 4.5, 0.25, fw.x), pasy(xy.y, 6, 0.25, fw.y));
    albedo.assign(mix(kolor, vec3(0.35, 0.39, 0.4), ramy));
    emisja.assign(kolor.mul(ziarno.mul(0.5).add(0.18)).mul(noc));
  }).ElseIf(rodzaj.equal(G.trawa), () => {
    // Koszone kwatery mają wąski mineralny brzeg i plamy niższych roślin.
    const kraw = r.sub(ax).toVar();
    const d = min(kraw.x, kraw.y).toVar();
    const plamy = haloHash12(floor(xy.mul(0.84))).sub(0.5)
      .mul(smoothstep(0.42, 1.65, max(fw.x, fw.y)).oneMinus());
    const ton = float(0.94).add(plamy.mul(0.36)).add(ziarna(xy, fw).mul(0.54))
      .sub(smoothstep(0, 0.92, d).oneMinus().mul(0.35));
    const obwodka = linia(d, 0.52, max(fw.x, fw.y));
    albedo.assign(mix(vec3(0.115, 0.123, 0.105), mix(kolor.mul(ton), vec3(0.43, 0.426, 0.35), obwodka), gora));
    const odbicie = smoothstep(0, 3.8, d).oneMinus().mul(pasy(xy.x.add(xy.y), 8, 4, fw.x.add(3.8)));
    emisja.assign(albedo.mul(cieply).mul(odbicie.mul(0.31).add(0.046)).mul(gora).mul(noc));
  });
  return { albedo, emisja };
}
