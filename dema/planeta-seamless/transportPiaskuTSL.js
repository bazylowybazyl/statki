// Piasek niesiony przez wiatr i wyrzut spod dysz. Jak w dune-wind.js (Directed Desert),
// wiatr najsilniej porywa osad z grani. Tu każdy pakiet ma własną prędkość i opada na
// profil HULLFALL. Współrzędne w metrach w nieruchomej ramie stycznej do globu.
import * as T from 'three/webgpu';
import {
  Fn, If, Discard, abs, clamp, cos, dot, float, floor, fract, hash, instanceIndex, int, length, max, mix,
  modelViewMatrix, normalize, sin, smoothstep, storage, texture3D, uint, uniform, uniformArray,
  varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { geometriaObloczkow, obloczki } from '../../src/3d/tsl/obloczki.js';
import { widokWAtmosferze } from '../../src/3d/okretySzkielet/atmosfera.js';
import { cloudNoiseTexture } from '../../src/3d/planetGen/planetGenNoise3D.js';

const BOK = 128, OCZKO = 12, POL = (BOK - 1) * 0.5;
export const ZASIEG = POL * OCZKO, WIATR = 640, DYSZA = 64, LICZBA = WIATR + 8 * DYSZA;

function pole(wysokosc) {
  const przesuniecie = uniform(new T.Vector2());
  const bufor = new T.StorageBufferAttribute(new Float32Array(BOK * BOK * 2), 2);
  const zapis = storage(bufor, 'vec2', BOK * BOK);
  const odczyt = storage(bufor, 'vec2', BOK * BOK).toReadOnly();
  const mapa = Fn(() => {
    const i = int(instanceIndex);
    const xy = vec2(i.mod(int(BOK)), i.div(int(BOK))).sub(POL).mul(OCZKO).toVar();
    zapis.element(i).assign(wysokosc(xy.add(przesuniecie).toVar(), true));
  })().compute(BOK * BOK).setName('wydmy_profil');

  // x = wysokość, y = luźny osad. Odczyt nie zawija się na drugą stronę pola.
  function grunt(xy) {
    const q = clamp(xy.div(OCZKO).add(POL), 0, BOK - 1.001).toVar();
    const i = int(floor(q.x)).add(int(floor(q.y)).mul(BOK)).toVar(), f = fract(q).toVar();
    const wiersz = j => mix(odczyt.element(i.add(j)), odczyt.element(i.add(j + 1)), f.x);
    return mix(wiersz(0), wiersz(BOK), f.y).toVar();
  }
  return { mapa, grunt, przesuniecie };
}

export function transportTSL(wysokosc, g) {
  const { mapa, grunt, przesuniecie } = pole(wysokosc);
  const wiatr = uniform(new T.Vector2(1, 0)), cel = uniform(new T.Vector2());
  const dysze = uniformArray(Array.from({ length: 8 }, () => new T.Vector4(0, 0, 0, 0)), 'vec4');
  const czas = uniform(new T.Vector4()); // dt, faza porywów, początek, przesunięcie pola
  const porywy = uniform(new T.Vector4()); // dwie fazy przestrzenne, wznowienie dysz, wiatr nad piaskiem
  const rama = uniform(new T.Matrix4());
  const pakiety = new T.StorageBufferAttribute(new Float32Array(LICZBA * 8), 4);
  const stan = storage(pakiety, 'vec4', LICZBA * 2);
  const krok = Fn(() => {
    const i = int(instanceIndex).toVar(), j = i.mul(2).toVar();
    // xyz pozycja i udział piasku, xyz prędkość i wiek. Każdy wątek modyfikuje tylko własny pakiet.
    const p = stan.element(j).toVar(), v = stan.element(j.add(1)).toVar();
    const dt = czas.x, t = czas.y, start = czas.z.greaterThan(0);
    const silnik = i.greaterThanEqual(WIATR);
    const los = hash(instanceIndex).toVar(), okres = mix(2.4, 4.2, los).toVar();
    const bok = vec2(wiatr.y.negate(), wiatr.x);
    If(czas.w.greaterThan(0), () => {
      p.xyz.assign(rama.mul(vec4(p.xyz, 1)).xyz);
      v.xyz.assign(rama.mul(vec4(v.xyz, 0)).xyz);
    });
    const podmuch = xy => sin(dot(xy, wiatr).mul(0.046).add(porywy.x).sub(t.mul(0.92))
      .add(sin(dot(xy, bok).mul(0.028).add(porywy.y)).mul(1.7))).mul(0.5).add(0.5);
    const ruch = podmuch(p.xy).toVar();
    const opor = mix(0.57, 1.24, los).mul(dt).saturate();
    const powietrze = wiatr.mul(ruch.mul(10).add(10)).add(bok.mul(sin(t.add(los.mul(13))).mul(2.7)));
    v.xy.assign(mix(v.xy, powietrze, opor));
    v.z.subAssign(v.z.mul(0.39).add(g).mul(dt));
    p.xyz.addAssign(v.xyz.mul(dt));
    v.w.addAssign(dt);
    const h = grunt(p.xy);
    // Osadzanie, także na zboczu po zawietrznej stronie i na powierzchni wody.
    const powrot = p.z.lessThanEqual(h.x).or(v.w.greaterThanEqual(okres)).or(p.w.lessThanEqual(0));
    const nowa = silnik.and(porywy.z.greaterThan(0).or(p.w.lessThanEqual(0)));
    If(start.or(nowa).or(powrot).or(max(abs(p.x), abs(p.y)).greaterThan(ZASIEG - 4)), () => {
      // Rozłożenie startu w czasie zapobiega wyrzuceniu całej puli w jednej klatce.
      const ziarno = uint(i).add(uint(floor(t.mul(30))).mul(uint(6719))).toVar();
      const a = hash(ziarno.add(uint(31))).mul(Math.PI * 2).toVar(), r = hash(ziarno.add(uint(41))).sqrt().toVar();
      const os = vec2(cos(a), sin(a)).toVar();
      const xy = vec2(0).toVar(), moc = float(1).toVar();
      If(silnik, () => {
        const d = dysze.element(i.sub(WIATR).div(int(DYSZA))).toVar();
        xy.assign(d.xy.add(os.mul(r.mul(d.z))));
        moc.assign(d.w);
      }).Else(() => {
        // Pierwsza warstwa to niskie strugi tuż przy oku. Szersza sięga kolejnych grani.
        xy.assign(cel.add(os.mul(r.mul(i.lessThan(96).select(65, i.lessThan(224).select(145, 560))))));
      });
      const pod = grunt(xy), lot = vec3(0).toVar(), udzial = float(0).toVar();
      If(silnik, () => {
        const impet = moc.sqrt().mul(0.8).add(0.2);
        lot.assign(vec3(os.mul(los.mul(118).add(105)), r.mul(45).add(12)).mul(impet));
        udzial.assign(moc.mul(pod.y));
      }).Else(() => {
        const przed = grunt(xy.sub(wiatr.mul(24))), za = grunt(xy.add(wiatr.mul(24)));
        const stok = pod.x.sub(przed.x).div(24).clamp(-0.15, 0.32).toVar();
        const gran = smoothstep(0.6, 6, pod.x.mul(2).sub(za.x).sub(przed.x)).toVar();
        const sila = podmuch(xy).mul(0.59).add(0.41).toVar();
        const predkosc = sila.mul(21).toVar();
        const wzlot = gran.mul(6).add(los.mul(4.2)).add(2).mul(sila).add(stok.mul(predkosc));
        const nisko = i.lessThan(96).select(0.43, 1);
        lot.assign(vec3(wiatr.mul(predkosc).add(bok.mul(os.x.mul(2))), wzlot.mul(nisko).max(1)));
        udzial.assign(pod.y.mul(gran.mul(0.78).add(0.22)).mul(sila).mul(porywy.w));
      });
      const faza = start.or(nowa).select(hash(ziarno.add(uint(47))).mul(1.45), 0).toVar();
      const miejsce = xy.add(lot.xy.mul(faza));
      p.assign(vec4(miejsce, pod.x.add(0.45).add(lot.z.mul(faza)).sub(faza.mul(faza).mul(g * 0.5)), udzial));
      v.assign(vec4(lot.xy, lot.z.sub(faza.mul(g)), faza));
    });
    stan.element(j).assign(p);
    stan.element(j.add(1)).assign(v);
  })().compute(LICZBA).setName('wydmy_transport');

  const widok = uniform(new T.Vector4()); // od ostatniego kroku, światło, zasięg, faza
  const odczyt = storage(pakiety, 'vec4', LICZBA * 2).toReadOnly();
  const mesh = smugi(odczyt, widok, cel, wiatr);
  return { mapa, krok, mesh, cel, przesuniecie, wiatr, dysze: dysze.array, czas, rama, widok, porywy };
}

function smugi(stan, widok, cel, kierunek) {
  const bryla = obloczki(), szum = cloudNoiseTexture();
  const vSzum = varyingProperty('vec4', 'vSzumPiasku');
  const mat = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false,
    side: T.DoubleSide, forceSinglePass: true });
  mat.vertexNode = Fn(() => {
    const i = int(instanceIndex), j = i.mul(2);
    const p = stan.element(j).toVar(), v = stan.element(j.add(1)).toVar();
    const los = hash(instanceIndex).toVar(), czas = v.w.add(widok.x).toVar();
    const silnik = i.greaterThanEqual(WIATR);
    const c = modelViewMatrix.mul(vec4(p.xyz.add(v.xyz.mul(widok.x)), 1)).xyz.toVar();
    const os = normalize(modelViewMatrix.mul(vec4(v.xyz.add(vec3(0.001, 0, 0)), 0)).xyz).toVar();
    const odleglosc = length(c).toVar();
    const nisko = i.lessThan(96);
    const wiatr = mix(1.2, 2.85, los).mul(nisko.select(0.14, i.lessThan(224).select(0.51, 1.32)));
    const drobny = los.lessThan(0.38);
    const wyrzut = czas.mul(6.6).add(3.8).mul(drobny.select(0.47, 1));
    const szer = silnik.select(wyrzut, wiatr.mul(czas.mul(0.23).add(0.68))).toVar();
    const dl = szer.mul(silnik.select(drobny.select(3.6, 1.52), nisko.select(6, 3.3))).toVar();
    const waga = smoothstep(0, 0.21, czas).mul(smoothstep(0.24, 1, czas.div(mix(2.4, 4.2, los))).oneMinus());
    // Przy samym oku duże, prawie przezroczyste ogony pokrywają cały ekran.
    // Ogranicz ich kąt przed rasteryzacją. Drobne smugi widać do samej kamery.
    const zasieg = smoothstep(1.8, 3.7, odleglosc.div(dl)).mul(smoothstep(490, 595, length(p.xy.sub(cel))).oneMinus());
    const tau = p.w.mul(waga).mul(zasieg).mul(widok.z).mul(silnik.select(0.95, nisko.select(0.65, 0.43))).toVar();
    const kolor = mix(vec3(0.54, 0.225, 0.083), vec3(0.94, 0.51, 0.235), los).mul(widok.y);
    vSzum.assign(vec4(c, silnik.select(los.add(1), los)));
    return bryla.rzut(c, os, szer, dl, kolor, tau);
  })();
  mat.fragmentNode = Fn(() => {
    const gaz = bryla.calka().toVar();
    // Pomiń koszt tekstury 3D i widoku w atmosferze poza widoczną częścią elipsoidy.
    If(gaz.w.lessThan(0.006), () => { Discard(); });
    // Smugi szumu wzdłuż wiatru, a pod dyszami większe kłęby we wszystkich kierunkach.
    const q = vec4(bryla.pozycja.sub(vSzum.xyz), 0).mul(modelViewMatrix).xyz.toVar();
    const z = vec3(dot(q.xy, kierunek), dot(q.xy, vec2(kierunek.y.negate(), kierunek.x)), q.z);
    const skala = vSzum.w.greaterThanEqual(1).select(vec3(0.011), vec3(0.012, 0.046, 0.11));
    const n = texture3D(szum, z.mul(skala).add(vSzum.w).sub(vec3(0, 0, widok.w.mul(0.17)))).level(0).toVar();
    const pasma = smoothstep(0.26, 0.74, n.g.mul(0.56).add(n.a.mul(0.44))).toVar();
    return vec4(gaz.rgb, gaz.w.mul(pasma.mul(1.61).add(0.16)).saturate());
  })();
  const geo = geometriaObloczkow([]);
  geo.instanceCount = LICZBA;
  const mesh = new T.Mesh(geo, widokWAtmosferze(mat, false, bryla.pozycja));
  mesh.name = mat.name = 'Mars — piasek na wietrze i pod dyszami';
  mesh.visible = mesh.frustumCulled = false;
  return mesh;
}
