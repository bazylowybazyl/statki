// Wypiek opisuje rozmieszczenie materiałów, wcięcia bryły i AO. Rysunki
// spoin, stolarki i wnętrz są w metrach, niezależnie od rozmiaru atlasu.
import {
  If, abs, clamp, cross, dot, float, floor, fract, fwidth, length, max, min, mix,
  pow, smoothstep, step, vec2, vec3
} from 'three/tsl';
import { haloHash12 } from '../haloRingTSL.js';
import skala from '../../ringStocznia/skalaTN.json' with { type: 'json' };

// Pokrycie piksela pasem na osi zero. Szerokość i ślad w tych samych jednostkach.
function pas(d, szer, px) {
  return clamp(float(szer).mul(0.5).sub(abs(d)).div(px).add(0.5), 0, min(1, float(szer).div(px)));
}
function siatka(p, szer, px) {
  const d = fract(p.add(0.5)).sub(0.5).toVar();
  return max(pas(d.x, szer, px.x), pas(d.y, szer, px.y));
}

// Miasto z policzonym światłem odbitym podaje trzy ostatnie: `przyziemie` — jasność muru przy samym gruncie (bez niego udaje
// też zasłonięcie nieba), `odsloniecie` — ile nieba widać w szybach, `slonce` — widoczność Słońca w ich błysku, z cieniem domów.
export function fasada(p, n, texel, dane, noc, oko, N, up, dzien, L, vis, przyziemie = null, odsloniecie = null, slonce = vis) {
  const ziarno = floor(dane.w.add(0.5)).div(1024).toVar(), blask = vec3(0).toVar();
  const albedo = texel.rgb.mul(ziarno.mul(0.22).add(0.86)).toVar();
  const lod = max(fwidth(p), vec3(0.012)).toVar();
  const skraj = pow(clamp(dot(N, oko), 0, 1).oneMinus(), 4).toVar();
  const odblask = pow(clamp(dot(N, L.add(oko).div(max(length(L.add(oko)), 0.001))), 0, 1), 56).mul(slonce).toVar();
  const ton = fract(ziarno.mul(5.83)).toVar();
  const obrobka = mix(vec3(0.38, 0.44, 0.5), vec3(0.64, 0.47, 0.28), smoothstep(0.64, 0.97, ton)).toVar();
  const akcent = mix(vec3(0.25, 0.78, 1), vec3(1, 0.49, 0.19), step(0.68, ton)).toVar();

  If(n.z.greaterThan(0.68), () => {
    // Taras: płytki z fazą, kasetony instalacyjne i ciemne ogniwa
    // pomiędzy chodnikami serwisowymi. Na grządkach znika podział płyt.
    const px = max(lod.x, lod.y).toVar();
    const blisko = smoothstep(0.44, 2.4, px).oneMinus().toVar();
    const ziel = smoothstep(0.012, 0.066, texel.g.sub(max(texel.r, texel.b))).toVar();
    const li = haloHash12(floor(p.xy.mul(4.5))).sub(0.5).mul(smoothstep(0.08, 0.38, px).oneMinus());
    const tonDachu = mix(vec3(0.45, 0.5, 0.55), vec3(0.66, 0.6, 0.5), ton);
    const q = p.xy.div(vec2(2.4, 1.6)).toVar(), fq = lod.xy.div(vec2(2.4, 1.6)).toVar();
    const fuga = siatka(q, 0.026, fq);
    const kant = siatka(q.add(0.035), 0.036, fq);
    const plyta = haloHash12(floor(q).add(ziarno.mul(267))).toVar();
    const pyl = haloHash12(floor(p.xy.mul(8))).sub(0.5).mul(smoothstep(0.08, 0.21, px).oneMinus());
    const relief = float(0.89).add(plyta.mul(0.19)).sub(fuga.mul(0.59)).add(kant.mul(0.22)).add(pyl.mul(0.17));
    const rozjasnienie = smoothstep(0.26, 0.58, texel.r).mul(0.54);
    const kamien = mix(albedo, tonDachu, rozjasnienie).mul(relief).toVar();
    const blok = q.div(4).toVar(), w = abs(fract(blok).sub(0.5)).toVar();
    const r = max(w.x, w.y).toVar();
    const panel = step(0.84, haloHash12(floor(blok).add(ziarno.mul(311))))
      .mul(smoothstep(0.35, 0.38, r).oneMinus()).mul(smoothstep(0.28, 0.42, texel.r))
      .mul(step(dane.y.sub(9), p.z));
    const ogniwo = siatka(q.mul(2), 0.046, fq.mul(2));
    const pasek = pas(r.sub(0.35), 0.021, px.div(7.5));
    const szklo = vec3(0.022, 0.071, 0.127).add(vec3(0.26, 0.36, 0.42).mul(ogniwo)).add(obrobka.mul(pasek));
    const trawa = texel.rgb.mul(vec3(0.68, 0.72, 0.58)).mul(li.mul(1.05).add(plyta.mul(0.15)).add(0.94));
    albedo.assign(mix(albedo, mix(mix(kamien, szklo, panel), trawa, ziel), blisko));
    blask.assign(vec3(0.6, 0.81, 1).mul(odblask).mul(panel.mul(0.76).add(0.095)).mul(ziel.oneMinus())
      .add(akcent.mul(noc).mul(panel.mul(pasek).mul(0.32).add(0.005)).mul(blisko)));
  }).ElseIf(n.z.greaterThan(-0.68), () => {
    // Współrzędne na płaszczyźnie konkretnej ściany. Również w narożniku
    // i na cofniętej loggii metr poziomy ma tę samą długość.
    const u = n.x.mul(p.y).sub(n.y.mul(p.x)).toVar();
    const szer = abs(n.x).mul(lod.y).add(abs(n.y).mul(lod.x)).max(0.012);
    const modul = vec2(skala.przeslo, skala.pietro);
    const uv = vec2(u, p.z).div(modul).toVar(), fw = vec2(szer, lod.z).div(modul).toVar();
    const px = max(fw.x, fw.y).toVar();
    const aa = smoothstep(0.26, 0.91, px).toVar(), blisko = aa.oneMinus().toVar();
    const f = fract(uv).toVar(), d = abs(f.sub(0.5)).toVar();
    const pokoj = floor(uv).add(ziarno.mul(171)).toVar();
    const los = haloHash12(pokoj).toVar();
    const skrzydlo = uv.x.mul(3).toVar();
    const szyba = haloHash12(vec2(floor(skrzydlo), pokoj.y)).toVar();
    const wejscie = smoothstep(3.2, 4.1, p.z).oneMinus().toVar();
    const handel = dane.z.mul(smoothstep(4, 15, p.z).oneMinus()).toVar();
    const ciag = smoothstep(0.07, 0.32, texel.a).toVar();
    const hala = smoothstep(0.62, 0.83, ziarno).toVar();
    const rygiel = pas(d.y.sub(0.5), float(0.223).sub(hala.mul(0.11)).sub(wejscie.mul(0.067)), fw.y);
    const filar = pas(d.x.sub(0.5), float(0.107).sub(ton.mul(0.081)), fw.x);
    const szpros = pas(fract(skrzydlo.add(0.5)).sub(0.5), 0.047, fw.x.mul(3));
    const okno = max(rygiel, filar).oneMinus().toVar();
    const szklo = mix(ciag.mul(okno), texel.a.mul(0.76), aa).toVar();
    const detal = smoothstep(0.087, 0.32, px).oneMinus().toVar();

    // Głębia widoczna za szybą przesuwa się ze zmianą kąta obserwacji.
    // Jeden pokój łączy trzy tafle. Roleta i oświetlenie mają osobny rytm.
    const cosinus = max(dot(oko, N), 0.29);
    const kier = vec2(dot(cross(up, N), oko), dot(up, oko)).div(cosinus).toVar();
    const wnetrze = f.sub(kier.mul(vec2(0.19, 0.265))).toVar();
    const glebia = max(abs(wnetrze.x.sub(0.5)), abs(wnetrze.y.sub(0.5)));
    const boczna = smoothstep(0.41, 0.49, glebia).toVar();
    const roleta = smoothstep(0.76, 0.98, los).mul(szyba.mul(0.47).add(0.46));
    const zaluzja = smoothstep(float(1).sub(roleta).sub(fw.y), float(1).sub(roleta).add(fw.y), f.y).toVar();
    const listewka = pas(fract(uv.y.mul(27)).sub(0.5), 0.36, fw.y.mul(27));
    const sufit = pas(wnetrze.y.sub(0.77), 0.053, fw.y).mul(pas(wnetrze.x.sub(0.5), 0.64, fw.x));
    // Dolna część wnęki: parapet i meble o różnych wysokościach.
    // Przedmioty za szkłem przesuwają się wolniej niż tylna ściana.
    const przod = f.sub(kier.mul(vec2(0.081, 0.11))).toVar();
    const mebel = pas(przod.x.sub(los.mul(0.64).add(0.18)), 0.37, fw.x)
      .mul(smoothstep(0.29, 0.32, przod.y.sub(los.mul(0.12))).oneMinus()).mul(detal);
    const zaslona = smoothstep(0.53, 0.72, los).mul(pas(f.x.sub(0.16), 0.18, fw.x)).mul(detal);
    const profil = smoothstep(0.51, 0.85, f.y).mul(0.38).add(0.58).sub(boczna.mul(0.28))
      .mul(float(1).sub(mebel.mul(0.78)).sub(zaslona.mul(0.19)));
    const jasnosc = profil.mul(los.mul(0.48).add(szyba.mul(0.33)).add(0.54));
    const witra = mix(vec3(0.01, 0.033, 0.071), vec3(0.054, 0.141, 0.149), ton).mul(jasnosc);
    const wn = mix(witra, obrobka.mul(listewka.mul(-0.26).add(0.61)), max(zaluzja, zaslona));
    const lum = smoothstep(0.12, 0.55, texel.g).mul(0.7).add(0.28);
    const plyty = mix(obrobka.mul(lum), texel.rgb, 0.26);
    const wneka = pas(f.y.sub(0.845), 0.087, fw.y).mul(0.59).add(pas(f.x.sub(0.085), 0.065, fw.x).mul(0.24));
    const laczenie = pas(f.y.sub(0.055), 0.041, fw.y);
    const rant = pas(f.y.sub(0.101), 0.038, fw.y);
    const pion = pas(f.x.sub(0.032), 0.04, fw.x).mul(step(0.63, ton)).mul(detal);
    const rama = obrobka.mul(float(0.89).sub(laczenie.mul(0.77)).add(rant.mul(0.64))).add(vec3(0.35, 0.15, 0.041).mul(pion));
    const front = mix(rama, mix(wn.mul(wneka.oneMinus()), obrobka.mul(0.65), szpros), okno);
    const spoina = siatka(uv.mul(2), 0.017, fw.mul(2));
    albedo.assign(mix(albedo, mix(plyty.mul(float(1).sub(spoina.mul(0.48))), front, ciag), blisko));
    const odGruntu = smoothstep(0.05, 9.5, p.z);
    albedo.mulAssign(przyziemie ? mix(przyziemie, 1, odGruntu) : odGruntu.mul(0.43).add(0.57));

    // Chłodne odbicie nieba i cieplejsze wnętrza. Krawędź odbicia przesuwa
    // się ciągle za całą ścianą, z delikatną zmianą kąta pomiędzy taflami.
    const nad = p.z.div(max(dane.y, 1)).toVar();
    const zarys = haloHash12(vec2(floor(u.div(12).sub(kier.x.mul(4))), floor(ziarno.mul(41))));
    const widok = nad.sub(kier.y.mul(0.23)).add(szyba.mul(0.031));
    const odbicie = smoothstep(0.04, 0.47, widok.sub(zarys.mul(0.32).mul(detal)));
    const barwa = mix(vec3(0.081, 0.151, 0.228), vec3(0.139, 0.168, 0.16), smoothstep(0.42, 0.74, ziarno));
    const niebo = barwa.mul(odbicie.mul(0.37).add(skraj.mul(0.89)).add(0.047))
      .mul(mix(szyba.mul(0.42).add(0.7), 0.91, aa)).mul(haloHash12(vec2(ziarno, 17)).mul(0.91).add(0.45));
    const refleks = niebo.mul(odsloniecie ? dzien.mul(odsloniecie) : dzien).add(vec3(1, 0.91, 0.73).mul(odblask).mul(1.44));
    const zar = mix(vec3(1, 0.459, 0.154), vec3(0.45, 0.79, 1),
      smoothstep(0.49, 0.94, mix(haloHash12(pokoj.add(72)), 0.5, aa).mul(0.74).add(ziarno.mul(0.48))));
    const prog = ziarno.mul(0.29).add(0.071).add(handel.mul(0.45)).add(wejscie.mul(0.12));
    const czynne = mix(step(haloHash12(pokoj.add(17)), prog), prog, aa);
    const lampa = mix(jasnosc.add(sufit.mul(2.1)).mul(zaluzja.mul(-0.78).add(1)), 0.78, aa);
    const swieci = zar.mul(lampa).mul(czynne).mul(noc.mul(1.11).add(dzien.mul(0.049)));
    const led = pas(f.y.sub(0.086), 0.047, fw.y).mul(handel.add(step(dane.y.sub(6.6), p.z).mul(step(68, dane.y))));
    blask.assign(refleks.add(swieci).mul(szklo).mul(szpros.mul(-0.94).add(1))
      .add(akcent.mul(led).mul(noc).mul(blisko).mul(1.36)));
  }).Else(() => {
    albedo.assign(vec3(0.17, 0.18, 0.19));
  });
  return { albedo, emisja: blask };
}
