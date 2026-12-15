import * as THREE from 'three/webgpu';
import {
  Fn, abs, atan, cameraProjectionMatrixInverse, cameraWorldMatrix, clamp, cos, dot, exp, float,
  floor, fract, ivec2, ivec3, length, max, min, mix, normalize, positionGeometry, pow, reflect,
  sin, smoothstep, sqrt, texture3D, textureLoad, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';
import { cloudNoiseTexture } from '../../src/3d/planetGen/planetGenNoise3D.js';
import { LAS, DALEKI_LAS, RUMOSZ, cienPokrycia, poszycie, rumosz } from './roslinnosc.js';
import { faktura } from './podloze.js';
import { mapaPasm, swiatloPasm } from './pasma.js';
import { chmury3D, cienChmur, lokalneChmury, mapaPogody, POGODA, ustawPowloke } from './chmury.js';
import { AMPLITUDY, BRZEG, DOLINA, N, OSIE, SKALE, TAU, UDZIAL_DETALU, fract as ulamek, pierscienie, zasieg } from './pole.js';

import { If, Loop, dFdx, dFdy } from 'three/tsl';
import { GRAN, KATY, PASY, PROBEK_MIN, PROBEK_PELNA, PASMO, OKRES, WZMOCNIENIE,
  kierunek, GRANIE, SZCZYT, LUK, PION } from './pole.js';

const jedenMinus = x => float(1).sub(x);
// Odstęp wierzchołków siatki [m] w odległości `odleglosc` od osi kamery i waga oktawy o komórce
// `l` w kształcie siatki: te same wzory co pole.js (odstepSiatki, wagaOktawy).
const odstepSiatki = (odleglosc, u) => max(odleglosc.add(u.start).mul(u.log).div(PASY), odleglosc.mul(TAU / KATY));
const wagaSiatki = (l, odstep) => smoothstep(odstep.mul(PROBEK_MIN), odstep.mul(PROBEK_PELNA), float(l));
// Grań |g| zaokrąglona na szerokość `e` (w jednostkach g) i jej pochodna po g.
const gran = (g, e) => sqrt(g.mul(g).add(e.mul(e)).add(LUK * LUK));
const sat = x => clamp(x, 0, 1);
const moc = (x, n) => pow(sat(x), n);
const wektor = () => uniform(new THREE.Vector3());
const odbij = (a, i) => {
  const os = vec3(...OSIE[i]);
  return a.sub(os.mul(dot(a, os).mul(2)));
};
const lokalnaFaza = (u, delta, i) => u.faza[i].add(odbij(delta, i).div(SKALE[i]));
const adresOktawy = (u, delta, i) => lokalnaFaza(u, delta, i).add(u.wezel[i]);
const profil = a => float(SZCZYT + 0.027).sub(a).mul(PION);
const pochodnaGrani = (g, a) => g.div(a).mul(PION);

function tekstury(p) {
  const pola = new THREE.DataTexture(p.mapa, p.w, p.h, THREE.RGBAFormat, THREE.FloatType);
  const odcinki = new THREE.DataTexture(p.rzeki, p.w, p.h);
  const szum = new THREE.Data3DTexture(p.noise, N, N, N);
  szum.format = THREE.RGBAFormat;
  for (const t of [pola, odcinki, szum]) t.needsUpdate = true;
  const chmury = cloudNoiseTexture();
  return { pola, odcinki, szum, chmury, fronty: mapaPogody(chmury), pasma: mapaPasm(p) };
}

function odlegloscRzeki(tex, xy, adres) {
  const cell = floor(xy.add(0.5)).toVar();
  const brzeg = float(1).toVar();
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const start = cell.add(vec2(a, b));
    const kod = floor(textureLoad(tex, adres(start)).mul(255).add(0.5)).toVar();
    const dir = kod.xy.sub(1), od = xy.sub(start);
    const t = sat(dot(od, dir).div(max(dot(dir, dir), 1))).toVar();
    const koniec = floor(kod.w.div(16));
    const styczna = mix(kod.w.sub(koniec.mul(16)).sub(7), float(7).sub(koniec), t).div(7);
    const luk = styczna.add(sin(t.mul(TAU)).mul(0.2)).mul(t).mul(jedenMinus(t));
    const delta = od.sub(dir.mul(t)).add(vec2(dir.y, dir.x.negate()).mul(luk));
    brzeg.assign(min(brzeg, kod.z.greaterThan(0).select(length(delta).sub(kod.z.mul(0.001)), 1)));
  }
  return brzeg;
}

// Odpowiednik szum() z pole.js dla pokrycia terenu.
function plamaRoslin(tex, wsp, wezel) {
  const c = floor(wsp).add(wezel).toVar(), f = fract(wsp).toVar();
  const t = f.mul(f).mul(vec3(3).sub(f.mul(2))).toVar();
  const sciana = dz => texture3D(tex, ivec3(c.add(vec3(0, 0, dz))).bitAnd(ivec3(N - 1))).setSampler(false).toVar();
  const a = sciana(0), b = sciana(1);
  const v = mix(a, b, t.z).toVar();
  return mix(mix(v.x, v.y, t.x), mix(v.z, v.w, t.x), t.y);
}

