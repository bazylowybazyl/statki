// Kształt gryzu Ziemi w prawdziwej skali na GPU: lustro `src/game/planeta21/ziemiaGryz.js`.
// Rama gryzu: x wschód, y północ, z w górę wzdłuż C. Początek w C·R, metry.
import { Data3DTexture, DataTexture, FloatType, RedFormat, RGBAFormat, NearestFilter, Matrix4, Vector3, Vector4 } from 'three/webgpu';
import { If, abs, acos, atan, clamp, cos, dFdx, dFdy, dot, exp, float, floor, fract, ivec2, ivec3, length, log, max, min, mix,
  sin, smoothstep, sqrt, texture3D, textureLoad, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { earthBiteBeta } from '../earthBite.tsl.js';
import { uniformyTN } from './terraNova/material.js';
import { cloudNoiseTexture } from '../planetGen/planetGenNoise3D.js';
import { N, OSIE, SKALE, WZMOCNIENIE } from '../../game/planeta21/pole.js';
import { AMPLITUDY_SCIANY, GRANIE_SCIANY, OSTRZE, SKALE_SCIANY, SPLASZCZENIE } from '../../game/planeta21/ziemiaGryz.js';

// TSL ich nie ma. asinh tylko dla x ≥ 0.
export const asinh = x => { const v = float(x).toVar(); return log(v.add(sqrt(v.mul(v).add(1)))); };
export const sinh = x => { const v = exp(x).toVar(); return v.sub(float(1).div(v)).mul(0.5); };

// Siatka ściany: kolumny azymutu i wiersze kąta w głąb, zagęszczone przy punkcie najbliższym kamery.
export const KOLUMNY = 768, WIERSZE = 448;
export const BRZEG_PROBEK = 4096;
/** Tyle metrów ściana sięga ponad zmierzony brzeg, zanim zetnie ją fragment. */
export const ZAPAS_SCIANY = 2600;

export function uniformyGryzu(R, noise) {
  const szum = new Data3DTexture(noise, N, N, N);
  szum.format = RGBAFormat;
  szum.needsUpdate = true;
  // Wiersz 0: cały obwód. Wiersz 1: okno przy kamerze, gęstsze.
  const brzeg = new DataTexture(new Float32Array(2 * BRZEG_PROBEK), BRZEG_PROBEK, 2, RedFormat, FloatType);
  brzeg.minFilter = brzeg.magFilter = NearestFilter;
  brzeg.needsUpdate = true;
  return { R, szum, brzeg, tn: uniformyTN(),
    obrotChmur: uniform(0),                  // o tyle [rad] chmury globu odpłynęły na wschód
    b: uniform(0.16), kres: uniform(0), aktywny: uniform(1), teren: uniform(1),
    // φ0, ψ0, δφ, δψ: środek i zagęszczenie siatki; k = współczynnik rozciągnięcia azymutu
    siatka: uniform(new Vector4()), k: uniform(1), beta0: uniform(1),
    stopa: uniform(new Vector3()),          // punkt odniesienia ściany względem kamery
    okno: uniform(new Vector4(0, 1, 0, 0)), // środek i połowa szerokości okna brzegu
    slonce: uniform(new Vector3(0, 0, 1)),  // w ramie gryzu
    grunt: uniform(new Vector3()),          // punkt pod kamerą (poziom morza) względem C·R
    oko: uniform(new Vector3()),            // kamera w ramie gryzu
    widok: uniform(new Matrix4()),          // przestrzeń widoku → rama gryzu (sam obrót)
    pion: uniform(new Vector3(0, 0, 1)),    // kierunek do punktu pod kamerą, osie generatora
    // Pola soli: dwie osie generatora najbliższe poziomu pod kamerą i faza (płyty xy, drobne zw).
    solA: uniform(new Vector3(1, 0, 0)), solB: uniform(new Vector3(0, 0, 1)), solFaza: uniform(new Vector4()), wys: uniform(1),
    osE: uniform(new Vector3()), osN: uniform(new Vector3()), osC: uniform(new Vector3()) };
}

// Lustro stok() z pole.js: vec4(gradient, wartość).
export function stokTSL(tex, wsp) {
  const q = wsp.mul(0.5).add(dot(wsp, vec3(1 / 6))).toVar();
  const c = floor(q).toVar(), f = fract(q).toVar();
  const r = f.sub(dot(f, vec3(1 / 6))).toVar();
  const g = vec3(f.x.greaterThanEqual(f.y).select(1, 0), f.y.greaterThanEqual(f.z).select(1, 0),
    f.z.greaterThan(f.x).select(1, 0)).toVar();
  const h = vec3(1).sub(g.zxy);
  const i = min(g, h).toVar(), j = max(g, h).toVar();
  const rog = (p, od) => {
    const a = ivec3(c.add(p)).mul(ivec3(13, 19, 23)).bitAnd(ivec3(N - 1));
    const kier = texture3D(tex, a).setSampler(false).xyz.mul(2).sub(1).toVar();
    const d = dot(kier, od).toVar(), t = max(0, float(0.5).sub(dot(od, od))).toVar();
    return vec4(kier.mul(t).sub(od.mul(d.mul(8))).mul(0.5), d.mul(t)).mul(t.mul(t).mul(t));
  };
  return rog(vec3(0), r).add(rog(i, r.sub(i).add(1 / 6).toVar()))
    .add(rog(j, r.sub(j).add(1 / 3).toVar())).add(rog(vec3(1), r.sub(0.5).toVar())).mul(WZMOCNIENIE).toVar();
}

const odbij = (a, os) => a.sub(os.mul(dot(a, os).mul(2)));

/**
 * Szum plam gruntu wprost z punktu kuli jednostkowej, ten sam co w terenie (`adresOktawy` w `planeta.js`). Dla globu z orbity: we float32
 * błąd sięga pół metra. `przes` — przesunięcie w metrach.
 */
export const szumPlam = (dir, R) => (i, skala, przes = null) => {
  const P = przes ? dir.mul(R).add(przes) : dir.mul(R);
  return texture3D(cloudNoiseTexture(), odbij(P, vec3(...OSIE[i + 1])).mul(skala / (SKALE[i + 1] * N)), float(0)).toVar();
};

/**
 * Wysunięcie skały [m]: vec4(gradient, wartość). `P` w ramie gryzu [m], `odstep` — odstęp próbek [m]: skale drobniejsze
 * niż 3–6 odstępów gasną. `od` / `do` — zakres skal.
 */
export function wysuniecieTSL(g, P, odstep, od = 0, doIdx = SKALE_SCIANY.length) {
  const suma = vec4(0).toVar();
  // osie i spłaszczenie w ramie gryzu: szum czyta współrzędne generatora
  const Pg = g.osE.mul(P.x).add(g.osN.mul(P.y)).add(g.osC.mul(P.z.mul(1 - SPLASZCZENIE))).toVar();
  for (let i = od; i < doIdx; i++) {
    const l = SKALE_SCIANY[i];
    If(odstep.mul(3).lessThan(l), () => {
      const os = vec3(...OSIE[i]);
      const n = stokTSL(g.szum, odbij(Pg, os).div(l));
      const w = smoothstep(odstep.mul(3), odstep.mul(6), float(l)).mul(AMPLITUDY_SCIANY[i]).toVar();
      const kier = odbij(n.xyz, os);
      const grad = vec3(dot(kier, g.osE), dot(kier, g.osN), dot(kier, g.osC).mul(1 - SPLASZCZENIE)).div(l);
      if (i < GRANIE_SCIANY) {
        const s = sqrt(n.w.mul(n.w).add(OSTRZE * OSTRZE)).toVar();
        suma.addAssign(vec4(grad.mul(n.w.div(s).mul(-1.9)), float(0.34).sub(s.mul(1.9))).mul(w));
      } else suma.addAssign(vec4(grad, n.w).mul(w));
    });
  }
  return suma;
}

/** Promień ściany bez rzeźby [m]. */
export const betaM = (g, phi, psi) => earthBiteBeta(phi, psi, g.b).mul(g.R);

/** Odstęp wierzchołków siatki ściany [m] w (φ, ψ): ta sama funkcja co rozmieszczenie wierzchołków. */
export function odstepSciany(g, dPhi, psi, dPsi, rozpietosc) {
  const s = g.siatka;
  const poziomo = sin(psi).mul(sqrt(dPhi.mul(dPhi).add(s.z.mul(s.z)))).mul(g.k).mul(2 / KOLUMNY);
  const pion = sqrt(dPsi.mul(dPsi).add(s.w.mul(s.w))).mul(rozpietosc).div(WIERSZE);
  return max(poziomo, pion).mul(g.beta0);
}

/** Kąt ψ, pod którym ściana osiąga wysokość `h` [m] nad poziomem morza przy promieniu β [R]. */
export const psiNaWysokosci = (g, beta, h) => {
  const x = h.div(g.R);
  return acos(clamp(beta.mul(beta).sub(x.mul(2)).sub(x.mul(x)).div(beta.mul(2)), -1, 1));
};

/** Wysokość terenu na brzegu [m] w azymucie φ, z okna przy kamerze albo z całego obwodu. */
export const wysokoscBrzegu = (g, phi) => {
  const TAU = Math.PI * 2;
  const kolumna = v => v.toInt().add(BRZEG_PROBEK).mod(BRZEG_PROBEK);
  const probka = (x, wiersz) => {
    const q = x.mul(BRZEG_PROBEK).sub(0.5).toVar(), i = floor(q).toVar();
    const czytaj = d => textureLoad(g.brzeg, ivec2(kolumna(i.add(d)), wiersz)).r;
    return mix(czytaj(0), czytaj(1), q.sub(i));
  };
  const d = phi.sub(g.okno.x).toVar();
  d.subAssign(floor(d.div(TAU).add(0.5)).mul(TAU));
  const w = float(0).toVar();
  If(abs(d).lessThan(g.okno.y.mul(0.98)), () => {
    w.assign(probka(d.div(g.okno.y.mul(2)).add(0.5), 1));
  }).Else(() => { w.assign(probka(fract(phi.div(TAU)), 0)); });
  return w.mul(g.teren);
};

/**
 * Punkt P [m, rama gryzu] na powierzchni Ziemi względem brzegu: vec2(odległość od krawędzi [m], ujemna nad dziurą;
 * odstęp siatki ściany [m]). Rzeźba brzegu ma tę samą dokładność co wierzchołki ściany, więc obie krawędzie się schodzą.
 */
export function odKrawedzi(g, P) {
  const TAU = Math.PI * 2, r = length(P).toVar(), s = g.siatka;
  const phi = atan(P.y, P.x).toVar(), psi = acos(clamp(P.z.div(r).negate(), -1, 1)).toVar();
  const beta = betaM(g, phi, psi).toVar(), e = r.sub(beta).toVar(), odstep = float(1e5).toVar();
  If(abs(e).lessThan(46000), () => {
    const dPhi = phi.sub(s.x).toVar();
    dPhi.subAssign(floor(dPhi.div(TAU).add(0.5)).mul(TAU));
    const gora = psiNaWysokosci(g, beta.div(g.R), wysokoscBrzegu(g, phi).add(ZAPAS_SCIANY));
    const rozp = asinh(s.y.div(s.w)).add(asinh(max(0, gora.sub(s.y)).div(s.w)));
    odstep.assign(odstepSciany(g, dPhi, psi, psi.sub(s.y), rozp));
    e.addAssign(wysuniecieTSL(g, P, odstep).w);
  });
  return vec2(e, odstep).toVar();
}

/**
 * Powietrze i pył między kamerą a punktem o wektorze `lok` [m, rama gryzu] od kamery. Nad otworem zwykłe powietrze,
 * pod polem siłowym sam rzadki pył. Bez niego ściana odległa o 2000 km wygląda jak kamieniołom. `dodaj` = false dla
 * warstw addytywnych (same gasną).
 */
export function powietrzeGryzu(g, barwa, lok, dodaj = true) {
  const L = length(lok).max(1).toVar(), K = g.oko, P = K.add(lok).toVar();
  const hK = K.z.add(dot(K, K).div(2 * g.R)).toVar(), hP = P.z.add(dot(P, P).div(2 * g.R)).toVar();
  // Spadek promienia przy kamerze i przy celu, z krzywizną Ziemi.
  const krzywizna = L.div(2 * g.R), stok = hP.sub(hK).div(L).toVar();
  // Promień, który opada od obu końców, przecina warstwę dwa razy (albo muska ją w najniższym punkcie). Pozostałe
  // wznoszą się lub opadają jednostajnie.
  const gest = h => exp(max(0, h).div(-8000)), sK = krzywizna.sub(stok).toVar(), sP = krzywizna.add(stok).toVar();
  const dK = gest(hK).toVar(), dP = gest(hP).toVar(), dMin = gest(hK.sub(sK.mul(sK).mul(g.R / 2))).toVar();
  // Nachylenie promienia tam, gdzie przechodzi przez poziom mórz: jedno dla obu końców, więc obraz jest ciągły.
  const sW = sqrt(max(sK.mul(sK).sub(hK.mul(2 / g.R)), 0.022 * 0.022)).toVar();
  const slup = sK.greaterThan(0).and(sP.greaterThan(0)).select(dMin.mul(2).sub(dK).sub(dP).max(0), abs(dK.sub(dP)));
  const wAer = clamp(slup.div(sW).mul(8000), 0, L).toVar();
  const slonce = smoothstep(-0.12, 0.25, g.slonce.z).toVar();
  const T = exp(wAer.div(-230000)).toVar();
  // Droga pod polem siłowym: cięciwa otworu i zejście w głąb, bez próżni nad planetą.
  const Lo = min(L, g.b.mul(2.2 * g.R)).toVar(), wGlab = Lo.mul(Lo).div(4 * g.R).add(max(0, hP.negate())).toVar();
  const wSrodku = Lo.mul(wGlab.div(wGlab.add(max(0, hK)).max(1))).toVar();
  const Tp = exp(wSrodku.div(-7.5e6)).toVar();
  if (!dodaj) return barwa.mul(T.mul(Tp));
  const pyl = mix(vec3(0.006, 0.009, 0.014), vec3(0.055, 0.07, 0.092), slonce);
  const aer = mix(vec3(0.004, 0.009, 0.02), vec3(0.5, 0.65, 0.84), slonce);
  return mix(aer, mix(pyl, barwa, Tp), T);
}

/**
 * Barwa gruntu Ziemi z rdzawej pustyni silnika: szary beż pyłu, biała sól, zeschnięte rośliny. Działa tylko tam, gdzie
 * silnik rysuje własne podłoże. Dalej (1,8–36 km) wchodzi mapa dnia, która ma już barwy Ziemi, i mgła — tych nie ruszamy.
 */
export function zajechanaBarwa(g, barwa, sol, delta, dystans) {
  const c = vec3(barwa).toVar();
  const waga = float(1).sub(smoothstep(1800, 36000, dystans).mul(0.94)).toVar();
  const jas = dot(c, vec3(0.3, 0.59, 0.11)).toVar(), m = max(max(c.r, c.g), c.b).add(1e-5);
  const rdza = smoothstep(0.1, 0.62, c.r.sub(c.b).div(m)).mul(waga).toVar();
  c.assign(mix(c, jas.mul(vec3(1.2, 1.0, 0.76)), rdza.mul(0.78)));
  const biel = smoothstep(0.12, 0.7, sol).toVar();
  c.assign(mix(c, jas.mul(vec3(1.74, 1.68, 1.56)), biel.mul(smoothstep(0.04, 0.4, rdza))));
  If(biel.greaterThan(0.02).and(dystans.lessThan(26000)), () => { c.mulAssign(spekanaSol(g, delta, biel)); });
  const ziel = smoothstep(0.02, 0.3, c.g.sub(max(c.r, c.b)).div(m)).mul(waga);
  return mix(c, jas.mul(vec3(1.24, 0.99, 0.66)), ziel);
}

/** Wielokąty soli [m]: duże płyty i drobne pola między nimi. Okres fazy to 256 komórek. */
export const SOL_PLYTY = [74, 9.5];
const los2 = k => fract(sin(vec2(dot(k, vec2(127.1, 311.7)), dot(k, vec2(269.5, 183.3)))).mul(43758.5453));
function spekanaSol(g, delta, biel) {
  const ile = float(1).toVar();
  const plaska = vec2(dot(delta, g.solA), dot(delta, g.solB)).toVar();
  const piksel = max(length(dFdx(plaska)), length(dFdy(plaska))).toVar();
  SOL_PLYTY.forEach((l, i) => {
    const waga = float(1).sub(smoothstep(l * 0.09, l * 0.42, piksel)).toVar();
    If(waga.greaterThan(0.01), () => {
      const q = plaska.div(l).add(i ? g.solFaza.zw : g.solFaza.xy).toVar();
      const k0 = floor(q).toVar(), f = q.sub(k0).toVar();
      const bliski = float(9).toVar(), drugi = float(9).toVar(), kto = vec2(0).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const k = k0.add(vec2(x, y)).toVar(), h = los2(k.sub(floor(k.div(256)).mul(256))).toVar();
        const d = length(vec2(x, y).add(h.mul(0.86).add(0.07)).sub(f)).toVar();
        const bliz = d.lessThan(bliski);
        drugi.assign(bliz.select(bliski, min(drugi, d)));
        kto.assign(bliz.select(h, kto));
        bliski.assign(min(bliski, d));
      }
      const szer = max(0.035, piksel.div(l).mul(0.9));
      const szew = float(1).sub(smoothstep(szer.mul(0.4), szer.mul(1.7), drugi.sub(bliski))).mul(float(0.035).div(szer).min(1));
      // Szew jest ciemny od nawianego pyłu, pole ma własny odcień i jaśniejszy wał przy brzegu.
      const wal = smoothstep(0.02, 0.16, drugi.sub(bliski)).mul(float(1).sub(smoothstep(0.16, 0.4, drugi.sub(bliski))));
      ile.mulAssign(mix(1, float(1).sub(szew.mul(i ? 0.3 : 0.42)).add(wal.mul(0.05)).add(kto.x.sub(0.5).mul(i ? 0.07 : 0.13)), waga));
    });
  });
  return mix(1, ile, biel);
}

