// src/3d/lodowyOlbrzym.tsl.js
//
// Graf powierzchni 'lodowy' (Neptun, Uran): barwa głównego piętra z przepływu (`gasGiantAtmosphere.tsl.js`), nad nią wysokie
// białe chmury metanu na prawdziwej wysokości. Opis i strona CPU: `lodowyOlbrzym.js`.
//
// Piksel: (1) uv i ich pochodne z POZYCJI na kuli, nie z siatki: bez szwu na zerowym południku i bez wachlarza przy biegunie;
// (2) barwa piętra z przepływu × detal drobniejszy niż teksel; (3) punkt, w którym promień widzenia przecina wysokość chmur,
// i krycie w tym miejscu; (4) punkt na tej wysokości w stronę Słońca: jego krycie to cień na piętrze niżej; (5) różnica
// krycia ku Słońcu cieniuje kłęby. Chmury jadą ze swoim pasem albo wirem, a ich włókna przepływają przez nie dalej z wiatrem.
import {
  If, Loop, float, int, vec2, vec3, vec4, texture, texture3D, abs, atan, clamp, cos, dFdx, dFdy, dot, floor, fract, length,
  max, mix, mod, modelViewMatrix, modelWorldMatrixInverse, normalize, positionLocal, smoothstep, sqrt, varying
} from 'three/tsl';
import { fxNoise } from './fx/noise.js';
import { GasGiantModel } from './gasGiantAtmosphere.js';
import { createGasGiantFlowDayColor } from './gasGiantAtmosphere.tsl.js';
import { PlanetBodyNodeMaterial, registerPlanetFlowKind } from './planet3d.assets.tsl.js';
import { PerObjectUniformArrayNode, genObjectTexture, tinyTexture } from './planetGen/planetGenNodes.js';
import { LODOWY_DANE, LODOWY_MAPA, LODOWY_MODEL_WSPOLNY, LODOWY_NASTAWY, LODOWY_PASY, LODOWY_SEGMENTY, LODOWY_UNIFORMY, LODOWY_WIRY } from './lodowyOlbrzym.js';
import { HalfFloatType } from 'three/webgpu';
import { brzegTarczy, mapaZDetalem } from './detalPasow.tsl.js';
import { hakCieniaPierscieni } from './pierscienie/dysk.tsl.js';

class ModelGrafu extends GasGiantModel {
  /** Prędkość jądra czapy to dane planety, więc zamiast liczby graf dostaje węzeł `uLodCzapy`. */
  poleCoreOmega(ktora) { return ktora === 'north' ? this.czapy.x : this.czapy.y; }
  bandArray() { return this._bandArray ||= new PerObjectUniformArrayNode(LODOWY_DANE.pasy, LODOWY_PASY).setName('lodowyPasy'); }
  vortexArray() { return this._vortexArray ||= new PerObjectUniformArrayNode(LODOWY_DANE.wiry, LODOWY_WIRY * 3).setName('lodowyWiry'); }
  windTexture() {
    return this._windTex ||= genObjectTexture(LODOWY_DANE.wiatr, tinyTexture(new Uint16Array([0, 0, 0, 15360]), HalfFloatType));
  }
}
const MODEL = new ModelGrafu({ id: 'lodowy', windAt: () => 0, cuts: [-90, 90], vortices: [], ...LODOWY_MODEL_WSPOLNY, tune: LODOWY_NASTAWY });
const barwaPietra = createGasGiantFlowDayColor(MODEL);
const cienPierscieni = hakCieniaPierscieni();

const TAU = Math.PI * 2, MAPA = vec2(...LODOWY_MAPA), POL_V = LODOWY_SEGMENTY.blendDeg / 180;
// chmura w słońcu i bok w cieniu (światło nieba od niebieskiego piętra)
const BARWA_CHMUR = vec3(0.88, 0.92, 0.97), CIEN_CHMUR = vec3(0.34, 0.47, 0.74);
// piętro w cieniu chmury: światło rozproszone w mgle jest niebieskie, więc cień to granat, nie czerń
const CIEN_PIETRA = vec3(0.34, 0.42, 0.58);
// zmienna o typie ze stałej (pułapka 40): graf nie liczy typu wyrażenia od nowa przy każdym użyciu
const zm2 = (w) => { const v = vec2(0).toVar(); v.assign(w); return v; };
const zm3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; };
const zm1 = (w) => { const v = float(0).toVar(); v.assign(w); return v; };

