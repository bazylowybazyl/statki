// Mars w trakcie terraformacji. Wspólne dla globu, terenu i mapy układu. Jednostki to metry i liniowe RGB.
// Zasięg wody wynika z przecięcia pomiaru MOLA z poziomem oceanu lub lustrem zamkniętej niecki.
import { kierunekMiejsca, siec } from '../planetaReguly/siecObiektow.js';
import { teren } from '../planetaReguly/teren.js';

// Środki krain, promienie w stopniach łuku, względna ilość jasnego pyłu.
// Ciemne pola bazaltu Syrtis, Sinus Meridiani, Mare Erythraeum i Mare Cimmerium.
// Jasny pył na Tharsis, w Arabii, Amazonis i Elysium. Wiatr rozrywa ich krawędzie.
const KRAINY = [
  [68, 8, 21, -0.87], [4, -5, 15, -0.63], [-35, -21, 28, -0.58], [151, -24, 28, -0.66],
  [-114, 13, 36, 0.63], [28, 17, 26, 0.56], [-158, 16, 22, 0.55], [144, 23, 18, 0.54]
].map(([lon, lat, r, w]) => [kierunekMiejsca(lon, lat), 1 / (1 - Math.cos(r * Math.PI / 180)), w]);

export function regulyMarsa(T, D) {
  const { abs, clamp, dot, float, floor, fract, length, max, mix, sin, smoothstep, step, vec2, vec3, vec4 } = T;
  const t = teren(T, D), siecMiast = siec(T, D, t);
  const doZera = (a, b, x) => smoothstep(a, b, x).oneMinus();

  function grunt(dir, piksel) {
    const m = t.miejsce(dir), pom = t.pomiar(m, piksel), h = pom.x, cechy = D.cechy(m.uv).toVar();
    const stromo = length(pom.yz).toVar(), skarpa = smoothstep(0.035, 0.19, stromo).toVar();
    const nad = h.sub(cechy.w).toVar(), brzeg = max(piksel.mul(stromo).mul(0.56), 3).toVar();
    const woda = doZera(brzeg.negate(), brzeg, nad).toVar(), lad = woda.oneMinus().toVar();

    // Przemieszczanie drobniejszych osadów zgodnie z wielkimi pasmami. Wyginamy tylko barwę,
    // pomiar, linia wody i miejsca osad pozostają w prawdziwych współrzędnych.
    const P = vec3(m.P).toVar(), szum = vec4(0).toVar();
    t.seria([[470000, 1, 0.070], [126000, 3, 0.085], [36500, 5, 0.068], [9900, 7, 0]], (l, i, skret, _, nr) => {
      const n = t.szum(P, l, i);
      P.addAssign(n.xyz.mul(l.mul(l).mul(skret)));
      szum.addAssign(t.naPozycji(nr).mul(n.w).mul(t.wchodzi(l, piksel)));
    });
    const [wiatr, pas, smug, piach] = [szum.x, szum.y, szum.z, szum.w];
    const drobny = t.szum(P, 2600, 6).w.mul(t.wchodzi(2600, piksel)).toVar();
    const sucho = float(0).toVar();
    for (const [kierunek, skala, waga] of KRAINY) {
      const d = dot(dir, vec3(...kierunek)).oneMinus().mul(skala);
      sucho.addAssign(doZera(0.045, 1, d.add(wiatr.mul(0.26)).add(pas.mul(0.19))).mul(waga));
    }

    // Różnica do otoczenia oddziela dna dolin i misy kraterów od grzbietów.
    // Wiatr odkrywa ciemny bazalt na ścianach. Pył osiada na płaskich progach skalnych.
    const relief = h.sub(D.poziom(m.uv, float(4)).add(t.BIAS)).toVar();
    const grzbiet = clamp(relief.div(850), -1, 1).toVar();
    const pyl = sucho.add(wiatr.mul(0.68)).add(pas.mul(0.49)).add(smug.mul(0.29)).add(piach.mul(0.22))
      .add(drobny.mul(0.10)).sub(grzbiet.mul(0.12)).sub(skarpa.mul(0.18)).toVar();
    const uziarnienie = smoothstep(-0.74, 0.68, pyl).toVar();
    const barwa = mix(vec3(0.209, 0.051, 0.035), vec3(0.610, 0.158, 0.065), uziarnienie).toVar();
    const sciana = skarpa.mul(smoothstep(60, 470, cechy.x)).toVar();
    const warstwa = sin(h.div(53).add(piach.mul(2.6)).add(smug.mul(4.5))).mul(t.wchodzi(1500, piksel));
    barwa.mulAssign(grzbiet.mul(0.14).add(piach.mul(0.13)).add(drobny.mul(0.16)).add(sciana.mul(warstwa).mul(0.085)).add(1));

    // Zasięg roślinności jak w mars.py. Niziny przy ciepłym morzu są wilgotne,
    // chłodne i odsłonięte skarpy nawet nad samym brzegiem pozostają nagie.
    const wilgoc = cechy.y.mul(wiatr.mul(0.21).add(1.05)).add(pas.mul(0.054)).add(smug.mul(0.038))
      .mul(skarpa.mul(-0.37).add(1)).toVar();
    const pokrycie = smoothstep(0.30, 0.48, wilgoc).mul(smoothstep(-0.44, 0.05, pas.add(smug.mul(0.3)).add(wilgoc.mul(0.39)))).toVar();
    barwa.mulAssign(mix(vec3(1), vec3(0.82, 0.78, 0.74), smoothstep(0.1, 0.4, wilgoc)));
    const murawa = mix(vec3(0.235, 0.159, 0.069), vec3(0.15, 0.138, 0.045), smoothstep(0.42, 0.55, wilgoc)).toVar();
    murawa.assign(mix(murawa, vec3(0.091, 0.117, 0.028), smoothstep(0.52, 0.66, wilgoc)));
    const las = mix(vec3(0.024, 0.050, 0.019), vec3(0.042, 0.084, 0.024), smoothstep(-0.05, 0.34, smug));
    murawa.assign(mix(murawa, las, smoothstep(0.66, 0.85, wilgoc)));
    barwa.assign(mix(barwa, murawa.mul(piach.mul(0.28).add(drobny.mul(0.31)).add(1)), pokrycie));
    const lod = smoothstep(76, 86, abs(m.uv.y.sub(0.5)).mul(180).add(wiatr.mul(5)).add(pas.mul(3)).add(smug.mul(1.7)));
    barwa.assign(mix(barwa, vec3(0.79, 0.76, 0.715).mul(piach.mul(0.16).add(1)), lod.mul(0.94)));

    const swiatla = vec3(0).toVar();
    siecMiast.obiekty(m, o => {
      const { lok, u, dane } = o, b = dane.x, okres = dane.y;
      const los = kom => D.losowe(vec3(kom, floor(o.losA.mul(65535)))).toVar();
      // Pola otaczają kopuły pierścieniem. Uśrednienie między rzędami zachowuje ich ton z daleka.
      const dzialka = lok.div(vec2(okres, okres.mul(0.6))).toVar(), pole = los(floor(dzialka));
      const zasieg = doZera(1.6, 3, u).mul(smoothstep(0.6, 1, u)).mul(smoothstep(-0.16, 0.03, smug.add(piach.mul(0.42)))).toVar();
      const plony = mix(vec3(0.16, 0.25, 0.042), vec3(0.37, 0.32, 0.078), pole.x);
      const rzedy = siecMiast.rytm(lok.y, 430, 0.72, piksel);
      barwa.assign(mix(barwa, mix(vec3(0.22, 0.26, 0.05), plony, t.wchodzi(okres, piksel)).mul(rzedy.mul(0.18).add(0.87)), zasieg.mul(0.42)));
      const centrum = doZera(0.35, 0.70, u.mul(piach.mul(0.19).add(1))).toVar();
      const bloki = los(floor(lok.div(2400))), blisko = t.wchodzi(3700, piksel).toVar();
      const dachy = mix(float(1), bloki.y.mul(0.56).add(0.72), blisko);
      barwa.assign(mix(barwa, vec3(0.267, 0.254, 0.238).mul(dachy), centrum.mul(0.55)));
      const lampy = mix(float(0.56), smoothstep(0.4, 0.9, bloki.x).mul(0.65).add(0.35), blisko);
      const led = centrum.mul(lampy).mul(b.mul(0.7).add(0.5)).mul(0.85);
      const kopuly = doZera(0, 0.35, u).mul(b).mul(0.5);
      swiatla.addAssign(vec3(1, 0.79, 0.54).mul(led).add(vec3(0.62, 0.79, 1).mul(kopuly)));
      // Lampy przy gospodarstwach są punktowe. Z dala zostaje średnia jasność na działkę.
      const lampa = doZera(0, 0.29, length(fract(dzialka).sub(0.5))).mul(step(0.96, pole.z));
      swiatla.addAssign(vec3(1, 0.67, 0.36).mul(zasieg).mul(mix(float(0.0032), lampa, t.wchodzi(okres, piksel))).mul(0.21));
    });
    // Rozproszone stacje terraformujące, jedna szansa na komórkę przestrzenną.
    const q = m.P.div(26000).toVar(), kom = floor(q).toVar(), punkt = D.losowe(kom).toVar();
    const od = length(q.sub(kom).sub(punkt.xyz.mul(0.62).add(0.19))).mul(26000).toVar();
    // Także na suchej wyżynie zostaje kilka stacji. Rozmyta plamka mieści się w komórce
    // (odstęp od ściany co najmniej 4940 m). Całka po objętości jest proporcjonalna do r³.
    const promien = clamp(piksel, 3500, 4900).toVar(), skala = float(3500).div(promien).toVar();
    const prog = smoothstep(0.3, 0.7, wilgoc).mul(-0.05).add(0.995);
    const stacja = step(prog, punkt.w).mul(doZera(0, promien, od)).mul(skala.mul(skala).mul(skala));
    swiatla.addAssign(vec3(0.30, 0.24, 0.16).mul(stacja));

    // W głębi oceanu korzystamy również z pomiaru dna. Widoczność ławic zmienia się z osadem.
    const dno = max(nad.negate(), cechy.z.mul(doZera(0, 120, h.add(120))));
    const glebokosc = dno.mul(smug.mul(0.23).add(piach.mul(0.14)).add(1)).toVar();
    const morze = mix(vec3(0.0252, 0.212, 0.296), vec3(0.011, 0.077, 0.198), smoothstep(10, 205, glebokosc)).toVar();
    morze.assign(mix(morze, vec3(0.004, 0.028, 0.103), smoothstep(280, 2700, glebokosc)));
    const osad = smoothstep(0.03, 0.35, pas.add(smug.mul(0.45))).mul(doZera(10, 120, glebokosc)).mul(0.55);
    morze.assign(mix(morze, vec3(0.195, 0.102, 0.061), osad));
    const plaza = doZera(2, 39, nad).mul(doZera(0.012, 0.047, stromo)).mul(smoothstep(-0.24, 0.11, pas));
    barwa.assign(mix(barwa, vec3(0.32, 0.157, 0.089), plaza.mul(0.4)));
    barwa.assign(mix(barwa, morze, woda));
    swiatla.mulAssign(lad);

    const nachylenie = pom.yz.mul(skarpa.mul(0.40).add(1.08)).mul(lad).toVar();
    const cien = t.cien(m, h, piksel, skarpa).mul(lad).mul(0.48);
    return { m, h, barwa: clamp(barwa, 0, 1), woda, cien, nachylenie, piksel, swiatla };
  }
  return { grunt, noc: w => clamp(w.swiatla, 0, 1), teren: t };
}
