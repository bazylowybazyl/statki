// Pogoda całej planety z reguł: gdzie stoją fronty, niże i pasy chmur, a gdzie jest czyste niebo. Losowe skupiska silnika rozsypywały chmury równo po całej kuli
// i z daleka wyglądały jak okruchy. Z tego pola (`mapaPogody` w `chmury.js`) idą i chmury kuli (`obloki.js`), i te, przez które leci okręt.
//
// `T` to działania TSL (karta albo `tslCpu.mjs`), `szum(q)` → vec4 kłębów o okresie 1. Planetę opisuje `P`:
//   nize: [[lon, lat, promień w stopniach, obrót ramienia w stopniach, siła]], pasy: [[szerokość, półszerokość w stopniach, siła]], lawice: siła niskich ławic nad zimnym gruntem.
const D = Math.PI / 180, SR = [0.5125, 0.4809, 0.4804];
const os = (lon, lat) => { const l = (lon + 180) * D, a = lat * D; return [-Math.cos(a) * Math.cos(l), Math.sin(a), Math.cos(a) * Math.sin(l)]; };

/** Zwraca `dir` → vec2(masa chmur 0…1, udział niskich ławic 0…1), oś Y to biegun północny. */
export function pogodaPlanety(T, szum, P) {
  const { If, abs, atan, clamp, dot, exp, float, fract, log, max, normalize, smoothstep, sqrt, vec2, vec3 } = T, odw = x => x.oneMinus();
  return dir => {
    const w1 = szum(dir.mul(0.62).add(vec3(0.21, 0.67, 0.43))).rgb.sub(vec3(...SR)).toVar(), w2 = szum(dir.mul(2.3).add(w1.zxy.mul(0.7)).add(vec3(0.83, 0.15, 0.52))).rgb.sub(vec3(...SR)).toVar();
    const d = normalize(dir.add(w1.mul(0.3)).add(w2.mul(0.05))).toVar(), y = d.y;
    const drobne = szum(dir.mul(6.1).add(w2.yzx.mul(0.6))).rgb.sub(vec3(...SR)).toVar(), nieregularne = w2.x.mul(1.5).add(drobne.x.mul(0.9)).add(drobne.y.mul(0.5)).toVar();
    const masa = float(0).toVar(), czysto = float(0).toVar();
    // Pasy: strefa zbieżności przy równiku i pasy chmur wyżej, każdy porwany na gromady po kilkaset kilometrów.
    for (const [lat, pol, sila] of P.pasy) {
      const s = Math.sin(lat * D), sz = Math.cos(lat * D) * pol * D, q = y.sub(s).add(w1.z.mul(0.32)).div(sz).toVar(), pas = exp(q.mul(q).negate()).toVar();
      masa.assign(max(masa, pas.mul(smoothstep(-0.06, 0.26, w1.y.mul(1.9).add(w2.y.mul(1.1)).add(drobne.z.mul(0.55)))).mul(sila)));
    }
    // Niże: rdzeń i front w kształcie przecinka, ramię spirali o stałej szerokości, ostre od strony zimnego powietrza. Za frontem niebo się przeciera.
    for (const [lon, lat, promien, obrot, sila] of P.nize) {
      const n = os(lon, lat), l = Math.hypot(n[0], n[2]), e = [n[2] / l, 0, -n[0] / l], g = [-n[1] * n[0] / l, l, -n[1] * n[2] / l], znak = Math.sign(lat) || 1, R = 2 * Math.sin(promien * D / 2);
      const a = dot(d, vec3(...e)).div(R).toVar(), b = dot(d, vec3(...g)).div(R).toVar(), r2 = a.mul(a).add(b.mul(b)).toVar();
      If(r2.lessThan(5.3).and(dot(d, vec3(...n)).greaterThan(0)), () => {
        const r = sqrt(r2).add(0.02).toVar(), faza = fract(atan(b, a).mul(-znak / (2 * Math.PI)).add(log(r).mul(0.42)).add(obrot / 360)).toVar(), luk = faza.mul(r).mul(2 * Math.PI).toVar();
        const szer = max(float(2.3).add(nieregularne.mul(1.5)).sub(r.mul(0.35)), 0.2).toVar();
        const front = smoothstep(-0.03, 0.1, luk.add(drobne.z.mul(0.3))).mul(odw(smoothstep(szer.mul(0.3), szer, luk))).mul(odw(smoothstep(1.35, 2.25, r.add(w2.z.mul(0.6)))));
        const rdzen = odw(smoothstep(0.22, 0.62, r.add(nieregularne.mul(0.2))));
        masa.assign(max(masa, max(front, rdzen).mul(sila)));
        czysto.assign(max(czysto, smoothstep(0.5, 1.4, luk.div(r)).mul(odw(smoothstep(1.2, 2.0, r))).mul(odw(smoothstep(4.6, 5.6, luk.div(r))))));
      });
    }
    // Chmury bez nazwy: rzadkie gromady poza pasami, niskie ławice tam, gdzie powietrze jest spokojne.
    const gromady = smoothstep(0.12, 0.34, w1.x.add(w2.y.mul(0.6)).add(drobne.x.mul(0.35))).mul(0.75);
    masa.assign(max(masa, gromady.mul(odw(czysto.mul(0.8)))));
    const lawica = smoothstep(0.05, 0.2, w1.z.add(w2.z.mul(0.25))).mul(smoothstep(0.2, 0.42, abs(y))).mul(odw(smoothstep(0.74, 0.9, abs(y)))).mul(P.lawice ?? 0.5).toVar();
    // Brzeg masy rwie drobny szum, a wnętrze zostaje pełne.
    const calosc = smoothstep(0.2, 0.78, masa.add(nieregularne.mul(0.34).mul(smoothstep(0.05, 0.4, masa)))).toVar();
    return vec2(clamp(calosc, 0, 1), clamp(lawica.mul(odw(calosc)), 0, 1));
  };
}

/** Ziemia: osiem niżów w umiarkowanych szerokościach, porwana strefa zbieżności nad równikiem, sucho nad zwrotnikami. */
const ZIEMIA = {
  nize: [[-38, 47, 13, 200, 1], [-128, 44, 14, 160, 1], [24, 55, 11, 250, 0.9], [96, 50, 13, 190, 0.95], [165, 42, 12, 210, 1],
    [-95, -47, 14, 30, 1], [-20, -44, 13, 70, 1], [62, -50, 14, 340, 1], [140, -45, 12, 50, 0.95]],
  pasy: [[6, 6, 0.8], [-62, 7, 0.75], [68, 6, 0.6]], lawice: 0.5
};
/** Pogoda planet po nazwie z `profil.chmuryGlobu.pogoda`. */
export const POGODY = { ziemia: ZIEMIA };