// Lustro stok() z pole.js. Każdy z czterech węzłów wnosi t⁴·(g·r),
// a pochodna to t⁴·g − 8t³·(g·r)·r. Zasięg jądra kończy się
// przed ścianą przeciwległą. Na styku czworościanów nie ma załamania.
function rzezbaStoku(tex, wsp, wezel, tylkoWysokosc = false) {
  const q = wsp.mul(0.5).add(dot(wsp, vec3(1 / 6))).toVar();
  const c = floor(q).add(wezel.mul(0.5)).add(dot(wezel, vec3(1)).div(6).round()).toVar();
  const f = fract(q).toVar();
  const r = f.sub(dot(f, vec3(1 / 6))).toVar();
  const g = vec3(f.x.greaterThanEqual(f.y).select(1, 0), f.y.greaterThanEqual(f.z).select(1, 0),
    f.z.greaterThan(f.x).select(1, 0)).toVar();
  const h = vec3(1).sub(g.zxy);
  const i = min(g, h).toVar(), j = max(g, h).toVar();
  const rog = (p, od) => {
    const a = ivec3(c.add(p)).mul(ivec3(13, 19, 23)).bitAnd(ivec3(N - 1));
    const kier = texture3D(tex, a).setSampler(false).xyz.mul(2).sub(1).toVar();
    const d = dot(kier, od).toVar(), t = max(0, float(0.5).sub(dot(od, od))).toVar();
    if (tylkoWysokosc) return d.mul(t.pow2().pow2());
    return vec4(kier.mul(t).sub(od.mul(d.mul(8))).mul(0.5), d.mul(t)).mul(t.mul(t).mul(t));
  };
  return rog(vec3(0), r).add(rog(i, r.sub(i).add(1 / 6).toVar()))
    .add(rog(j, r.sub(j).add(1 / 3).toVar())).add(rog(vec3(1), r.sub(0.5).toVar())).mul(WZMOCNIENIE).toVar();
}

// Widoczność słońca za grzbietem. W wierzchołku porównujemy profil
// czterech największych skal po obu stronach, z tym samym wygładzeniem.
// Pomiędzy próbkami przybliżamy spadek mapy bazowej lokalną styczną.
function cienGor(u, tex, dir, przes, odstep, pasmo, drobne, profilTu, dx, dy) {
  const cien = float(0).toVar();
  const sun = u.E.mul(u.sun.x).add(u.N.mul(u.sun.y)).add(u.Z.mul(u.sun.z)).toVar();
  const mu = dot(sun, dir).toVar();
  If(pasmo.greaterThan(0.12).and(mu.greaterThan(0)).and(mu.lessThan(0.86)).and(odstep.lessThan(3600)), () => {
    const kier = normalize(sun.sub(dir.mul(mu))).toVar();
    const wzrost = mu.div(sqrt(max(0.01, jedenMinus(mu.pow2())))).sub(dot(kier, u.E).mul(dx)).sub(dot(kier, u.N).mul(dy));
    const d = float(210).toVar(), horyzont = float(-1).toVar();
    Loop(6, () => {
      const obok = przes.add(kier.mul(d)).toVar();
      const profilTam = float(0).toVar();
      for (let i = 0; i < PASMO; i++) {
        const n = rzezbaStoku(tex.szum, lokalnaFaza(u, obok, i), u.wezel[i], true).mul(kierunek(i));
        const z = i < GRANIE ? profil(gran(float(SZCZYT).sub(n), odstep.mul(GRAN / SKALE[i]))) : n;
        profilTam.addAssign(z.mul(wagaSiatki(SKALE[i], odstep)).mul(AMPLITUDY[i])
          .mul(mix(pasmo, drobne, UDZIAL_DETALU[i])));
      }
      const kat = profilTam.sub(profilTu).div(d);
      horyzont.assign(max(horyzont, kat));
      d.mulAssign(2);
    });
    cien.assign(smoothstep(-0.02, 0.095, horyzont.sub(wzrost))
      .mul(smoothstep(0.12, 0.28, pasmo)).mul(jedenMinus(smoothstep(0.68, 0.86, mu)))
      .mul(jedenMinus(smoothstep(1200, 3600, odstep))));
  });
  return cien;
}

