// Chmury na kuli planety z reguł: ile chmur i gdzie mówi pogoda silnika (atlas pięter), a brzeg, kłęby, światło i cień na gruncie robi kilka odczytów szumu.
// Dawny wzór (`pogodaPrzelotu`) powtarzał z orbity odcinek lotu przez chmury, ok. 40 odczytów na piksel, a i tak z atlasu co 8 km wychodziły rozmyte plamy.
//
// `T` to działania TSL (karta albo `tslCpu.mjs`), `C`: szum(q) → vec4 kłębów o okresie 1 (`cloudNoiseTexture`), atlas(dir, lod) → vec4 (trzy piętra dużych chmur, niskie kłęby),
// pogoda(dir) → vec2 pola `pogoda.js` (masa, niskie ławice), slonce — wektor Słońca w osiach generatora, dryf(dir) — punkt cofnięty o wiatr, R [km]. Średnie i odchylenia kanałów szumu: `SR`, `OD`.
const SR = [0.5125, 0.4809, 0.4804], OD = [0.1018, 0.1168, 0.1235];
/** Okresy szumu [km] i wagi kanałów (wielkość kłębu to okres / 3, / 6 i / 12). */
const SKALE = [[310, [0.5, 0.34, 0.26]], [47, [0.3, 0.24, 0.17]], [8.7, [0.13, 0.1, 0.07]]];
/** Z daleka kłęby 310 km powtarzałyby się na tarczy po kilkanaście razy, więc dochodzi skala 2350 km i wygina je. Z bliska jej rolę ma atlas pogody. */
const DALEKA = [2350, [0.34, 0.3, 0.26]];
const H_NISKIE = 3.1, H_WYSOKIE = 7.6;                     // [km] nad gruntem

/** Pole kłębów kuli jako osobna funkcja: tym samym rysunkiem cieniują wielkie chmury z bliska (`swiatloMas.js`). `szum(q)` jak w `obloki`. */
export function poleKlebow(T, szum) {
  const { If, float, mix, smoothstep, vec3 } = T, C = { szum };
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
  return pole;
}

