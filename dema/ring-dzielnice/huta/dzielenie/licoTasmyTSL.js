// HUTA — element 4 (dzielenie), runda 9, etap „Zwijarka”: LICO TAŚMY ZA NOŻEM (TSL, funkcje wklejane — bez `setLayout`,
// pułapki 1 i 35) — wspólne dla WSTĘGI taśmy w skrętarce (`tasmaKreguTSL.js`) i KRĘGU (`kregTSL.js`).
//
// To samo lico co arkusz i taśma za F3 (`arkuszTSL.js` — gałąź czystego metalu za stacją odzgorzania, `czystaStalTSL.js`):
// paleta żaru bez zmian, wzory w UKŁADZIE MASY (współrzędna wzoru `pc` jedzie z metalem — ziarno, plamy cieplne ±30 K,
// smugi walcowania wzdłuż taśmy), brzegi chłodniejsze, przyciemnienie ślizgowe jak płyta na sztorc, odbicie czystego
// metalu. Dzięki temu wstęga na x 3610 łączy się z pasmem bez szwu, a znaczniki lica przechodzą z taśmy na krąg na
// stycznej (ta sama współrzędna masy).
import { clamp, dot, float, max, mix, pow, reflect, smoothstep, vec3 } from 'three/tsl';
import { heatPower, noise3 } from '../wytop/wspolneTSL.js';
import { vesselShadow } from '../formowanie/swiatloLinii.js';
import { MOTT_CLEAN, ZAR_BRZEG, cleanGlow, cleanGlowGain, cleanLimb, cleanMetal, cleanWeight } from '../formowanie/czystaStalTSL.js';
import { heatColorX } from './arkuszTSL.js';

const F1 = (e) => { const v = float(0.0).toVar(); v.assign(e); return v; };
const V3 = (e) => { const v = vec3(0.0).toVar(); v.assign(e); return v; };

/**
 * Lico taśmy: `U` — uniformy wytopu, `LM` — uniformy metalu linii (`look.x` — jasność żaru), `P` — punkt, `N` — normalna ku
 * kamerze, `V` — kierunek do kamery, `T` — T̃ rdzenia, `pc` — współrzędna wzoru (układ masy), `latJ` — położenie w poprzek
 * od osi [j.] (−100…100; brzeg ±100), `upJ` — po grubości [j.], `xi` — tlenek, `xcu` — udział miedzi, `cav` — mnożnik
 * emisji (wnęka przerwy pola: > 1), `refl` — mnożnik światła odbitego (cień w przerwie). → { col, TsV, gainE }.
 */
export function stripLico(U, LM, P, N, V, T, pc, latJ, upJ, xi, xcu0, cav, refl, side = float(0.0)) {
  // (bateria, etap 1) skład: `xcu0` — udział miedzi albo para [udział miedzi, udział glinu] (glin: paleta, lico, żar czysty)
  const [xcu, xal] = Array.isArray(xcu0) ? xcu0 : [xcu0, null];
  const gQ = V3(vec3(pc.mul(0.5), latJ, upJ.add(3.7)).mul(0.17));
  const grain = F1(noise3(gQ).mul(0.6).add(noise3(gQ.mul(2.9)).mul(0.4)));
  const mott = F1(noise3(vec3(pc.mul(0.028), latJ.mul(0.042), 2.3)).mul(0.7).add(noise3(vec3(pc.mul(0.061), latJ.mul(0.09), 7.9)).mul(0.3)).sub(0.5).mul(1.5));
  const strk = F1(noise3(vec3(latJ.mul(0.28), pc.mul(0.016), 9.1)).sub(0.5));
  const clK = F1(cleanWeight(xi));
  const scaleDT = F1(xi.mul(0.12).add(strk.mul(0.016)).sub(mott.mul(0.25).mul(mix(float(1.0), float(MOTT_CLEAN), clK))));
  const latN = F1(clamp(latJ.div(100.0), -1.0, 1.0));
  const edgeW = F1(latN.mul(latN));
  const mu = F1(clamp(dot(N, V), 0.0, 1.0));
  // (runda 9, poprawki) lico BRZEGU taśmy (`side` = 1: taśma na sztorc w skrętarce i biegu — z góry widać właśnie brzeg)
  // świeci z T rdzenia jak płaskie lico: spadek przy brzegu (−0,06 T̃ na samej krawędzi lica, ok. 66 K) dotyczy pasa
  // lica przy krawędzi, nie całej ściany brzegu (tam ok. 0,015 T̃); przyciemnienie ślizgowe nie zabiera żaru (rozżarzony
  // metal świeci prawie jednakowo pod każdym kątem — zostaje tylko słaby spadek jasności przy samym ślizgu)
  const sd = F1(clamp(side, 0.0, 1.0));
  const Ts = F1(T.add(grain.sub(0.5).mul(0.008)).sub(scaleDT).sub(mix(edgeW.mul(edgeW).mul(edgeW).mul(0.06), float(0.015), sd)));
  const TsV = F1(Ts);
  const limb = F1(pow(max(mu, 1e-4), 0.9).mul(0.1).add(0.9));
  // (bateria, etap 1) `xal` — udział glinu (paleta, lico, żar czysty); bez niego — graf sprzed etapu 1
  const hc = V3(heatColorX(TsV, xcu, xal));
  const gainE = F1(U.t1.x.mul(LM.look.x).mul(U.t4.x).mul(0.46).mul(limb));
  const hp = F1(heatPower(TsV).mul(gainE).mul(cav));
  const ndl = F1(max(dot(N, U.sunDir), 0.0));
  const shadow = F1(vesselShadow(U, P.add(N.mul(6.0))));
  const cold = F1(clamp(float(0.85).sub(T), 0.0, 1.0));
  const albedoS = V3(vec3(0.06, 0.058, 0.057).mul(grain.mul(0.16).add(0.92)).mul(strk.mul(0.4).add(1.0)));
  const diffuse = V3(albedoS.mul(U.sunColor.mul(ndl.mul(shadow)).add(U.ambient.mul(N.y.mul(0.3).add(0.7))).add(vec3(0.05, 0.045, 0.04)))
    .mul(mix(float(0.35), float(1.0), smoothstep(0.0, 0.35, cold))));
  const rS = V3(reflect(V.negate(), N));
  const specS = F1(pow(max(dot(rS, U.sunDir), 0.0), 7.0).mul(0.035).mul(shadow));
  const clean = cleanMetal(U, N, V, P, T, xcu, strk, grain, shadow, vec3(0.0), float(0.5), xal);
  // (runda 9, dopracowanie) ŻAR CZYSTEGO LICA: wspólna funkcja temperatury (`cleanGlow`) — ta sama co taśma za stacją i
  // arkusze; ściana brzegu (wstęga na sztorc, czoło zwoju) z T rdzenia (`ZAR_BRZEG`)
  const TsG = F1(T.add(grain.sub(0.5).mul(0.008)).add(mott.mul(0.25 * MOTT_CLEAN)).sub(mix(edgeW.mul(edgeW).mul(edgeW).mul(ZAR_BRZEG.edgeDT), float(ZAR_BRZEG.sideDT), sd)));
  const glowC = V3(cleanGlow(TsG, xcu, xal).mul(cleanGlowGain(U, LM)).mul(cleanLimb(mu)).mul(cav));
  const col = V3(mix(hc.mul(hp), glowC, clK).add(mix(diffuse, clean.diffuse, clK).add(mix(U.sunColor.mul(specS), clean.spec, clK)).mul(refl)));
  return { col, TsV, gainE };
}