function grunt(p, tex, u, v) {
  const R = p.R;
  return Fn(() => {
    const geo = positionGeometry;
    const odleglosc = exp(geo.z.mul(u.log)).sub(1).mul(u.start).toVar();
    const kat = odleglosc.div(R);
    // R*(cos(kąt)-1) wprost zerowałoby krzywiznę w promieniu ponad kilometra.
    const z = sin(kat.mul(0.5)).pow2().mul(-2 * R);
    const lokalne = vec3(geo.xy.mul(sin(kat).mul(R)), z).toVar();
    const przes = u.E.mul(lokalne.x).add(u.N.mul(lokalne.y)).add(u.Z.mul(lokalne.z)).toVar();
    const dir = u.Z.add(przes.div(R)).toVar();
    const lon = atan(dir.z, dir.x.negate().add(1e-12)), lat = atan(dir.y, length(dir.xz));
    const geoXY = vec2(lon.div(TAU), lat.div(Math.PI).add(0.5)).mul(vec2(p.w, p.h)).sub(0.5);
    // Lokalna różnica współrzędnych (w komórkach). Blisko stóp omijamy odejmowanie
    // niemal równych kątów w f32. Na biegunach zostaje dokładny rzut sferyczny.
    const xy0 = u.cell.xy;
    const krok = Math.PI * R / p.h;
    const dxy = lokalne.xy.div(vec2(u.cell.z, 1).mul(krok));
    const geoDelta = geoXY.sub(floor(xy0));
    const delta = vec2(geoDelta.x.sub(floor(geoDelta.x.div(p.w).add(0.5)).mul(p.w)), geoDelta.y);
    const xy = mix(fract(xy0).add(dxy), delta,
      smoothstep(u.cell.z.mul(600), u.cell.z.mul(1800), odleglosc)).toVar();
    const adres = a => {
      const c = a.add(floor(xy0));
      return ivec2(c.x.sub(floor(c.x.div(p.w)).mul(p.w)), clamp(c.y, 0, p.h - 1));
    };
    const ij = floor(xy).toVar(), f = fract(xy).toVar();
    const czytaj = (x, y) => textureLoad(tex.pola, adres(ij.add(vec2(x, y)))).toVar();
    const a = czytaj(0, 0), b = czytaj(1, 0), c = czytaj(0, 1), d = czytaj(1, 1);
    const pole = mix(mix(a, b, f.x), mix(c, d, f.x), f.y).toVar();
    const rzeka = odlegloscRzeki(tex.odcinki, xy, adres);
    const brzeg = smoothstep(0, BRZEG, rzeka).toVar();
    // Siatka ślizga się pod kamerą, więc oktawa wchodzi do kształtu dopiero, gdy na jej
    // komórkę przypada dość wierzchołków; grań jest zaokrąglona na szerokość GRAN odstępów.
    // Resztę rzeźby niesie światło liczone w pikselu (krajobraz).
    const odstep = odstepSiatki(odleglosc, u).toVar();
    const dolina = smoothstep(0, DOLINA, rzeka).toVar();
    const skalisty = smoothstep(400, 2900, pole.x).toVar();
    const pasmo = pole.w.mul(0.22).add(0.036).add(skalisty.mul(0.82)).mul(smoothstep(-60, 780, pole.x)).mul(dolina).toVar();
    const drobne = pole.w.mul(0.66).add(0.27).mul(smoothstep(-12, 72, pole.x)).mul(brzeg).toVar();
    const relief = float(0).toVar(), nachylenie = vec3(0).toVar();
    const stokPasma = vec3(0).toVar(), profilTu = float(0).toVar();
    for (let i = 0; i < SKALE.length; i++) {
      const l = SKALE[i];
      If(odstep.lessThan(l / PROBEK_MIN), () => {
        const w = wagaSiatki(l, odstep).mul(AMPLITUDY[i]).mul(mix(pasmo, drobne, UDZIAL_DETALU[i])).toVar();
        const q = lokalnaFaza(u, przes, i);
        const n = rzezbaStoku(tex.szum, q, u.wezel[i]).mul(kierunek(i));
        if (i >= GRANIE) {
          relief.addAssign(n.w.mul(w));
          nachylenie.addAssign(odbij(n.xyz, i).mul(w).div(l));
          return;
        }
        const g = float(SZCZYT).sub(n.w).toVar();
        const a = gran(g, odstep.mul(GRAN / l)).toVar();
        relief.addAssign(profil(a).mul(w));
        nachylenie.addAssign(odbij(n.xyz, i).mul(w).div(l).mul(pochodnaGrani(g, a)));
      });
      if (i === PASMO - 1) profilTu.assign(relief);
      if (l === 752) stokPasma.assign(nachylenie);
    }
    const wciecie = jedenMinus(dolina).mul(min(max(0, pole.x).mul(0.22), skalisty.mul(275).add(38)))
      .add(jedenMinus(brzeg).mul(12));
    const h = pole.x.add(relief).sub(wciecie).toVar();
    const dx = mix(b.x.sub(a.x), d.x.sub(c.x), f.y).div(krok).div(max(0.06, length(dir.xz)));
    const dy = mix(c.x.sub(a.x), d.x.sub(b.x), f.x).div(krok);
    const n0 = lokalne.div(R).add(vec3(0, 0, 1));
    const spadek = vec3(dot(nachylenie, u.E), dot(nachylenie, u.N), dot(nachylenie, u.Z)).add(vec3(dx, dy, 0));
    v.warunki.assign(vec4(h, pole.yz, rzeka));
    v.norm.assign(normalize(n0.sub(spadek.sub(n0.mul(dot(n0, spadek))))));
    v.delta.assign(przes);
    v.siatka.assign(vec3(odleglosc, pasmo, drobne));
    v.pasmo.assign(vec4(stokPasma, pole.x));
    v.cien.assign(cienGor(u, tex, dir, przes, odstep, pasmo, drobne, profilTu, dx, dy));
    const pos = lokalne.add(n0.mul(max(0, h))).sub(vec3(0, 0, u.baza));
    v.pos.assign(pos);
    return pos;
  })();
}

function atmosfera(ray, u) {
  const s = dot(ray, u.sun);
  const blask = moc(s, 7).mul(0.55).add(moc(s, 90).mul(0.4));
  const zenit = mix(vec3(0.38, 0.60, 0.89), vec3(0.012, 0.083, 0.29), pow(sat(ray.z), 0.31));
  const zachod = jedenMinus(smoothstep(-0.035, 0.31, u.sun.z)).mul(jedenMinus(smoothstep(0, 0.63, ray.z)));
  const niebo = mix(zenit, vec3(0.94, 0.34, 0.13), zachod);
  const noc = mix(vec3(0.011, 0.023, 0.055), vec3(0.001, 0.003, 0.009), sat(ray.z));
  return mix(noc, niebo.add(vec3(1.3, 0.71, 0.31).mul(blask)), smoothstep(-0.25, 0.24, u.sun.z));
}

