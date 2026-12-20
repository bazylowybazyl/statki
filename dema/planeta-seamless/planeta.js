import * as THREE from 'three/webgpu';
import {
  Fn, abs, atan, cameraProjectionMatrix, cameraProjectionMatrixInverse, cameraWorldMatrix, clamp, cos, cross, dot, exp, float,
  floor, fract, ivec2, ivec3, length, max, min, mix, normalize, positionGeometry, pow,
  sin, smoothstep, sqrt, step, texture3D, textureLoad, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';
import { cloudNoiseTexture } from '../../src/3d/planetGen/planetGenNoise3D.js';
import { LAS, DALEKI_LAS, RUMOSZ, cienPokrycia, poszycie, rumosz } from './roslinnosc.js';
import { faktura } from './podloze.js';
import { ostance } from './ostance.js';
import { osady, pokryciePustyni, profilPustyni, profilStoliwa, progKanionu, zielenOazy } from './pustyniaTSL.js';
import { profilPolarny, swiatloPolarne } from './polarneTSL.js';
import { dalej, STREFA, ZAKOLA } from './dorzecza.js';
import { KRES_REFLEKSU, teksturaWody, parametryFal, ustawFale, wysokoscFali, swiatloWody } from './woda.js';
import { mapaPasm, swiatloPasm } from './pasma.js';
import { przelot, PELNY_PRZELOT } from './przelot.js';
import { kadrNieba, nieboGry } from './nieboGry.js';
import { wycinkiGruntu, wycinkiLotu } from './wycinek.js';
import { chmuryLotu, JASNY_OBLOK, PROG_KRYCIA } from './chmuryLotu.js';
import { chmury3D, cienChmur, lokalneChmury, mapaPogody, POGODA, przeswity, ustawFazeChmur, ustawPowloke } from './chmury.js';
import { AMPLITUDY, BRZEG, DOLINA, N, OSIE, SKALE, TAU, UDZIAL_DETALU, fract as ulamek, pierscienie, zasieg } from './pole.js';

import { If, Loop, dFdx, dFdy } from 'three/tsl';
import { GRAN, KATY, PASY, PROBEK_MIN, PROBEK_PELNA, PASMO, OKRES, WZMOCNIENIE,
  kierunek, GRANIE, SZCZYT, LUK, PION, WYDMY, ZMARSZCZKI, WAGI_EROZJI, ZEBRA, fazaWiatru, PAK, BRYLA, ZASPA, ZBOCZE } from './pole.js';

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
  // Górne bity R mieszczą szerokość na końcu. Dziewięć prób
  // najbliższego koryta nadal potrzebuje tylko po jednym odczycie.
  const kody = p.rzeki.slice();
  for (let j = 0; j < kody.length; j += 4) {
    if (kody[j + 2]) kody[j] += 4 * (p.rzeki[4 * dalej(p, j / 4) + 2] || kody[j + 2]);
  }
  const odcinki = new THREE.DataTexture(kody, p.w, p.h);
  const poziomy = new THREE.DataTexture(p.poziomy, p.w, p.h, THREE.RedFormat, THREE.FloatType);
  const suche = new THREE.DataTexture(p.suche, p.w, p.h);
  suche.name = 'Planeta 21 — pustynie';
  suche.wrapS = THREE.RepeatWrapping;
  suche.minFilter = suche.magFilter = THREE.LinearFilter;
  const szum = new THREE.Data3DTexture(p.noise, N, N, N);
  szum.format = THREE.RGBAFormat;
  for (const t of [pola, odcinki, poziomy, suche, szum]) t.needsUpdate = true;
  const chmury = cloudNoiseTexture();
  return { pola, odcinki, poziomy, widmo: teksturaWody(), suche, szum, chmury, fronty: mapaPogody(chmury, suche), pasma: mapaPasm(p) };
}

function zakola(adres, t, pochodna = false) {
  const z = dot(vec2(adres), vec2(73, 31));
  const kod = z.sub(floor(z.div(251)).mul(251));
  const u = t.mul(2).sub(1), e = jedenMinus(u.pow2().pow2().mul(u.pow2()));
  let suma = float(0), ds = float(0);
  for (const [k, a, b] of ZAKOLA) {
    const faza = t.mul(k).add(kod.mul(b));
    suma = suma.add(sin(faza).mul(a));
    if (pochodna) ds = ds.add(cos(faza).mul(a * k));
  }
  return pochodna ? ds.mul(e.pow2()).sub(suma.mul(24).mul(e).mul(u.pow2().pow2()).mul(u)) : suma.mul(e.pow2());
}

function odlegloscRzeki(tex, xy, adres, cosLat, krok, v) {
  const cell = floor(xy.add(0.5)).toVar();
  const brzeg = vec3(1, 0, 0).toVar();
  const segment = vec4(0).toVar();
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const start = cell.add(vec2(a, b));
    const kod = floor(textureLoad(tex.odcinki, adres(start)).mul(255).add(0.5)).toVar();
    If(kod.z.greaterThan(0), () => {
      const szer = floor(kod.x.div(4));
      const dir = kod.xy.sub(vec2(szer.mul(4), 0)).sub(1), od = xy.sub(start);
      const t = sat(dot(od, dir).div(max(dot(dir, dir), 1))).toVar();
      const koniec = floor(kod.w.div(16));
      const poczatek = kod.w.sub(koniec.mul(16)), zrodlo = poczatek.equal(15);
      const styczna = mix(zrodlo.select(0, poczatek.sub(7)), float(7).sub(koniec), t).div(7);
      const luk = styczna.add(sin(t.mul(TAU)).mul(0.2)).mul(t).mul(jedenMinus(t)).add(zakola(adres(start), t));
      const delta = od.sub(dir.mul(t)).add(vec2(dir.y, dir.x.negate()).mul(luk));
      const oczko = zrodlo.select(jedenMinus(smoothstep(0.001, 0.009, t)).mul(3.3), 0);
      const promien = mix(kod.z, szer, smoothstep(0, 1, t)).add(oczko).mul(0.001);
      const dystans = length(delta).sub(promien).toVar();
      const blizej = step(dystans, brzeg.x).toVar();
      segment.assign(mix(segment, vec4(start, t, promien), blizej));
      brzeg.assign(mix(brzeg, vec3(dystans, delta), blizej));
    });
  }
  const lustro = float(0).toVar();
  v.nurt.assign(vec4(0));
  If(brzeg.x.lessThan(STREFA), () => {
    const start = segment.xy, t = segment.z;
    const kod = floor(textureLoad(tex.odcinki, adres(start)).mul(255).add(0.5)).toVar();
    const dir = kod.xy.sub(vec2(floor(kod.x.div(4)).mul(4), 0)).sub(1);
    const koniec = floor(kod.w.div(16));
    const poczatek = kod.w.sub(koniec.mul(16)), zrodlo = poczatek.equal(15);
    const a = zrodlo.select(0, poczatek.sub(7).div(7)), b = float(7).sub(koniec).div(7);
    const k = mix(a, b, t).add(sin(t.mul(TAU)).mul(0.2)).mul(jedenMinus(t.mul(2)))
      .add(b.sub(a).add(cos(t.mul(TAU)).mul(0.2 * TAU)).mul(t).mul(jedenMinus(t))).add(zakola(adres(start), t, true));
    const wektor = dir.add(vec2(dir.y.negate(), dir.x).mul(k)).mul(vec2(cosLat, 1));
    const h0 = textureLoad(tex.poziomy, adres(start)).r, h1 = textureLoad(tex.poziomy, adres(start.add(dir))).r;
    const odplyw = zrodlo.select(smoothstep(0.006, 0.022, t), 1);
    lustro.assign(mix(h0, h1, t.mul(odplyw)));
    const spadek = h0.sub(h1).mul(odplyw).div(length(wektor).mul(krok));
    v.nurt.assign(vec4(normalize(wektor), spadek, segment.w));
  });
  return { brzeg, lustro };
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

