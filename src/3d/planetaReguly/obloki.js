// Chmury na kuli planety z reguł: ile chmur i gdzie mówi pogoda silnika (atlas pięter), a brzeg, kłęby, światło i cień na gruncie robi kilka odczytów szumu.
// Dawny wzór (`pogodaPrzelotu`) powtarzał z orbity odcinek lotu przez chmury, ok. 40 odczytów na piksel, a i tak z atlasu co 8 km wychodziły rozmyte plamy.
//
// `T` to działania TSL (karta albo `tslCpu.mjs`), `C`: szum(q) → vec4 kłębów o okresie 1 (`cloudNoiseTexture`), atlas(dir, lod) → vec4 (trzy piętra dużych chmur, niskie kłęby),
// slonce — wektor Słońca w osiach generatora, dryf — przesunięcie pogody, R [km]. Średnie i odchylenia kanałów szumu: `SR`, `OD`.
const SR = [0.5125, 0.4809, 0.4804], OD = [0.1018, 0.1168, 0.1235];
/** Okresy szumu [km] i wagi kanałów (wielkość kłębu to okres / 3, / 6 i / 12). */
const SKALE = [[310, [0.5, 0.34, 0.26]], [47, [0.3, 0.24, 0.17]], [8.7, [0.13, 0.1, 0.07]]];
/** Z daleka kłęby 310 km powtarzałyby się na tarczy po kilkanaście razy, więc dochodzi skala 2350 km i wygina je. Z bliska jej rolę ma atlas pogody. */
const DALEKA = [2350, [0.34, 0.3, 0.26]];
const H_NISKIE = 3.1, H_WYSOKIE = 7.6;                     // [km] nad gruntem

