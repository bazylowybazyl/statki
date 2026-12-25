// Widok z kosmosu. Oświetlenie, paralaksa i połysk są liczone z aktualnej
// kamery. Tylko zawartość kolumn powietrza nie zależy od kierunku patrzenia.
import { LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, RepeatWrapping, SphereGeometry, StorageTexture } from 'three/webgpu';
import {
  Fn, If, Loop, atan, clamp, cos, dot, exp, float, floor, fract, instanceIndex, ivec2, length, log2,
  max, mix, normalize, positionGeometry, pow, reflect, screenCoordinate, screenSize, sin, smoothstep, sqrt,
  texture, texture3D, textureLoad, textureStore, uvec2, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import * as TSL from 'three/tsl';
import { obloki } from '../../src/3d/planetaReguly/obloki.js';
import { klebyPrzelotu, kolumnaPrzelotu, masaZReguly, parametryChmur, pierzaste } from './chmury.js';
import { gestoscChmur, PIETRO_WYSOKIE, PODSTAWA } from './poleChmur.js';
import { swiatloPasm, wysokoscPasm } from './pasma.js';
import { pokryciePustyni } from './pustyniaTSL.js';
import { TAU } from './pole.js';

const W = 5120, H = W / 2;
export const PIKSEL_SLADU = 3200;
const sat = x => clamp(x, 0, 1);
const odw = x => float(1).sub(x);
const glob = (u, n) => u.E.mul(n.x).add(u.N.mul(n.y)).add(u.Z.mul(n.z));
const uv = n => vec2(atan(n.z, n.x.negate().add(1e-12)).div(TAU), atan(n.y, length(n.xz)).div(Math.PI).add(0.5));

function atlasChmur(tex, R) {
  const mapa = new StorageTexture(W, H);
  mapa.name = 'Planeta 21 — piętra chmur';
  mapa.wrapS = RepeatWrapping;
  mapa.generateMipmaps = true;
  mapa.minFilter = LinearMipmapLinearFilter;
  const wypiek = Fn(() => {
    const id = uvec2(instanceIndex.mod(W), instanceIndex.div(W));
    const a = vec2(id).add(0.5).div(vec2(W, H)).sub(vec2(0, 0.5)).mul(vec2(TAU, Math.PI)).toVar();
    const dir = vec3(cos(a.x).negate().mul(cos(a.y)), sin(a.y), sin(a.x).mul(cos(a.y))).toVar();
    textureStore(mapa, id, kolumnaPrzelotu(tex, R, dir));
  })().compute(W * H, [256]).setName('planeta21Pietra');
  return { mapa, wypiek };
}

// Przecięcie promienia z kolejnymi sferami, mierzone od powierzchni.
// Sześć próbek przy małym prześwicie (widok i rzut cienia), poza nim
// zostają odczyty gotowej tekstury globu. W grze poziomy mają te same
// fizyczne wysokości co przy przelocie przez warstwę.
function sladNaGlobie(p, dir, ray, doOka, doSlonca, piksel, chmura, cien) {
  If(p.zmiana.aktywny().and(piksel.lessThan(PIKSEL_SLADU)), () => {
    const oko = ray.negate().mul(p.R).toVar();
    const kuSloncu = p.slonce.mul(p.R).toVar();
    const start = dir.mul(p.R).toVar();
    const wZasiegu = (v, t) => p.zmiana.przecina(start.add(v.mul(t.x)),start.add(v.mul(t.z)));
    If(wZasiegu(oko,doOka).or(wZasiegu(kuSloncu,doSlonca)), () => {
      // Piksel obejmujący całą średnicę uśrednia pusty rdzeń i wał.
      const w = odw(smoothstep(960,PIKSEL_SLADU,piksel)).toVar();
      Loop(6, ({i}) => {
        const j = i.mod(3).toVar();
        const widok = i.lessThan(3);
        const d = widok.select(oko.mul(doOka.element(j)),kuSloncu.mul(doSlonca.element(j)));
        const gestosc = gestoscChmur(p, start.add(d).toVar(), float(1), 'orbita-przelot').toVar();
        const masa = mix(1,gestosc,w);
        If(widok, () => { chmura.element(j).assign(sat(chmura.element(j).mul(masa))); })
          .Else(() => { cien.element(j).assign(sat(cien.element(j).mul(masa))); });
      });
    });
  });
}

// Postać z ilorazem zachowuje precyzję również w pobliżu horyzontu.
function pogodaPrzelotu(tex, u, R, dir, ray, mu, piksel, slonce, doStatku = null, wysokoscPx = screenSize.y) {
  const p = parametryChmur(tex, u, R);
  p.wysokoscPx = wysokoscPx;
  const poziomy = vec3(1 / 6, 0.5, 5 / 6).mul(p.grubosc).add(p.r0.sub(1)).toVar();
  const droga = (h, cosinus) => {
    const c = h.mul(h.add(2)).toVar();
    return c.div(sqrt(cosinus.pow2().add(c)).add(cosinus));
  };
  const doOka = droga(poziomy, mu).toVar();
  const doSlonca = droga(poziomy, max(slonce, 0.035)).toVar();
  const lod = clamp(log2(piksel.mul(W / (R * 1000 * TAU)).div(max(0.34, length(dir.xz)))), 0, 7).toVar();
  const czytaj = q => texture(tex.przelot.mapa, uv(normalize(q).sub(p.dryf)), lod).toVar();
  const dol = czytaj(dir.sub(ray.mul(doOka.x)));
  const srodek = czytaj(dir.sub(ray.mul(doOka.y)));
  const gora = czytaj(dir.sub(ray.mul(doOka.z)));
  const obok = czytaj(dir.add(p.slonce.mul(doSlonca.y)));
  const cienPieter = vec3(czytaj(dir.add(p.slonce.mul(doSlonca.x))).r, obok.g,
    czytaj(dir.add(p.slonce.mul(doSlonca.z))).b).toVar();
  const chmura = vec3(dol.r, srodek.g, gora.b).toVar();
  const detal = odw(smoothstep(800, 6200, piksel)).toVar();
  const srodekWarstwy = dir.sub(ray.mul(doOka.y)).toVar();
  const punkt = srodekWarstwy.sub(p.dryf).toVar();
  const szum = texture3D(p.n, punkt.mul(83), float(0)).rgb.sub(0.49).toVar();
  const laczenie = texture3D(p.n, punkt.mul(338.4).add(szum.mul(0.28)), float(0)).rgb.sub(0.49);
  const drobne = odw(smoothstep(520, 2000, piksel));
  const erozja = szum.r.mul(1.09).add(szum.g.mul(0.53)).mul(detal).add(laczenie.r.mul(drobne).mul(0.82));
  const nierownosci = erozja.mul(3.5).add(chmura.sub(0.5).mul(0.64));
  chmura.assign(sat(chmura.add(chmura.mul(odw(chmura)).mul(nierownosci))));
  if (p.zmiana?.aktywny) sladNaGlobie(p, dir, ray, doOka, doSlonca, piksel, chmura, cienPieter);
  if (doStatku) {
    // Okręt w środku warstwy widzi tylko tę część kolumny, która
    // leży po stronie oka. Przekroje kończą się na granicach pięter.
    const polowa = p.grubosc.mul(R / 6);
    chmura.mulAssign(smoothstep(polowa.negate(), polowa, poziomy.mul(R).sub(doStatku)));
  }
  const zaslona = odw(odw(cienPieter.x).mul(odw(cienPieter.y)).mul(odw(cienPieter.z))).toVar();
  const promien = sat(odw(odw(chmura.x).mul(odw(chmura.y)).mul(odw(chmura.z)))).toVar();
  const kier = mu.mul(0.8).add(0.2);
  const pokrycie = odw(pow(odw(promien), float(1).div(kier))).toVar();
  const lawica = p.zmiana?.pokrycie ? p.zmiana.pokrycie(dir) : float(0);
  let niskie = klebyPrzelotu(p, dir, ray, mu, piksel.mul(0.001), max(dol.a, lawica.mul(0.87)));
  if (doStatku) niskie = niskie.mul(odw(smoothstep(PODSTAWA, 4.86, doStatku)));
  const cien = odw(odw(odw(zaslona).mul(odw(niskie))).mul(0.74).mul(smoothstep(0.015, 0.18, slonce))).toVar();
  // Cień na wierzchu pada od wyżej położonej części tej samej formacji.
  const stok = czytaj(srodekWarstwy.add(p.slonce.mul(p.grubosc.mul(0.16))));
  const zacienienie = max(0, stok.g.sub(chmura.y).mul(0.54).add(stok.b.sub(chmura.z).mul(0.7)));
  const dostep = clamp(float(0.59).add(chmura.z.mul(0.32)).add(chmura.y.mul(0.14))
    .sub(zacienienie.mul(1.51)).add(erozja.mul(0.55)), 0.14, 1.03);
  const dzien = smoothstep(-0.125, 0.14, slonce);
  const barwa = mix(vec3(1.09, 0.39, 0.13), vec3(0.96, 0.94, 0.93), smoothstep(-0.03, 0.33, slonce));
  const blask = mix(vec3(0.07, 0.105, 0.17).add(barwa.mul(dostep)), vec3(0.22, 0.50, 0.96),
    odw(smoothstep(0, 0.33, mu)).mul(0.63)).mul(dzien);
  const strzepy = pierzaste(p, dir.sub(ray.mul(doOka.z)), ray, piksel.mul(wysokoscPx).mul(0.001));
  if (doStatku) strzepy.a.mulAssign(odw(smoothstep(PIETRO_WYSOKIE - 0.3, PIETRO_WYSOKIE + 0.3, doStatku)));
  const masa = niskie.mul(odw(pokrycie)).toVar();
  const rgb = blask.mul(pokrycie).add(barwa.mul(masa.mul(dzien).mul(0.57)));
  return { cien, kolor: mix(rgb, strzepy.rgb, strzepy.a), przez: odw(pokrycie.add(masa)).mul(odw(strzepy.a)) };
}

// Ten sam promień i mapa co w barwaGlobu. Okręt jest w innym passie
// głębi, więc krycie liczymy tylko w małym prostokącie wokół sylwetki.
export function zaslonaPrzelotu(tex, u, R, ray, wysokoscPx, doStatku) {
  const h = u.wys.add(u.baza).mul(0.001).toVar();
  const r = h.add(R).toVar(), b = ray.z.negate().mul(r).toVar();
  const c = h.mul(h.add(2 * R)).toVar();
  const d = c.div(max(0.001, b.add(sqrt(max(0, b.pow2().sub(c))))));
  const pion = normalize(ray.mul(d).add(vec3(0, 0, r))).toVar();
  const mu = sat(dot(pion, ray).negate()).toVar();
  const piksel = u.wys.div(wysokoscPx.mul(max(0.19, mu))).toVar();
  const pogoda = pogodaPrzelotu(tex, u, R, glob(u, pion).toVar(), glob(u, ray), mu, piksel,
    dot(pion, u.sun), doStatku, wysokoscPx);
  return vec4(pogoda.kolor, pogoda.przez);
}

// Te same próbki co w pierścieniach lądowania. RGBA32F nie wszędzie
// ma filtrowanie sprzętowe. Interpolacja obejmuje też szew południka.
function poleGlobu(p, tex, wsp) {
  const xy = vec2(fract(wsp.x), wsp.y).mul(vec2(p.w, p.h)).sub(0.5).toVar();
  const a = floor(xy).toVar(), f = fract(xy).toVar();
  const probka = (x, y) => textureLoad(tex.pola, ivec2(a.x.add(x + p.w).mod(p.w), clamp(a.y.add(y), 0, p.h - 1)));
  return mix(mix(probka(0, 0), probka(1, 0), f.x), mix(probka(0, 1), probka(1, 1), f.x), f.y).toVar();
}

function barwaGlobu(p, tex, u, dir, pion, ray, osady) {
  const wsp = uv(dir).toVar();
  const pole = poleGlobu(p, tex, wsp);
  const h = pole.x, wilg = pole.z;
  const mu = sat(dot(pion, ray).negate()).toVar();
  const slonce = dot(pion, u.sun).toVar();
  const dzien = smoothstep(-0.14, 0.18, slonce);
  const piksel = u.wys.div(screenSize.y.mul(max(0.19, mu))).toVar();
  const pogoda = pogodaPrzelotu(tex, u, p.R * 0.001, dir, glob(u, ray), mu, piksel, slonce);
  const cien = mix(1, pogoda.cien, u.obloki).toVar();
  const pasma = swiatloPasm(p, tex, u, dir, piksel, slonce, float(1), pion, h);
  const region = texture3D(tex.chmury, dir.mul(9.81), float(0)).sub(0.48).toVar();
  const detal = texture3D(tex.chmury, dir.mul(36.8), float(0)).sub(0.48).toVar();
  const klimat = pole.y.sub(max(0, h.sub(1250)).mul(0.00016 * 0.35 / 1.35))
    .add(region.g.mul(0.13)).add(detal.r.mul(0.09)).toVar();
  const las = smoothstep(0.30, 0.83, wilg.add(region.a.mul(0.26))).toVar();
  const skala = float(0).toVar();
  If(piksel.lessThan(2800).and(h.greaterThan(-150)), () => {
    const lokalnie = tex.przelot.rosliny(dir, wilg, piksel);
    const waga = odw(smoothstep(700, 2800, piksel));
    las.assign(mix(las, lokalnie, waga));
    const garb = texture3D(tex.chmury, dir.mul(157), float(0)).sub(0.48);
    const stok = texture3D(tex.chmury, dir.mul(485).add(garb.gba.mul(0.72)), float(0)).sub(0.48);
    skala.assign(garb.a.mul(0.66).add(stok.r.mul(0.39)).add(stok.b.mul(0.28)).mul(waga));
  });
  const korony = mix(vec3(0.043, 0.094, 0.017), vec3(0.009, 0.047, 0.023), sat(wilg.add(region.a)));
  const laka = mix(vec3(0.212, 0.165, 0.052), vec3(0.05, 0.135, 0.026), smoothstep(0.25, 0.65, wilg.add(region.a.mul(0.52))));
  const step = mix(mix(laka, korony, las), vec3(0.53, 0.32, 0.142), odw(smoothstep(0.14, 0.52, wilg)));
  const tundra = mix(vec3(0.106, 0.079, 0.052), vec3(0.17, 0.145, 0.086), region.g.add(0.5));
  const kamien = mix(vec3(0.055, 0.064, 0.079), vec3(0.25, 0.19, 0.15), detal.r.add(0.5));
  // W przejściu dostępny jest już interpolowany osad z siatki.
  // Drugie próbkowanie tej mapy przekroczyłoby limit 16 samplerów.
  const suchy = osady ?? pokryciePustyni(texture(tex.suche, wsp, float(0)), h, float(1));
  const rejon = sat(suchy.w.add(region.g.mul(0.84)).add(detal.a.mul(0.4))).toVar();
  const osad = mix(mix(vec3(0.21, 0.099, 0.053), vec3(0.52, 0.29, 0.135), rejon),
    mix(vec3(0.45, 0.159, 0.048), vec3(0.84, 0.523, 0.244), rejon), suchy.y);
  const skaly = mix(mix(kamien, tundra, smoothstep(0.04, 0.26, klimat)), step, smoothstep(0.20, 0.38, klimat));
  const gleba = mix(skaly, mix(osad, vec3(0.85, 0.78, 0.65), suchy.z), smoothstep(0.04, 0.87, suchy.x));
  const polarny = smoothstep(0.67, 0.836, dir.y.abs());
  const snieg = odw(smoothstep(-0.12, 0.11, klimat.add(skala.mul(0.31)))).mul(mix(pasma.snieg, 1, polarny));
  const albedo = mix(gleba, vec3(0.64, 0.69, 0.77), snieg)
    .mul(region.r.mul(0.34).add(detal.g.mul(0.21)).add(skala.mul(0.91)).add(1));
  const promien = mix(vec3(1.51, 0.79, 0.50), vec3(1.17, 0.99, 0.77), smoothstep(0.015, 0.43, slonce));
  const grunt = albedo.mul(vec3(0.097, 0.128, 0.225).mul(pasma.otoczenie).add(promien.mul(pasma.swiatlo.mul(cien).mul(1.38))));
  const brzegMorza = h.add(skala.mul(81)).toVar();
  const glebia = smoothstep(-115, 0, brzegMorza);
  const ton = mix(vec3(0.002, 0.018, 0.057), vec3(0.006, 0.193, 0.185), glebia);
  const blask = pow(sat(dot(reflect(ray, pion), u.sun)), 64).mul(0.23).mul(cien);
  const ocean = ton.mul(max(0, slonce).mul(cien).mul(1.05).add(0.36)).add(promien.mul(blask));
  const lod = polarny.mul(odw(smoothstep(-0.09, 0.025, klimat.add(region.r.mul(0.38)).add(detal.r.mul(0.21)))));
  const pak = vec3(0.57, 0.71, 0.85).mul(max(0, slonce).mul(cien).mul(1.18).add(0.18));
  const warstwa = mix(mix(ocean, pak, lod), grunt, smoothstep(-11, 12, brzegMorza));
  const powietrze = odw(smoothstep(0, 6200, h).mul(0.61)).mul(smoothstep(-0.2, 0.52, slonce));
  const mgla = mix(vec3(0.019, 0.026, 0.057), vec3(0.058, 0.034, 0.019), suchy.x.mul(dzien)).mul(powietrze);
  const brzeg = odw(mu);
  const brzask = mix(vec3(0.018, 0.084, 0.195), vec3(0.26, 0.53, 1.04), brzeg.pow2());
  const ziemia = warstwa.mul(0.86).add(mgla).add(brzask.mul(pow(brzeg, 3).mul(0.55).add(0.06))).mul(dzien);
  return mix(ziemia, ziemia.mul(pogoda.przez).add(pogoda.kolor), u.obloki);
}

// Powyżej granicy wejścia z lot.js nie rysujemy ani pierścieni gruntu,
// ani chmur objętościowych. W atmosferze płynnie zmienia się oświetlenie.
export const START_PRZELOTU = 85000, PELNY_PRZELOT = 120000;

export function przelot(p, tex, u, kolorSceny, rosliny) {
  const { mapa, wypiek } = atlasChmur(tex, p.R * 0.001);
  // Sol ma własną kulę z mapami gry. Atlas chmur nadal jest potrzebny
  // do zasłaniania okrętu przy oddaleniu kamery nad powierzchnią.
  if (tex.globus) return { mapa, wypiek, waga: smoothstep(tex.globus.poczatek, tex.globus.koniec, u.wys.add(u.baza)),
    // Kula planety z reguł bierze stąd te same chmury (`gruntZOrbity.js`): { cien, kolor, przez }, kierunki w osiach generatora.
    // Krycie z tego atlasu, a kształt kłębów i cień z `obloki.js`: tańsze i z ostrym brzegiem.
    pogoda(...a) {
      const R = p.R * 0.001, c = parametryChmur(tex, u.doChmur ?? u, R);
      return obloki(TSL, { R, slonce: c.slonce, dryf: c.bezDryfu, pogoda: d => masaZReguly(c, normalize(d)), szum: q => texture3D(tex.chmury, q, float(0)), atlas: (d, lod) => texture(mapa, uv(c.bezDryfu(normalize(d))), lod),
        lod: (piksel, dir) => clamp(log2(piksel.mul(W / (p.R * TAU)).div(max(0.34, length(dir.xz)))), 0, 7).toVar() })(...a);
    } };
  const mat = new MeshBasicNodeMaterial({ toneMapped: false });
  const n = varyingProperty('vec3', 'vGlob');
  mat.positionNode = Fn(() => {
    n.assign(positionGeometry);
    const h = wysokoscPasm(p, tex, uv(glob(u, n)), float(0));
    return n.mul(h.add(p.R)).sub(vec3(0, 0, u.baza.add(p.R)));
  })();
  mat.colorNode = Fn(() => {
    const pion = normalize(n).toVar();
    const ray = normalize(pion.mul(p.R).sub(vec3(0, 0, u.baza.add(u.wys).add(p.R)))).toVar();
    return kolorSceny(u, barwaGlobu(p, tex, u, glob(u, pion).toVar(), pion, ray));
  })();
  const mesh = new Mesh(new SphereGeometry(1, 256, 144), mat);
  mesh.name = 'Planeta 21 — przelot';
  mesh.frustumCulled = false;
  const waga = smoothstep(START_PRZELOTU, PELNY_PRZELOT, u.wys.add(u.baza));
  function zapisz(delta, droga, osady) {
    const kolor = vec2(0).toVar();
    If(waga.greaterThan(0), () => {
      const dir = u.Z.add(delta.div(p.R)).toVar();
      const pion = normalize(vec3(dot(dir, u.E), dot(dir, u.N), dot(dir, u.Z))).toVar();
      const rgb = barwaGlobu(p, tex, u, normalize(dir), pion, normalize(droga), osady).toVar();
      const rg = floor(clamp(sqrt(max(rgb.rg, vec2(0))).mul(2047), vec2(0), vec2(4095)).add(0.5));
      kolor.assign(vec2(dot(rg, vec2(1, 4096)), rgb.b));
    });
    return kolor;
  }
  function przejscie(blisko, dir, pion, ray, osady) {
    const wynik = vec3(blisko).toVar();
    If(waga.greaterThan(0), () => {
      if (tex.powierzchnia) {
        const c = textureLoad(tex.powierzchnia.glebia.tekstura, uvec2(screenCoordinate.xy)).zw.toVar();
        const rg = vec2(c.x.mod(4096), floor(c.x.div(4096))).div(2047);
        wynik.assign(mix(blisko, vec3(rg.mul(rg), c.y), waga));
      } else {
        wynik.assign(mix(blisko, barwaGlobu(p, tex, u, normalize(dir), pion, ray, osady), waga));
      }
    });
    return wynik;
  }
  return { mapa, wypiek, mesh, waga, przejscie, rosliny, zapisz };
}