/** uv mapy punktu kuli (układ siatki SphereGeometry: u rośnie na wschód, v = 1 to biegun północny). */
const uvKuli = (p) => vec2(fract(atan(p.z, p.x.negate()).div(TAU)), atan(p.y, sqrt(max(p.x.mul(p.x).add(p.z.mul(p.z)), 1e-10))).div(Math.PI).add(0.5));

function lodowaPowierzchnia({ U, local, worldPos, dayTex, specTex }) {
  const C = U.uLodClock, Ch = U.uLodChmury, D = U.uLodDetal;
  const PASY = MODEL.bandArray(), wiatrTex = MODEL.windTexture();
  const szumTex = fxNoise.tile2D(), wirTex = fxNoise.curl3D(), klebyTex = fxNoise.cloud2D();

  // pochodne uv z pochodnych pozycji
  const P = zm3(local), Px = zm3(dFdx(local)), Py = zm3(dFdy(local));
  const r2 = zm1(max(P.x.mul(P.x).add(P.z.mul(P.z)), 1e-9)), rho = zm1(sqrt(r2)), R2 = zm1(dot(P, P));
  const pochodna = (d) => vec2(
    P.z.mul(d.x).sub(P.x.mul(d.z)).div(r2).div(TAU),
    rho.mul(d.y).sub(P.y.mul(P.x.mul(d.x).add(P.z.mul(d.z))).div(rho)).div(R2).div(Math.PI)
  );
  const g0 = zm2(pochodna(Px)), g1 = zm2(pochodna(Py));
  const uv0 = zm2(uvKuli(P));
  const widok = varying(modelViewMatrix.mul(vec4(positionLocal, 1.0)).xyz, 'vLodWidok');
  // ślad piksela w tekselach (w szerokości: długość przy biegunie rośnie do nieskończoności)
  const n = zm3(normalize(P)), wlaczony = U.uLodCzapy.z.greaterThan(0.5), trzyD = U.uLodCzapy.z;
  const kuSloncu = zm3(normalize(modelWorldMatrixInverse.mul(vec4(U.sunPosition.sub(worldPos), 0.0)).xyz));
  const slad = zm1(max(length(vec2(g0.y, g1.y)).mul(MAPA.y), 1e-4));

  MODEL.czapy = U.uLodCzapy;
  const mapa = mapaZDetalem({ dayTex, U, n, pix: zm1(max(length(Px), length(Py))), S: kuSloncu, wlaczony });
  // Mapa z szumu na kuli jest przy biegunie gładka, więc gradient u idzie w kilometrach (× cos φ); bez tego filtr rozmywa środek czapy.
  const kmU = vec2(mix(1.0, rho, trzyD), 1.0);
  const dzien = zm3(barwaPietra({ dayTex: mapa, uv: uv0, st0: zm2(g0.mul(kmU)), st1: zm2(g1.mul(kmU)), U }));

  // Gruba mgła ciemnieje ku brzegowi tarczy, jak na zdjęciach Voyagera.
  const oko = zm3(normalize(vec4(normalize(widok.negate()), 0.0).mul(modelViewMatrix).xyz));
  const nOko = zm1(clamp(dot(n, oko), 0.0, 1.0));
  dzien.mulAssign(mix(vec3(mix(0.62, 1.0, sqrt(nOko))), brzegTarczy(float(1.0).sub(nOko)), trzyD));
  dzien.assign(max(mix(vec3(dot(dzien, vec3(0.2126, 0.7152, 0.0722))), dzien, D.w).mul(D.z), vec3(0.0)));

  // dwie fazy przepływu, wspólne dla detalu i włókien chmur
  const nz = texture(szumTex, vec2(uv0.x.mul(3.0), uv0.y.mul(1.5))).level(0).w;
  const s = zm1(C.x.add(nz.mul(U.uLodFlow.y))), f0 = zm1(fract(s)), w0 = zm1(float(1.0).sub(abs(f0.mul(2.0).sub(1.0))));
  const tau0 = zm1(f0.sub(0.5).mul(C.y).mul(C.w)), tau1 = zm1(fract(s.add(0.5)).sub(0.5).mul(C.y).mul(C.w));
  const z0 = zm1(fract(mod(floor(s), 64.0).mul(0.618034))), z1 = zm1(fract(mod(floor(s.add(0.5)), 64.0).mul(0.754878)));
  const kontrast = zm1(float(1.0).div(sqrt(w0.mul(w0).add(float(1.0).sub(w0).mul(float(1.0).sub(w0))))));

  // Najbliższa granica pasów dla szerokości v: indeks dolnego segmentu.
  const granica = (v) => {
    const naj = float(8.0).toVar(), j = int(0).toVar();
    Loop(LODOWY_PASY - 1, ({ i }) => {
      const d = abs(v.sub(PASY.element(i).x));
      If(d.lessThan(naj), () => { naj.assign(d); j.assign(i); });
    });
    return j;
  };
  // Odchylenie szumu od średniej w układzie pasa, przepływające z resztą wiatru. `skU`, `skos`: powtórzenia na obwodzie
  // (całkowite, więc bez szwu); skos obraca siatkę szumu, żeby jej osie nie rysowały pionowych pasów.
  const plynie = (q, seg, wU, skU, skos, skV, kanal) => {
    const reszta = wU.sub(seg.z.mul(C.z)), u0 = q.x.sub(seg.y.mul(C.w)), przek = -skos * 0.45;
    const os = (u, v) => vec2(u.mul(skU).add(v.mul(przek)), u.mul(skos).add(v.mul(skV)));
    const gr0 = os(g0.x, g0.y), gr1 = os(g1.x, g1.y);
    const a = texture(klebyTex, os(u0.sub(reszta.mul(tau0)), q.y).add(vec2(z0, z0.mul(7.0)))).grad(gr0, gr1)[kanal];
    const b = texture(klebyTex, os(u0.sub(reszta.mul(tau1)), q.y).add(vec2(z1, z1.mul(7.0)))).grad(gr0, gr1)[kanal];
    return a.mul(w0).add(b.mul(float(1.0).sub(w0))).sub(0.5).mul(kontrast);
  };
  // Wartość z pasa pod punktem, a przy granicy (±0,6°) z obu pasów.
  const zPasow = (lo, hi, waga, f) => {
    const a = float(0).toVar(), b = float(0).toVar();
    If(waga.lessThan(0.999), () => { a.assign(f(lo)); });
    If(waga.greaterThan(0.001), () => { b.assign(f(hi)); });
    return mix(a, b, waga);
  };
  const wiatrU = (v) => wiatrTex.sample(vec2(v, 0.5)).level(0).x.mul(U.uLodFlow.x).div(max(cos(v.sub(0.5).mul(Math.PI)), 0.06));

  // Detal piętra: wchodzi, gdy teksel mapy jest większy niż ~2 piksele. Pole wirowe zgina go, żeby kafle szumu się nie powtarzały.
  const bliskoD = zm1(smoothstep(1.4, 0.35, slad));
  const jP = granica(uv0.y);
  const zgiecie = zm2(texture3D(wirTex, vec3(uv0.x.mul(24.0), uv0.y.mul(14.0), 0.37)).level(0).xy.mul(vec2(0.00040, 0.00045))
    .add(texture3D(wirTex, vec3(uv0.x.mul(230.0), uv0.y.mul(120.0), 0.71)).level(0).xy.mul(vec2(0.000032, 0.00004))));
  If(bliskoD.greaterThan(0.002).and(D.x.greaterThan(0.0)), () => {
    const lo = PASY.element(jP), hi = PASY.element(jP.add(1));
    const waga = zm1(smoothstep(lo.x.sub(POL_V), lo.x.add(POL_V), uv0.y));
    const q = zm2(uv0.add(zgiecie)), wU = zm1(wiatrU(uv0.y));
    // Duże, spokojne kłęby mgły, a drobne włókna tylko w płatach: jednakowy drobny szum wszędzie wygląda jak fale na wodzie.
    const n = zPasow(lo, hi, waga, (seg) => {
      const duze = zm1(plynie(q, seg, wU, 40, 13, 58, 'x')), srednie = zm1(plynie(q, seg, wU, 170, -61, 270, 'y'));
      const platy = smoothstep(-0.02, 0.24, duze.mul(0.7).add(srednie));
      return duze.mul(1.5).add(srednie.mul(1.1)).add(plynie(q, seg, wU, 690, 260, 1250, 'z').mul(platy.mul(0.75).add(0.12)))
        .add(plynie(q, seg, wU, 2700, -980, 5200, 'w').mul(platy.mul(0.40)));
    });
    dzien.mulAssign(float(1.0).add(clamp(n, -0.7, 0.7).mul(D.x).mul(bliskoD)));
  });

  // Wysokie chmury.
  If(Ch.w.greaterThan(0.5), () => {
    const N = zm3(normalize(P));
    // kierunki w układzie kuli: ku oku z pozycji widoku (dokładna przy dużych liczbach świata), ku Słońcu z układu świata
    const V = oko;
    const S = kuSloncu;
    const qV = zm2(uvKuli(N.add(V.mul(Ch.x.div(max(dot(N, V), 0.16))))));
    const nS = zm1(dot(N, S)), qS = zm2(uvKuli(N.add(S.mul(Ch.x.div(max(nS, 0.22))))));
    const jV = granica(qV.y);
    const krycie = (q, j, rozmyj) => {
      const lo = PASY.element(j), hi = PASY.element(j.add(1)), waga = zm1(smoothstep(lo.x.sub(POL_V), lo.x.add(POL_V), q.y));
      const k = (seg) => specTex.sample(vec2(fract(q.x.sub(seg.y.mul(C.w))), clamp(q.y, 0.0005, 0.9995))).grad(g0.mul(rozmyj), g1.mul(rozmyj)).r;
      return zPasow(lo, hi, waga, k);
    };
    const c0 = zm1(krycie(qV, jV, float(1.0))), cS = zm1(smoothstep(0.0, 0.62, krycie(qS, granica(qS.y), float(1.7))));
    const faldy = float(0).toVar(), kryMapa = zm1(c0);
    // Z bliska brzeg i wnętrze rwą się na włókna wzdłuż wiatru.
    const blisko = zm1(smoothstep(1.6, 0.4, slad).mul(D.y));
    If(c0.greaterThan(0.004).and(blisko.greaterThan(0.002)), () => {
      const lo = PASY.element(jV), hi = PASY.element(jV.add(1)), waga = zm1(smoothstep(lo.x.sub(POL_V), lo.x.add(POL_V), qV.y));
      const q = zm2(qV.add(zgiecie.mul(0.8))), wU = zm1(wiatrU(qV.y));
      const n = zm1(zPasow(lo, hi, waga, (seg) => plynie(q, seg, wU, 34, 6, 120, 'y').add(plynie(q, seg, wU, 140, -31, 480, 'z').mul(0.9))
        .add(plynie(q, seg, wU, 590, 122, 1900, 'x').mul(0.8)).add(plynie(q, seg, wU, 2300, -460, 6600, 'w').mul(0.6))));
      // Cienka chmura prześwituje między włóknami, gruba dostaje na wierzchu fałdy.
      const dolny = zm1(float(0.10).sub(n.mul(0.55))), rwane = smoothstep(dolny, dolny.add(0.92), c0).mul(smoothstep(0.004, 0.10, c0));
      c0.assign(mix(c0, rwane, blisko));
      faldy.assign(n.mul(blisko).mul(0.85));
    });
    // Kłęby: krycie rosnące ku Słońcu to bok w cieniu.
    const krok = zm3(S.sub(N.mul(nS))).mul(Ch.x.mul(0.60)), cK = zm1(krycie(zm2(uvKuli(N.add(V.mul(Ch.x.div(max(dot(N, V), 0.16)))).add(krok))), jV, float(1.0)));
    const swiatlo = clamp(float(0.80).sub(cK.sub(kryMapa).mul(Ch.z)).add(faldy), 0.0, 1.0);
    dzien.mulAssign(mix(vec3(1.0), CIEN_PIETRA, cS.mul(Ch.y).mul(smoothstep(0.0, 0.12, nS))));
    dzien.assign(mix(dzien, mix(CIEN_CHMUR, BARWA_CHMUR, swiatlo), clamp(c0, 0.0, 1.0)));
  });
  // Pierścienie lodowych olbrzymów są rzadkie i ciemne: rzucają cień, ale nocy nie rozjaśniają (`emit` haka zostaje niewzięty).
  return { day: dzien, water: float(0.0), sunVis: cienPierscieni({ U, local, sunLocal: kuSloncu, dayTex }).sunVis };
}

registerPlanetFlowKind('lodowy', { keys: LODOWY_UNIFORMY, surface: lodowaPowierzchnia, name: 'PlanetSurfaceLodowy' });

/** Materiał lodowego olbrzyma: uniformy planety i klucze dopisane przez `AtmosferaLodowa`. */
export const createLodowyMaterial = (uniforms) => new PlanetBodyNodeMaterial('lodowy', uniforms);