/** Punkt kuli (kierunek jednostkowy w osiach generatora × R) w ramie gryzu [m]. */
export const wRamieGryzu = (g, dir) => {
  const d = dir.sub(g.osC).toVar();
  return vec3(dot(d, g.osE), dot(d, g.osN), dot(d, g.osC)).mul(g.R).toVar();
};

/**
 * Ślad ugryzienia na powierzchni w odległości `e` [m] od krawędzi: mnożnik barwy. Sadza i przypalona ziemia w smugach
 * od brzegu, szerokość rośnie z gryzem.
 */
export function osmalenie(g, P, e) {
  const phi = atan(P.y, P.x), zasieg = g.b.mul(g.R).mul(0.17).toVar();
  const smuga = stokTSL(g.szum, vec3(cos(phi).mul(19), sin(phi).mul(19), e.div(g.R).mul(7))).w
    .add(stokTSL(g.szum, vec3(cos(phi).mul(61), sin(phi).mul(61), e.div(g.R).mul(23))).w.mul(0.55)).toVar();
  const t = max(0, e).div(zasieg.mul(smuga.mul(0.75).add(1).max(0.25))).toVar();
  const sadza = float(1).sub(smoothstep(0, 1, t)).toVar();
  const w = sadza.mul(sadza).mul(0.86);
  return mix(vec3(1), vec3(0.2, 0.168, 0.15), w);
}