// Rzut urwiska na piarg i równinę. Dla cienia wystarczą trzy
// największe skale i wygładzony profil, bez drobnych rys ściany.
function cienStoliwa(u, tex, dir, przes, sila, wysokosc) {
  const cien = float(0).toVar();
  const sun = u.E.mul(u.sun.x).add(u.N.mul(u.sun.y)).add(u.Z.mul(u.sun.z)).toVar();
  const mu = dot(sun, dir).toVar();
  If(sila.greaterThan(0.06).and(mu.greaterThan(0)).and(mu.lessThan(0.98)), () => {
    const kier = normalize(sun.sub(dir.mul(mu))).toVar();
    const wzrost = mu.div(sqrt(max(0.01, jedenMinus(mu.pow2()))));
    const d = float(49).toVar();
    Loop(6, () => {
      const obok = przes.add(kier.mul(d)).toVar();
      const pole = float(0).toVar();
      for (let i = 3; i <= 5; i++) {
        const n = rzezbaStoku(tex.szum, lokalnaFaza(u, obok, i), u.wezel[i], true);
        pole.addAssign(n.mul(kierunek(i) * ZEBRA[i - 3]));
      }
      const z = smoothstep(0.12, 0.52, pole).mul(143).add(smoothstep(0.46, 0.57, pole).mul(231));
      const brzeg = z.mul(sila).sub(wysokosc).sub(d.mul(wzrost));
      cien.assign(max(cien, smoothstep(-8, d.mul(0.059).add(42), brzeg)));
      d.mulAssign(1.92);
    });
    cien.mulAssign(smoothstep(0.06, 0.44, sila).mul(jedenMinus(smoothstep(0.88, 0.98, mu))));
  });
  return cien;
}