export function obloki(T, C) {
  const { If, abs, clamp, dot, exp, float, length, log, log2, max, min, mix, normalize, smoothstep, sqrt, vec3 } = T, odw = x => x.oneMinus(), R = C.R, pole = poleKlebow(T, C.szum);
  /** Próg pola, nad którym leży udział `c` nieba (przybliżona odwrotność dystrybuanty normalnej). */
  const prog = c => log(odw(c).div(c)).mul(0.59);

  /**
   * `dir` — punkt kuli, `ray` — od oka do punktu, `mu` — cosinus kąta patrzenia, `piksel` [m], `slonce` — cosinus kąta Słońca. Oddaje
   * { cien — mnożnik gruntu, przez — ile gruntu widać, kolor — światło chmur }, tak jak `pogodaPrzelotu`.
   */
  return function pogoda(dir, ray, mu, piksel, slonce) {
    const px = piksel.mul(0.001).toVar(), zDala = smoothstep(1.1, 4.5, px).toVar(), skos = max(mu, 0.12).toVar();
    const naWysokosci = h => normalize(dir.sub(ray.mul(float(h / R).div(skos))));
    const doSlonca = C.slonce.sub(dir.mul(slonce)).toVar(), poziomo = max(length(doSlonca), 0.05).toVar(), wBok = doSlonca.div(poziomo).toVar(), cot = min(poziomo.div(max(slonce, 0.09)), 7).toVar();
    const d1 = naWysokosci(H_NISKIE).toVar(), x1 = C.dryf(d1).mul(R).toVar(), f1 = pole(x1, px).toVar();
    // Krycie rośnie z grubością chmury, nie skacze na progu: brzeg jest cienki i prześwituje, a wnętrze ma miejsca rzadsze i gęstsze.
    const krycieZ = (grubosc, moc) => odw(exp(T.pow(max(grubosc, 0), 1.6).mul(-moc)));
    // Wielkie masy jaśnieją i ciemnieją całymi połaciami po kilkadziesiąt i kilkaset kilometrów, tak jak zmienia się ich wysokość.
    const polac = C.szum(x1.div(1130).add(vec3(0.27, 0.71, 0.09)).add(f1.mul(0.006))).rgb.toVar(), jasniej = polac.x.sub(SR[0]).mul(1.15).add(polac.y.sub(SR[1]).mul(1.05)).add(polac.z.sub(SR[2]).mul(0.75)).toVar();
    // Światło: strona kłębu od Słońca jasna, przeciwna w cieniu własnym. Pole kawałek dalej ku Słońcu: blisko dla kłębów, dalej dla wież i bruzd w wielkich masach.
    const krok = float(2.4).add(px.mul(0.8)).toVar(), wierzch = f1.sub(pole(x1.add(wBok.mul(krok)), px, 2)).toVar(), rzezba = f1.sub(pole(x1.add(wBok.mul(krok.mul(3.4))), px, 2)).toVar();
    const swiatlo = clamp(wierzch.mul(0.17).add(f1.mul(0.04)).add(0.74), 0.42, 0.98).toVar();
    const swiatlo2 = clamp(rzezba.mul(mix(0.19, 0.075, zDala)).add(wierzch.mul(mix(0.15, 0.03, zDala))).add(f1.mul(0.1)).add(jasniej).add(mix(0.55, 0.62, zDala)), 0.24, 1).toVar();
    const pod1 = float(0).toVar(), pod2 = float(0).toVar(), cien = float(0).toVar();
    // Blisko: krycie z atlasu pogody silnika (ten sam, przez który potem leci okręt), kształt brzegu z pola.
    If(zDala.lessThan(1), () => {
      const lod = C.lod(piksel, dir).toVar(), falowanie = f => vec3(f.mul(0.9 / R * 4), f.mul(-0.7 / R * 4), f.mul(0.5 / R * 4)).toVar(), falki = falowanie(f1), a1 = C.atlas(d1.add(falki), lod).toVar();
      const miek = max(px.mul(0.05), 0.14).add(0.12).toVar(), masa1 = f1.sub(prog(clamp(a1.w.mul(1.06), 0.0005, 0.985))).toVar();
      const niskie = smoothstep(miek.negate(), miek, masa1).mul(smoothstep(0.002, 0.02, a1.w)), grubo1 = clamp(masa1.mul(0.62), 0, 1);
      // Duże chmury frontów i burz: trzy piętra atlasu, brzeg postrzępiony tym samym polem.
      const pelne = a => odw(odw(a.x).mul(odw(a.y)).mul(odw(a.z))).sub(0.44).mul(4.6), a2 = C.atlas(naWysokosci(H_WYSOKIE).add(falki.mul(1.6)), lod).toVar(), masa2 = pelne(a2).add(f1.mul(0.7)).toVar();
      const blisko = odw(zDala);
      pod1.assign(niskie.mul(grubo1.mul(0.6).add(0.4)).mul(blisko));
      pod2.assign(krycieZ(masa2.add(0.75).mul(0.8), 1.15).mul(blisko));
      // Cień na gruncie: to samo pole w miejscu, z którego Słońce widzi ten punkt.
      const dc = normalize(dir.add(wBok.mul(cot.mul(H_NISKIE / R)))).toVar(), fc = pole(C.dryf(dc).mul(R), px, 2).toVar(), ac = C.atlas(dc, lod).toVar();
      const cienNiski = smoothstep(-0.15, 0.5, fc.sub(prog(clamp(ac.w.mul(1.06), 0.0005, 0.985)))).mul(smoothstep(0.002, 0.02, ac.w));
      // Brzeg cienia strzępi to samo pole co brzeg chmury. Sam atlas ma teksel 8 km i cień wychodziłby kanciasty.
      const dw = normalize(dir.add(wBok.mul(cot.mul(H_WYSOKIE / R)))).toVar(), fw = pole(C.dryf(dw).mul(R), px, 2).toVar();
      const cienDuzy = smoothstep(-0.3, 0.75, pelne(C.atlas(dw.add(falowanie(fw).mul(2.2)), lod).toVar()).add(fw.mul(0.52)));
      cien.assign(max(cienNiski.mul(0.58), cienDuzy.mul(0.74)).mul(blisko));
    });
    // Daleko: atlas jest prawie zero-jedynkowy i wygląda jak wycinanka, więc układ frontów i pasów idzie wprost z pola pogody, brzeg robi szum, a masa rzednie ku brzegowi.
    If(zDala.greaterThan(0), () => {
      const wir = C.szum(x1.div(1500).add(vec3(0.61, 0.07, 0.33))).yzx.sub(0.48).toVar(), q = x1.mul(vec3(1 / 980, 1 / 420, 1 / 980)).add(wir.mul(vec3(0.35, 0.6, 0.35))).toVar(), s = C.szum(q).rgb.toVar();
      const m = C.pogoda(d1.add(wir.mul(0.02)).add(s.sub(0.48).mul(0.02))).toVar(), jest = smoothstep(0.03, 0.3, m.x).toVar();
      const masa = m.x.mul(3.0).sub(1.5).add(f1.mul(0.8)).toVar(), zwarta = krycieZ(masa.add(1.05).mul(0.62), 1.05).toVar();
      const lawica = smoothstep(-0.7, 1.5, f1.add(m.y.mul(2.4)).sub(1.0)).mul(m.y).mul(0.8);
      pod1.addAssign(lawica.mul(zDala)); pod2.addAssign(zwarta.mul(jest).mul(0.97).mul(zDala));
    });
    // Zasłony: cienka wysoka mgiełka wokół frontów, dalej niż sięga sama chmura, uczesana w długie pasma. Z każdej wysokości.
    const skret = polac.zxy.sub(0.48).toVar(), wloski = C.szum(x1.mul(vec3(1 / 760, 1 / 260, 1 / 760)).add(skret.mul(1.3))).rgb.toVar(), wokol = C.pogoda(d1.add(skret.mul(0.1))).x.add(C.pogoda(d1.sub(skret.yzx.mul(0.24))).x).add(C.pogoda(d1.add(wloski.sub(0.48).mul(0.09)).add(skret.zxy.mul(0.17))).x).div(3).toVar();
    const pasma = wloski.x.sub(SR[0]).mul(4.6).add(wloski.y.sub(SR[1]).mul(3.6)).add(wloski.z.sub(SR[2]).mul(2.4)).add(f1.mul(0.16)), zaslona = smoothstep(-0.9, 1.6, pasma).mul(smoothstep(0, 0.7, wokol)).mul(0.62).toVar();
    pod2.assign(odw(odw(pod2).mul(odw(zaslona))));
    cien.assign(odw(cien.mul(smoothstep(0.015, 0.18, slonce))));
    // Barwa: Słońce od czerwieni przy widnokręgu do bieli, spód rozjaśniony niebem. Szczyt zostaje pod progiem poświaty (0,9), inaczej wielka chmura zlewa się w białą plamę.
    const dzien = smoothstep(-0.125, 0.14, slonce), barwa = mix(vec3(1.09, 0.39, 0.13), vec3(0.97, 0.955, 0.94), smoothstep(-0.03, 0.33, slonce)).toVar(), niebo = vec3(0.09, 0.125, 0.19);
    const k1 = barwa.mul(swiatlo.mul(0.8)).add(niebo.mul(0.45)), k2 = barwa.mul(swiatlo2.mul(0.84)).add(niebo.mul(0.4)).toVar();
    // Im bardziej z ukosa, tym więcej chmur na promieniu.
    const ukos = v => odw(T.pow(odw(min(v, 0.995)), float(1).div(skos.mul(0.75).add(0.25)))), al1 = ukos(pod1).toVar(), al2 = ukos(pod2).toVar();
    const przez = odw(al1).mul(odw(al2)).toVar(), kolor = k2.mul(al2).add(k1.mul(al1).mul(odw(al2))).mul(dzien).toVar();
    return { cien, przez, kolor };
  };
}
