// Detal atmosfery olbrzyma drobniejszy niż mapa (TSL). Mapa 8192 to na Uranie 7,7 km na teksel, a z wysokości strefy lotu piksel ma
// ok. 0,4 km, więc sama mapa się rozmywa. Tu dochodzą cztery poziomy szumu 3D, każdy pięciokrotnie drobniejszy od poprzedniego,
// i RZEŹBA: zbocza chmur zwrócone ku Słońcu są jaśniejsze, odwrócone ciemniejsze (różnica dwóch próbek wzdłuż kierunku na Słońce).
//
// SILNIK PASÓW ZOSTAJE BEZ ZMIAN: `createGasGiantFlowDayColor` próbkuje mapę przez `dayTex.sample(p).grad(…)`, a `p` to położenie
// cofnięte z wiatrem, wirem albo czapą. Podajemy mu mapę-pośrednika, która do każdej takiej próbki dokłada detal policzony w TYM
// SAMYM miejscu `p`. Detal płynie więc razem z chmurami, przenika między fazami i nie ma szwu na południku zerowym ani na biegunie,
// bo szum liczy się z kierunku na kuli.
//
// UV Z KIERUNKU, NIE Z SIATKI: trójkąty przy biegunie kuli mają zwichrowane u, a czapa Urana jest zwrócona do gracza. Gradient u idzie
// w kilometrach (× cos φ): mapy z generatora mają przy biegunie treść równie gładką jak gdzie indziej, więc bez tego
// filtr rozmywałby cały środek czapy.
import { If, vec2, vec3, vec4, float, modelWorldMatrixInverse, cameraPosition, texture3D, varying, positionLocal, asin, atan, clamp, cos, dFdx, dFdy, dot, fract, length, max, mix, normalize, sin, smoothstep, sqrt } from 'three/tsl';
import { fxNoise } from './fx/noise.js';
import { createGasGiantFlowDayColor } from './gasGiantAtmosphere.tsl.js';

/** Kafle szumu na radian kolejnych poziomów (kafel ma 4–32 kłęby). */
export const POZIOMY_DETALU = Object.freeze([14, 70, 350, 1750]);
/** Przesunięcie próbki mapy detalem [kafle poziomu]: strzępi brzegi chmur. */
const STRZEP = 0.09;
/** Siła rzeźby szumu i mapy, odsunięcie drugiej próbki: szumu [kafle], mapy [rad]. */
const RZEZBA = { szum: 0.8, mapa: 1.5, krok: 0.055, krokMapy: 0.0032 };
/** Barwa najwyższych chmur metanu (liniowo): biel lekko turkusowa, czysta biel wyglądała jak naklejka. */
const BIEL = [0.74, 0.90, 0.92];
/** Pociemnienie brzegu tarczy (rgb): skośny promień kończy się wyżej, w rzadszej mgle, a czerwień gaśnie pierwsza. */
const BRZEG = [0.52, 0.36, 0.30];

/**
 * Barwa dnia z przepływu z detalem. Uniformy planety (obie vec4):
 *   uPasDetal   — x: siła smug, y: wydłużenie smug wzdłuż równoleżnika, z: siła kłębów, w: malenie siły z poziomem
 *   uPasDetalB  — x, y: szerokość [rad], od której do której narastają kłęby czapy płn., z: siła kłębów poza czapą, w: jasność cieni
 */
export const KLUCZE_DETALU = Object.freeze({ uPasDetal: 'vec4', uPasDetalB: 'vec4' });