export function obloki(T, C) {
  const { If, abs, clamp, dot, exp, float, length, log, log2, max, min, mix, normalize, smoothstep, sqrt, vec3 } = T, odw = x => x.oneMinus(), R = C.R;

  /** Pole kłębów o średniej 0 i odchyleniu ok. 1 w punkcie `x` [km]. Kłąb mniejszy od dwóch pikseli znika. `ile` — ile skal. */
  function pole(x, pikselKm, ile = 3) {
    const suma = float(0).toVar(), wir = vec3(0).toVar(), daleko = smoothstep(0.8, 2.6, pikselKm).toVar();
    If(daleko.greaterThan(0), () => {
      const s = C.szum(x.div(DALEKA[0]).add(vec3(0.19, 0.53, 0.29))).rgb.toVar();
      [0, 1, 2].forEach(k => suma.addAssign(s['xyz'[k]].sub(SR[k]).mul(DALEKA[1][k] / OD[k]).mul(daleko)));
      wir.assign(s.zxy.sub(0.48).mul(daleko).mul(0.7));
    });
    SKALE.slice(0, ile).forEach(([okres, wagi], i) => {
      const s = C.szum(x.div(okres).add(vec3(0.37, 0.11, 0.73).mul(i + 1)).add(wir)).rgb.toVar();
      const w = [3, 6, 12].map((dziel, k) => smoothstep(okres / dziel * 0.22, okres / dziel * 0.6, pikselKm).oneMinus().mul(wagi[k] / OD[k]));
      suma.addAssign(s.x.sub(SR[0]).mul(w[0]).add(s.y.sub(SR[1]).mul(w[1])).add(s.z.sub(SR[2]).mul(w[2])));
      if (i < ile - 1) wir.assign(s.yzx.sub(0.48).mul(okres / SKALE[i + 1][0] * 0.06));      // większy kłąb wygina mniejsze, więc szum się nie powtarza
    });
    return suma.mul(mix(1.32, 1.12, daleko)).toVar();
  }
  /** Próg pola, nad którym leży udział `c` nieba (przybliżona odwrotność dystrybuanty normalnej). */
  const prog = c => log(odw(c).div(c)).mul(0.59);

  /**
   * \`dir\` — punkt kuli, \`ray\` — od oka do punktu, \`mu\` — cosinus kąta patrzenia, \`piksel\` [m], \`slonce\` — cosinus kąta Słońca. Oddaje
   * { cien — mnożnik gruntu, przez — ile gruntu widać, kolor — światło chmur }, tak jak \`pogodaPrzelotu\`.
   */
  return function pogoda(dir, ray, mu, piksel, slonce) {
    const px = piksel.mul(0.001).toVar(), zDala = smoothstep(1.1, 6, px).toVar(), lod = C.lod(piksel, dir).add(zDala.mul(2.3)).toVar(), skos = max(mu, 0.12).toVar();
    const naWysokosci = h => normalize(dir.sub(ray.mul(float(h / R).div(skos))));
    const doSlonca = C.slonce.sub(dir.mul(slonce)).toVar(), poziomo = max(length(doSlonca), 0.05).toVar(), wBok = doSlonca.div(poziomo).toVar(), cot = min(poziomo.div(max(slonce, 0.09)), 7).toVar();
    // Atlas jest prawie zero-jedynkowy, więc z daleka jego brzeg wygląda jak wycięty z papieru. Z wysoka daje tylko rozmytą obwiednię, brzeg robi szum,
    // a masa rzednie ku brzegowi, bo w pikselu mieści się wiele kłębów.
    const zwarte = v => mix(v, T.pow(v, 1.7), zDala);
    // Niskie kłęby: krycie z atlasu, kształt z pola.
    const d1 = naWysokosci(H_NISKIE).toVar(), x1 = d1.sub(C.dryf).mul(R).toVar(), f1 = pole(x1, px).toVar();
    const falki = vec3(f1.mul(0.9 / R * 4), f1.mul(-0.7 / R * 4), f1.mul(0.5 / R * 4)), a1 = C.atlas(d1.add(falki), lod).toVar();
    const krycie = clamp(a1.w.mul(1.06), 0.0005, 0.985).toVar(), miek = max(px.mul(0.05), 0.14).add(0.12).add(zDala.mul(0.5)).toVar();
    const p1 = prog(krycie).toVar(), masa1 = f1.sub(p1).toVar(), niskie = zwarte(smoothstep(miek.negate(), miek, masa1)).mul(smoothstep(0.002, 0.02, a1.w)).toVar(), grubo1 = clamp(masa1.mul(0.62), 0, 1).toVar();
    // Duże chmury frontów i burz: trzy piętra atlasu, brzeg postrzępiony tym samym polem.
    const d2 = naWysokosci(H_WYSOKIE).toVar(), a2 = C.atlas(d2.add(falki.mul(1.6)), lod).toVar();
    const pelne = odw(odw(a2.x).mul(odw(a2.y)).mul(odw(a2.z))).toVar(), masa2 = pelne.sub(mix(0.44, 0.5, zDala)).mul(4.6).add(f1.mul(mix(0.52, 1.15, zDala))).toVar(), duze = zwarte(smoothstep(mix(-0.22, -1.3, zDala), mix(0.55, 2.9, zDala), masa2)).toVar(), grubo2 = clamp(masa2.mul(0.34), 0, 1).toVar();
    // Światło: strona kłębu od Słońca jasna, przeciwna w cieniu własnym. Druga próbka pola kawałek dalej ku Słońcu.
    const krok = float(2.4).add(px.mul(0.8)).toVar(), dalej = pole(x1.add(wBok.mul(krok)), px, 2).toVar(), wierzch = f1.sub(dalej).toVar();
    const swiatlo = clamp(wierzch.mul(0.15).add(mix(0.82, 0.76, zDala)).add(grubo1.mul(0.12)), 0.5, 1.1).toVar(), rzezba = f1.sub(pole(x1.add(wBok.mul(krok.mul(3.4))), px, 2)).toVar();
    // W wielkich masach widać wieże i bruzdy: druga próbka idzie dalej, a zagłębienia pola są ciemniejsze.
    const swiatlo2 = clamp(rzezba.mul(mix(0.13, 0.2, zDala)).add(wierzch.mul(0.1)).add(f1.mul(mix(0.07, 0.11, zDala))).add(mix(0.8, 0.7, zDala)).add(a2.z.sub(C.atlas(d2.add(wBok.mul(11 / R)), lod).z).mul(0.6)), 0.34, 1.12).toVar();
    // Cień na gruncie: to samo pole w miejscu, z którego Słońce widzi ten punkt.
    const dc = normalize(dir.add(wBok.mul(cot.mul(H_NISKIE / R)))).toVar(), fc = pole(dc.sub(C.dryf).mul(R), px, 2).toVar(), ac = C.atlas(dc, lod).toVar();
    const cienNiski = smoothstep(-0.35, 0.45, fc.sub(prog(clamp(ac.w.mul(1.06), 0.0005, 0.985)))).mul(smoothstep(0.002, 0.02, ac.w)), wys = C.atlas(normalize(dir.add(wBok.mul(cot.mul(H_WYSOKIE / R)))), lod).toVar();
    const cienDuzy = smoothstep(-0.3, 0.6, odw(odw(wys.x).mul(odw(wys.y)).mul(odw(wys.z))).sub(0.44).mul(4.6).add(fc.mul(0.52)));
    const cien = odw(max(cienNiski.mul(0.58), cienDuzy.mul(0.74)).mul(smoothstep(0.015, 0.18, slonce))).toVar();
    // Barwa: Słońce od czerwieni przy widnokręgu do bieli, spód rozjaśniony niebem.
    const dzien = smoothstep(-0.125, 0.14, slonce), barwa = mix(vec3(1.09, 0.39, 0.13), vec3(0.97, 0.955, 0.94), smoothstep(-0.03, 0.33, slonce)).toVar(), niebo = vec3(0.09, 0.125, 0.19);
    const k1 = barwa.mul(swiatlo.mul(0.86)).add(niebo.mul(0.7)), k2 = barwa.mul(swiatlo2.mul(0.93)).add(niebo.mul(0.6)).toVar();
    const pod1 = niskie.mul(mix(grubo1.mul(0.5).add(0.5), grubo1.mul(0.6).add(0.32), zDala)).toVar(), pod2 = duze.mul(mix(grubo2.mul(0.35).add(0.65), float(0.97), zDala)).toVar();
    // Cienkie zasłony wokół frontów, wyciągnięte wzdłuż równoleżników. Tylko z daleka, bo z bliska wysokich chmur w pogodzie silnika tam nie ma.
    If(zDala.greaterThan(0), () => {
      const wir = C.szum(x1.div(1900).add(vec3(0.61, 0.07, 0.33))).yzx.sub(0.48).toVar(), q = x1.mul(vec3(1 / 1150, 1 / 390, 1 / 1150)).add(wir.mul(vec3(0.32, 0.6, 0.32))).toVar(), s = C.szum(q).rgb.toVar();
      const s2 = C.szum(q.mul(vec3(3.1, 2.3, 3.1)).add(s.zxy.mul(0.1))).rgb.toVar(), okolica = C.atlas(d2.add(wir.mul(0.05)).add(s2.sub(0.48).mul(0.02)), lod.add(2.4)).toVar();
      const pasma = s.x.sub(SR[0]).mul(5).add(s.y.sub(SR[1]).mul(3)).add(s2.x.sub(SR[0]).mul(3.4)).add(s2.y.sub(SR[1]).mul(2.6)), gdzie = smoothstep(0.02, 0.42, okolica.x.add(okolica.w.mul(0.7)));
      pod2.assign(max(pod2, smoothstep(-0.35, 1.5, pasma.add(gdzie.mul(0.9)).sub(0.45)).mul(gdzie.mul(0.46).add(0.035)).mul(zDala)));
    });
    // Im bardziej z ukosa, tym więcej chmur na promieniu.
    const ukos = v => odw(T.pow(odw(min(v, 0.995)), float(1).div(skos.mul(0.75).add(0.25)))), al1 = ukos(pod1).toVar(), al2 = ukos(pod2).toVar();
    const przez = odw(al1).mul(odw(al2)).toVar(), kolor = k2.mul(al2).add(k1.mul(al1).mul(odw(al2))).mul(dzien).toVar();
    return { cien, przez, kolor };
  };
}