function krajobraz(p, tex, u, v, korony, grupy, podstawa) {
  return Fn(() => {
    const h = v.warunki.x, temp = v.warunki.y, wilg = v.warunki.z, rzeka = v.warunki.w;
    const droga = v.pos.sub(vec3(0, 0, u.wys)).toVar(), dystans = length(droga).toVar();
    const ray = normalize(droga), dir = u.Z.add(v.delta.div(p.R)).toVar();
    const pion = normalize(vec3(dot(dir, u.E), dot(dir, u.N), dot(dir, u.Z))).toVar();
    const slonce = dot(pion, u.sun), dzien = smoothstep(-0.14, 0.18, slonce);
    const atlas = (i, skala, ruch = 0) => {
      const q = adresOktawy(u, v.delta, i + 1).div(N).mul(skala);
      return texture3D(tex.chmury, q.add(vec3(ruch, 0, 0)), float(0)).toVar();
    };
    const region = atlas(0, 2), pole = atlas(4, 3), skala = atlas(8, 3);
    const zwir = atlas(12, 9), pyl = atlas(13, 64);
    const detal = (n, l) => mix(0.5, n, jedenMinus(smoothstep(l * 80, l * 380, dystans)));
    const plamy = region.a.sub(0.5).mul(0.55).add(detal(pole.r, 500).sub(0.47).mul(0.52))
      .add(detal(skala.a, 46).sub(0.5).mul(0.28));
    const mikro = detal(skala.g, 20).sub(0.5).mul(0.8).add(detal(zwir.g, 1.4).sub(0.5))
      .add(detal(pyl.b, 0.1).sub(0.5).mul(0.86)).toVar();
    const szorstkosc = mikro.mul(0.12).add(plamy).toVar();
    // Rzeźba, której siatka nie niesie w kształcie, wchodzi do światła w pikselu: te same
    // oktawy, fazy i wagi co w wierzchołku, wygaszane dopiero rozmiarem piksela na gruncie.
    // Kształt i światło dają razem pełną rzeźbę na każdej odległości i nie zależą od tego,
    // gdzie akurat leżą wierzchołki. Pochodne ekranu liczone przed gałęziami.
    const dx = dFdx(v.delta).toVar(), dy = dFdy(v.delta).toVar();
    const piksel = max(length(dx), length(dy)).toVar();
    const rozrzut = float(0).toVar();
    rozrzut.assign(abs(dFdx(h)).add(abs(dFdy(h))));
    const odstep = odstepSiatki(v.siatka.x, u).toVar();
    const szlif = vec3(0).toVar();
    for (let i = 0; i < SKALE.length; i++) {
      const l = SKALE[i];
      const wSiatki = wagaSiatki(l, odstep).toVar();
      const wPiksela = max(wSiatki, wagaSiatki(l, piksel)).toVar();
      If(wPiksela.mul(jedenMinus(wSiatki)).greaterThan(0.004), () => {
        const q = lokalnaFaza(u, v.delta, i);
        const w = mix(v.siatka.y, v.siatka.z, UDZIAL_DETALU[i]);
        const n = rzezbaStoku(tex.szum, q, u.wezel[i]).mul(kierunek(i));
        if (i >= GRANIE) {
          szlif.addAssign(odbij(n.xyz, i).mul(wPiksela.sub(wSiatki)).mul(AMPLITUDY[i] / l).mul(w));
          return;
        }
        const g = float(SZCZYT).sub(n.w).toVar();
        const ostra = pochodnaGrani(g, gran(g, piksel.mul(GRAN / l))).mul(wPiksela);
        const wKsztalcie = pochodnaGrani(g, gran(g, odstep.mul(GRAN / l))).mul(wSiatki);
        szlif.addAssign(odbij(n.xyz, i).mul(ostra.sub(wKsztalcie)).mul(AMPLITUDY[i] / l).mul(w));
      });
    }
    const nierownosci = vec3(dot(szlif, u.E), dot(szlif, u.N), dot(szlif, u.Z)).toVar();
    const ksztalt = normalize(v.norm).toVar();
    const normalna = normalize(ksztalt.div(max(dot(ksztalt, pion), 0.08))
      .sub(nierownosci.sub(pion.mul(dot(pion, nierownosci))))).toVar();
    const stok = jedenMinus(dot(normalna, pion)).toVar();
    const stokPasma = length(v.pasmo.xyz.sub(dir.mul(dot(dir, v.pasmo.xyz)))).toVar();
    const suchosc = jedenMinus(smoothstep(0.14, 0.52, wilg.add(szorstkosc.mul(0.55))));
    // Drzewa biorą dokładnie to samo pole zwarcia. W miarę oddalania zostają
    // grupy koron, a na końcu średni udział lasu wynikający z wilgotności.
    const las = smoothstep(0.30, 0.83, wilg).toVar();
    const podszyt = float(1).toVar(), trawa = float(1).toVar(), siano = float(0.5).toVar();
    If(piksel.lessThan(2800).and(h.greaterThan(0)), () => {
      const plama = i => mix(0.5, plamaRoslin(tex.szum, lokalnaFaza(u, v.delta, i), u.wezel[i]),
        jedenMinus(smoothstep(SKALE[i] * 0.22, SKALE[i] * 0.86, piksel)));
      // Rozkład identyczny ze zwarcie(). Kiedy piksel obejmuje wiele drzew,
      // łagodniejszy próg zachowuje udział koron i prześwitów.
      const rejon = plama(2).sub(0.5).mul(0.54).add(plama(3).sub(0.5).mul(0.33)).sub(plama(4).sub(0.5).mul(0.26));
      const kepa = plama(7).toVar();
      const grupa = plama(5).mul(0.55).add(plama(6).mul(0.30)).add(kepa.mul(0.15));
      const filtr = smoothstep(19, 245, piksel).mul(0.125);
      const maska = smoothstep(float(0.45).sub(filtr), filtr.add(0.64), grupa.add(rejon).add(wilg.sub(0.5).mul(0.47)));
      las.assign(mix(maska, las, smoothstep(700, 2800, piksel)));
      siano.assign(kepa.mul(0.6).add(plama(8).mul(0.4)));
      const kepy = atlas(6, 5);
      trawa.assign(mix(kepy.r.sub(0.48).mul(0.86).add(1), 1, smoothstep(13, 69, piksel)));
      If(piksel.lessThan(23), () => {
        const q = adresOktawy(u, v.delta, 8).mul(11 / N);
        const sun = u.E.mul(u.sun.x).add(u.N.mul(u.sun.y)).add(u.Z.mul(u.sun.z));
        const korona = texture3D(tex.chmury, q, float(0)).toVar();
        const cien = texture3D(tex.chmury, q.add(odbij(sun, 8).mul(3.2 * 11 / (N * SKALE[8]))), float(0));
        const swiatlo = korona.g.sub(cien.g).mul(2.17).add(kepy.g.sub(0.48).mul(1.12)).add(1);
        podszyt.assign(mix(clamp(swiatlo, 0.31, 1.85), 1, smoothstep(3, 23, piksel)));
        const runo = atlas(10, 7);
        trawa.mulAssign(mix(runo.g.sub(0.48).mul(1.16).add(1), 1, smoothstep(0.55, 3.5, piksel)));
      });
    });
    const laka = mix(vec3(0.212, 0.165, 0.052), vec3(0.05, 0.135, 0.026),
      smoothstep(0.25, 0.65, wilg.add(plamy.mul(0.92)).add(mikro.mul(0.24)).sub(siano.sub(0.5).mul(0.91)))).mul(trawa);
    const korona = mix(vec3(0.043, 0.094, 0.017), vec3(0.009, 0.047, 0.023), sat(wilg.add(plamy))).mul(podszyt);
    const step = mix(mix(laka, korona, las), vec3(0.53, 0.32, 0.142), suchosc.mul(jedenMinus(las.mul(0.68))));
    const zielen = mix(vec3(0.045, 0.158, 0.055), step, smoothstep(0.005, 0.085, rzeka.add(plamy.mul(0.17))));
    // Temperatura z mapy uwzględnia już wysokość sprzed wypiętrzenia.
    // Na stromych ścianach śnieg osuwa się bez względu na temperaturę.
    const baza = v.pasmo.w.sub(max(0, v.pasmo.w.sub(1250)).mul(0.35 / 1.35));
    const klimat = temp.sub(h.sub(baza).mul(0.00016)).sub(szorstkosc.mul(0.68)).toVar();
    const sciana = stokPasma.mul(0.78).add(sqrt(max(0, stok.mul(2))).mul(0.22)).toVar();
    const { nachylenie, ton, plyty } = faktura(u, v, dir, dx, dy, piksel, adresOktawy, odbij);
    const odsloniety = sciana.add(plyty.mul(0.104)).add(ton.mul(0.14)).toVar();
    const snieg = jedenMinus(smoothstep(0.024, 0.093, klimat.add(ton.mul(0.075))))
      .mul(jedenMinus(smoothstep(0.20, 0.54, odsloniety))).toVar();
    const wysoko = jedenMinus(smoothstep(0.13, 0.34, klimat)).toVar();
    const glazy = max(smoothstep(0.18, 0.55, odsloniety.add(szorstkosc.mul(0.58))), wysoko).toVar();
    const kamien = mix(vec3(0.055, 0.064, 0.079), vec3(0.264, 0.204, 0.154),
      smoothstep(-0.3, 0.44, szorstkosc.mul(1.7).sub(plyty.mul(0.29)).add(ton.mul(0.3)).add(0.08)));
    const przeswit = smoothstep(0.16, 0.55, plyty.mul(0.46).sub(ton.mul(0.67)).sub(mikro.mul(0.56)));
    const gleba = mix(vec3(0.19, 0.115, 0.056), vec3(0.068, 0.046, 0.021), sat(wilg.mul(0.59).add(las.mul(0.44))));
    const darn = mix(zielen, gleba, przeswit.mul(jedenMinus(suchosc)).mul(0.85));
    const kosowka = mix(darn, vec3(0.128, 0.111, 0.048), jedenMinus(smoothstep(0.24, 0.41, klimat)).mul(0.82));
    const pokrywaLasu = las.mul(smoothstep(0.34, 0.48, temp.sub(h.sub(baza).mul(0.00016))))
      .mul(smoothstep(0.17, 0.42, wilg)).mul(smoothstep(380, 4200, dystans));
    const glebaPodLasem = mix(mix(kosowka, kamien, glazy), korona, pokrywaLasu.mul(0.86));
    const skaly = mix(glebaPodLasem, vec3(0.76, 0.83, 0.93), snieg);
    const nurt = rzeka.add(pole.r.sub(0.47).mul(0.008)).add(detal(skala.a, 46).sub(0.5).mul(0.003));
    const piasek = smoothstep(1, 18, min(h, nurt.mul(15500)).add(mikro.mul(4)));
    const twardosc = mix(float(0.34), glazy.mul(0.64).add(0.58), piasek).mul(jedenMinus(snieg.mul(0.79))).toVar();
    const albedo = mix(vec3(0.48, 0.37, 0.22), skaly, piasek)
      .mul(clamp(ton.mul(twardosc).mul(1.36).add(szorstkosc.mul(0.7)).add(mikro.mul(0.22)).add(1), 0.19, 1.94)).toVar();
    normalna.assign(normalize(normalna.sub(nachylenie.sub(pion.mul(dot(nachylenie, pion))).mul(twardosc))));
    const cien = cienChmur(tex, u, p.R * 0.001, dir, max(0, h).mul(0.001), slonce);
    const dal = smoothstep(30000, 180000, dystans).mul(0.53)
      .add(smoothstep(110000, 1200000, dystans).mul(0.47)).mul(smoothstep(22000, 55000, u.wys)).mul(u.relief).toVar();
    const pasma = swiatloPasm(p, tex, u, dir, piksel, slonce, dal, normalna, h);
    const bezposrednie = mix(max(0, dot(normalna, u.sun)), pasma.swiatlo, dal);
    const osw = bezposrednie.mul(cien).mul(1.38).mul(jedenMinus(v.cien.mul(0.94)));
    const wypelnienie = vec3(0.127, 0.173, 0.248).mul(jedenMinus(sat(stok).mul(0.42)));
    const pokrycie = float(0).toVar();
    If(u.wys.lessThan(LAS), () => { pokrycie.assign(korony.probkuj(v.pos)); });
    If(u.wys.lessThan(DALEKI_LAS), () => { pokrycie.assign(max(pokrycie, grupy.probkuj(v.pos))); });
    If(u.wys.lessThan(RUMOSZ), () => { pokrycie.assign(max(pokrycie, podstawa.probkuj(v.pos))); });
    // Duży piksel obejmuje śnieg i wychodnie skalne na tej samej grani.
    const czapa = jedenMinus(smoothstep(-0.15, 0.14, klimat)).mul(pasma.snieg)
      .mul(jedenMinus(smoothstep(0.12, 0.49, odsloniety)));
    const skalne = mix(glebaPodLasem, vec3(0.59, 0.615, 0.68), czapa).toVar();
    const odbicie = dot(skalne, vec3(0.27, 0.62, 0.11));
    const barwa = mix(albedo, mix(skalne, odbicie.mul(vec3(1.14, 0.98, 0.93)), 0.29), dal);
    const niebo = wypelnienie.mul(mix(vec3(1), vec3(0.76, 0.74, 0.91).mul(pasma.otoczenie), dal));
    const zachod = jedenMinus(smoothstep(0.015, 0.43, slonce)).mul(dal);
    const promien = mix(vec3(1.17, 0.99, 0.77), vec3(1.51, 0.79, 0.50), zachod);
    const grunt = barwa.mul(niebo.add(promien.mul(osw))).mul(jedenMinus(pokrycie.mul(0.82)));
    // Po wzmocnieniu cienia zbocza brzeg może przecinać piksel. Wyznacz
    // udział wody w tym pikselu z przedziału wysokości, bez przesuwania brzegu.
    const filtr = min(95, rozrzut.mul(0.60)).mul(dal);
    const morze = jedenMinus(smoothstep(float(-0.6).sub(filtr), filtr.add(0.2), h));
    const woda = max(morze, jedenMinus(smoothstep(-0.0004, 0.0004, nurt)));
    const glebia = mix(vec3(0.009, 0.175, 0.177), vec3(0.002, 0.018, 0.061),
      smoothstep(0, 325, max(h.negate(), nurt.mul(-5500))).add(plamy.mul(0.25)).clamp(0, 1));
    const fale = atlas(10, 4, u.czas.mul(0.009)).rgb.sub(0.5).mul(0.28)
      .add(atlas(12, 8, u.czas.mul(-0.06)).rgb.sub(0.5).mul(jedenMinus(smoothstep(50, 900, dystans))).mul(0.32));
    const lustro = normalize(pion.add(fale.mul(jedenMinus(smoothstep(2000, 200000, dystans)))));
    const polysk = dot(reflect(ray, lustro), u.sun);
    const fresnel = moc(dot(ray, lustro).add(1), 4);
    const plycizna = smoothstep(-3, 0, min(h, nurt.mul(17500)));
    const ocean = mix(glebia, vec3(0.003, 0.015, 0.043), dal.mul(0.61))
      .mul(slonce.max(0).mul(0.9).add(0.44)).mul(cien)
      .add(vec3(0.36, 0.51, 0.68).mul(fresnel))
      .add(vec3(1, 0.84, 0.62).mul(mix(moc(polysk, 210).mul(2), moc(polysk, 58).mul(0.14), dal)));
    const warstwa = mix(grunt, ocean.add(vec3(0.06, 0.068, 0.045).mul(plycizna).mul(jedenMinus(dal))), woda);
    const brzask = mix(vec3(0.018, 0.084, 0.195), vec3(0.26, 0.53, 1.04), moc(dot(ray, pion).add(1), 2));
    const limb = moc(dot(ray, pion).add(1), 3);
    const wysokosc = smoothstep(0, 6200, h).toVar();
    const powietrze = jedenMinus(wysokosc.mul(0.61)).mul(smoothstep(-0.20, 0.52, slonce));
    const zamglenie = vec3(0.019, 0.026, 0.057).mul(powietrze).mul(dal);
    const orbita = warstwa.mul(jedenMinus(dal.mul(0.14))).add(zamglenie).mul(dzien)
      .add(brzask.mul(limb.mul(mix(1.1, 0.55, dal)).add(0.06)).mul(dzien));
    const gestosc = mix(1 / 20500, 1 / 155000, smoothstep(0, 9300, u.wys))
      .mul(mix(0.24, 1, smoothstep(0.31, 0.99, length(ray.xy))));
    const mglawica = jedenMinus(exp(dystans.negate().mul(gestosc)));
    const dol = mix(warstwa.mul(mix(vec3(0.034, 0.067, 0.129), vec3(1), dzien)),
      atmosfera(ray, u).mul(vec3(0.62, 0.76, 0.96)), mglawica.mul(0.86));
    const ziemia = mix(dol, orbita, smoothstep(2500, 85000, u.wys));
    return linearDoSrgb(acesGry(max(vec3(0), chmury3D(tex, u, p.R * 0.001, ray, dystans.mul(0.001), ziemia))));
  })();
}

