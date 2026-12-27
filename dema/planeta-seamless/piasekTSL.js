// Adaptacja three/dunes-three.js i masek src/shaders.js z https://github.com/directed-games/directed-desert
// (49e6893, © 2026 IDNN Productions, MIT, public/licencje/directed-desert.txt).
import { If, clamp, cos, cross, dot, float, length, max, mix, normalize, sin, smoothstep, vec3 } from 'three/tsl';

// Kierunki w przestrzeni planety. Środkowa rodzina odbiega od głównej o ok. 14°.
// Każda faza zaczyna się w double pod okiem, łącznie z najkrótszą falą co 9 cm.
const WIATR = [0.59, 0.28, 0.76];
export const ZMARSZCZKI_PIASKU = [
  { os: WIATR, okres: 0.09 },
  { os: [0.47, 0.49, 0.737], okres: 0.423 },
  { os: WIATR, okres: 1.98 }
];
const TAU = 2 * Math.PI;
const faza = (u, v, i) => {
  const { os, okres } = ZMARSZCZKI_PIASKU[i];
  return dot(v.delta, vec3(...os)).mul(TAU / okres).add(u.fazaPiasku['xyz'[i]]);
};

// W pikselu korzystamy z istniejących próbek gruntu. Ton obejmuje dwie skale
// płyt Voronoi z podloze.js, a rozmiar piksela pochodzi sprzed gałęzi materiału.
export function powierzchniaPiasku(u, v, kolor, piksel, pion, normalna, ton, mikro, szorstkosc, region) {
  const p = v.suche;
  const sucho = max(smoothstep(0.34, 0.87, p.x), p.y).mul(smoothstep(0.008, 0.045, v.warunki.w))
    .mul(smoothstep(0.12, 0.76, p.z).oneMinus()).mul(smoothstep(26, 160, piksel).oneMinus()).toVar();
  If(sucho.greaterThan(0.002), () => {
    const stok = dot(normalna, pion).oneMinus().toVar();
    const piach = sucho.mul(smoothstep(0.015, 0.89, p.y)).mul(smoothstep(0.19, 0.37, stok).oneMinus()).toVar();
    If(piach.greaterThan(0.002), () => {
      const os = vec3(...WIATR);
      const lokalna = vec3(dot(os, u.E), dot(os, u.N), dot(os, u.Z)).toVar();
      const styczna = lokalna.sub(pion.mul(dot(lokalna, pion))).toVar();
      const wiatr = styczna.div(max(0.18, length(styczna))).toVar();
      // Tuż za grzbietem piasek osuwa się zgodnie z wiatrem. Próg 30° jest
      // zmiękczony, aby drobne zmiany nachylenia nie wycinały plam zabarwienia.
      const zawietrzna = dot(normalna, wiatr).toVar();
      const zsyp = smoothstep(0.083, 0.16, stok).mul(smoothstep(0.022, 0.26, zawietrzna)).toVar();
      const plamy = szorstkosc.sub(mikro.mul(0.12)).toVar();
      const tonacja = plamy.add(region.g.sub(0.5).mul(0.62)).toVar();
      const pigment = vec3(0.584, 0.258, 0.095).mul(vec3(0.19, 0.026, -0.29).mul(tonacja).add(1));
      const piasek = mix(kolor, pigment, 0.36).mul(mix(vec3(1), vec3(0.91, 0.89, 0.87), zsyp));
      const plaza = vec3(0.62, 0.36, 0.16).mul(ton.mul(0.43).add(1));
      const nadWoda = smoothstep(52, 160, v.pasmo.w).oneMinus().mul(smoothstep(0, 7, v.warunki.x));
      kolor.assign(mix(kolor, mix(piasek, plaza, nadWoda), piach));

      If(piksel.lessThan(0.64), () => {
        const fala = float(0).toVar(), smuga = float(0).toVar();
        const sila = piach.mul(smoothstep(0.016, 0.106, stok).oneMinus());
        // Na łagodnym stoku kreśl trzy pasma. Odjęcie średniej asymetrycznej
        // fali utrzymuje nachylenie wydmy przy zanikaniu kolejnych pasm.
        const pasmo = (i, amplituda, skret) => {
          const okres = ZMARSZCZKI_PIASKU[i].okres;
          const w = smoothstep(0.064 * okres, 0.32 * okres, piksel).oneMinus().mul(sila).toVar();
          If(w.greaterThan(0.002), () => {
            const kat = faza(u, v, i).add(plamy.mul(skret)).add(mikro.mul(0.053 * skret)).add(ton.mul(0.026 * skret)).toVar();
            const garb = cos(kat.add(sin(kat).mul(0.85))).add(0.388);
            fala.addAssign(garb.mul(w).mul(amplituda * 1.25 * Math.PI / 18));
          });
        };
        pasmo(2, 0.09, 17);
        pasmo(1, 0.22, 32);
        pasmo(0, 1, 61);

        // Różnica częstotliwości obu układów wyznacza długie smugi wzdłuż
        // spadku. Całkowity mnożnik zachowuje ciągłość przy zawinięciu faz.
        If(zsyp.greaterThan(0.004).and(piksel.lessThan(0.15)), () => {
          const kat = faza(u, v, 0).sub(faza(u, v, 1).mul(5)).add(ton.mul(2.4)).add(mikro.mul(1.7)).toVar();
          smuga.assign(sin(kat).mul(smoothstep(0.04, 0.15, piksel).oneMinus()).mul(zsyp).mul(piach));
        });
        const wzdluz = wiatr.sub(normalna.mul(zawietrzna));
        normalna.assign(normalize(normalna.sub(wzdluz.mul(fala)).add(cross(normalna, wiatr).mul(smuga.mul(0.03)))));
        const ziarno = clamp(ton.mul(0.38).add(mikro.mul(0.21)), -0.17, 0.17)
          .mul(smoothstep(0.022, 0.31, piksel).oneMinus()).mul(piach);
        kolor.mulAssign(ziarno.add(smuga.mul(0.084)).add(fala.mul(0.13)).add(1));
      });
    });

    // Na płaskich dnach niecek cienka pokrywa piasku odsłania gliniane
    // płyty. Ciemny styk płyt i pochylenie ich krawędzi mają tę samą fazę.
    If(piksel.lessThan(0.23).and(p.y.lessThan(0.73)).and(stok.lessThan(0.042)), () => {
      const glina = sucho.mul(smoothstep(0.29, 0.73, p.y).oneMinus()).mul(smoothstep(0.008, 0.042, stok).oneMinus())
        .mul(smoothstep(0.034, 0.23, piksel).oneMinus());
      const szczelina = smoothstep(0.096, 0.25, mikro.mul(0.11).sub(ton));
      const plyta = mix(kolor, vec3(0.36, 0.218, 0.133), 0.21).mul(szczelina.mul(-0.45).add(1));
      kolor.assign(mix(kolor, plyta, glina));
    });
  });
}
