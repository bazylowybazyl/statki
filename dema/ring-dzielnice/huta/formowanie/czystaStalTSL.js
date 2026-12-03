// HUTA — runda 9, etap „Czysta stal”: LICO CZYSTEGO METALU (TSL, funkcje wklejane — bez `setLayout`, pułapki 1 i 35) —
// wspólne dla taśmy za stacją odzgorzania (`pasmoTSL.js`), arkuszy (`../dzielenie/arkuszTSL.js`), wstęgi do zwijarki i
// kręgu (`../dzielenie/licoTasmyTSL.js`).
//
// Czysty metal (bez tlenku) to nie matowa łuska: jednolita, gładka powierzchnia ze smugami walcowania (szlif walców
// odbity w licu — wzdłuż taśmy), metal o wysokim albedo (stal jasnoszara, srebrzysta; miedź — czysta barwa miedzi),
// z połyskiem: odbija słońce (szeroki płat walcowanej powierzchni + ostry odblask), emitery pola i halę.
//
// (runda 9, dopracowanie) ŻAR CZYSTEGO METALU ma WŁASNĄ kalibrację (`ZAR_CZYSTY`, `cleanGlow`) — JEDNA funkcja temperatury
// dla wszystkich czystych ciał za stacją odzgorzania (taśma, lecący arkusz, arkusz na sztorc i w kasecie, wstęga, krąg).
// Paleta żaru PRZED stacją (struga, rękaw, bramy, F1–F3, zgorzelina) bez zmian — materiały wołające mieszają żar czysty
// z dawnym wagą czystego lica (ξ, a na paśmie — także strefa stacji), więc przed stacją różnica 0. Liczy się w kelwinach
// (żar to promieniowanie ciała o tej temperaturze — stal i miedź przy tej samej T świecą tak samo; różni je barwa
// odbita): ok. 1150 K wyraźny pomarańczowoczerwony, 1000–1100 K wiśnia, 900–950 K ciemna wiśnia (dalej świeci), poniżej
// ok. 800 K żar gaśnie, a przejmuje go światło odbite czystego metalu (`cleanMetal`, udział z tej samej temperatury).
import { abs, clamp, dot, float, max, mix, pow, reflect, smoothstep, vec3 } from 'three/tsl';

/**
 * Strojenie: albedo stali i miedzi (liniowe), odbicie na gorącym licu (udział rozproszenia `hot`, połysku `hotSpec` przy
 * T ≥ `hotK1` [K]; pełne przy T ≤ `hotK0`), płaty odblasku słońca (szeroki: wykładnik / moc, ostry), odbicie emiterów,
 * smugi walcowania, ziarno, próg ξ „czyste”.
 */
export const CZYSTA = Object.freeze({
  steel: Object.freeze([0.28, 0.29, 0.31]), copper: Object.freeze([0.45, 0.2, 0.12]),
  // (bateria, etap 1) GLIN: walcowany glin odbija ok. 85–90 % światła widzialnego (stal ok. 55 %), barwa prawie obojętna,
  // lekko zimna — po ostygnięciu jasny, białosrebrny, wyraźnie jaśniejszy od stali; połysk mocniejszy (`alSpec`), żar
  // czystego lica słabszy o emisyjność (`alEmis` — ε glinu z tlenkiem 0,25 wobec ok. 0,8 stali; przy T_fin 620 K i tak 0)
  // `alHot` [K] — odbicie przejmuje na glinie o tyle wcześniej (żar glinu słabszy o emisyjność: przy 800 K lico jest już
  // srebrne, nie wiśniowe)
  alu: Object.freeze([0.56, 0.58, 0.62]), alSpec: 0.6, alEmis: 0.3, alHot: 160,
  // (runda 9, dopracowanie) udział odbicia z TEMPERATURY W KELWINACH (ta sama dla stali i miedzi — jak żar): rośnie,
  // gdy żar gaśnie (`ZAR_CZYSTY`: od ok. 840 K w dół), pełny przy ok. 690 K — przejście ciągłe, bez martwego pasma;
  // na żarzącym się licu zostaje lekki połysk gładkiego metalu (`hotSpec`), rozproszenie słońca słabe (`hot`)
  hot: 0.04, hotSpec: 0.22, hotK0: 690, hotK1: 840,
  wideExp: 18, wideK: 0.22, sharpExp: 220, sharpK: 0.9, envK: 0.8, streakK: 0.12, grainK: 0.08,
  xi0: 0.008, xi1: 0.04
});

/**
 * (runda 9, dopracowanie) ŻAR CZYSTEGO METALU: emisja HDR (liniowa, przed postem gry) przy jasności sceny 1, łamana po
 * temperaturze w KELWINACH — każdy kanał niemalejący (funkcja monotoniczna po T). Kalibracja z kamery gry (widok 1,
 * pokład ok. 72 / 255): 1150 K — jasność ok. 130, nasycony pomarańczowoczerwony, luminancja HDR ok. 0,5 (pod progiem
 * poświaty 0,9); 1000–1100 K — wiśnia, ok. 100–125; 900–950 K — ciemna wiśnia ≥ 80; poniżej ok. 800 K żar gaśnie.
 * Powyżej ostatniego węzła — stała (lico za stacją ma najwyżej ok. 1250 K).
 */