function tlo(p, tex, u) {
  const mat = new THREE.MeshBasicNodeMaterial({ depthWrite: false, depthTest: true, toneMapped: false });
  const ekran = varyingProperty('vec2', 'vEkran');
  mat.vertexNode = Fn(() => {
    ekran.assign(positionGeometry.xy);
    return vec4(positionGeometry.xy, 1, 1);
  })();
  mat.colorNode = Fn(() => {
    const lokalny = cameraProjectionMatrixInverse.mul(vec4(ekran, 1, 1)).xyz;
    const ray = normalize(cameraWorldMatrix.mul(vec4(lokalny, 0)).xyz).toVar();
    const kosmos = smoothstep(4000, 95000, u.wys);
    const r = u.wys.add(u.baza).add(p.R);
    const minR = length(ray.xy).mul(r);
    const brzeg = exp(max(0, minR.sub(p.R)).mul(-1 / 46500)).mul(smoothstep(-0.01, 0.07, ray.z.negate()));
    const nad = normalize(vec3(0, 0, 1).sub(ray.mul(ray.z)).add(vec3(1e-6, 0, 0)));
    const blue = vec3(0.105, 0.4, 1.04).mul(brzeg).mul(smoothstep(-0.24, 0.27, dot(nad, u.sun)));
    const smuga = moc(dot(ray, u.sun), 1600).mul(3.5).add(smoothstep(0.99994, 0.99998, dot(ray, u.sun)).mul(40));
    const swiat = u.E.mul(ray.x).add(u.N.mul(ray.y)).add(u.Z.mul(ray.z)).toVar();
    const gw = swiat.mul(720), kom = floor(gw);
    const hash = fract(sin(dot(kom, vec3(113.5, 37.93, 93.17))).mul(43758.5));
    const gwiazdy = smoothstep(0.983, 1, hash).mul(jedenMinus(smoothstep(0.05, 0.46, length(fract(gw).sub(0.5)))));
    const czern = vec3(0.001, 0.002, 0.005).add(vec3(0.51, 0.66, 0.91).mul(gwiazdy));
    const gwiazdyNoca = gwiazdy.mul(jedenMinus(smoothstep(-0.27, -0.05, u.sun.z))).mul(smoothstep(-0.04, 0.3, ray.z));
    const niebo = mix(atmosfera(ray, u).add(gwiazdyNoca), czern.add(blue), kosmos).add(vec3(1, 0.85, 0.67).mul(smuga));
    return linearDoSrgb(acesGry(chmury3D(tex, u, p.R * 0.001, ray, float(p.R * 0.01), niebo)));
  })();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  // Głębia gruntu odrzuca przykryte piksele przed kosztownym marszem po niebie.
  mesh.renderOrder = 10;
  return mesh;
}