function grunt(p, tex, u, v, samaGlebia = false) {
  const R = p.R;
  return Fn(() => {
    const geo = u.wycinki?.pozycja ?? positionGeometry;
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
    const cosLat = length(dir.xz).max(0.01).toVar();
    const { brzeg: odNurtu, lustro } = odlegloscRzeki(tex, xy, adres, cosLat, krok, v);
    const rzeka = float(odNurtu.x).toVar();
    If(rzeka.lessThan(0.047), () => {
      const waga = jedenMinus(smoothstep(0.012, 0.047, rzeka)).toVar();
      for (const i of [6, 8]) {
        const n = plamaRoslin(tex.szum, lokalnaFaza(u, przes, i), u.wezel[i]);
        const skala = i === 6 ? min(v.nurt.w.mul(0.87), 0.004) : min(v.nurt.w.mul(0.46), 0.00095);
        rzeka.addAssign(n.sub(0.5).mul(waga).mul(skala));
      }
    });
    const E = vec3(dir.z, 0, dir.x.negate()).div(cosLat);
    const bok = odNurtu.yz.div(max(length(odNurtu.yz), 1e-5)).div(krok);
    const gradNurtu = E.mul(bok.x.div(cosLat)).add(cross(dir, E).mul(bok.y));
    const brzeg = smoothstep(0, BRZEG, rzeka).toVar();
    // Siatka ślizga się pod kamerą, więc oktawa wchodzi do kształtu dopiero, gdy na jej
    // komórkę przypada dość wierzchołków; grań jest zaokrąglona na szerokość GRAN odstępów.
    // Resztę rzeźby niesie światło liczone w pikselu (krajobraz).
    const odstep = odstepSiatki(odleglosc, u).toVar();
    const dolina = smoothstep(0, DOLINA, rzeka).toVar();
    const skalisty = smoothstep(400, 2900, pole.x).toVar();
    const suchy = (x, y) => textureLoad(tex.suche, adres(ij.add(vec2(x, y)))).toVar();
    const qa = suchy(0, 0), qb = suchy(1, 0), qc = suchy(0, 1), qd = suchy(1, 1);
    const osad = mix(mix(qa, qb, f.x), mix(qc, qd, f.x), f.y);
    const pustynia = pokryciePustyni(osad, pole.x, dolina);
    v.suche.assign(pustynia);
    const rog = floor(f.add(0.5)).toVar();
    const najblizszy = (a, b, c, d) => mix(mix(a, b, rog.x), mix(c, d, rog.x), rog.y);
    const zrodlo = najblizszy(qa.w, qb.w, qc.w, qd.w).greaterThan(0.999);
    const erozja = vec4(0).toVar(), jezioro = float(1).toVar();
    const prog = vec4(0, 0, 0, progKanionu(pustynia, rzeka)).toVar();
    If(zrodlo.or(pustynia.x.greaterThan(0.34).and(rzeka.lessThan(0.15))), () => {
      for (let i = 3; i <= 6; i++) {
        const n = rzezbaStoku(tex.szum, lokalnaFaza(u, przes, i), u.wezel[i]);
        const grad = vec4(odbij(n.xyz, i).div(SKALE[i]), n.w);
        erozja.addAssign(grad.mul(WAGI_EROZJI[i - 3]).mul(wagaSiatki(SKALE[i], odstep)));
      }
      If(zrodlo, () => {
        jezioro.assign(length(f.sub(rog).mul(vec2(1.32, 0.77))).sub(0.037).sub(erozja.w.mul(0.87)));
      });
      // Styczna do brzegu w bazie geograficznej. Pochodna w wierzchołku
      // zachowuje ciągłość oświetlenia na ścianach kanionu.
      prog.assign(progKanionu(pustynia, rzeka, gradNurtu, erozja));
    });
    const poza = smoothstep(0.002, 0.107, jezioro).toVar();
    if (!samaGlebia) v.prog.assign(prog.mul(poza));
    const gladkie = jedenMinus(pustynia.y.mul(0.92).add(pustynia.z.mul(0.99))).toVar();
    const kopula = smoothstep(0.91, 0.961, dir.y.negate()).mul(jedenMinus(smoothstep(0.06, 0.78, pole.w)));
    const pasmo = pole.w.mul(0.22).add(0.036).add(skalisty.mul(0.82)).mul(smoothstep(-60, 780, pole.x))
      .mul(dolina).mul(gladkie).mul(jedenMinus(kopula.mul(0.96))).toVar();
    const piarg = mix(brzeg, smoothstep(0, 0.006, rzeka), skalisty);
    const drobne = pole.w.mul(0.66).add(0.27).mul(smoothstep(-12, 72, pole.x)).mul(piarg).mul(gladkie).toVar();
    const relief = float(0).toVar(), nachylenie = vec3(0).toVar();
    const stokPasma = vec3(0).toVar(), profilTu = float(0).toVar();
    const masyw = vec4(0).toVar(), duze = vec4(0).toVar(), formy = vec4(0).toVar();
    const zebra = vec4(0).toVar(), szczeliny = vec4(0).toVar();
    const lod = vec4(0).toVar(), stokLodu = vec3(0).toVar(), stokZaspy = vec3(0).toVar();
    const stokDoliny = vec3(0).toVar();
    for (let i = 0; i < SKALE.length; i++) {
      const l = SKALE[i];
      If(odstep.lessThan(l / PROBEK_MIN), () => {
        const udzial = wagaSiatki(l, odstep).toVar();
        const w = udzial.mul(AMPLITUDY[i]).mul(mix(pasmo, drobne, UDZIAL_DETALU[i])).toVar();
        const q = lokalnaFaza(u, przes, i);
        const n = rzezbaStoku(tex.szum, q, u.wezel[i]).mul(kierunek(i));
        const gradient = odbij(n.xyz, i).div(l).toVar();
        if (i < ZBOCZE.length) stokDoliny.addAssign(gradient.mul(udzial).mul(ZBOCZE[i]));
        if (i <= 10) lod.addAssign(vec4(PAK[i] ?? 0, BRYLA[i - 4] ?? 0, ZASPA[i - 4] ?? 0,
          ZBOCZE[i] ?? 0).mul(n.w.mul(udzial)));
        if (i === 0) masyw.assign(vec4(gradient, n.w));
        if (i >= GRANIE) {
          relief.addAssign(n.w.mul(w));
          if (i >= 4 && i <= 8) stokLodu.addAssign(gradient.mul(udzial).mul(BRYLA[i - 4]));
          if (i >= 4 && i <= 10) stokZaspy.addAssign(gradient.mul(udzial).mul(ZASPA[i - 4]));
          nachylenie.addAssign(gradient.mul(w));
          if (i >= 3 && i <= 8) {
            const pole = i <= 5 ? zebra : szczeliny;
            pole.addAssign(vec4(gradient, n.w).mul(udzial).mul(ZEBRA[i - 3]));
          }
          if (i >= 2 && i <= 7) {
            if (i === 2) duze.assign(vec4(gradient, n.w).add(masyw.mul(1.21)));
            else if (i % 2 === 0) duze.assign(vec4(gradient, n.w));
            else {
              const indeks = (i - 3) / 2, wiatr = WYDMY[indeks];
              const waga = wagaSiatki(wiatr.okres * 0.38, odstep).toVar();
              const sila = indeks === 0 ? pustynia.y.add(prog.w) : pustynia.y;
              If(sila.mul(waga).greaterThan(0), () => {
                const ksztalt = profilPustyni(wiatr, u.wiatr['xyz'[indeks]], przes, duze, vec4(gradient, n.w), pustynia.y, prog);
                formy.addAssign(ksztalt.mul(waga));
              });
            }
          }
          return;
        }
        const g = float(SZCZYT).sub(n.w).toVar();
        const a = gran(g, odstep.mul(GRAN / l)).toVar();
        relief.addAssign(profil(a).mul(w));
        nachylenie.addAssign(gradient.mul(w).mul(pochodnaGrani(g, a)));
      });
      if (i === PASMO - 1) profilTu.assign(relief);
      if (l === 752) stokPasma.assign(nachylenie);
    }
    const stoliwo = vec4(0).toVar();
    const silaStolu = smoothstep(0.26, 0.90, prog.w).mul(smoothstep(0.05, 0.21, min(rzeka, jezioro)))
      .mul(wagaSiatki(SKALE[4], odstep)).toVar();
    If(silaStolu.greaterThan(0), () => {
      stoliwo.assign(profilStoliwa(zebra, szczeliny, odstep).mul(silaStolu));
      formy.addAssign(stoliwo);
    });
    if (!samaGlebia) v.stoliwo.assign(stoliwo.w);
    const wciecie = jedenMinus(dolina).mul(min(max(0, pole.x).mul(0.22), skalisty.mul(275).add(38)))
      .add(jedenMinus(brzeg).mul(12));
    const poziom = najblizszy(a.x, b.x, c.x, d.x).sub(12);
    const odRzeki = smoothstep(0, STREFA, rzeka).toVar();
    const bokSkarpy = skalisty.mul(0.009).add(0.0034), skok = skalisty.mul(55).add(3.2);
    const skarpa = smoothstep(0, bokSkarpy, rzeka).mul(skok);
    const dno = mix(lustro.add(skarpa), pole.x.sub(wciecie), odRzeki);
    const h = mix(poziom, dno.add(relief).add(formy.w), poza).toVar();
    const powierzchnia = profilPolarny(v, dir, pole, rzeka, h, lod, odstep,
      { stokLodu, stokZaspy, stokDoliny, gradNurtu, nachylenie });
    const n0 = lokalne.div(R).add(vec3(0, 0, 1));
    v.warunki.assign(vec4(h, pole.yz, min(jezioro, rzeka)));
    v.delta.assign(przes);
    // Normalne i cień gór służą wyłącznie do oświetlenia. Fala przesuwa też geometrię głębi.
    if (!samaGlebia) {
      nachylenie.addAssign(formy.xyz);
      const t = sat(rzeka.div(STREFA));
      const zbocze = t.mul(jedenMinus(t)).mul(6 / STREFA).mul(pole.x.sub(wciecie).sub(lustro).sub(skarpa));
      const fSkarpy = sat(rzeka.div(bokSkarpy));
      const stokSkarpy = fSkarpy.mul(jedenMinus(fSkarpy)).mul(6).mul(skok).div(bokSkarpy).mul(jedenMinus(odRzeki));
      nachylenie.addAssign(gradNurtu.mul(zbocze.add(stokSkarpy)));
      const dx = mix(b.x.sub(a.x), d.x.sub(c.x), f.y).div(krok).div(max(0.06, length(dir.xz)));
      const dy = mix(c.x.sub(a.x), d.x.sub(b.x), f.x).div(krok);
      const grad = mix(nachylenie, stokLodu, smoothstep(0, 0.1, powierzchnia.sub(max(0, h))));
      const spadek = vec3(dot(grad, u.E), dot(grad, u.N), dot(grad, u.Z)).add(vec3(dx, dy, 0).mul(smoothstep(-10, 0, h)));
      v.norm.assign(normalize(n0.sub(spadek.sub(n0.mul(dot(n0, spadek))).mul(poza))));
      v.siatka.assign(vec3(odleglosc, pasmo.mul(poza), drobne.mul(poza)));
      v.pasmo.assign(vec4(stokPasma, pole.x));
      const cien = cienGor(u, tex, dir, przes, odstep, pasmo, drobne, profilTu, dx, dy);
      v.cien.assign(max(cien, cienStoliwa(u, tex, dir, przes, silaStolu, stoliwo.w)));
    }
    const fala = wysokoscFali(u, v, tex.widmo, przes, dir, h, min(jezioro, rzeka), odstep, krok);
    const pos = lokalne.add(n0.mul(powierzchnia.add(fala))).sub(vec3(0, 0, u.baza));
    const powierzchniaKoncowa = u.ladowisko ? u.ladowisko.grunt(pos, v) : pos;
    v.pos.assign(powierzchniaKoncowa);
    return powierzchniaKoncowa;
  })();
}