export const ZAR_CZYSTY = Object.freeze({
  K: Object.freeze([700, 780, 850, 925, 1000, 1075, 1150, 1250, 1400]),
  R: Object.freeze([0, 0.06, 0.23, 0.46, 0.68, 1.0, 1.75, 2.4, 3.0]),
  G: Object.freeze([0, 0.008, 0.032, 0.056, 0.071, 0.087, 0.13, 0.18, 0.26]),
  B: Object.freeze([0, 0.003, 0.01, 0.019, 0.026, 0.033, 0.042, 0.055, 0.075])
});

/**
 * Skala temperatury barwy (T̃ = (T − T0) / (T1 − T0) — `formowanie/linia.js`, `METAL_FIZ`): stal, miedź. Kopia liczb
 * modelu (test pilnuje zgodności) — moduł TSL nie importuje modelu linii.
 */
export const ZAR_SKALA = Object.freeze({ s: Object.freeze([750, 1850]), c: Object.freeze([700, 1450]), a: Object.freeze([450, 1020]) });

const C = CZYSTA;
const Z = ZAR_CZYSTY;

/**
 * T̃ (skala metalu) → kelwiny; `xcu` — udział miedzi, `xal` — (bateria, etap 1) udział glinu (węzeł; bez niego — graf
 * sprzed etapu 1). Glin dokłada (K_glin − K_stal) · xal — przy xal = 0 wynik bit w bit jak stal ↔ miedź.
 */
export function cleanKelvin(T, xcu, xal = null) {
  const S = ZAR_SKALA;
  const ks = T.mul(S.s[1] - S.s[0]).add(S.s[0]);
  const kc = T.mul(S.c[1] - S.c[0]).add(S.c[0]);
  const k = mix(ks, kc, clamp(xcu, 0.0, 1.0));
  if (!xal) return k;
  const ka = T.mul(S.a[1] - S.a[0]).add(S.a[0]);
  return k.add(ka.sub(ks).mul(clamp(xal, 0.0, 1.0)));
}

/**
 * ŻAR CZYSTEGO LICA z T̃ lica (skala metalu) i udziału miedzi: vec3 HDR przy jasności sceny 1 (materiał wołający mnoży
 * przez `cleanGlowGain` i swój mnożnik kąta / wnęki). Łamana po kelwinach (`ZAR_CZYSTY`).
 */
export function cleanGlow(T, xcu, xal = null) {
  const K = cleanKelvin(T, xcu, xal);
  let c = vec3(Z.R[0], Z.G[0], Z.B[0]);
  for (let i = 0; i + 1 < Z.K.length; i++) {
    const w = clamp(K.sub(Z.K[i]).div(Z.K[i + 1] - Z.K[i]), 0.0, 1.0);
    c = c.add(vec3(Z.R[i + 1] - Z.R[i], Z.G[i + 1] - Z.G[i], Z.B[i + 1] - Z.B[i]).mul(w));
  }
  // (bateria, etap 1) glin świeci słabiej o emisyjność lica (× 1 − (1 − alEmis) · xal; stal i miedź × 1)
  if (xal) c = c.mul(float(1.0).sub(clamp(xal, 0.0, 1.0).mul(1.0 - C.alEmis)));
  return c;
}

/** Jasność sceny żaru (ta sama co dawny żar linii: jasność żaru × pokrycie kadru × jasność metalu), unormowana do 1. */
export function cleanGlowGain(U, LM) {
  return U.t1.x.mul(LM.look.x).mul(U.t4.x).mul(2.0);
}

/**
 * Mnożnik kąta patrzenia żaru czystego lica (`mu` = N·V): rozżarzony metal świeci prawie jednakowo pod każdym kątem — ten
 * sam dla taśmy, arkusza (płasko i na sztorc), wstęgi i kręgu.
 */
export function cleanLimb(mu) {
  return pow(max(mu, 1e-4), 0.9).mul(0.1).add(0.9);
}

/**
 * Obniżenie T̃ żaru przy BRZEGU płaskiego lica (pas przy krawędzi stygnie z trzech stron): −`edgeDT` · (lat⁴…) na samej
 * krawędzi; ściana brzegu (płyta na sztorc, wstęga na sztorc, czoło zwoju) świeci z T rdzenia (`sideDT`). Wspólne dla
 * wszystkich czystych ciał (test: ta sama barwa przy tej samej T).
 */
export const ZAR_BRZEG = Object.freeze({ edgeDT: 0.06, sideDT: 0.0 });