export function scenaPlanety(p, czasPogody = null, zeSdf = false, zmianaChmur = null, buki = null, kamera = null) {
  if (zmianaChmur && (typeof zmianaChmur.gestosc !== 'function' || typeof zmianaChmur.przecina !== 'function')) {
    throw new TypeError('Zmiana chmur wymaga funkcji gestosc i przecina.');
  }
  const tex = tekstury(p);
  tex.zmianaChmur = zmianaChmur;
  const u = { kamera, Z: wektor(), E: wektor(), N: wektor(), sun: wektor(), cell: wektor(), faza: SKALE.map(wektor),
    wezel: SKALE.map(wektor),
    czas: uniform(0), wys: uniform(1), baza: uniform(0), start: uniform(1), log: uniform(1), obloki: uniform(1),
    pogoda: uniform(new THREE.Vector4(0, 0, 0, 0)), powloka: uniform(new THREE.Vector4()),
    oszczedne: uniform(0), rzadkie: uniform(0), relief: uniform(1) };
  if (zeSdf) tex.sdf = lokalneChmury(tex, u, p.R * 0.001);
  const v = { pos: varyingProperty('vec3', 'vLok'), norm: varyingProperty('vec3', 'vNorm'),
    delta: varyingProperty('vec3', 'vDelta'), warunki: varyingProperty('vec4', 'vWarunki'),
    siatka: varyingProperty('vec3', 'vSiatka'), pasmo: varyingProperty('vec4', 'vPasmo'),
    cien: varyingProperty('float', 'vCienGor') };
  const { pozycje, indeks } = pierscienie(KATY, PASY);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pozycje, 3));
  geo.setIndex(new THREE.BufferAttribute(indeks, 1));
  const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  mat.positionNode = grunt(p, tex, u, v);
  const korony = cienPokrycia(u, LAS), grupy = cienPokrycia(u, DALEKI_LAS), podstawa = cienPokrycia(u, RUMOSZ);
  mat.colorNode = krajobraz(p, tex, u, v, korony, grupy, podstawa);
  const kula = new THREE.Mesh(geo, mat);
  kula.frustumCulled = false;
  const scena = new THREE.Scene();
  const cienRoslin = lok => {
    const dir = normalize(u.Z.add(u.E.mul(lok.x.div(p.R))).add(u.N.mul(lok.y.div(p.R))));
    return cienChmur(tex, u, p.R * 0.001, dir, max(0, lok.z.add(u.baza)).mul(0.001), u.sun.z);
  };
  const pogoda = {
    cien: cienRoslin,
    widok(lok, barwa) {
      const droga = lok.sub(vec3(0, 0, u.wys)).toVar();
      const d = length(droga).toVar();
      const kolor = chmury3D(tex, u, p.R * 0.001, droga.div(max(0.001, d)), d.mul(0.001), barwa, true);
      return linearDoSrgb(acesGry(max(vec3(0), kolor)));
    }
  };
  const drzewa = buki && poszycie(p, u, buki, pogoda, korony);
  const zagajniki = buki && poszycie(p, u, buki, pogoda, grupy, 'daleko');
  const kepy = poszycie(p, u, null, pogoda, korony, 'daleko');
  const trawa = poszycie(p, u, null, pogoda, korony);
  const runo = poszycie(p, u, null, pogoda, korony, 'runo');
  const odlamy = rumosz(p, u, pogoda, podstawa, korony);
  scena.add(kula, tlo(p, tex, u), kepy.mesh, trawa.mesh);
  if (drzewa) scena.add(drzewa.mesh, zagajniki.mesh);
  scena.add(odlamy.mesh, runo.mesh);
  if (drzewa) scena.add(...drzewa.modele);

  function ustaw(lon, lat, wys, s, sun, czas, chmury, typ = 0) {
    u.Z.value.set(s.x, s.y, s.z).multiplyScalar(1 / p.R);
    u.E.value.set(Math.sin(lon), 0, Math.cos(lon));
    u.N.value.crossVectors(u.Z.value, u.E.value);
    u.sun.value.set(u.E.value.dot(sun), u.N.value.dot(sun), u.Z.value.dot(sun));
    u.cell.value.set(ulamek(lon / TAU) * p.w - 0.5, (lat / Math.PI + 0.5) * p.h - 0.5, Math.max(Math.cos(lat), 0.00001));
    for (let i = 0; i < SKALE.length; i++) {
      const l = OKRES * SKALE[i];
      const os = OSIE[i], t = 2 * (s.x * os[0] + s.y * os[1] + s.z * os[2]);
      // We float32 dodanie ruchu o centymetr do pełnej fazy pasma
      // zaokrąglałoby grunt schodkami. Część całkowita trafia dopiero
      // do adresu texela. Wielokrotność 6 jest całkowita także po skosie.
      const k = 6;
      const faza = u.faza[i].value.set(ulamek((s.x - t * os[0]) / l) * OKRES,
        ulamek((s.y - t * os[1]) / l) * OKRES, ulamek((s.z - t * os[2]) / l) * OKRES);
      const wezel = u.wezel[i].value.copy(faza).divideScalar(k).round().multiplyScalar(k);
      faza.sub(wezel);
    }
    u.wys.value = wys;
    // Podstawa kamery: grunt wygładzony w skali jej wysokości (lot.js), bez niej pełna rzeźba.
    const baza = s.baza ?? s.h;
    u.baza.value = baza;
    u.start.value = wys * 0.12;
    u.log.value = Math.log1p(zasieg(p.R, wys) / u.start.value);
    u.czas.value = czasPogody ?? czas;
    u.obloki.value = chmury;
    u.pogoda.value.fromArray(POGODA[typ].wagi);
    ustawPowloke(u.powloka.value, p.R, wys + baza);
    const las = drzewa?.ustaw(lon, lat, wys, s) ?? true;
    const dal = zagajniki?.ustaw(lon, lat, wys, s) ?? true;
    const laka = kepy.ustaw(lon, lat, wys, s);
    const blisko = trawa.ustaw(lon, lat, wys, s);
    const przyZiemi = runo.ustaw(lon, lat, wys, s);
    const kamienie = odlamy.ustaw(lon, lat, wys, s);
    podstawa.aktywne.value = odlamy.mesh.visible ? 1 : 0;
    korony.aktywne.value = drzewa?.mesh.visible ? 1 : 0;
    grupy.aktywne.value = zagajniki?.mesh.visible ? 1 : 0;
    s.roslinnoscGotowa = las && dal && laka && blisko && przyZiemi && kamienie;
  }
  function jakoscChmur(oszczedne) { u.oszczedne.value = Number(oszczedne); }
  function iloscKlebow(rzadkie) { u.rzadkie.value = Number(rzadkie); }
  function rzezbaOrbity(wlaczona) { u.relief.value = Number(wlaczona); }
  return { scena, ustaw, jakoscChmur, iloscKlebow, rzezbaOrbity, wypiekFrontow: tex.fronty.wypiek, sdf: tex.sdf };
}