export function barwaZDetalem(model) {
  const przeplyw = createGasGiantFlowDayColor(model);
  return ({ dayTex, U }) => {
    const D = U.uPasDetal, B = U.uPasDetalB, szum = fxNoise.noise3D();
    const L = varying(positionLocal, 'vPasLocal').toVar();
    // pochodne poza gałęziami (pułapki 15 i 29)
    const gx = vec3(0).toVar(), gy = vec3(0).toVar();
    gx.assign(dFdx(L)); gy.assign(dFdy(L));
    const n = normalize(L).toVar(), ro2 = max(n.x.mul(n.x).add(n.z.mul(n.z)), 1e-7).toVar(), ro = sqrt(ro2).toVar();
    const uv = vec2(fract(atan(n.z, n.x.negate()).div(Math.PI * 2)), clamp(asin(clamp(n.y, -1, 1)).div(Math.PI).add(0.5), 0.0005, 0.9995)).toVar();
    // (∂u · cos φ, ∂v) z pochodnej punktu na kuli
    const grad = (g) => vec2(
      n.x.mul(g.z).negate().add(n.z.mul(g.x)).div(ro).div(Math.PI * 2),
      ro.mul(g.y).sub(n.y.mul(n.x.mul(g.x).add(n.z.mul(g.z))).div(ro)).div(Math.PI));
    const st0 = vec2(0).toVar(), st1 = vec2(0).toVar();
    st0.assign(grad(gx)); st1.assign(grad(gy));
    const pix = max(length(gx), length(gy)).toVar();
    // Słońce w płaszczyźnie stycznej: x — na wschód (rosnące u), y — na północ; przy wysokim Słońcu rzeźba słabnie, ale nie znika
    const S = normalize(modelWorldMatrixInverse.mul(vec4(U.sunPosition, 1)).xyz).toVar();
    const sl = vec2(dot(S, vec3(n.z, 0, n.x.negate())).div(ro), dot(S, vec3(n.x.mul(n.y).negate(), ro2, n.y.mul(n.z).negate())).div(ro)).toVar();
    sl.divAssign(max(length(sl), 0.6));

    const detal = (p) => {
      const lam = p.x.mul(Math.PI * 2), fi = p.y.sub(0.5).mul(Math.PI).toVar(), c = cos(fi);
      const q = vec3(c.mul(cos(lam)), sin(fi), c.mul(sin(lam))).toVar();
      // smugi: wzdłuż równoleżnika rzadziej, w poprzek gęściej; kłęby: tyle samo w każdą stronę
      const kuSloncu = vec3(sin(lam).negate().mul(sl.x).sub(sin(fi).mul(cos(lam)).mul(sl.y)), c.mul(sl.y), cos(lam).mul(sl.x).sub(sin(fi).mul(sin(lam)).mul(sl.y))).toVar();
      const wyd = vec3(float(1).div(D.y), 1, float(1).div(D.y));
      const czapa = max(smoothstep(B.x, B.y, fi), B.z).toVar();
      const jas = float(0).toVar(), klab = float(0).toVar(), skret = vec3(0).toVar(), strzep = vec2(0).toVar(), rzezba = float(0).toVar();
      let sila = float(1);
      for (const f of POZIOMY_DETALU) {
        // poziom wchodzi, gdy kafel ma ponad 55 pikseli: tekstura szumu 64³ nie ma mipmap i wcześniej by ziarniła
        const w = float(1).sub(smoothstep(0.005, 0.018, pix.mul(f))).mul(sila).toVar();
        If(w.greaterThan(0.004), () => {
          const a = texture3D(szum, q.mul(wyd).mul(f).add(skret)).level(0).toVar();
          const pb = q.mul(f * 0.71).add(skret.mul(0.7)).add(0.37).toVar();
          const b = texture3D(szum, pb).level(0).toVar(), b2 = texture3D(szum, pb.add(kuSloncu.mul(RZEZBA.krok))).level(0).toVar();
          rzezba.addAssign(b.x.sub(b2.x).mul(0.7).add(b.y.sub(b2.y).mul(0.3)).mul(w));
          jas.addAssign(a.x.sub(0.5).mul(w));
          klab.addAssign(b.x.mul(0.7).add(b.y.mul(0.3)).sub(0.5).mul(w));
          // następny poziom zwija się wokół tego
          skret.assign(vec3(a.y, b.x, b.y).sub(0.5).mul(0.75));
          strzep.addAssign(vec2(b.x.sub(0.5).add(b.y.sub(0.5).mul(0.6)), a.y.sub(0.5).add(a.x.sub(0.5).mul(0.6))).mul(w).div(f));
        });
        sila = sila.mul(D.w);
      }
      // kłęby jak pole małych cumulusów: jasne wierzchołki, płytkie cienie między nimi
      const wierzch = smoothstep(0.02, 0.34, klab), dol = smoothstep(0.0, 0.3, klab.negate());
      const naUv = vec2(float(0.5 / Math.PI).div(max(c, 0.05)), 1 / Math.PI);
      return { cien: sl.mul(naUv).mul(RZEZBA.krokMapy), d: vec2(jas.mul(2).mul(D.x).sub(dol.mul(B.w).mul(czapa)).add(rzezba.mul(RZEZBA.szum).mul(czapa.mul(0.65).add(0.35))), wierzch.mul(D.z).mul(czapa)), strzep: strzep.mul(naUv) };
    };
    const posrednik = {
      sample: (p0) => {
        const zwykla = dayTex.sample(p0);
        return {
          level: (l) => zwykla.level(l),
          grad: (a, b) => {
            const p = vec2(0).toVar(), k = vec3(0).toVar(), d = vec2(0).toVar();
            p.assign(p0);
            const e = detal(p);
            d.assign(e.d);
            // brzegi chmur z mapy strzępią się w tej samej skali co detal
            p.addAssign(e.strzep.mul(STRZEP));
            k.assign(dayTex.sample(p).grad(a, b).rgb);
            const dalej = dayTex.sample(p.add(e.cien)).grad(a, b).rgb;
            const zbocze = clamp(k.r.sub(dalej.r).mul(RZEZBA.mapa), -0.26, 0.16);
            return { rgb: mix(k.mul(d.x.add(1)), vec3(...BIEL), d.y).mul(zbocze.add(1)) };
          }
        };
      }
    };
    const oko = normalize(modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz.sub(n)), skos = float(1).sub(clamp(dot(n, oko), 0, 1)).toVar();
    return przeplyw({ dayTex: posrednik, uv, st0, st1, U }).mul(vec3(1).sub(vec3(...BRZEG).mul(skos.mul(skos))));
  };
}