// Podczas hamowania cytadeli najpierw łączymy w HDR grunt, pył i dysze.
// Korekcję barw przejmuje wówczas wspólny post po obliczeniu poświaty.
function kolorSceny(u, kolor) {
  if (u.widokLokalny) return kolor; // HDR przed wspólnym postem gry
  const ekran = linearDoSrgb(acesGry(kolor));
  return u.ladowisko?.hdr ? u.ladowisko.hdr.greaterThan(0).select(kolor, ekran) : ekran;
}

function atmosfera(ray, u) {
  const s = dot(ray, u.sun);
  // Na powierzchni planety jasna aureola nad chmurą zwęża się ku
  // tarczy. Ciepła, rozległa poświata zostaje przy niskim Słońcu.
  const rumieniec = moc(s, 7).mul(0.55).add(moc(s, 90).mul(0.4));
  let blask = vec3(1.3, 0.71, 0.31).mul(rumieniec);
  if (u.widokLokalny) {
    const dzien = smoothstep(0.04, 0.4, u.sun.z);
    // Mie — wąski płat do przodu. Kosztowna potęga o wykładniku
    // 3/2 sprowadza się do iloczynu i pierwiastka.
    const kat = max(0, jedenMinus(s)).toVar();
    const mian = kat.mul(132).add(1).toVar();
    const aureola = float(1.15).div(mian.mul(sqrt(mian))).add(float(1.9).div(kat.mul(2900).add(1)));
    const rozproszone = vec3(0.035, 0.081, 0.16).mul(moc(s, 5));
    blask = mix(blask, rozproszone.add(vec3(1, 0.94, 0.83).mul(aureola)), dzien);
  }
  // Skończone nachylenie przy zerze, także w mgle za smugami światła.
  const pion = ray.z.add(sqrt(ray.z.pow2().add(0.0009))).mul(0.5);
  const zenit = mix(vec3(0.38, 0.60, 0.89), vec3(0.012, 0.083, 0.29), pow(sat(pion), 0.31));
  const zachod = jedenMinus(smoothstep(-0.035, 0.31, u.sun.z)).mul(jedenMinus(smoothstep(0, 0.63, ray.z)));
  const niebo = mix(zenit, vec3(0.94, 0.34, 0.13), zachod);
  const noc = mix(vec3(0.011, 0.023, 0.055), vec3(0.001, 0.003, 0.009), sat(ray.z));
  return mix(noc, niebo.add(blask), smoothstep(-0.25, 0.24, u.sun.z));
}

function plamyLasu(tex, u, delta, wilg, piksel) {
  const plama = i => {
    const koniec = SKALE[i] * 0.86;
    const pobierz = () => mix(0.5, plamaRoslin(tex.szum, lokalnaFaza(u, delta, i), u.wezel[i]),
      jedenMinus(smoothstep(SKALE[i] * 0.22, koniec, piksel)));
    if (i < 4) return pobierz();
    const wynik = float(0.5).toVar();
    If(piksel.lessThan(koniec), () => { wynik.assign(pobierz()); });
    return wynik;
  };
  const rejon = plama(2).sub(0.5).mul(0.54).add(plama(3).sub(0.5).mul(0.33)).sub(plama(4).sub(0.5).mul(0.26));
  const kepa = plama(7).toVar();
  const grupa = plama(5).mul(0.55).add(plama(6).mul(0.30)).add(kepa.mul(0.15));
  const filtr = smoothstep(19, 245, piksel).mul(0.125);
  const maska = smoothstep(float(0.45).sub(filtr), filtr.add(0.64), grupa.add(rejon).add(wilg.sub(0.5).mul(0.47)));
  return { maska, kepa, plama };
}

// Światło odbite od bliskiej wody może przekroczyć biel. Ten sam
// warunek chroni je w przebiegu głębi i przy nakładaniu materiału.
function matowyGrunt(v, piksel) {
  return piksel.greaterThanEqual(KRES_REFLEKSU).or(v.warunki.x.greaterThan(120).and(v.warunki.w.greaterThan(0.01)));
}

