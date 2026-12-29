import * as THREE from 'three/webgpu';
import {
  Fn, abs, atan, cameraProjectionMatrix, cameraProjectionMatrixInverse, cameraWorldMatrix, clamp, cos, cross, dot, exp, float,
  floor, fract, ivec2, ivec3, length, max, min, mix, normalize, positionGeometry, pow,
  sin, smoothstep, sqrt, step, texture, texture3D, textureLoad, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';
import { oddajDanePoWyslaniu } from '../../src/3d/tsl/kopiaCpu.js';
import { cloudNoiseTexture } from '../../src/3d/planetGen/planetGenNoise3D.js';

// Ten sam szum dla każdej planety (ok. 0,5 s liczenia).
let wspolnySzum;
export const szumChmur = () => wspolnySzum ??= cloudNoiseTexture();
import { LAS, DALEKI_LAS, cienPokrycia, poszycie, rumosz, skalaRumoszu, zasiegRumoszu, zegarSiania } from './roslinnosc.js';
import { KOMORKA, POCZATEK_KORON, dalekieKorony, parametryLasu, ustawFazeLasu } from './dalekiLas.js';
import { faktura } from './podloze.js';
import { ostance } from './ostance.js';
import { CIEN_STALY, DRZEWOSTAN, gestyLas, ODSTEP_PNI } from './gestyLas.js';
import { barwaLaki, bujnosc, nowaTrawa, podmuch, strzepy, swiatloTrawy, wLesie, wPodmuchu } from './trawa.js';
import { osady, pokryciePustyni, pokrycieWydmy, profilPustyni, profilStoliwa, progKanionu, zielenOazy } from './pustyniaTSL.js';
import { ZMARSZCZKI_PIASKU } from './piasekTSL.js';
import { profilPolarny, swiatloPolarne } from './polarneTSL.js';
import { STREFA, ZAKOLA } from './dorzecza.js';
import { daneKarty } from './daneKarty.js';
import { KRES_REFLEKSU, teksturaWody, parametryFal, ustawFale, wysokoscFali, swiatloWody } from './woda.js';
import { mapaPasm, swiatloPasm } from './pasma.js';
import { cienRzezby, mapaRzezby, rzezbaPomiaru } from './rzezbaTSL.js';
import { goryPomiaru, wezelGor } from './goryTSL.js';
import { barwaLadu, barwaProfilu, gruntZMapy, pylZMapy, razyProfil, zabarw } from './profil.js';
import { kandydaciKraterow, krateryOktawy, PROGI_KRATEROW, silaKraterow } from './krateryTSL.js';
import { OKTAWY_KRATEROW, SZCZEGOL_KRATERU } from '../../src/game/planeta21/kratery.js';
import { przelot, PELNY_PRZELOT } from './przelot.js';
import { kadrNieba, nieboGry } from './nieboGry.js';
import { wycinkiGruntu, wycinkiLotu } from './wycinek.js';
import { chmuryLotu, JASNY_OBLOK, PROG_KRYCIA } from './chmuryLotu.js';
import { pogodaPlanety, POGODY } from '../../src/3d/planetaReguly/pogoda.js';
import { chmury3D, cienChmur, lokalneChmury, mapaPogody, POGODA, przeswity, ustawFazeChmur, ustawPowloke } from './chmury.js';
import { AMPLITUDY, BRZEG, DOLINA, LINIA_BRZEGU, N, OSIE, SKALE, TAU, UDZIAL_DETALU, fract as ulamek, pierscienie, zasieg } from './pole.js';

import { BIAS, BRZEG_JEZIOR, DNO_POMIARU, RAZY, SPADEK_JEZIOR } from '../../src/game/planeta21/rzezbaPomiaru.js';
import { GORY } from '../../src/game/planeta21/goryPomiaru.js';
import { If, Loop, dFdx, dFdy } from 'three/tsl';
import * as TSL from 'three/tsl';
import { GRAN, KATY, PASY, PROBEK_MIN, PROBEK_PELNA, PASMO, OKRES, WZMOCNIENIE,
  kierunek, GRANIE, SZCZYT, LUK, PION, wydmyPola, ZMARSZCZKI, WAGI_EROZJI, ZEBRA, fazaWiatru, PAK, BRYLA, ZASPA, ZBOCZE } from './pole.js';

export const jedenMinus = x => float(1).sub(x);
// Wysokość [km] liczona od zera warstwy chmur, zwykle od poziomu morza.
const nadZeremChmur = (u, km) => u.unosChmur ? km.sub(u.unosChmur) : km;
// Odstęp wierzchołków siatki [m] w odległości `odleglosc` od osi kamery i waga oktawy o komórce
// `l` w kształcie siatki: te same wzory co pole.js (odstepSiatki, wagaOktawy).
export const odstepSiatki = (odleglosc, u) => max(odleglosc.add(u.start).mul(u.log).div(PASY), odleglosc.mul(TAU / KATY));
export const wagaSiatki = (l, odstep) => smoothstep(odstep.mul(PROBEK_MIN), odstep.mul(PROBEK_PELNA), float(l));
// Grań |g| zaokrąglona na szerokość `e` (w jednostkach g) i jej pochodna po g.
const gran = (g, e) => sqrt(g.mul(g).add(e.mul(e)).add(LUK * LUK));
const sat = x => clamp(x, 0, 1);
const moc = (x, n) => pow(sat(x), n);
export const wektor = () => uniform(new THREE.Vector3());
export const odbij = (a, i) => {
  const os = vec3(...OSIE[i]);
  return a.sub(os.mul(dot(a, os).mul(2)));
};
export const lokalnaFaza = (u, delta, i) => u.faza[i].add(odbij(delta, i).div(SKALE[i]));
export const adresOktawy = (u, delta, i) => lokalnaFaza(u, delta, i).add(u.wezel[i]);
const profil = a => float(SZCZYT + 0.027).sub(a).mul(PION);
const pochodnaGrani = (g, a) => g.div(a).mul(PION);

// Pole bez danych (`mapa` pusta) daje te same shadery: karta trzyma wtedy zastępcze teksele 1 × 1, a `wczytaj` wkłada dane,
// gdy gracz leci do planety. `zwolnij` oddaje pamięć karty. Tak kilka planet mieści się w jednej grze.
function tekstury(p, globus = null, zestaw = null) {
  const pola = new THREE.DataTexture(null, p.w, p.h, THREE.RGBAFormat, THREE.FloatType);
  const odcinki = new THREE.DataTexture(null, p.w, p.h);
  const poziomy = new THREE.DataTexture(null, p.w, p.h, p.jeziora ? THREE.RGFormat : THREE.RedFormat, THREE.FloatType);
  const suche = new THREE.DataTexture(null, p.w, p.h);
  suche.name = 'Planeta 21 — pustynie';
  suche.wrapS = THREE.RepeatWrapping;
  suche.minFilter = suche.magFilter = THREE.LinearFilter;
  const szum = new THREE.Data3DTexture(p.noise, N, N, N);
  szum.format = THREE.RGBAFormat;
  szum.needsUpdate = true;
  // Ziemia ma pomiar na karcie jeszcze przed lotem. Na Marsie tę samą teksturę czyta też kula,
  // ale wczytuje i zwalnia ją teren. Przy odlocie kula wraca do mniejszej siatki.
  const pasma = p.rzezba?.tekstura ?? zestaw?.pelna ?? (p.rzezba ? mapaRzezby(p.rzezba, null) : mapaPasm(p, null));
  const zPola = [pola, odcinki, poziomy, suche, ...(p.rzezba?.tekstura ? [] : [pasma])];
  function wczytaj(d = daneKarty(p)) {
    const dane = [p.mapa, d.odcinki, d.poziomy, p.suche, d.pasma];
    zPola.forEach((t, i) => { t.image.data = dane[i]; t.needsUpdate = true; });
  }
  function zwolnij() { for (const t of zPola) { t.dispose(); t.image.data = null; } }
  if (p.mapa) wczytaj();
  const chmury = szumChmur();
  return { gory: p.gory?.karta ?? null, zPola, wczytaj, zwolnij, pola, odcinki, poziomy, widmo: teksturaWody(), suche, szum, chmury, fronty: mapaPogody(chmury, suche, p.profil?.wyzyny ? { mapa: pola, zakres: p.profil.wyzyny } : null, p.profil?.chmuryGlobu && globus?.chmury ? { mapa: globus.chmury, obrot: p.profil.chmuryGlobu.wiatr / p.R }
    : POGODY[p.profil?.chmuryGlobu?.pogoda] ? { masa: pogodaPlanety(TSL, q => texture3D(chmury, q, float(0)), POGODY[p.profil.chmuryGlobu.pogoda]), obrot: p.profil.chmuryGlobu.wiatr / p.R } : null), pasma };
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

function odlegloscRzeki(tex, xy, adres, cosLat, krok, v, poprawka) {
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
  if (poprawka) v.koryto.assign(vec4(0));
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
    if (poprawka) {
      // Etykieta strugi w poprzek zakola i droga wzdłuż odcinka D8. Obie
      // w metrach siatki mapy. Z zamienia prędkość styczną na przyrost Y.
      const dl = max(length(dir), 1).toVar();
      const bok = vec2(dir.y.negate(), dir.x);
      // Poprawka w metrach siatki mapy. Przy przesunięciu wzdłuż
      // odcinka sama oś zakola przesuwa się w bok o k razy tę drogę.
      const dy = dot(poprawka, dir).div(dl);
      const x = dot(brzeg.yz.mul(krok).add(poprawka), bok).div(dl).sub(k.mul(dy));
      v.koryto.assign(vec4(x, t.mul(dl).mul(krok).add(dy), dl.div(max(length(wektor), 0.01)),
        smoothstep(0, 0.004, min(t, jedenMinus(t)))));
    }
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
export function rzezbaStoku(tex, wsp, wezel, tylkoWysokosc = false) {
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
function cienGor(u, tex, dir, przes, odstep, pasmo, drobne, profilTu, dx, dy, amplitudy) {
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
        // Na Marsie największa skala jest już w pomiarze. Tutaj liczy się tylko wysokość.
        if (amplitudy[i] === 0) continue;
        const n = rzezbaStoku(tex.szum, lokalnaFaza(u, obok, i), u.wezel[i], true).mul(kierunek(i));
        const z = i < GRANIE ? profil(gran(float(SZCZYT).sub(n), odstep.mul(GRAN / SKALE[i]))) : n;
        profilTam.addAssign(z.mul(wagaSiatki(SKALE[i], odstep)).mul(amplitudy[i])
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

// Wierzchołek dysku pod kamerą: odległość od osi, położenie w osiach kamery i planety, kierunek od środka.
export function wierzcholekNaKuli(u, R) {
  const geo = u.wycinki?.pozycja ?? positionGeometry;
  const odleglosc = exp(geo.z.mul(u.log)).sub(1).mul(u.start).toVar();
  const kat = odleglosc.div(R);
  // R*(cos(kąt)-1) wprost zerowałoby krzywiznę w promieniu ponad kilometra.
  const z = sin(kat.mul(0.5)).pow2().mul(-2 * R);
  const lokalne = vec3(geo.xy.mul(sin(kat).mul(R)), z).toVar();
  const przes = u.E.mul(lokalne.x).add(u.N.mul(lokalne.y)).add(u.Z.mul(lokalne.z)).toVar();
  return { odleglosc, lokalne, przes, dir: u.Z.add(przes.div(R)).toVar() };
}

// Położenie w komórkach pola względem floor(xy0), wspólne dla wierzchołka i piksela.
export function komorkiPola(p, u, lokalne, dir, odleglosc) {
  const lon = atan(dir.z, dir.x.negate().add(1e-12)), lat = atan(dir.y, length(dir.xz));
  const geoXY = vec2(lon.div(TAU), lat.div(Math.PI).add(0.5)).mul(vec2(p.w, p.h)).sub(0.5);
  // Lokalna różnica współrzędnych (w komórkach). Blisko stóp omijamy odejmowanie
  // niemal równych kątów w f32. Na biegunach zostaje dokładny rzut sferyczny.
  const xy0 = u.cell.xy;
  const krok = Math.PI * p.R / p.h;
  const dxy = lokalne.xy.div(vec2(u.cell.z, 1).mul(krok));
  const geoDelta = geoXY.sub(floor(xy0));
  const delta = vec2(geoDelta.x.sub(floor(geoDelta.x.div(p.w).add(0.5)).mul(p.w)), geoDelta.y);
  const daleko = smoothstep(u.cell.z.mul(600), u.cell.z.mul(1800), odleglosc);
  const xy = mix(fract(xy0).add(dxy), delta, daleko).toVar();
  const adres = a => {
    const c = a.add(floor(xy0));
    return ivec2(c.x.sub(floor(c.x.div(p.w)).mul(p.w)), clamp(c.y, 0, p.h - 1));
  };
  return { lon, lat, xy0, xy, delta, krok, adres, daleko };
}

// To samo położenie w oczkach drobnego pomiaru względem węzła `u.oczko.xy`. Przy stopach współrzędne
// z płaszczyzny stycznej, z drugim wyrazem rozwinięcia. Dalej z kątów na kuli.
export function oczkaPomiaru(p, u, lokalne, { xy0, delta, krok }, odleglosc) {
  const tg = u.Z.y.div(u.cell.z).div(p.R);
  const blisko = vec2(lokalne.x.div(u.cell.z).mul(lokalne.y.mul(tg).add(1)),
    lokalne.y.sub(lokalne.x.mul(lokalne.x).mul(tg).mul(0.5))).mul(RAZY / krok).add(u.oczko.zw);
  const daleko = delta.mul(RAZY).add((RAZY - 1) / 2).add(floor(xy0).mul(RAZY).sub(u.oczko.xy));
  return mix(blisko, daleko, smoothstep(u.cell.z.mul(15000), u.cell.z.mul(45000), odleglosc));
}

function grunt(p, tex, u, v, samaGlebia = false) {
  const R = p.R, amplitudy = p.amplitudy ?? AMPLITUDY;
  return Fn(() => {
    const { odleglosc, lokalne, przes, dir } = wierzcholekNaKuli(u, R);
    // Wczytaj kolor Marsa, zanim pojawią się robocze wartości rzeźby i jej gradientów.
    // Noc znika przy cosinusie 0,18. Dajemy zapas na wszystkie wierzchołki trójkąta.
    // Przy 640 pasach i 768 kierunkach nawet skrajne oczko ma przekątną poniżej 0,08 rad.
    const n0 = lokalne.div(R).add(vec3(0, 0, 1));
    const kafle = !samaGlebia && tex.globus && !u.zOrbity && tex.kafle;
    const rozstaw = kafle ? odstepSiatki(odleglosc, u).toVar() : null;
    const kolorKafla = kafle ? kafle.czytajWierzcholek(dir, rozstaw, dot(n0, u.sun).lessThan(0.26).toVar()) : null;
    const komorki = komorkiPola(p, u, lokalne, dir, odleglosc), { lon, lat, xy0, xy, krok, adres } = komorki;
    const ij = floor(xy).toVar(), f = fract(xy).toVar();
    const czytaj = (x, y) => textureLoad(tex.pola, adres(ij.add(vec2(x, y)))).toVar();
    const a = czytaj(0, 0), b = czytaj(1, 0), c = czytaj(0, 1), d = czytaj(1, 1);
    const pole = mix(mix(a, b, f.x), mix(c, d, f.x), f.y).toVar();
    const cosLat = length(dir.xz).max(0.01).toVar();
    const poprawka = !samaGlebia && u.poprawkaNurtu
      ? u.poprawkaNurtu.mul(jedenMinus(komorki.daleko)) : null;
    const { brzeg: odNurtu, lustro } = odlegloscRzeki(tex, xy, adres, cosLat, krok, v, poprawka);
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
    const odstep = rozstaw ?? odstepSiatki(odleglosc, u).toVar();
    // Pomiar gęstszy niż pole (probka() robi to samo): x waga, yz przyrost wysokości na metr.
    // Gdy trójkąty nie rozróżniają jego oczek, wraca pole, czyli średnia z tych samych danych.
    const pomiar = p.rzezba ? vec3(0).toVar() : null;
    if (pomiar) {
      const waga = jedenMinus(smoothstep(870, 1700, odstep)).mul(smoothstep(STREFA, 0.75, rzeka)).toVar();
      If(waga.greaterThan(0), () => {
        const q = oczkaPomiaru(p, u, lokalne, komorki, odleglosc).toVar();
        const r = rzezbaPomiaru(tex.pasma, q, u.oczko.xy, p.rzezba.w, p.rzezba.h);
        const z = r.x.add(BIAS).toVar();
        const dno = min(0, pole.x.add(DNO_POMIARU)).mul(jedenMinus(smoothstep(-DNO_POMIARU, -DNO_POMIARU / 2, z)));
        pole.x.assign(mix(pole.x, z.add(dno), waga));
        pomiar.assign(vec3(waga, r.y.mul(RAZY / krok), r.z.mul(RAZY / krok)));
        // Prawdziwe granie co 2 km (Ziemia): tylko tam, gdzie siatka ma na nie dość wierzchołków.
        if (tex.gory) {
          const wagaGor = jedenMinus(smoothstep(420, 900, odstep)).mul(waga).toVar();
          If(wagaGor.greaterThan(0), () => {
            const gor = goryPomiaru(tex.gory, q, u).mul(wagaGor).toVar(), naMetr = GORY.w / p.w / krok;
            pole.x.addAssign(gor.x); pomiar.assign(vec3(pomiar.x, pomiar.y.add(gor.y.mul(naMetr)), pomiar.z.add(gor.z.mul(naMetr))));
          });
        }
      });
    }
    const dolina = smoothstep(0, DOLINA, rzeka).toVar();
    const skalisty = smoothstep(400, 2900, pole.x).toVar();
    const suchy = (x, y) => textureLoad(tex.suche, adres(ij.add(vec2(x, y)))).toVar();
    const qa = suchy(0, 0), qb = suchy(1, 0), qc = suchy(0, 1), qd = suchy(1, 1);
    const osad = mix(mix(qa, qb, f.x), mix(qc, qd, f.x), f.y);
    const pustynia = pokryciePustyni(osad, pole.x, dolina, p.profil?.pustynia);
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
    // Skarpy tylko tam, gdzie pomiar jest nierówny (jak `out.kanion` w probka()).
    const progi = p.profil?.kaniony;
    if (progi) prog.mulAssign(smoothstep(progi[0], progi[1], pole.w).mul(progi[2]));
    let poziom = najblizszy(a.x, b.x, c.x, d.x).sub(12);
    const lustroJeziora = pomiar ? float(0).toVar() : null;
    if (pomiar) {
      const odczyt = (x, y) => textureLoad(tex.poziomy, adres(ij.add(vec2(x, y)))).g.toVar();
      const A = odczyt(0, 0), B = odczyt(1, 0), C = odczyt(0, 1), D = odczyt(1, 1);
      const najwyzsze = max(max(A, B), max(C, D)).toVar();
      If(najwyzsze.greaterThan(0), () => {
        const pokrycie = mix(mix(min(A, 1), min(B, 1), f.x), mix(min(C, 1), min(D, 1), f.x), f.y);
        lustroJeziora.assign(najwyzsze.sub(jedenMinus(smoothstep(0, 0.25, pokrycie)).mul(SPADEK_JEZIOR)));
        jezioro.assign(pole.x.sub(lustroJeziora).div(BRZEG_JEZIOR).clamp(-1, 1));
      });
    } else if (p.jeziora) {
      const odczyt = (x, y) => textureLoad(tex.poziomy, adres(ij.add(vec2(x,y)))).g.toVar();
      const A = odczyt(0,0), B = odczyt(1,0), C = odczyt(0,1), D = odczyt(1,1);
      const brzeg = float(0.5).sub(mix(mix(min(A,1), min(B,1), f.x), mix(min(C,1), min(D,1), f.x), f.y)).toVar();
      const jez = max(max(A,B), max(C,D)).toVar();
      poziom = jez.greaterThan(0).and(brzeg.lessThan(jezioro)).select(jez, poziom).toVar();
      jezioro.assign(jez.greaterThan(0).select(min(jezioro, brzeg), jezioro));
    }
    const poza = (pomiar ? mix(lustroJeziora.greaterThan(0).select(0.15, 0), 1, smoothstep(0.002, 0.107, jezioro))
      : smoothstep(0.002, 0.107, jezioro)).toVar();
    if (!samaGlebia) v.prog.assign(prog.mul(poza));
    const gladkie = jedenMinus(pustynia.y.mul(0.92).add(pustynia.z.mul(0.99))).toVar();
    if (p.profil?.rowniny) gladkie.mulAssign(jedenMinus(smoothstep(0.34, 0.91, pustynia.x)
      .mul(jedenMinus(smoothstep(0.06, 0.42, pole.w))).mul(p.profil.rowniny)));
    const kopula = smoothstep(0.91, 0.961, dir.y.negate()).mul(jedenMinus(smoothstep(0.06, 0.78, pole.w)));
    const granie = p.graniePomiaru ? skalisty.mul(pole.w.mul(0.44).add(0.16)) : skalisty;
    const pasmo = pole.w.mul(0.22).add(0.036).add(granie.mul(0.82)).mul(smoothstep(-60, 780, pole.x))
      .mul(dolina).mul(gladkie).mul(jedenMinus(kopula.mul(0.96))).toVar();
    const piarg = mix(brzeg, smoothstep(0, 0.006, rzeka), skalisty);
    const drobne = pole.w.mul(0.66).add(0.27).mul(smoothstep(-12, 72, pole.x)).mul(piarg).mul(gladkie).toVar();
    const linia = p.profil?.brzegi ? float(0).toVar() : null;
    if (linia) linia.assign(smoothstep(-70, -12, pole.x).mul(smoothstep(30, 120, pole.x).oneMinus()).mul(brzeg).mul(p.profil.brzegi));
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
        const w = udzial.mul(amplitudy[i]).mul(mix(pasmo, drobne, UDZIAL_DETALU[i])).toVar();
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
          if (linia && i >= 2 && i <= 8) {
            const s = linia.mul(udzial).mul(LINIA_BRZEGU[i - 2]).toVar();
            relief.addAssign(n.w.mul(s));
            nachylenie.addAssign(gradient.mul(s));
          }
          if (i >= 3 && i <= 8) {
            const pole = i <= 5 ? zebra : szczeliny;
            pole.addAssign(vec4(gradient, n.w).mul(udzial).mul(ZEBRA[i - 3]));
          }
          if (i >= 2 && i <= 7) {
            if (i === 2) duze.assign(vec4(gradient, n.w).add(masyw.mul(1.21)));
            else if (i % 2 === 0) duze.assign(vec4(gradient, n.w));
            else {
              const indeks = (i - 3) / 2, wiatr = wydmyPola(p)[indeks];
              const waga = wagaSiatki(wiatr.okres * 0.38, odstep).toVar();
              const sila = indeks === 0 ? pustynia.y.add(prog.w) : pustynia.y;
              If(sila.mul(waga).greaterThan(0), () => {
                const ksztalt = profilPustyni(wiatr, u.wiatr['xyz'[indeks]], przes, duze, vec4(gradient, n.w),
                  pokrycieWydmy(wiatr, p, pustynia.y, pole.x), prog);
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
    // Ten sam mnożnik co w probka(). Bez profilu nie wchodzi do kodu shadera.
    const stoliwo = vec4(0).toVar();
    const silaStolu = razyProfil(smoothstep(0.26, 0.90, prog.w).mul(smoothstep(0.05, 0.21, min(rzeka, jezioro)))
      .mul(wagaSiatki(SKALE[4], odstep)), p.profil?.stoliwa).toVar();
    If(silaStolu.greaterThan(0), () => {
      stoliwo.assign(profilStoliwa(zebra, szczeliny, odstep).mul(silaStolu));
      formy.addAssign(stoliwo);
    });
    if (!samaGlebia) v.stoliwo.assign(stoliwo.w);
    const silaKr = p.profil?.kratery ? float(0).toVar() : null;
    if (silaKr) {
      silaKr.assign(silaKraterow(p.profil.kratery, pustynia.x, pustynia.y, pole.w, min(rzeka, jezioro)));
      If(silaKr.greaterThan(0), () => {
        for (const [i, udzial] of OKTAWY_KRATEROW) {
          const waga = wagaSiatki(SKALE[i] * SZCZEGOL_KRATERU, odstep).toVar();
          If(waga.greaterThan(0), () => {
            const k = krateryOktawy(tex.szum, lokalnaFaza(u, przes, i).toVar(), u.wezel[i], odbij(dir, i).toVar(), silaKr.mul(udzial).toVar(), tex.przesiew);
            formy.addAssign(vec4(odbij(k.xyz, i), k.w.mul(SKALE[i])).mul(waga));
          });
        }
      });
    }
    const wciecie = jedenMinus(dolina).mul(min(max(0, pole.x).mul(0.22), skalisty.mul(275).add(38)))
      .add(jedenMinus(brzeg).mul(12));
    const odRzeki = smoothstep(0, STREFA, rzeka).toVar();
    const bokSkarpy = skalisty.mul(0.009).add(0.0034), skok = skalisty.mul(55).add(3.2);
    const skarpa = smoothstep(0, bokSkarpy, rzeka).mul(skok);
    const dno = mix(lustro.add(skarpa), pole.x.sub(wciecie), odRzeki);
    const h = (pomiar ? dno.add(relief.add(formy.w).mul(poza)) : mix(poziom, dno.add(relief).add(formy.w), poza)).toVar();
    if (pomiar) If(lustroJeziora.greaterThan(0), () => {
      jezioro.assign(h.sub(lustroJeziora).div(BRZEG_JEZIOR).clamp(-1, 1));
      h.assign(max(h, lustroJeziora));
    });
    const powierzchnia = profilPolarny(v, dir, pole, rzeka, h, lod, odstep,
      { stokLodu, stokZaspy, stokDoliny, gradNurtu, nachylenie, zGraniami: !pomiar });
    v.warunki.assign(vec4(h, pole.yz, min(jezioro, rzeka)));
    v.delta.assign(przes);
    // Normalne i cień gór służą wyłącznie do oświetlenia. Fala przesuwa też geometrię głębi.
    if (!samaGlebia) {
      if (u.zOrbity) u.zOrbity.wierzcholek({ u, lokalne, dir, odstep });
      else if (tex.globus) {
        const g = kolorKafla;
        const uv = g ? null : vec2(fract(lon.div(TAU)), lat.div(Math.PI).add(0.5));
        const dzien = g ? g.barwa : texture(tex.globus.dzien, uv, float(0)).rgb;
        const noc = g ? g.noc.r : texture(tex.globus.noc, uv, float(0)).r;
        const lad = p.profil?.lad;
        v.mapa.assign(vec4(lad ? barwaLadu(dzien, pustynia.x, lad) : dzien, noc));
      }
      nachylenie.addAssign(formy.xyz);
      const t = sat(rzeka.div(STREFA));
      const zbocze = t.mul(jedenMinus(t)).mul(6 / STREFA).mul(pole.x.sub(wciecie).sub(lustro).sub(skarpa));
      const fSkarpy = sat(rzeka.div(bokSkarpy));
      const stokSkarpy = fSkarpy.mul(jedenMinus(fSkarpy)).mul(6).mul(skok).div(bokSkarpy).mul(jedenMinus(odRzeki));
      nachylenie.addAssign(gradNurtu.mul(zbocze.add(stokSkarpy)));
      let dx = mix(b.x.sub(a.x), d.x.sub(c.x), f.y).div(krok).div(max(0.06, length(dir.xz)));
      let dy = mix(c.x.sub(a.x), d.x.sub(b.x), f.x).div(krok);
      let grad = mix(nachylenie, stokLodu, smoothstep(0, 0.1, powierzchnia.sub(max(0, h))));
      if (pomiar) {
        // Nachylenie pomiaru jest dokładne, więc sięga aż do lustra wody i idzie w osiach wierzchołka.
        dx = mix(dx, pomiar.y.div(max(0.06, length(dir.xz))), pomiar.x).toVar();
        dy = mix(dy, pomiar.z, pomiar.x).toVar();
        grad = grad.mul(poza).add(E.mul(dx).add(cross(dir, E).mul(dy)).mul(smoothstep(-10, 0, h)))
          .mul(step(0, jezioro));
      }
      const wOsiach = vec3(dot(grad, u.E), dot(grad, u.N), dot(grad, u.Z));
      const spadek = pomiar ? wOsiach.toVar() : wOsiach.add(vec3(dx, dy, 0).mul(smoothstep(-10, 0, h)));
      const bezPionu = spadek.sub(n0.mul(dot(n0, spadek)));
      v.norm.assign(normalize(n0.sub(pomiar ? bezPionu : bezPionu.mul(poza))));
      v.siatka.assign(silaKr ? vec4(odleglosc, pasmo.mul(poza), drobne.mul(poza), silaKr)
        : vec3(odleglosc, pasmo.mul(poza), drobne.mul(poza)));
      v.pasmo.assign(vec4(stokPasma, pole.x));
      const cien = cienGor(u, tex, dir, przes, odstep, pasmo, drobne, profilTu, dx, dy, amplitudy);
      v.cien.assign(max(cien, cienStoliwa(u, tex, dir, przes, silaStolu, stoliwo.w)));
      if (pomiar) v.cien.assign(max(v.cien, cienRzezby(p, u, tex.pasma, dir, xy0, xy, max(0, h), krok, odleglosc)));
    }
    const bokFali = u.ladowisko?.ocean ? vec2(0).toVar() : null;
    const fala = wysokoscFali(u, v, tex.widmo, przes, dir, h, min(jezioro, rzeka), odstep, krok, bokFali);
    const pos = lokalne.add(n0.mul(powierzchnia.add(fala))).sub(vec3(0, 0, u.baza));
    const tafla = bokFali ? pos.add(vec3(bokFali, 0)) : pos;
    const powierzchniaKoncowa = u.ladowisko ? u.ladowisko.grunt(tafla, v) : tafla;
    v.pos.assign(powierzchniaKoncowa);
    if (u.walka && !samaGlebia) u.walka.wierzcholek(powierzchniaKoncowa);
    return powierzchniaKoncowa;
  })();
}

// Podczas hamowania cytadeli najpierw łączymy w HDR grunt, pył i dysze.
// Korekcję barw przejmuje wówczas wspólny post po obliczeniu poświaty.
export function kolorSceny(u, kolor) {
  if (u.widokLokalny) return kolor; // HDR przed wspólnym postem gry
  const ekran = linearDoSrgb(acesGry(kolor));
  return u.ladowisko?.hdr ? u.ladowisko.hdr.greaterThan(0).select(kolor, ekran) : ekran;
}

function atmosfera(ray, u) {
  const s = dot(ray, u.sun);
  // Na powierzchni planety jasna aureola nad chmurą zwęża się ku
  // tarczy. Ciepła, rozległa poświata zostaje przy niskim Słońcu.
  const rumieniec = moc(s, 7).mul(0.55).add(moc(s, 90).mul(0.4));
  let blask = barwaProfilu(u.niebo?.blask, [1.3, 0.71, 0.31]).mul(rumieniec);
  if (u.widokLokalny) {
    const dzien = smoothstep(0.04, 0.4, u.sun.z);
    // Mie — wąski płat do przodu. Kosztowna potęga o wykładniku
    // 3/2 sprowadza się do iloczynu i pierwiastka.
    const kat = max(0, jedenMinus(s)).toVar();
    const mian = kat.mul(132).add(1).toVar();
    const aureola = float(1.15).div(mian.mul(sqrt(mian))).add(float(1.9).div(kat.mul(2900).add(1)));
    const rozproszone = barwaProfilu(u.niebo?.rozproszone, [0.035, 0.081, 0.16]).mul(moc(s, 5));
    blask = mix(blask, rozproszone.add(barwaProfilu(u.niebo?.aureola, [1, 0.94, 0.83]).mul(aureola)), dzien);
  }
  // Skończone nachylenie przy zerze, także w mgle za smugami światła.
  const pion = ray.z.add(sqrt(ray.z.pow2().add(0.0009))).mul(0.5);
  const zenit = mix(barwaProfilu(u.niebo?.horyzont, [0.38, 0.60, 0.89]), barwaProfilu(u.niebo?.zenit, [0.012, 0.083, 0.29]), pow(sat(pion), 0.31));
  const zachod = jedenMinus(smoothstep(-0.035, 0.31, u.sun.z)).mul(jedenMinus(smoothstep(0, 0.63, ray.z)));
  const niebo = mix(zenit, barwaProfilu(u.niebo?.zachod, [0.94, 0.34, 0.13]), zachod);
  const noc = mix(barwaProfilu(u.niebo?.noc?.[0], [0.011, 0.023, 0.055]), barwaProfilu(u.niebo?.noc?.[1], [0.001, 0.003, 0.009]), sat(ray.z));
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
  const rzadko = u.profil?.rosliny?.rzadko ?? 0;
  const maska = smoothstep(float(0.45 + rzadko).sub(filtr), filtr.add(0.64 + rzadko), grupa.add(rejon).add(wilg.sub(0.5).mul(0.47)));
  return { maska, kepa, plama };
}

// Światło odbite od bliskiej wody może przekroczyć biel. Ten sam
// warunek chroni je w przebiegu głębi i przy nakładaniu materiału.
function matowyGrunt(v, piksel) {
  return piksel.greaterThanEqual(KRES_REFLEKSU).or(v.warunki.x.greaterThan(120).and(v.warunki.w.greaterThan(0.01)));
}

function krajobraz(p, tex, u, v, korony, grupy, podstawa, pustynia, trawaNowa = null) {
  const amplitudy = p.amplitudy ?? AMPLITUDY;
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
    // Wielkość piksela na gruncie decyduje, które szczegóły jeszcze widać. Grunt w mniejszym celu (`gruntWSkali.js`)
    // liczy ją jak na ekranie, inaczej gubi ziarno dalekich lasów.
    const miara = bok => u.miaraPiksela ? bok.mul(u.miaraPiksela) : bok;
    const piksel = miara(max(length(dx), length(dy))).toVar();
    // Fale pluska (`src/3d/plusk/tafla.js`) mają własne nachylenie w pikselu, dokładniejsze niż siatka terenu.
    if (u.ladowisko?.fale) stokFali.addAssign(u.ladowisko.fale(v.pos, piksel, u));
    const poprzek = miara(min(length(dx), length(dy))).toVar();
    const rozrzut = float(0).toVar();
    rozrzut.assign(abs(dFdx(h)).add(abs(dFdy(h))));
    const zmianaBrzegu = p.rzezba ? float(0).toVar() : null;
    if (zmianaBrzegu) zmianaBrzegu.assign(abs(dFdx(rzeka)).add(abs(dFdy(rzeka))));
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
      // Skale 3–28 km między prowincjami a plamami pyłu. Tu kończy się rozdzielczość mapy orbitalnej.
      // Dwa okresy i nierówna siła drobnej skali, bo sama jedna wygląda z góry jak równy deseń.
      const smugiPylu = p.profil?.lad ? float(0).toVar() : null;
      if (smugiPylu) {
        smugiPylu.assign(0);
        If(dystans.greaterThan(1800), () => {
          const duze = atlas(1, 2.2), male = atlas(2, 2.5);
          smugiPylu.assign(duze.a.sub(0.5).mul(0.72).add(duze.r.sub(0.5).mul(0.34))
            .add(male.r.sub(0.5).mul(0.42).add(male.a.sub(0.5).mul(0.34)).mul(smoothstep(0.36, 0.62, duze.g).mul(0.85).add(0.15))));
        });
      }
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
      // Linia brzegu z oktaw, których siatka z tej odległości już nie niesie. Bez nich zatoki są obłe.
      const linia = p.profil?.brzegi ? float(0).toVar() : null;
      if (linia) linia.assign(0);
      // SKALE maleją. Pomijamy całą trójkę, jeśli siatka już niesie
      // najdrobniejszą z nich lub nawet największa ma obie wagi zerowe.
      const przedzial = (od, doI) => {
        If(odstep.mul(PROBEK_PELNA).greaterThan(SKALE[doI - 1])
          .and(min(piksel, odstep).mul(PROBEK_MIN).lessThan(SKALE[od])), () => {
          for (let i = od; i < doI; i++) {
            // Drobniejsze skale zasilają też linię brzegu, nawet bez wysokości.
            if (i < GRANIE && amplitudy[i] === 0) continue;
            const l = SKALE[i];
            const wSiatki = wagaSiatki(l, odstep).toVar();
            const wPiksela = max(wSiatki, wagaSiatki(l, piksel)).toVar();
            If(wPiksela.mul(jedenMinus(wSiatki)).greaterThan(0.004), () => {
              const q = lokalnaFaza(u, v.delta, i);
              const w = mix(v.siatka.y, v.siatka.z, UDZIAL_DETALU[i]);
              const n = rzezbaStoku(tex.szum, q, u.wezel[i]).mul(kierunek(i));
              if (i >= GRANIE) {
                szlif.addAssign(odbij(n.xyz, i).mul(wPiksela.sub(wSiatki)).mul(amplitudy[i] / l).mul(w));
                if (linia && i <= 8) linia.addAssign(n.w.mul(wPiksela.sub(wSiatki)).mul(LINIA_BRZEGU[i - 2] * p.profil.brzegi));
                return;
              }
              const g = float(SZCZYT).sub(n.w).toVar();
              const ostra = pochodnaGrani(g, gran(g, piksel.mul(GRAN / l))).mul(wPiksela);
              const wKsztalcie = pochodnaGrani(g, gran(g, odstep.mul(GRAN / l))).mul(wSiatki);
              szlif.addAssign(odbij(n.xyz, i).mul(ostra.sub(wKsztalcie)).mul(amplitudy[i] / l).mul(w));
            });
          }
        });
      };
      for (let i = 0; i < SKALE.length; i += 3) przedzial(i, Math.min(i + 3, SKALE.length));
      if (p.profil?.kratery) If(v.siatka.w.greaterThan(0), () => {
        for (const [i, udzial] of OKTAWY_KRATEROW) {
          const l = SKALE[i] * SZCZEGOL_KRATERU;
          const w = max(0, wagaSiatki(l, piksel).sub(wagaSiatki(l, odstep))).toVar();
          If(w.greaterThan(0.004), () => {
            const k = krateryOktawy(tex.szum, lokalnaFaza(u, v.delta, i).toVar(), u.wezel[i], odbij(dir, i).toVar(), v.siatka.w.mul(udzial).toVar(), tex.przesiew);
            szlif.addAssign(odbij(k.xyz, i).mul(w));
          });
        }
      });
      // Kiedy siatka nie mieści już wydmy, obliczamy jej nachylenie w pikselu.
      If(v.suche.y.add(v.prog.w).greaterThan(0), () => {
        for (const [j, wiatr] of wydmyPola(p).entries()) {
          const w = wagaSiatki(wiatr.okres * 0.67, piksel).sub(wagaSiatki(wiatr.okres * 0.38, odstep)).toVar();
          const sila = j === 0 ? v.suche.y.add(v.prog.w) : v.suche.y;
          If(w.mul(sila).greaterThan(0.001), () => {
            const warstwa = i => {
              const n = rzezbaStoku(tex.szum, lokalnaFaza(u, v.delta, i), u.wezel[i]).mul(kierunek(i));
              return vec4(odbij(n.xyz, i).div(SKALE[i]), n.w).toVar();
            };
            const duze = j === 0 ? warstwa(2).add(warstwa(0).mul(1.21)) : warstwa(wiatr.i);
            const ksztalt = profilPustyni(wiatr, u.wiatr['xyz'[j]], v.delta, duze, warstwa(wiatr.i + 1),
              pokrycieWydmy(wiatr, p, v.suche.y, v.pasmo.w), v.prog);
            szlif.addAssign(ksztalt.xyz.mul(w));
          });
        }
      });
      // W widoku regionu jedna góra wciąż zajmuje kilka pikseli, choć
      // siatka już jej nie unosi. Dopełnienie spadku jak dla wydm.
      const widokStolu = razyProfil(wagaSiatki(SKALE[4], piksel).sub(wagaSiatki(SKALE[4], odstep))
        .mul(smoothstep(0.26, 0.90, v.prog.w)).mul(smoothstep(0.05, 0.21, rzeka)), p.profil?.stoliwa);
      If(widokStolu.greaterThan(0.001), () => {
        const wzgorze = vec4(0).toVar();
        for (let i = 3; i <= 5; i++) {
          const n = rzezbaStoku(tex.szum, lokalnaFaza(u, v.delta, i), u.wezel[i]).mul(kierunek(i));
          wzgorze.addAssign(vec4(odbij(n.xyz, i).div(SKALE[i]), n.w).mul(ZEBRA[i - 3]).mul(wagaSiatki(SKALE[i], piksel)));
        }
        szlif.addAssign(profilStoliwa(wzgorze, vec4(0), piksel.max(68)).xyz.mul(widokStolu));
      });
      const nierownosci = vec3(dot(szlif, u.E), dot(szlif, u.N), dot(szlif, u.Z)).toVar();
      // Wykop po wbitym kadłubie (`src/3d/osrodek/`): nachylenie pola i brył, jak u drobnych oktaw liczone w pikselu.
      if (u.ladowisko?.rzezba) nierownosci.addAssign(u.ladowisko.rzezba(v.pos, piksel, u));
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
      const suchszy = (p.profil?.rosliny?.rzadko ?? 0) / 0.47;
      const las = smoothstep(0.30 + suchszy, 0.83 + suchszy, wilg).toVar();
      const podszyt = float(1).toVar(), trawa = float(1).toVar(), siano = float(0.5).toVar(), drzewostan = u.dalekiLas.gesty && float(0.5).toVar();
      // Jałowa planeta w barwach globu nie ma lasów ani łąk: bez ich szumów grunt rysuje się o jedną piątą szybciej.
      if (!u.zOrbity) If(piksel.lessThan(2800).and(h.greaterThan(0)), () => {
        // Rozkład identyczny ze zwarcie(). Kiedy piksel obejmuje wiele drzew,
        // łagodniejszy próg zachowuje udział koron i prześwitów.
        const { maska, kepa, plama } = plamyLasu(tex, u, v.delta, wilg, piksel);
        las.assign(mix(maska, las, smoothstep(700, 2800, piksel)));
        siano.assign(kepa.mul(0.6).add(plama(8).mul(0.4)));
        if (drzewostan) drzewostan.assign(smoothstep(...DRZEWOSTAN, plama(4).mul(0.5).add(plama(6).mul(0.5))));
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
      const lad = p.profil?.lad;
      const laka = mix(barwaProfilu(lad?.laka?.[0], [0.212, 0.165, 0.052]), barwaProfilu(lad?.laka?.[1], [0.05, 0.135, 0.026]),
        smoothstep(0.25, 0.65, wilg.add(plamy.mul(0.92)).add(mikro.mul(0.24)).sub(siano.sub(0.5).mul(0.91)))).mul(trawa);
      const korona = mix(barwaProfilu(lad?.korona?.[0], [0.043, 0.094, 0.017]), barwaProfilu(lad?.korona?.[1], [0.009, 0.047, 0.023]), sat(wilg.add(plamy))).mul(podszyt);
      const step = mix(mix(laka, korona, las), barwaProfilu(lad?.step, [0.53, 0.32, 0.142]), suchosc.mul(jedenMinus(las.mul(0.68))));
      const zielen = mix(barwaProfilu(lad?.przyWodzie, [0.045, 0.158, 0.055]), step, smoothstep(0.005, 0.085, rzeka.add(plamy.mul(0.17))));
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
      const kamien = mix(barwaProfilu(lad?.kamien?.[0], [0.055, 0.064, 0.079]), barwaProfilu(lad?.kamien?.[1], [0.264, 0.204, 0.154]),
        smoothstep(-0.3, 0.44, szorstkosc.mul(1.7).sub(plyty.mul(0.29)).add(ton.mul(0.3)).add(0.08)));
      const przeswit = smoothstep(0.16, 0.55, plyty.mul(0.46).sub(ton.mul(0.67)).sub(mikro.mul(0.56)));
      const gleba = mix(barwaProfilu(lad?.gleba?.[0], [0.19, 0.115, 0.056]), barwaProfilu(lad?.gleba?.[1], [0.068, 0.046, 0.021]), sat(wilg.mul(0.59).add(las.mul(0.44))));
      const darn = mix(zielen, gleba, przeswit.mul(jedenMinus(suchosc)).mul(0.85));
      const kosowka = mix(darn, vec3(0.128, 0.111, 0.048), jedenMinus(smoothstep(0.24, 0.41, klimat)).mul(0.82));
      const klimatLasu = smoothstep(0.34, 0.48, temp.sub(h.sub(baza).mul(0.00016))).mul(smoothstep(0.17, 0.42, wilg)).toVar();
      const pokrywaLasu = las.mul(klimatLasu).mul(smoothstep(380, 4200, dystans));
      const rosliny = mix(mix(kosowka, kamien, glazy), korona, pokrywaLasu.mul(0.86));
      const glebaPodLasem = osady(u, v, rosliny, sciana, ton, plyty, szorstkosc, mikro, region, piksel, pion, normalna, rozrzut);
      const skaly = mix(glebaPodLasem, vec3(0.76, 0.83, 0.93), snieg);
      const hBrzegu = linia
        ? h.add(linia.mul(smoothstep(-70, -12, h)).mul(jedenMinus(smoothstep(30, 120, h)))).toVar() : h;
      const brzegi = u.ladowisko?.rzeka?.brzegi;
      const nurt = rzeka.add(pole.r.sub(0.47).mul(0.008).add(detal(skala.a, 46).sub(0.5).mul(0.003))
        .mul(mix(0.12, 1, smoothstep(0.001, 0.009, v.nurt.w)))).toVar();
      const zwirowisko = smoothstep(0, 0.001, v.nurt.w).mul(smoothstep(1, 21, h))
        .mul(jedenMinus(smoothstep(0.001, 0.004, nurt)));
      let piasek = smoothstep(0, mix(lad?.pasPlazy ?? 18, 7, zwirowisko), min(hBrzegu, nurt.mul(15500)).add(mikro.mul(7)));
      // Łachy aż do linii traw. Rozbicie krawędzi i wilgotna obwódka
      // korzystają z tych samych próbek co barwa i normalna gruntu.
      const lacha = brzegi && zwirowisko.mul(brzegi)
        .mul(jedenMinus(smoothstep(0.00016, 0.00155, nurt.add(ton.mul(0.00095)).add(mikro.mul(0.00045)))))
        .mul(jedenMinus(snieg)).toVar();
      if (lacha) piasek = piasek.mul(jedenMinus(lacha)).toVar();
      const twardosc = mix(float(0.34), glazy.mul(0.64).add(0.58), piasek).mul(jedenMinus(snieg.mul(0.79)))
        .mul(jedenMinus(v.suche.y.mul(0.92).add(v.suche.z.mul(0.68)))).toVar();
      if (u.ladowisko?.faktura) twardosc.mulAssign(u.ladowisko.faktura(piksel));
      const brzeg = mix(barwaProfilu(lad?.plaza, [0.48, 0.37, 0.22]), mix(kamien, skaly, snieg), zwirowisko.mul(0.88));
      const albedo = mix(brzeg, skaly, piasek)
        .mul(clamp(ton.mul(twardosc).mul(1.36).add(szorstkosc.mul(0.7)).add(mikro.mul(0.22)).add(1), 0.19, 1.94)).toVar();
      if (lacha) albedo.mulAssign(mix(1, clamp(mikro.mul(1.37).add(ton.mul(0.59))
        .add(smoothstep(0, 0.00045, nurt).mul(0.65)).add(0.67), 0.37, 1.86), lacha));
      normalna.assign(normalize(normalna.sub(nachylenie.sub(pion.mul(dot(nachylenie, pion))).mul(twardosc))));
      const cien = cienZPrzekroju ?? cienChmur(tex, u.doChmur, u.promienChmur, dir, nadZeremChmur(u, max(0, h).mul(0.001)), slonce);
      // Grunt w barwach i świetle globu (`src/3d/ziemiaLot/gruntZOrbity.js`): własne światło dali jest wtedy zbędne.
      const orb = u.zOrbity;
      const dal = orb ? float(0) : smoothstep(30000, 180000, dystans).mul(0.53)
        .add(smoothstep(110000, 1200000, dystans).mul(0.47)).mul(smoothstep(22000, 55000, u.wys)).mul(u.relief).toVar();
      const pasma = orb ? { otoczenie: float(1), snieg: float(1) } : swiatloPasm(p, tex, u, dir, piksel, slonce, dal, normalna, h);
      const bezposrednie = orb ? orb.slonce({ u, normalna, slonce }) : mix(max(0, dot(normalna, u.sun)), pasma.swiatlo, dal);
      let osw = bezposrednie.mul(cien).mul(1.38).mul(jedenMinus(v.cien.mul(orb ? orb.ileRzezby(u).mul(0.94) : 0.94)));
      const wypelnienie = barwaProfilu(orb ? orb.niebo : p.profil?.wypelnienie, [0.127, 0.173, 0.248]).mul(jedenMinus(sat(stok).mul(0.42)));
      const pokrycie = float(0).toVar(), cienLasu = u.przestrzenny && vec2(0).toVar();
      const probkujLas = () => {
        If(u.wys.lessThan(LAS), () => { pokrycie.assign(korony.probkuj(v.pos)); });
        If(u.wys.lessThan(DALEKI_LAS), () => { pokrycie.assign(max(pokrycie, grupy.probkuj(v.pos))); });
      };
      if (cienLasu) If(u.przestrzenny.greaterThan(0), () => {
        If(u.wys.lessThan(LAS), () => { korony.probkuj(v.pos, cienLasu); });
        If(u.wys.lessThan(DALEKI_LAS), () => { grupy.probkuj(v.pos, cienLasu); });
      }).Else(probkujLas);
      else probkujLas();
      If(u.wys.lessThan(zasiegRumoszu(p)), () => { pokrycie.assign(max(pokrycie, podstawa.probkuj(v.pos))); });
      pokrycie.assign(max(pokrycie, pustynia.cien(v.pos)));
      // Duży piksel obejmuje śnieg i wychodnie skalne na tej samej grani.
      const czapa = jedenMinus(smoothstep(-0.15, 0.14, klimat)).mul(pasma.snieg)
        .mul(jedenMinus(smoothstep(0.12, 0.49, odsloniety)));
      const skalne = mix(glebaPodLasem, vec3(0.59, 0.615, 0.68), czapa).toVar();
      const odbicie = dot(skalne, vec3(0.27, 0.62, 0.11));
      let barwa = mix(albedo, mix(skalne, odbicie.mul(vec3(1.14, 0.98, 0.93)), 0.29), dal);
      const orbita21 = orb?.barwa({ u, dir, ray, dx, dy, piksel, slonce,
        szum: (i, skala, przes) => texture3D(tex.chmury, adresOktawy(u, przes ? v.delta.add(przes) : v.delta, i + 1).div(N).mul(skala), float(0)).toVar(),
        stromo: odsloniety, faktura: clamp(ton.mul(twardosc).mul(1.36).add(detal(pole.r, 500).sub(0.48).mul(0.3)).add(detal(skala.a, 46).sub(0.5).mul(0.2)).add(mikro.mul(0.3)).add(1), 0.19, 1.94) });
      if (orb) barwa = orbita21.barwa;
      else if (tex.globus) {
        // Kolor prowincji z tej samej mapy co z kosmosu. Blisko zostają
        // ziarno piasku, wychodnie, roślinność i lokalna rzeźba.
        const rdza = (lad ? smoothstep(0.1, 0.62, v.suche.x) : v.suche.x).mul(jedenMinus(snieg)).mul(jedenMinus(zielenOazy(v.suche, rzeka)));
        const lokalny = lad ? mix(barwa, gruntZMapy(barwa, v.mapa.rgb, lad), rdza)
          : barwa.mul(mix(vec3(1), barwaProfilu(p.profil?.grunt, [1.04, 0.53, 0.36]), rdza));
        // Mapa orbitalna ma 2,6 km na teksel. Smugi pyłu drobniejsze od niej dokłada szum plam.
        const mineral = lad ? pylZMapy(v.mapa.rgb, ton.mul(0.25).add(0.9).add(region.g.sub(0.49).mul(0.5))
          .add(smugiPylu).add(detal(pole.r, 500).sub(0.47).mul(0.4))) : v.mapa.rgb.mul(clamp(ton.mul(0.25).add(0.85), 0.63, 1.15));
        barwa = mix(lokalny, mineral, smoothstep(1800, 36000, dystans).mul(0.86));
      }
      // Zabudowa planety (`ziemiaLot/miasto`): ulice, parcele i cień brył, przed światłem i mgłą.
      const miasto = u.miasto?.({ lok: v.pos, barwa, wysokosc: h, u });
      if (miasto) { barwa = miasto.barwa; osw = osw.mul(miasto.slonce); }
      // Świeża ziemia wchodzi przed światłem i mgłą, więc krater z daleka blednie jak reszta gruntu.
      const wykop = u.ladowisko?.gleba?.({ lok: v.pos, piksel, barwa, normalna, pion, wysokosc: h, snieg, piasek: max(v.suche.y, suchosc.mul(jedenMinus(las))), u });
      if (wykop) { barwa = wykop.barwa; pokrycie.mulAssign(wykop.rosliny); osw = osw.mul(wykop.slonce); }
      const odNieba = wypelnienie.mul(mix(vec3(1), barwaProfilu(p.profil?.wypelnienieDali, [0.76, 0.74, 0.91]).mul(pasma.otoczenie), dal));
      const niebo = miasto ? odNieba.mul(miasto.niebo) : odNieba;
      const zachod = jedenMinus(smoothstep(0.015, 0.43, slonce)).mul(dal);
      const promien = mix(barwaProfilu(p.profil?.promien?.[0], [1.17, 0.99, 0.77]), barwaProfilu(p.profil?.promien?.[1], [1.51, 0.79, 0.50]), zachod);
      const tlo = wykop ? niebo.mul(wykop.niebo) : niebo;
      const swiatlo = cienLasu ? tlo.mul(jedenMinus(cienLasu.x)).add(promien.mul(osw).mul(jedenMinus(cienLasu.y))) : tlo.add(promien.mul(osw));
      let grunt = barwa.mul(swiatlo).mul(jedenMinus(pokrycie.mul(0.82))).mul(jedenMinus(rysy));
      // Dalsze składniki (łąka, woda i odbicie błysków) nadal czytają wspólny odcisk.
      if (cienLasu) {
        grunt = grunt.toVar(); // przed zmianą pokrycia, żeby nie nałożyć cienia lasu drugi raz
        pokrycie.assign(max(pokrycie, mix(cienLasu.x, cienLasu.y, 0.7)));
      }
      let wlasnaLaki = null;
      if (trawaNowa) {
        // Łąka oglądana z daleka: ta sama barwa, światło i podmuch co na kępach (`trawa.js`), w miejscach, gdzie je siejemy.
        const oaza = zielenOazy(v.suche, rzeka).toVar(), susza = v.suche.x.sub(oaza);
        const zyzna = smoothstep(0.22, 0.48, temp.sub(h.sub(baza).mul(0.00016))).mul(smoothstep(0.17, 0.42, max(wilg, oaza.mul(0.65))))
          .mul(jedenMinus(smoothstep(0.1, 0.76, susza)));
        const laki = zyzna.mul(jedenMinus(snieg)).mul(jedenMinus(glazy)).mul(piasek).mul(jedenMinus(dal))
          .mul(jedenMinus(max(pokrywaLasu.mul(0.86), las.mul(0.62)))).mul(mix(0.45, 1, smoothstep(5, 48, dystans))).mul(trawaNowa.wlaczona)
          .mul(wykop ? wykop.rosliny : 1).toVar();
        const suma = vec3(0).toVar();
        suma.assign(grunt);
        if (u.walka) { wlasnaLaki = vec4(0).toVar(); wlasnaLaki.assign(vec4(0)); }
        If(laki.greaterThan(0.002), () => {
          const bujna = mix(bujnosc(tex, u, adresOktawy, v.delta), 0.5, smoothstep(3, 13, piksel)).toVar();
          const odcien = min(0.89, siano.mul(0.78).add(0.11).add(susza.mul(0.65))).add(strzepy(bujna)).add(wLesie.odcien(las));
          const fala = mix(0.4, podmuch(tex, u, adresOktawy, v.delta), jedenMinus(smoothstep(25, 90, piksel)));
          // Kępy w pikselu: jasne czubki na ciemnym spodzie, dopóki piksel jest od nich mniejszy. Dalej zostaje ich średnia.
          const ziarno = float(0.5).toVar();
          If(piksel.lessThan(2.2), () => {
            // Dwie skale naraz, bo jedna daje okrągłe cętki.
            const duze = mix(atlas(11, 8).g, 0.5, smoothstep(0.5, 2.2, piksel)), male = mix(atlas(12, 11).g, 0.5, smoothstep(0.2, 0.9, piksel));
            ziarno.assign(smoothstep(0.36, 0.66, duze.mul(0.45).add(male.mul(0.55))));
          });
          const jasnosc = mix(0.68, 0.82, smoothstep(300, 1700, dystans)).mul(ziarno.sub(0.5).mul(mix(0.24, 0.42, smoothstep(40, 160, dystans))).add(1))
            .mul(mix(1, trawa, 0.55)).mul(bujna.sub(0.5).mul(0.2).add(1)).mul(wLesie.jasnosc(las)).mul(wPodmuchu(fala));
          const sw = swiatloTrawy(p, u, { ku: dot(normalna, u.sun), cien: cien.mul(jedenMinus(v.cien.mul(0.94))), ray, noc: false });
          const bezSwiatla = zabarw(barwaLaki(odcien, 0.08), p.profil?.rosliny?.barwa).mul(jasnosc);
          wlasnaLaki?.assign(vec4(bezSwiatla, laki));
          suma.assign(mix(grunt, bezSwiatla.mul(sw)
            .mul(jedenMinus(pokrycie.mul(0.77))), laki));
        });
        grunt = suma;
      }
      if (wykop) grunt = grunt.add(wykop.zar);
      // Po wzmocnieniu cienia zbocza brzeg może przecinać piksel. Wyznacz
      // udział wody w tym pikselu z przedziału wysokości, bez przesuwania brzegu.
      const filtr = min(95, rozrzut.mul(0.60)).mul(dal);
      const brzegMorza = hBrzegu.sub(v.przyboj).add(mikro.mul(0.07));
      const morze = jedenMinus(smoothstep(float(-0.038).sub(filtr), filtr.add(0.038), brzegMorza));
      const promienFiltra = piksel.mul(0.44 / (Math.PI * p.R / p.h));
      const limit = p.jeziora ? mix(0.05, 0.0006, smoothstep(0, 0.0008, v.nurt.w)) : 0.0006;
      const aa = clamp(p.rzezba ? mix(zmianaBrzegu.mul(0.6), promienFiltra, smoothstep(0, 0.0008, v.nurt.w))
        : promienFiltra, 0.000012, limit);
      const woda = max(morze, jedenMinus(smoothstep(aa.negate(), aa, nurt))).toVar();
      const mokry = jedenMinus(smoothstep(0.08, 0.42, h)).mul(jedenMinus(smoothstep(1.2, 8, piksel)));
      const warstwa = grunt.mul(jedenMinus(mokry.mul(0.4))).toVar();
      // Światło walki (`walkaTSL.js`) potrzebuje normalnej fal, a ta powstaje w gałęzi wody.
      const naFali = u.walka ? vec3(0, 0, 1).toVar() : null;
      if (naFali) naFali.assign(pion);
      If(woda.greaterThan(0), () => {
        // Głębokość w kraterze jak w probka(). Wysokość lustra jest
        // dodatnia, więc nie da się jej odczytać z głębokości oceanu.
        const glebiaJeziora = p.rzezba
          ? max(0, rzeka.negate()).mul(BRZEG_JEZIOR).mul(smoothstep(10, 80, h)).mul(jedenMinus(smoothstep(0, 0.0008, v.nurt.w)))
          : p.jeziora
          ? smoothstep(0, 0.25, rzeka.negate()).mul(clamp(h.sub(v.pasmo.w).add(60), 60, 650))
              .mul(smoothstep(10, 80, h))
          : null;
        const tafla = swiatloWody(u, orb ? { ...v, mapa: orbita21.mapa } : v, tex.widmo, { h: hBrzegu, nurt, pion, dir, ray, promien, cien, slonce, dal,
          plamy, dx, dy, piksel, atmosfera, pokrycie, podstawa, stokFali, glebiaJeziora, naFali, krok: Math.PI * p.R / p.h });
        const kolor = orb ? orb.kolorWody(u, tafla, orbita21, dot(ray, pion).negate(), warstwa) : tafla;
        warstwa.assign(mix(warstwa, u.ladowisko?.piana ? u.ladowisko.piana({ lok: v.pos, piksel, barwa: kolor, pion, slonce: dzien, cien, sun: u.sun, wysokosc: h, u }) : kolor, woda));
      });
      if (!orb) If(abs(dir.y).greaterThan(0.67), () => {
        swiatloPolarne(u, v, tex, warstwa, { woda, piksel, dir, normalna, pion, promien, cien, pokrycie, dal,
          pasma, klimat, odsloniety, szorstkosc, ton, plyty, mikro, siano, trawa, pole, atlas });
      });
      // Za zasięgiem obrazków drzew te same buki rysuje piksel gruntu:
      // zagajniki z tym samym udziałem, światłem i barwą liści.
      const dalekie = vec4(0).toVar();
      if (!orb) If(dystans.greaterThan(u.dalekiLas.koniec ? u.dalekiLas.koniec.mul(POCZATEK_KORON / DALEKI_LAS) : POCZATEK_KORON).and(klimatLasu.mul(las).greaterThan(0.03)), () => {
        const gestoscLasu = klimatLasu.mul(las.mul(0.97).add(0.014)).mul(smoothstep(8.5, 9.5, h))
          .mul(smoothstep(0.0012, 0.002, rzeka)).mul(jedenMinus(smoothstep(0.78, 0.86, snieg)))
          .mul(jedenMinus(smoothstep(0.1, 0.46, v.suche.x.sub(zielenOazy(v.suche, rzeka))))).mul(wykop ? jedenMinus(woda).mul(wykop.rosliny) : jedenMinus(woda));
        dalekie.assign(dalekieKorony(u.dalekiLas, { pos: v.pos, ray, dystans, stok: ksztalt, poprzek, wzdluz: piksel,
          gestosc: gestoscLasu, drzewostan, sun: u.sun, otoczenie: barwaProfilu(p.profil?.rosliny?.otoczenie, [0.191, 0.242, 0.319]),
          faktura: clamp(szorstkosc.mul(0.7).add(mikro.mul(0.22)).add(1), 0.4, 1.7),
          slonce: promien.mul(cien).mul(jedenMinus(v.cien.mul(0.94))).mul(smoothstep(-0.08, 0.35, slonce)).mul(1.28) }));
      });
      const brzask = mix(barwaProfilu(p.profil?.brzask?.[0], [0.018, 0.084, 0.195]), barwaProfilu(p.profil?.brzask?.[1], [0.26, 0.53, 1.04]),
        moc(dot(ray, pion).add(1), 2));
      const limb = moc(dot(ray, pion).add(1), 3);
      const wysokosc = smoothstep(0, 6200, h).toVar();
      const powietrze = jedenMinus(wysokosc.mul(0.61)).mul(smoothstep(-0.20, 0.52, slonce));
      const kurz = v.suche.x.mul(jedenMinus(zielenOazy(v.suche, rzeka))).mul(dzien).toVar();
      const zamglenie = mix(barwaProfilu(p.profil?.dal, [0.019, 0.026, 0.057]), barwaProfilu(p.profil?.zamglenie, [0.058, 0.034, 0.019]), kurz).mul(powietrze).mul(dal);
      const orbita = orb ? null : warstwa.mul(jedenMinus(dal.mul(0.14))).add(zamglenie).mul(dzien)
        .add(brzask.mul(limb.mul(mix(1.1, 0.55, dal)).add(0.06)).mul(dzien));
      const gestosc = mix(1 / (20500 * (p.profil?.przejrzystosc ?? 1)), 1 / 155000, smoothstep(0, 9300, u.wys))
        .mul(mix(0.24, 1, smoothstep(0.31, 0.99, length(ray.xy))));
      const mglawica = jedenMinus(exp(dystans.negate().mul(gestosc)));
      const kurzNisko = kurz.mul(0.42).mul(jedenMinus(smoothstep(26000, 86000, dystans)));
      const mgla = mix(atmosfera(ray, u).mul(barwaProfilu(p.profil?.mgla, [0.62, 0.76, 0.96])), barwaProfilu(p.profil?.kurz, [0.68, 0.414, 0.236]), kurzNisko);
      const dol = orb ? null : mix(warstwa.mul(mix(vec3(0.034, 0.067, 0.129), vec3(1), dzien)), mgla, mglawica.mul(0.86)).toVar();
      if (!orb) If(dalekie.a.greaterThan(0), () => {
        // Tuż za obrazkami korony gasną w tej samej mgle co one, dalej jak grunt.
        const mglaObrazkow = mix(barwaProfilu(p.profil?.rosliny?.mgla, [0.35, 0.54, 0.79]).mul(dzien), mgla, smoothstep(DALEKI_LAS * 0.9, DALEKI_LAS * 2.5, dystans));
        // Obrazki gęstego lasu mają już mgłę gruntu.
        const mglaLasu = u.dalekiLas.gesty ? mix(mglaObrazkow, mgla, u.dalekiLas.gesty) : mglaObrazkow;
        const las3d = mix(zabarw(dalekie.rgb, p.profil?.rosliny?.barwa).mul(dzien.mul(0.95).add(0.05)), mglaLasu.mul(dalekie.a), mglawica.mul(0.86));
        dol.assign(dol.mul(jedenMinus(dalekie.a)).add(las3d));
      });
      let ziemia = orb ? orb.calosc({ u, warstwa, orbita: orbita21, pion, ray, dystans, woda, slonce, mgla, mglawica, miasto })
        : mix(dol, orbita, smoothstep(2500, 85000, u.wys));
      if (tex.globus && !orb) {
        const swiatla = v.mapa.a.mul(jedenMinus(dzien)).mul(smoothstep(2300, 25000, dystans)).mul(jedenMinus(woda));
        ziemia = ziemia.add(vec3(1.1, 0.57, 0.24).mul(miasto ? swiatla.mul(miasto.swiatla) : swiatla));
      }
      const calosc = u.ladowisko ? u.ladowisko.barwa(v.pos, ziemia, u.sun, woda, mikro, cien) : ziemia;
      if (!u.walka) return calosc;
      // Wybuchy i strzały: po nocnym przygaszeniu gruntu i cieniu okrętu, bo świecą niezależnie od Słońca, ale za tą samą mgłą.
      const wynik = vec3(0).toVar(), wlasna = vec3(0).toVar();
      wynik.assign(calosc);
      // Barwa z globu jest podzielona przez światło miejsca i nocą niemal czarna, więc tu wraca sama mapa. Ulice zostają ciemniejsze.
      wlasna.assign(orb ? max(barwa, orbita21.albedo.mul(miasto ? mix(1, 0.4, miasto.ulice.y) : 1).mul(wykop ? wykop.rosliny : 1)) : barwa);
      if (wlasnaLaki) wlasna.assign(mix(wlasna, wlasnaLaki.xyz, wlasnaLaki.w));
      wlasna.mulAssign(jedenMinus(pokrycie.mul(0.5)).mul(jedenMinus(rysy)));
      if (!orb) If(abs(dir.y).greaterThan(0.67), () => {
        // Śnieg i lód biegunów nakłada `swiatloPolarne`, więc ich barwę oddaje gotowy piksel podzielony przez padające światło.
        const lod = clamp(warstwa.div(niebo.add(promien.mul(osw)).max(0.05)), 0, 0.95).toVar();
        const suche = mix(1, smoothstep(0.2, 0.45, lod.g), woda);
        wlasna.assign(mix(wlasna, lod.mul(suche), smoothstep(0.67, 0.72, abs(dir.y))));
      });
      wlasna.assign(mix(wlasna, vec3(0.006, 0.013, 0.02), orb ? woda : woda.mul(smoothstep(0.72, 0.67, abs(dir.y)))));
      const nLasu = vec3(0).toVar();
      nLasu.assign(normalna);
      if (!orb) If(dalekie.a.greaterThan(0), () => {
        // Korony w pikselu gruntu: ich barwa bez światła Słońca i nieba, a normalna jak średni widoczny wierzch korony.
        const sloneczne = promien.mul(cien).mul(jedenMinus(v.cien.mul(0.94))).mul(smoothstep(-0.08, 0.35, slonce));
        const liscie = dalekie.rgb.div(sloneczne.mul(0.7).add(barwaProfilu(p.profil?.rosliny?.otoczenie, [0.191, 0.242, 0.319])));
        wlasna.assign(wlasna.mul(jedenMinus(dalekie.a)).add(zabarw(liscie, p.profil?.rosliny?.barwa)));
        nLasu.assign(normalize(mix(normalna, vec3(ray.xy.mul(-0.447), 0.894), dalekie.a)));
      });
      wynik.addAssign(u.walka.grunt({ n: nLasu, barwa: wlasna, reszta: wynik, woda, fala: naFali, ray, piksel, laka: wlasnaLaki?.w })
        .mul(jedenMinus(mglawica.mul(0.86))));
      return wynik;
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
    const widok = max(vec3(0), chmury3D(tex, u.doChmur, u.promienChmur, ray, dystans.mul(0.001), tlo));
    return kolorSceny(u, tex.przelot && !tex.globus ? tex.przelot.przejscie(widok, dir, pion, ray, v.suche) : widok);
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
      const niebo = nieboGry(p,tex,u,ray,atmosfera);
      return tex.globus ? niebo.mul(jedenMinus(tex.przelot.waga)) : niebo;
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
    const widok = chmury3D(tex, u.doChmur, u.promienChmur, ray, float(p.R * 0.01), niebo);
    return kolorSceny(u, tex.przelot ? mix(widok, niebo, tex.przelot.waga) : widok);
  })();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  // Głębia gruntu odrzuca przykryte piksele przed kosztownym marszem po niebie.
  mesh.renderOrder = 10;
  return mesh;
}

// Uniformy miejsca pod kamerą: osie, kierunek Słońca, komórki pola i pomiaru, fazy oktaw. `s` z `probka`.
export function ustawPolozenie(p, u, lon, lat, s, sun) {
  u.Z.value.set(s.x, s.y, s.z).multiplyScalar(1 / p.R);
  u.E.value.set(Math.sin(lon), 0, Math.cos(lon));
  u.N.value.crossVectors(u.Z.value, u.E.value);
  u.sun.value.set(u.E.value.dot(sun), u.N.value.dot(sun), u.Z.value.dot(sun));
  u.cell.value.set(ulamek(lon / TAU) * p.w - 0.5, (lat / Math.PI + 0.5) * p.h - 0.5, Math.max(Math.cos(lat), 0.00001));
  if (u.poprawkaNurtu) {
    // Ułamek komórki w f32 potrafi zgubić metr i przestawić pianę w locie.
    const { x, y } = u.cell.value, krok = Math.PI * p.R / p.h;
    u.poprawkaNurtu.value.set((x - Math.fround(x)) * krok, (y - Math.fround(y)) * krok);
  }
  if (u.oczko) {
    const X = ulamek(lon / TAU) * p.rzezba.w - 0.5, Y = (lat / Math.PI + 0.5) * p.rzezba.h - 0.5;
    u.oczko.value.set(Math.floor(X), Math.floor(Y), X - Math.floor(X), Y - Math.floor(Y));
    if (u.gory) wezelGor(u, Math.floor(X), Math.floor(Y));
  }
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
}

/**
 * Wysokość gruntu w osiach stycznych pod okiem dla punktu `xy` [m] w tej samej płaszczyźnie: cały wzór siatki planety bez siatki, do kerneli
 * (`cienWzgorz.js`). Szczegóły maleją z odległością od oka jak w siatce, więc oba kształty się zgadzają. Z haków `ladowisko` wchodzi tylko
 * `ksztalt` (krater i bruzda po okręcie), bez fal i podmuchu dysz.
 */
function wysokoscWPunkcie(u, xy, siatka) {
  const l = length(xy).toVar();
  const pozycja = vec3(xy.div(max(l, 0.01)), l.div(u.start).add(1).log().div(u.log)).toVar();
  return siatka(Object.create(u, { wycinki: { value: { pozycja } }, ladowisko: { value: u.ladowisko?.ksztalt ?? null }, zOrbity: { value: null }, walka: { value: null } })).z;
}
export { wysokoscWPunkcie };

export function scenaPlanety(p, czasPogody = null, zeSdf = false, zmianaChmur = null, buki = null, kamera = null, ladowisko = null, zPrzelotem = false, gra = false, glebia = null, globus = null, wspolne = null, opcje = {}) {
  if (zmianaChmur && (typeof zmianaChmur.gestosc !== 'function' || typeof zmianaChmur.przecina !== 'function')) {
    throw new TypeError('Zmiana chmur wymaga funkcji gestosc i przecina.');
  }
  const tex = tekstury(p, globus, opcje.zestaw);
  tex.kafle = opcje.zestaw?.kafle;
  tex.globus = globus;
  tex.zmianaChmur = zmianaChmur;
  if (p.profil?.kratery) {
    const progi = PROGI_KRATEROW;
    const kandydaci = new THREE.Data3DTexture(kandydaciKraterow(p.noise, progi), N, N, N);
    kandydaci.format = THREE.RGBAFormat;
    oddajDanePoWyslaniu(kandydaci);
    kandydaci.needsUpdate = true;
    tex.przesiew = { kandydaci, progi };
  }
  // Uniformy, które czytają też materiały okrętów (`wspolneDlaPlanet` w `profil.js`).
  const oko = (nazwa, utworz) => wspolne ? wspolne.wez('oko: ' + nazwa, utworz) : utworz();
  const u = { kamera, ladowisko, wspolne, Z: wektor(), E: wektor(), N: wektor(), sun: oko('słońce', wektor), cell: wektor(), faza: SKALE.map(wektor),
    wezel: SKALE.map(wektor), wiatr: uniform(new THREE.Vector4()), lod: uniform(new THREE.Vector4()),
    fale: parametryFal(), czas: uniform(0), wys: oko('wysokość', () => uniform(1)), baza: oko('baza', () => uniform(0)), start: uniform(1), log: uniform(1), obloki: uniform(1),
    pogoda: uniform(new THREE.Vector4(0, 0, 0, 0)), powloka: uniform(new THREE.Vector4()), fazaChmur: uniform(new THREE.Vector4()),
    oszczedne: uniform(0), rzadkie: uniform(0), relief: uniform(1), czasChmur: uniform(0), dalekiLas: parametryLasu(!!opcje.gestyLas, !!opcje.lasStaly),
    sianie: zegarSiania() };
  if (opcje.gestyLas?.tekstury?.glebia) u.przestrzenny = uniform(0);
  if (opcje.gwiazdyNoca) u.gwiazdyNoca = opcje.gwiazdyNoca;
  if (opcje.smugiNisko) u.smugiNisko = opcje.smugiNisko;
  u.niebo = p.profil?.niebo;
  // Wyższa warstwa chmur (`profil.chmuryGlobu.unos`): moduły chmur dostają niższe oko nad większą kulą, a same się nie zmieniają.
  const unos = u.unosChmur = p.profil?.chmuryGlobu?.unos ?? 0;
  u.promienChmur = p.R * 0.001 + unos;
  u.doChmur = unos ? Object.assign(Object.create(u), { baza: uniform(0), zwykle: u }) : u;
  u.profil = p.profil;
  const wydmy = wydmyPola(p);
  if (p.profil?.pustynia) u.fazaPiasku = wektor();
  if (p.rzezba) u.oczko = uniform(new THREE.Vector4(0, 0, 0, 0));
  if (p.gory) u.gory = uniform(new THREE.Vector4(0, 0, 0, 0));
  if (gra) {
    u.widokLokalny = oko('widok', () => uniform(kamera.matrixWorld));
    // Kilka planet w grze: każda ma swoją kamerę lokalną, ale wszystkie piszą do jednej macierzy, tej z uniformu nieba.
    kamera.matrixWorld = u.widokLokalny.value;
    u.miaraPiksela = uniform(1);
  }
  if (glebia) u.wycinki = wycinkiLotu(p.R, p.szczyt);
  if (zeSdf) tex.sdf = lokalneChmury(tex, u.doChmur, u.promienChmur);
  tex.swiatlo = przeswity(tex, u.doChmur, u.promienChmur);
  const v = { pos: varyingProperty('vec3', 'vLok'), norm: varyingProperty('vec3', 'vNorm'),
    delta: varyingProperty('vec3', 'vDelta'), warunki: varyingProperty('vec4', 'vWarunki'),
    siatka: varyingProperty(p.profil?.kratery ? 'vec4' : 'vec3', 'vSiatka'), pasmo: varyingProperty('vec4', 'vPasmo'),
    suche: varyingProperty('vec4', 'vPustynia'), prog: varyingProperty('vec4', 'vProg'),
    stoliwo: varyingProperty('float', 'vStoliwo'), cien: varyingProperty('float', 'vCienGor'),
    lod: varyingProperty('vec4', 'vLod'), nurt: varyingProperty('vec4', 'vNurt'),
    przyboj: varyingProperty('float', 'vPrzyboj') };
  if (ladowisko?.rzeka) {
    v.koryto = varyingProperty('vec4', 'vKoryto');
    u.poprawkaNurtu = uniform(new THREE.Vector2());
  }
  const geo = u.wycinki?.geo ?? new THREE.BufferGeometry();
  let wycinek = u.wycinki?.ustaw;
  if (!wycinek) {
    const { pozycje, indeks } = pierscienie(KATY, PASY);
    geo.setAttribute('position', new THREE.BufferAttribute(pozycje, 3));
    wycinek = zPrzelotem && kamera?.isPerspectiveCamera && wycinkiGruntu(geo, indeks);
    if (!wycinek) geo.setIndex(new THREE.BufferAttribute(indeks, 1));
  }
  const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  if (globus) v.mapa = varyingProperty('vec4', 'vMapaSol');
  mat.positionNode = grunt(p, tex, u, v);
  const podKorona = opcje.gestyLas ? uniform(0.31) : undefined;
  const korony = cienPokrycia(u, LAS, null, podKorona), grupy = cienPokrycia(u, DALEKI_LAS, null, 0.31, opcje.lasStaly ? CIEN_STALY : null), podstawa = cienPokrycia(u, zasiegRumoszu(p), skalaRumoszu(p));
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
        return vec4(length(droga).mul(km), nadZeremChmur(u, max(0, v.warunki.x).mul(0.001)),
          globus ? vec2(0) : tex.przelot.zapisz(v.delta, droga, v.suche));
      })();
      const model = new THREE.Mesh(geo, odleglosc);
      model.matrixAutoUpdate = model.frustumCulled = false;
      tex.powierzchnia = { glebia, model, kula };
    }
    tex.chmuryLotu = chmuryLotu(tex, u.doChmur, u.promienChmur, kamera);
  }
  const scena = new THREE.Scene();
  const cienRoslin = lok => {
    const dir = normalize(u.Z.add(u.E.mul(lok.x.div(p.R))).add(u.N.mul(lok.y.div(p.R))));
    return cienChmur(tex, u.doChmur, u.promienChmur, dir, nadZeremChmur(u, max(0, lok.z.add(u.baza)).mul(0.001)), u.sun.z);
  };
  const pogoda = {
    cien: cienRoslin,
    /** Światło wybuchów i strzałów (`walkaTSL.js`), gdy scena je ma. Pytaj przy budowie materiału, nie wcześniej. */
    get walka() { return u.walka; },
    /** Barwa powietrza na promieniu, ta sama co w mgle gruntu (bryły zabudowy: `ziemiaLot/miasto`). */
    powietrze: ray => atmosfera(ray, u),
    /** Barwa rzeczy na gruncie za chmurami. `walka` — światło wybuchów odbite od niej, policzone już z mgłą. */
    widok(lok, bezWalki, walka = null) {
      const barwa = walka ? bezWalki.add(walka) : bezWalki;
      const droga = lok.sub(vec3(0, 0, u.wys)).toVar();
      const d = length(droga).toVar();
      const kolor = chmury3D(tex, u.doChmur, u.promienChmur, droga.div(max(0.001, d)), d.mul(0.001), barwa, true);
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
  // Dwie trawy stoją obok siebie do wyboru użytkownika (F2). Siana i rysowana jest tylko wybrana.
  const lakaNowa = opcje.nowaTrawa ? nowaTrawa(p, u, tex, pogoda, korony, { adresOktawy, odstepSiatki, wagaSiatki, atmosfera }) : null;
  const dawna = okno => lakaNowa ? { ustaw(lon, lat, wys, s) {
    if (!lakaNowa.wlaczona.value || !lakaNowa.gotowa) return okno.ustaw(lon, lat, wys, s);
    okno.mesh.visible = false;
    return true;
  } } : okno;
  // Tak samo dwa lasy. Mapy cienia koron i las w pikselu gruntu są wspólne, więc przechodzą z rąk do rąk (`zmienLas`).
  const lasNowy = opcje.gestyLas && buki ? gestyLas(p, u, opcje.gestyLas, buki.tekstury.kora, pogoda, korony, grupy, { odstepSiatki, wagaSiatki, atmosfera, cel: opcje.cel }) : null;
  const rzadzi = () => !!lasNowy?.wlaczona.value && !!(lasNowy.gotowa || lasNowy.staly);
  const dawny = okno => okno && lasNowy ? { ustaw(lon, lat, wys, s) {
    if (!rzadzi()) return okno.ustaw(lon, lat, wys, s);
    okno.mesh.visible = false;
    for (const m of okno.modele) m.visible = false;
    return true;
  } } : okno;
  let bylNowy = false;
  function zmienLas() {
    const nowy = rzadzi();
    // Dawne okna mogły się odświeżyć w tej samej klatce, zanim nowy las był gotowy.
    if (nowy) for (const o of [drzewa, zagajniki]) { o.mesh.visible = false; for (const m of o.modele) m.visible = false; }
    if (nowy === bylNowy) return;
    bylNowy = nowy;
    u.dalekiLas.ustawGesty(nowy ? ODSTEP_PNI : KOMORKA, nowy);
    podKorona.value = nowy ? 0.55 : 0.31;
    if (!nowy) { korony.przywroc(); grupy.przywroc(); }
  }
  const oknaRoslin = [dawny(drzewa), dawny(zagajniki), lasNowy && { ustaw(lon, lat, wys, s) {
    if (lasNowy.wlaczona.value) return lasNowy.ustaw(lon, lat, wys, s);
    lasNowy.ukryj();
    return true;
  } }, lakaNowa && { ustaw(lon, lat, wys, s) {
    if (lakaNowa.wlaczona.value) return lakaNowa.ustaw(lon, lat, wys, s);
    lakaNowa.ukryj();
    return true;
  } }, dawna(kepy), dawna(trawa), dawna(runo), odlamy, pustynia, krzewinki].filter(Boolean);
  let pierwszeOkno = 0;
  if (zPrzelotem) tex.przelot = przelot(p, tex, u, kolorSceny, (dir, wilg, piksel) =>
    plamyLasu(tex, u, dir.sub(u.Z).mul(p.R).toVar(), wilg, piksel).maska);
  const niebo = tlo(p, tex, u);
  const kosmos = zPrzelotem && !gra && tlo(p, tex, u, true);
  mat.colorNode = krajobraz(p, tex, u, v, korony, grupy, podstawa, pustynia, lakaNowa);
  scena.add(kula, niebo, kepy.mesh, trawa.mesh);
  if (globus) {
    // Po modelu orbitalnym i jego pokrywie chmur. Jedna waga HDR dla
    // całego terenu, w tym wody. Głębia nadal zasłania okręty za planetą.
    mat.transparent = true;
    mat.opacityNode = jedenMinus(tex.przelot.waga);
    kula.renderOrder = 5;
  } else if (zPrzelotem) scena.add(tex.przelot.mesh);
  if (kosmos) scena.add(kosmos);
  if (drzewa) scena.add(drzewa.mesh, zagajniki.mesh);
  scena.add(odlamy.mesh, runo.mesh);
  if (odlamy.pnie) scena.add(odlamy.zwir, odlamy.pnie);
  scena.add(...pustynia.obiekty, krzewinki.mesh);
  if (lakaNowa) scena.add(...lakaNowa.obiekty);
  if (drzewa) scena.add(...drzewa.modele);
  if (lasNowy) scena.add(...lasNowy.obiekty);

  function ustaw(lon, lat, wys, s, sun, czas, chmury, typ = 0, czasChmur = czas) {
    ustawPolozenie(p, u, lon, lat, s, sun);
    ustawFazeLasu(u.dalekiLas, s, u.E.value, u.N.value);
    u.wiatr.value.set(fazaWiatru(s, wydmy[0]), fazaWiatru(s, wydmy[1]), fazaWiatru(s, wydmy[2]), fazaWiatru(s, ZMARSZCZKI));
    if (u.fazaPiasku) u.fazaPiasku.value.set(fazaWiatru(s, ZMARSZCZKI_PIASKU[0]),
      fazaWiatru(s, ZMARSZCZKI_PIASKU[1]), fazaWiatru(s, ZMARSZCZKI_PIASKU[2]));
    const ix = Math.round(s.x / 8192), iz = Math.round(s.z / 8192);
    u.lod.value.set(s.x - ix * 8192, s.z - iz * 8192, ix, iz);
    u.wys.value = wys;
    // Podstawa kamery: grunt wygładzony w skali jej wysokości (lot.js), bez niej pełna rzeźba.
    const baza = s.baza ?? s.h;
    if (zPrzelotem) {
      const daleko = wys + baza >= (globus?.koniec ?? PELNY_PRZELOT);
      if (!globus) tex.przelot.mesh.visible = daleko;
      if (kosmos) kosmos.visible = daleko;
      kula.visible = !daleko;
      niebo.visible = gra ? !(globus && daleko) && kadrNieba(u.kadrNieba.value,kamera,p.R,wys+baza) : !daleko;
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
    if (unos) u.doChmur.baza.value = baza - unos * 1000;
    ustawPowloke(u.powloka.value, p.R + unos * 1000, wys + baza - unos * 1000, gra);
    ustawFazeChmur(u.fazaChmur.value, u.Z.value, p.R + unos * 1000, wys + baza - unos * 1000, typ === 0, zmianaChmur?.osLadowiska);
    u.sianie.nowaKlatka();
    s.roslinnoscGotowa = true;
    for (let i = 0; i < oknaRoslin.length; i++) {
      if (!oknaRoslin[(pierwszeOkno + i) % oknaRoslin.length].ustaw(lon, lat, wys, s)) s.roslinnoscGotowa = false;
    }
    u.sianie.koniecKlatki();
    // Czas jest wspólny, więc gdy go zabrakło, w następnej klatce zaczyna kolejne okno.
    if (!s.roslinnoscGotowa) pierwszeOkno = (pierwszeOkno + 1) % oknaRoslin.length;
    podstawa.aktywne.value = odlamy.mesh.visible || odlamy.zwir?.visible || odlamy.pnie?.visible ? 1 : 0;
    if (lasNowy) zmienLas();
    if (!bylNowy) {
      korony.aktywne.value = drzewa?.mesh.visible ? 1 : 0;
      grupy.aktywne.value = zagajniki?.mesh.visible ? 1 : 0;
    }
  }
  /** Powyżej terenu, gdy rysuje się sama kula: tyle, ile potrzebują jej chmury. `oko` [m] i `sun` w osiach generatora. */
  function ustawZDaleka(oko, sun, czas, chmury = 1) {
    const r = oko.length(), wys = r - p.R;
    u.Z.value.copy(oko).divideScalar(r);
    u.E.value.set(u.Z.value.z, 0, -u.Z.value.x).normalize();
    u.N.value.crossVectors(u.Z.value, u.E.value);
    u.sun.value.set(u.E.value.dot(sun), u.N.value.dot(sun), u.Z.value.dot(sun));
    u.wys.value = wys; u.baza.value = 0;
    if (unos) u.doChmur.baza.value = -unos * 1000;
    u.czasChmur.value = czasPogody ?? czas;
    u.obloki.value = chmury;
    u.pogoda.value.fromArray(POGODA[0].wagi);
    ustawPowloke(u.powloka.value, p.R + unos * 1000, wys - unos * 1000, gra);
  }
  function jakoscChmur(oszczedne) { u.oszczedne.value = Number(oszczedne); }
  function iloscKlebow(rzadkie) { u.rzadkie.value = Number(rzadkie); }
  function rzezbaOrbity(wlaczona) { u.relief.value = Number(wlaczona); }
  // Tekstury liczone na karcie z danych planety: po `zwolnij` najbliższy wypiek tworzy je od nowa.
  const zWypieku = [tex.fronty.mapa, tex.przelot?.mapa].filter(Boolean);
  function zwolnij() {
    tex.zwolnij();
    for (const t of zWypieku) { t.dispose(); t.needsUpdate = true; }
  }
  /** Dla cienia wzgórz i transportu piasku: cały profil siatki, opcjonalnie też udział luźnego osadu. */
  const wysokosc = (xy, zPiaskiem = false) => {
    const z = Object.fromEntries(Object.entries(v).map(([n, w]) => [n, ({ float, vec2, vec3, vec4 })[w.nodeType](0).toVar()]));
    const h = wysokoscWPunkcie(u, xy, u2 => grunt(p, tex, u2, z, true));
    if (!zPiaskiem) return h;
    const lad = smoothstep(0.5, 6, z.warunki.x).mul(smoothstep(0, 0.002, z.warunki.w));
    return vec2(h, z.suche.y.mul(lad).mul(smoothstep(-0.06, 0.06, z.warunki.y)).mul(jedenMinus(z.lod.y)));
  };
  return { scena, ustaw, ustawZDaleka, wysokosc, wczytaj: tex.wczytaj, zwolnij, tekstury: tex.zPola, uniformy: u, pogoda, jakoscChmur, iloscKlebow, rzezbaOrbity, wypiekFrontow: tex.fronty.wypiek, trawaNowa: lakaNowa, lasNowy,
    promienie: tex.swiatlo, sdf: tex.sdf, przelot: tex.przelot, chmuryLotu: tex.chmuryLotu };
}