/** Lustro CPU `cleanKelvin` (`xal` — udział glinu). */
export function cleanKelvinCpu(T, xcu, xal = 0) {
  const S = ZAR_SKALA;
  const x = Math.max(0, Math.min(1, xcu));
  const y = Math.max(0, Math.min(1, xal));
  const ks = S.s[0] + T * (S.s[1] - S.s[0]);
  return (1 - x) * ks + x * (S.c[0] + T * (S.c[1] - S.c[0])) + y * (S.a[0] + T * (S.a[1] - S.a[0]) - ks);
}
/** Lustro CPU `cleanGlow` przy temperaturze w kelwinach → [R, G, B] (do `out`, bez alokacji). */
export function cleanGlowCpu(K, out = [0, 0, 0]) {
  out[0] = Z.R[0]; out[1] = Z.G[0]; out[2] = Z.B[0];
  for (let i = 0; i + 1 < Z.K.length; i++) {
    const w = Math.max(0, Math.min(1, (K - Z.K[i]) / (Z.K[i + 1] - Z.K[i])));
    out[0] += (Z.R[i + 1] - Z.R[i]) * w; out[1] += (Z.G[i + 1] - Z.G[i]) * w; out[2] += (Z.B[i + 1] - Z.B[i]) * w;
  }
  return out;
}

/**
 * Udział plam jasności lica (plamy cieplne z krzepnięcia — `pasmoTSL.js`) na czystym licu: na licu z wyspami tlenku plamy
 * jasności to w dużej części różnice emisyjności łuski; czysty metal ma emisyjność jednolitą, zostaje różnica temperatury
 * (ok. ±30 K zamiast ok. ±80 K w obrazie łuski).
 */
export const MOTT_CLEAN = 0.35;

/** Waga czystego lica z grubości tlenku ξ (1 — czysto, 0 — łuska): przejście `xi0`…`xi1`. */
export function cleanWeight(xi) {
  return float(1.0).sub(smoothstep(C.xi0, C.xi1, max(xi, 0.0)));
}

/**
 * Światło odbite od czystego lica: `N` — normalna (ku kamerze), `V` — kierunek do kamery, `P` — punkt, `T` — T̃ lica,
 * `xcu` — udział miedzi, `strk` — smugi walcowania (−0,5…0,5), `grain` — ziarno 0…1, `shadow` — cień naczynia, `envL` —
 * jasne źródła odbite (emitery pola, słońce — z materiału wołającego), `fres` — Fresnel. → { diffuse, spec } (vec3).
 */
export function cleanMetal(U, N, V, P, T, xcu, strk, grain, shadow, envL, fres, xal = null) {
  void P;
  const tint0 = mix(vec3(...C.steel), vec3(...C.copper), clamp(xcu, 0.0, 1.0));
  // (bateria, etap 1) glin: jasny, białosrebrny (+ (glin − stal) · xal — przy xal = 0 bez zmian)
  const tint = xal ? tint0.add(vec3(C.alu[0] - C.steel[0], C.alu[1] - C.steel[1], C.alu[2] - C.steel[2]).mul(clamp(xal, 0.0, 1.0))) : tint0;
  // udział odbicia z temperatury w kelwinach: na żarzącym się licu tło dla żaru (połysk lekki), po ostygnięciu pełne
  const Kc = cleanKelvin(T, xcu, xal);
  const cool = float(1.0).sub(smoothstep(C.hotK0, C.hotK1, xal ? Kc.sub(clamp(xal, 0.0, 1.0).mul(C.alHot)) : Kc));
  const wv = mix(float(C.hot), float(1.0), cool);
  const ws = mix(float(C.hotSpec), float(1.0), cool);
  const albedo = tint.mul(strk.mul(C.streakK).add(1.0)).mul(grain.mul(C.grainK).add(1.0 - C.grainK * 0.5));
  const ndl = max(dot(N, U.sunDir), 0.0);
  const light = U.sunColor.mul(ndl.mul(shadow)).add(U.ambient.mul(N.y.mul(0.3).add(0.7))).add(vec3(0.05, 0.045, 0.04));
  const diffuse = albedo.mul(light).mul(wv);
  // połysk: walcowana powierzchnia — szeroki płat (smugi go rozciągają) i ostry odblask; barwa metalu w odbiciu (miedź)
  const rS = reflect(V.negate(), N);
  const sd = max(dot(rS, U.sunDir), 0.0);
  const lobe = pow(sd, C.wideExp).mul(C.wideK).mul(abs(strk).mul(0.8).add(0.6)).add(pow(sd, C.sharpExp).mul(C.sharpK));
  const metalTint = mix(vec3(1.0), tint.div(max(dot(tint, vec3(0.2126, 0.7152, 0.0722)), 1e-3)).mul(0.85), clamp(xcu, 0.0, 1.0));
  const spec0 = U.sunColor.mul(lobe).mul(shadow).mul(metalTint).add(envL.mul(fres.mul(0.65).add(0.35)).mul(C.envK).mul(metalTint)).mul(ws);
  // (bateria, etap 1) glin — lustro mocniejsze (× 1 + alSpec · xal)
  const spec = xal ? spec0.mul(float(1.0).add(clamp(xal, 0.0, 1.0).mul(C.alSpec))) : spec0;
  return { diffuse, spec };
}