function krajobraz(p, tex, u, v, korony, grupy, podstawa, pustynia) {
  return Fn(() => {
    const h = v.warunki.x, temp = v.warunki.y, wilg = v.warunki.z, rzeka = v.warunki.w;
    const droga = v.pos.sub(vec3(0, 0, u.wys)).toVar(), dystans = length(droga).toVar();
    const ray = normalize(droga), dir = u.Z.add(v.delta.div(p.R)).toVar();
    const pion = normalize(vec3(dot(dir, u.E), dot(dir, u.N), dot(dir, u.Z))).toVar();
    const slonce = dot(pion, u.sun), dzien = smoothstep(-0.14, 0.18, slonce);
    const dx = dFdx(v.delta).toVar(), dy = dFdy(v.delta).toVar();
    const px = cross(dy, dir), py = cross(dir, dx), det = dot(dx, px);
    const stokFali = px.mul(dFdx(v.przyboj)).add(py.mul(dFdy(v.przyboj)))
      .mul(det.div(max(det.pow2(), 1e-20))).clamp(-0.4, 0.4).toVar();
    const piksel = max(length(dx), length(dy)).toVar();
    const rozrzut = float(0).toVar();
    rozrzut.assign(abs(dFdx(h)).add(abs(dFdy(h))));
    // Delta leży na poziomie morza. Na ścianie stoliwa i fiordu
    // rzut musi uwzględniać również pionowe metry litej skały.
    const fiord = smoothstep(0, 0.25, v.lod.x);
    const skalaStolu = v.delta.add(dir.mul(v.stoliwo.add(fiord.mul(max(0, h))))).toVar();
    const gx = vec3(0).toVar(), gy = vec3(0).toVar();
    gx.assign(dFdx(skalaStolu));
    gy.assign(dFdy(skalaStolu));
    const bokSkaly = max(length(gx), length(gy)).toVar();
    const podloze = cienZPrzekroju => {
      const atlas = (i, skala, ruch = 0, wysokosc = null) => {
        const punkt = wysokosc ? v.delta.add(dir.mul(wysokosc)) : v.delta;
        const q = adresOktawy(u, punkt, i + 1).div(N).mul(skala);
        return texture3D(tex.chmury, q.add(vec3(ruch, 0, 0)), float(0)).toVar();
      };
      const region = atlas(0, 2), pole = atlas(4, 3), skala = vec4(0.5).toVar();
      const zwir = vec4(0.5).toVar(), pyl = vec4(0.5).toVar();
      If(dystans.lessThan(46 * 380), () => { skala.assign(atlas(8, 3)); });
      If(dystans.lessThan(1.4 * 380), () => { zwir.assign(atlas(12, 9)); });
      If(dystans.lessThan(0.1 * 380), () => { pyl.assign(atlas(13, 64)); });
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
      const odstep = odstepSiatki(v.siatka.x, u).toVar();
      const szlif = vec3(0).toVar();
      // SKALE maleją. Pomijamy całą trójkę, jeśli siatka już niesie
      // najdrobniejszą z nich lub nawet największa ma obie wagi zerowe.
      const przedzial = (od, doI) => {
        If(odstep.mul(PROBEK_PELNA).greaterThan(SKALE[doI - 1])
          .and(min(piksel, odstep).mul(PROBEK_MIN).lessThan(SKALE[od])), () => {
          for (let i = od; i < doI; i++) {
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
        });
      };
      for (let i = 0; i < SKALE.length; i += 3) przedzial(i, Math.min(i + 3, SKALE.length));
      // Kiedy siatka nie mieści już wydmy, obliczamy jej nachylenie w pikselu.
      If(v.suche.y.add(v.prog.w).greaterThan(0), () => {
        for (const [j, wiatr] of WYDMY.entries()) {
          const w = wagaSiatki(wiatr.okres * 0.67, piksel).sub(wagaSiatki(wiatr.okres * 0.38, odstep)).toVar();
          const sila = j === 0 ? v.suche.y.add(v.prog.w) : v.suche.y;
          If(w.mul(sila).greaterThan(0.001), () => {
            const warstwa = i => {
              const n = rzezbaStoku(tex.szum, lokalnaFaza(u, v.delta, i), u.wezel[i]).mul(kierunek(i));
              return vec4(odbij(n.xyz, i).div(SKALE[i]), n.w).toVar();
            };
            const duze = j === 0 ? warstwa(2).add(warstwa(0).mul(1.21)) : warstwa(wiatr.i);
            const ksztalt = profilPustyni(wiatr, u.wiatr['xyz'[j]], v.delta, duze, warstwa(wiatr.i + 1), v.suche.y, v.prog);
            szlif.addAssign(ksztalt.xyz.mul(w));
          });
        }
      });
      // W widoku regionu jedna góra wciąż zajmuje kilka pikseli, choć
      // siatka już jej nie unosi. Dopełnienie spadku jak dla wydm.
      const widokStolu = wagaSiatki(SKALE[4], piksel).sub(wagaSiatki(SKALE[4], odstep))
        .mul(smoothstep(0.26, 0.90, v.prog.w)).mul(smoothstep(0.05, 0.21, rzeka));
      If(widokStolu.greaterThan(0.001), () => {
        const wzgorze = vec4(0).toVar();
        for (let i = 3; i <= 5; i++) {
          const n = rzezbaStoku(tex.szum, lokalnaFaza(u, v.delta, i), u.wezel[i]).mul(kierunek(i));
          wzgorze.addAssign(vec4(odbij(n.xyz, i).div(SKALE[i]), n.w).mul(ZEBRA[i - 3]).mul(wagaSiatki(SKALE[i], piksel)));
        }
        szlif.addAssign(profilStoliwa(wzgorze, vec4(0), piksel.max(68)).xyz.mul(widokStolu));
      });
      const nierownosci = vec3(dot(szlif, u.E), dot(szlif, u.N), dot(szlif, u.Z)).toVar();
      const ksztalt = normalize(v.norm).toVar();
      const normalna = normalize(ksztalt.div(max(dot(ksztalt, pion), 0.08))
        .sub(nierownosci.sub(pion.mul(dot(pion, nierownosci))))).toVar();
      // Pionowe spękania ławicy. Kierunek bruzd biegnie wzdłuż
      // ściany, niezależnie od tego, jak grube są pierścienie gruntu.
      const rysy = float(0).toVar();
      If(v.stoliwo.greaterThan(65).and(bokSkaly.lessThan(14)), () => {
        const sciana = smoothstep(65, 155, v.stoliwo).mul(jedenMinus(smoothstep(0.39, 0.94, dot(normalna, pion))));
        const bok = cross(pion, normalna).toVar();
        const glob = u.E.mul(bok.x).add(u.N.mul(bok.y)).add(u.Z.mul(bok.z)).toVar();
        const naciecie = vec2(0).toVar();
        for (let i = 7; i <= 9; i++) {
          const wsp = v.delta.add(dir.mul(v.stoliwo.mul(0.08 + (i - 7) * 0.11)));
          const n = rzezbaStoku(tex.szum, lokalnaFaza(u, wsp, i), u.wezel[i]);
          const w = wagaSiatki(SKALE[i], bokSkaly).mul([0.75, 0.42, 0.29][i - 7]);
          const prog = smoothstep(-0.49, 0.14, n.w);
          naciecie.addAssign(vec2(dot(odbij(n.xyz, i), glob), prog.oneMinus()).mul(w));
        }
        normalna.assign(normalize(normalna.sub(bok.mul(naciecie.x).mul(sciana))));
        rysy.assign(naciecie.y.mul(sciana).mul(0.47));
      });
      const stok = jedenMinus(dot(normalna, pion)).toVar();
      const stokPasma = length(v.pasmo.xyz.sub(dir.mul(dot(dir, v.pasmo.xyz)))).toVar();
      const suchosc = jedenMinus(smoothstep(0.14, 0.52, wilg.add(szorstkosc.mul(0.55))));
      // Drzewa biorą dokładnie to samo pole zwarcia. W miarę oddalania zostają
      // grupy koron, a na końcu średni udział lasu wynikający z wilgotności.
      const las = smoothstep(0.30, 0.83, wilg).toVar();
      const podszyt = float(1).toVar(), trawa = float(1).toVar(), siano = float(0.5).toVar();
      If(piksel.lessThan(2800).and(h.greaterThan(0)), () => {
        // Rozkład identyczny ze zwarcie(). Kiedy piksel obejmuje wiele drzew,
        // łagodniejszy próg zachowuje udział koron i prześwitów.
        const { maska, kepa, plama } = plamyLasu(tex, u, v.delta, wilg, piksel);
        las.assign(mix(maska, las, smoothstep(700, 2800, piksel)));
        siano.assign(kepa.mul(0.6).add(plama(8).mul(0.4)));
        const kepy = vec4(0).toVar();
        If(piksel.lessThan(69), () => {
          kepy.assign(atlas(6, 5));
          trawa.assign(mix(kepy.r.sub(0.48).mul(0.86).add(1), 1, smoothstep(13, 69, piksel)));
        });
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
      const osSkaly = normalize(u.E.mul(normalna.x).add(u.N.mul(normalna.y)).add(u.Z.mul(normalna.z)));
      const osRzutu = mix(dir, osSkaly, max(fiord, smoothstep(25, 115, v.stoliwo))).toVar();
      const { nachylenie, ton, plyty } = faktura(u, skalaStolu, osRzutu, gx, gy, bokSkaly, adresOktawy, odbij);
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
      const rosliny = mix(mix(kosowka, kamien, glazy), korona, pokrywaLasu.mul(0.86));
      const glebaPodLasem = osady(u, v, rosliny, sciana, ton, plyty, szorstkosc, mikro, region, piksel, pion, normalna, rozrzut);
      const skaly = mix(glebaPodLasem, vec3(0.76, 0.83, 0.93), snieg);
      const nurt = rzeka.add(pole.r.sub(0.47).mul(0.008).add(detal(skala.a, 46).sub(0.5).mul(0.003))
        .mul(mix(0.12, 1, smoothstep(0.001, 0.009, v.nurt.w)))).toVar();
      const zwirowisko = smoothstep(0, 0.001, v.nurt.w).mul(smoothstep(1, 21, h))
        .mul(jedenMinus(smoothstep(0.001, 0.004, nurt)));
      const piasek = smoothstep(0, mix(18, 7, zwirowisko), min(h, nurt.mul(15500)).add(mikro.mul(7)));
      const twardosc = mix(float(0.34), glazy.mul(0.64).add(0.58), piasek).mul(jedenMinus(snieg.mul(0.79)))
        .mul(jedenMinus(v.suche.y.mul(0.92).add(v.suche.z.mul(0.68)))).toVar();
      const brzeg = mix(vec3(0.48, 0.37, 0.22), mix(kamien, skaly, snieg), zwirowisko.mul(0.88));
      const albedo = mix(brzeg, skaly, piasek)
        .mul(clamp(ton.mul(twardosc).mul(1.36).add(szorstkosc.mul(0.7)).add(mikro.mul(0.22)).add(1), 0.19, 1.94)).toVar();
      normalna.assign(normalize(normalna.sub(nachylenie.sub(pion.mul(dot(nachylenie, pion))).mul(twardosc))));
      const cien = cienZPrzekroju ?? cienChmur(tex, u, p.R * 0.001, dir, max(0, h).mul(0.001), slonce);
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
      pokrycie.assign(max(pokrycie, pustynia.cien(v.pos)));
      // Duży piksel obejmuje śnieg i wychodnie skalne na tej samej grani.
      const czapa = jedenMinus(smoothstep(-0.15, 0.14, klimat)).mul(pasma.snieg)
        .mul(jedenMinus(smoothstep(0.12, 0.49, odsloniety)));
      const skalne = mix(glebaPodLasem, vec3(0.59, 0.615, 0.68), czapa).toVar();
      const odbicie = dot(skalne, vec3(0.27, 0.62, 0.11));
      const barwa = mix(albedo, mix(skalne, odbicie.mul(vec3(1.14, 0.98, 0.93)), 0.29), dal);
      const niebo = wypelnienie.mul(mix(vec3(1), vec3(0.76, 0.74, 0.91).mul(pasma.otoczenie), dal));
      const zachod = jedenMinus(smoothstep(0.015, 0.43, slonce)).mul(dal);
      const promien = mix(vec3(1.17, 0.99, 0.77), vec3(1.51, 0.79, 0.50), zachod);
      const grunt = barwa.mul(niebo.add(promien.mul(osw))).mul(jedenMinus(pokrycie.mul(0.82))).mul(jedenMinus(rysy));
      // Po wzmocnieniu cienia zbocza brzeg może przecinać piksel. Wyznacz
      // udział wody w tym pikselu z przedziału wysokości, bez przesuwania brzegu.
      const filtr = min(95, rozrzut.mul(0.60)).mul(dal);
      const brzegMorza = h.sub(v.przyboj).add(mikro.mul(0.07));
      const morze = jedenMinus(smoothstep(float(-0.038).sub(filtr), filtr.add(0.038), brzegMorza));
      const aa = clamp(piksel.mul(0.44 / (Math.PI * p.R / p.h)), 0.000012, 0.0006);
      const woda = max(morze, jedenMinus(smoothstep(aa.negate(), aa, nurt))).toVar();
      const mokry = jedenMinus(smoothstep(0.08, 0.42, h)).mul(jedenMinus(smoothstep(1.2, 8, piksel)));
      const warstwa = grunt.mul(jedenMinus(mokry.mul(0.4))).toVar();
      If(woda.greaterThan(0), () => {
        const kolor = swiatloWody(u, v, tex.widmo, { h, nurt, pion, dir, ray, promien, cien, slonce, dal,
          plamy, dx, dy, piksel, atmosfera, pokrycie, stokFali, krok: Math.PI * p.R / p.h });
        warstwa.assign(mix(warstwa, kolor, woda));
      });
      If(abs(dir.y).greaterThan(0.67), () => {
        swiatloPolarne(u, v, tex, warstwa, { woda, piksel, dir, normalna, pion, promien, cien, pokrycie, dal,
          pasma, klimat, odsloniety, szorstkosc, ton, plyty, mikro, siano, trawa, pole, atlas });
      });
      const brzask = mix(vec3(0.018, 0.084, 0.195), vec3(0.26, 0.53, 1.04), moc(dot(ray, pion).add(1), 2));
      const limb = moc(dot(ray, pion).add(1), 3);
      const wysokosc = smoothstep(0, 6200, h).toVar();
      const powietrze = jedenMinus(wysokosc.mul(0.61)).mul(smoothstep(-0.20, 0.52, slonce));
      const kurz = v.suche.x.mul(jedenMinus(zielenOazy(v.suche, rzeka))).mul(dzien).toVar();
      const zamglenie = mix(vec3(0.019, 0.026, 0.057), vec3(0.058, 0.034, 0.019), kurz).mul(powietrze).mul(dal);
      const orbita = warstwa.mul(jedenMinus(dal.mul(0.14))).add(zamglenie).mul(dzien)
        .add(brzask.mul(limb.mul(mix(1.1, 0.55, dal)).add(0.06)).mul(dzien));
      const gestosc = mix(1 / 20500, 1 / 155000, smoothstep(0, 9300, u.wys))
        .mul(mix(0.24, 1, smoothstep(0.31, 0.99, length(ray.xy))));
      const mglawica = jedenMinus(exp(dystans.negate().mul(gestosc)));
      const kurzNisko = kurz.mul(0.42).mul(jedenMinus(smoothstep(26000, 86000, dystans)));
      const mgla = mix(atmosfera(ray, u).mul(vec3(0.62, 0.76, 0.96)), vec3(0.68, 0.414, 0.236), kurzNisko);
      const dol = mix(warstwa.mul(mix(vec3(0.034, 0.067, 0.129), vec3(1), dzien)), mgla, mglawica.mul(0.86));
      const ziemia = mix(dol, orbita, smoothstep(2500, 85000, u.wys));
      return u.ladowisko ? u.ladowisko.barwa(v.pos, ziemia, u.sun, woda, mikro, cien) : ziemia;
    };
    // Kolor trafia do wspólnego postu w HDR. Pod jasną ławicą pomijamy
    // matowy grunt przy transmisji do 0,2%, z płynnym powrotem do 0,4%.
    // Bliski refleks wody może wielokrotnie przekroczyć biel. Do jego
    // wygaszenia chronimy każdy wkład, z zapasem na filtr brzegu i zakola.
    const nalozGrunt = (wynik, przez, cien) => {
      const matowy = matowyGrunt(v, piksel);
      const jasnosc = min(wynik.r, min(wynik.g, wynik.b));
      const prog = matowy.select(smoothstep(0.32, JASNY_OBLOK, jasnosc).mul(PROG_KRYCIA), 0).toVar();
      If(przez.greaterThan(prog), () => {
        const waga = smoothstep(prog, max(1e-8, prog.mul(2)), przez);
        wynik.addAssign(podloze(cien).mul(przez.mul(waga)));
      });
    };
    const tlo = tex.chmuryLotu?.odtworz ? nalozGrunt : podloze();
    const widok = max(vec3(0), chmury3D(tex, u, p.R * 0.001, ray, dystans.mul(0.001), tlo));
    return kolorSceny(u, tex.przelot ? tex.przelot.przejscie(widok, dir, pion, ray, v.suche) : widok);
  })();
}

function tlo(p, tex, u, kosmiczne = false) {
  const mat = new THREE.MeshBasicNodeMaterial({ depthWrite: false, depthTest: true, toneMapped: false });
  const ekran = varyingProperty('vec2', 'vEkran');
  if (u.widokLokalny) {
    // Poświata w tym samym passie i na tej samej siatce co niebo pod
    // chmurami. W tle pozostaje sfera gwiazd gry także na niskiej orbicie.
    const kadr = u.kadrNieba = uniform(new THREE.Vector4(1,1,0,0));
    mat.transparent = true;
    mat.blending = THREE.CustomBlending;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.vertexNode = Fn(() => {
      ekran.assign(positionGeometry.xy.mul(kadr.xy).add(kadr.zw));
      // Test głębi za horyzontem terenu i przed odległą tarczą Słońca.
      // Z = 1 umieszczało chmury za gwiazdą nawet z poziomu gruntu.
      const h = max(0,u.wys.add(u.baza));
      const horyzont = sqrt(h.mul(h.add(2*p.R)));
      const zaMgla = cameraProjectionMatrix.mul(vec4(0,0,horyzont.add(p.R*0.25).negate(),1));
      return vec4(ekran,min(1,zaMgla.z.div(zaMgla.w)),1);
    })();
    mat.fragmentNode = Fn(() => {
      const lokalny = cameraProjectionMatrixInverse.mul(vec4(ekran, 1, 1)).xyz;
      const ray = normalize(u.widokLokalny.mul(vec4(lokalny,0)).xyz).toVar();
      return nieboGry(p,tex,u,ray,atmosfera);
    })();
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    return mesh;
  }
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
    if (kosmiczne) return kolorSceny(u, niebo);
    const widok = chmury3D(tex, u, p.R * 0.001, ray, float(p.R * 0.01), niebo);
    return kolorSceny(u, tex.przelot ? mix(widok, niebo, tex.przelot.waga) : widok);
  })();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  // Głębia gruntu odrzuca przykryte piksele przed kosztownym marszem po niebie.
  mesh.renderOrder = 10;
  return mesh;
}

export function scenaPlanety(p, czasPogody = null, zeSdf = false, zmianaChmur = null, buki = null, kamera = null, ladowisko = null, zPrzelotem = false, gra = false, glebia = null) {
  if (zmianaChmur && (typeof zmianaChmur.gestosc !== 'function' || typeof zmianaChmur.przecina !== 'function')) {
    throw new TypeError('Zmiana chmur wymaga funkcji gestosc i przecina.');
  }
  const tex = tekstury(p);
  tex.zmianaChmur = zmianaChmur;
  const u = { kamera, ladowisko, Z: wektor(), E: wektor(), N: wektor(), sun: wektor(), cell: wektor(), faza: SKALE.map(wektor),
    wezel: SKALE.map(wektor), wiatr: uniform(new THREE.Vector4()), lod: uniform(new THREE.Vector4()),
    fale: parametryFal(), czas: uniform(0), wys: uniform(1), baza: uniform(0), start: uniform(1), log: uniform(1), obloki: uniform(1),
    pogoda: uniform(new THREE.Vector4(0, 0, 0, 0)), powloka: uniform(new THREE.Vector4()), fazaChmur: uniform(new THREE.Vector4()),
    oszczedne: uniform(0), rzadkie: uniform(0), relief: uniform(1), czasChmur: uniform(0) };
  if (gra) u.widokLokalny = uniform(kamera.matrixWorld);
  if (glebia) u.wycinki = wycinkiLotu(p.R);
  if (zeSdf) tex.sdf = lokalneChmury(tex, u, p.R * 0.001);
  tex.swiatlo = przeswity(tex, u, p.R * 0.001);
  const v = { pos: varyingProperty('vec3', 'vLok'), norm: varyingProperty('vec3', 'vNorm'),
    delta: varyingProperty('vec3', 'vDelta'), warunki: varyingProperty('vec4', 'vWarunki'),
    siatka: varyingProperty('vec3', 'vSiatka'), pasmo: varyingProperty('vec4', 'vPasmo'),
    suche: varyingProperty('vec4', 'vPustynia'), prog: varyingProperty('vec4', 'vProg'),
    stoliwo: varyingProperty('float', 'vStoliwo'), cien: varyingProperty('float', 'vCienGor'),
    lod: varyingProperty('vec4', 'vLod'), nurt: varyingProperty('vec4', 'vNurt'),
    przyboj: varyingProperty('float', 'vPrzyboj') };
  const geo = u.wycinki?.geo ?? new THREE.BufferGeometry();
  let wycinek = u.wycinki?.ustaw;
  if (!wycinek) {
    const { pozycje, indeks } = pierscienie(KATY, PASY);
    geo.setAttribute('position', new THREE.BufferAttribute(pozycje, 3));
    wycinek = zPrzelotem && kamera?.isPerspectiveCamera && wycinkiGruntu(geo, indeks);
    if (!wycinek) geo.setIndex(new THREE.BufferAttribute(indeks, 1));
  }
  const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  mat.positionNode = grunt(p, tex, u, v);
  const korony = cienPokrycia(u, LAS), grupy = cienPokrycia(u, DALEKI_LAS), podstawa = cienPokrycia(u, RUMOSZ);
  const kula = new THREE.Mesh(geo, mat);
  kula.frustumCulled = false;
  if (zPrzelotem && kamera?.isPerspectiveCamera && !zeSdf && (glebia || zmianaChmur?.osLadowiska)) {
    if (glebia) {
      const odleglosc = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
      odleglosc.positionNode = grunt(p, tex, u, v, true);
      odleglosc.fragmentNode = Fn(() => {
        const droga = v.pos.sub(vec3(0, 0, u.wys)).toVar();
        const piksel = max(length(dFdx(v.delta)), length(dFdy(v.delta)));
        // Znak ujemny oznacza matowe podłoże. Zero zostaje dla nieba.
        const km = matowyGrunt(v, piksel).select(-0.001, 0.001);
        return vec4(length(droga).mul(km), max(0, v.warunki.x).mul(0.001),
          tex.przelot.zapisz(v.delta, droga, v.suche));
      })();
      const model = new THREE.Mesh(geo, odleglosc);
      model.matrixAutoUpdate = model.frustumCulled = false;
      tex.powierzchnia = { glebia, model, kula };
    }
    tex.chmuryLotu = chmuryLotu(tex, u, p.R * 0.001, kamera);
  }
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
      return kolorSceny(u, max(vec3(0), kolor));
    }
  };
  const drzewa = buki && poszycie(p, u, buki, pogoda, korony);
  const zagajniki = buki && poszycie(p, u, buki, pogoda, grupy, 'daleko');
  const kepy = poszycie(p, u, null, pogoda, korony, 'daleko');
  const trawa = poszycie(p, u, null, pogoda, korony);
  const runo = poszycie(p, u, null, pogoda, korony, 'runo');
  const krzewinki = poszycie(p, u, null, pogoda, korony, 'krzewinki');
  const odlamy = rumosz(p, u, pogoda, podstawa, korony);
  const pustynia = ostance(p, u, pogoda);
  if (zPrzelotem) tex.przelot = przelot(p, tex, u, kolorSceny, (dir, wilg, piksel) =>
    plamyLasu(tex, u, dir.sub(u.Z).mul(p.R).toVar(), wilg, piksel).maska);
  const niebo = tlo(p, tex, u);
  const kosmos = zPrzelotem && !gra && tlo(p, tex, u, true);
  mat.colorNode = krajobraz(p, tex, u, v, korony, grupy, podstawa, pustynia);
  scena.add(kula, niebo, kepy.mesh, trawa.mesh);
  if (zPrzelotem) scena.add(tex.przelot.mesh);
  if (kosmos) scena.add(kosmos);
  if (drzewa) scena.add(drzewa.mesh, zagajniki.mesh);
  scena.add(odlamy.mesh, runo.mesh);
  scena.add(...pustynia.obiekty, krzewinki.mesh);
  if (drzewa) scena.add(...drzewa.modele);

  function ustaw(lon, lat, wys, s, sun, czas, chmury, typ = 0, czasChmur = czas) {
    u.Z.value.set(s.x, s.y, s.z).multiplyScalar(1 / p.R);
    u.E.value.set(Math.sin(lon), 0, Math.cos(lon));
    u.N.value.crossVectors(u.Z.value, u.E.value);
    u.sun.value.set(u.E.value.dot(sun), u.N.value.dot(sun), u.Z.value.dot(sun));
    u.wiatr.value.set(fazaWiatru(s, WYDMY[0]), fazaWiatru(s, WYDMY[1]), fazaWiatru(s, WYDMY[2]), fazaWiatru(s, ZMARSZCZKI));
    const ix = Math.round(s.x / 8192), iz = Math.round(s.z / 8192);
    u.lod.value.set(s.x - ix * 8192, s.z - iz * 8192, ix, iz);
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
    if (zPrzelotem) {
      const daleko = wys + baza >= PELNY_PRZELOT;
      tex.przelot.mesh.visible = daleko;
      if (kosmos) kosmos.visible = daleko;
      kula.visible = !daleko;
      niebo.visible = gra ? kadrNieba(u.kadrNieba.value,kamera,p.R,wys+baza) : !daleko;
      if (!daleko && wycinek) wycinek(kamera, wys, baza);
    }
    u.baza.value = baza;
    u.start.value = wys * 0.12;
    u.log.value = Math.log1p(zasieg(p.R, wys) / u.start.value);
    u.czas.value = czasPogody ?? czas;
    u.czasChmur.value = czasPogody ?? czasChmur;
    ustawFale(u.fale, s, u.czas.value);
    u.obloki.value = chmury;
    u.pogoda.value.fromArray(POGODA[typ].wagi);
    ustawPowloke(u.powloka.value, p.R, wys + baza, gra);
    ustawFazeChmur(u.fazaChmur.value, u.Z.value, p.R, wys + baza, typ === 0, zmianaChmur?.osLadowiska);
    const las = drzewa?.ustaw(lon, lat, wys, s) ?? true;
    const dal = zagajniki?.ustaw(lon, lat, wys, s) ?? true;
    const laka = kepy.ustaw(lon, lat, wys, s);
    const blisko = trawa.ustaw(lon, lat, wys, s);
    const przyZiemi = runo.ustaw(lon, lat, wys, s);
    const kamienie = odlamy.ustaw(lon, lat, wys, s);
    const rumowisko = pustynia.ustaw(lon, lat, wys, s);
    const tundra = krzewinki.ustaw(lon, lat, wys, s);
    podstawa.aktywne.value = odlamy.mesh.visible ? 1 : 0;
    korony.aktywne.value = drzewa?.mesh.visible ? 1 : 0;
    grupy.aktywne.value = zagajniki?.mesh.visible ? 1 : 0;
    s.roslinnoscGotowa = las && dal && laka && blisko && przyZiemi && kamienie && rumowisko && tundra;
  }
  function jakoscChmur(oszczedne) { u.oszczedne.value = Number(oszczedne); }
  function iloscKlebow(rzadkie) { u.rzadkie.value = Number(rzadkie); }
  function rzezbaOrbity(wlaczona) { u.relief.value = Number(wlaczona); }
  return { scena, ustaw, pogoda, jakoscChmur, iloscKlebow, rzezbaOrbity, wypiekFrontow: tex.fronty.wypiek,
    promienie: tex.swiatlo, sdf: tex.sdf, przelot: tex.przelot, chmuryLotu: tex.chmuryLotu };
}
