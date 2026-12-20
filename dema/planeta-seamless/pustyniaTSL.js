// Suchy ląd korzysta z tej samej siatki, układu oktaw i faz co góry.
// W wektorach opisujących profil xyz jest gradientem w świecie, w wysokością.
import { If, clamp, cos, dot, float, mix, sin, smoothstep, sqrt, vec3, vec4 } from 'three/tsl';
import { LAWICE, TAU, ZMARSZCZKI } from './pole.js';

const odw = x => float(1).sub(x);
const suchy = susza => smoothstep(0.34, 0.91, susza);

export function pokryciePustyni(q, z, dolina) {
  const susza = q.x.mul(smoothstep(10, 110, z)).toVar();
  const dol = suchy(susza).mul(dolina).toVar();
  const sol = smoothstep(0.51, 0.87, q.z).mul(dol).toVar();
  const piach = smoothstep(0.13, 0.90, q.y).mul(dol).mul(odw(sol));
  return vec4(susza, piach, sol, q.w).toVar();
}

export function progKanionu(p, rzeka, grad, erozja) {
  const skala = suchy(p.x).mul(odw(p.z)).sub(p.y).max(0);
  if (!grad) return skala.mul(smoothstep(0.018, 0.058, rzeka));
  const brzeg = vec4(grad, rzeka);
  const bank = stopien(brzeg, 0.009, 0.035, 1).toVar();
  const przes = vec4(bank.xyz.mul(erozja.w).add(erozja.xyz.mul(bank.w)), bank.w.mul(erozja.w));
  return stopien(brzeg.add(przes), 0.018, 0.058, 1).mul(skala);
}

export const zielenOazy = (p, rzeka) => p.x.mul(odw(smoothstep(0.006, 0.038, rzeka))).toVar();

function stopien(x, od, do_, wysokosc) {
  const t = clamp(x.w.sub(od).div(do_ - od), 0, 1).toVar();
  return vec4(x.xyz.mul(t.mul(odw(t)).mul(6 / (do_ - od))), t.pow2().mul(float(3).sub(t.mul(2)))).mul(wysokosc);
}

// Siatka daleko od kamery przecina ścianę na szerokości kilku
// pierścieni. Rozszerzamy krawędź symetrycznie wokół jej stałej osi.
export function profilStoliwa(zebra, szczeliny, odstep) {
  const maska = stopien(zebra, 0.31, 0.46, 1).toVar();
  const pole = zebra.add(szczeliny.mul(maska.w)).add(vec4(maska.xyz.mul(szczeliny.w), 0)).toVar();
  const szer = smoothstep(14, 150, odstep).mul(0.13).toVar();
  const wynik = vec4(0).toVar();
  for (const [a, b, h] of LAWICE) {
    const rozpietosc = szer.mul(2).add(b - a);
    const t = clamp(pole.w.sub(a).add(szer).div(rozpietosc), 0, 1).toVar();
    wynik.addAssign(vec4(pole.xyz.mul(t.mul(odw(t)).mul(6 * h).div(rozpietosc)),
      t.pow2().mul(float(3).sub(t.mul(2))).mul(h)));
  }
  return wynik;
}

export function profilPustyni(w, faza, przes, duze, male, piach, prog) {
  const wynik = vec4(0).toVar();
  If(piach.greaterThan(0), () => {
    const k = vec3(...w.os).mul(TAU / w.okres);
    const a = duze.mul(9.2).add(male.mul(2.5)).add(vec4(k, dot(przes, k).add(faza))).toVar();
    const kat = a.w.add(odw(cos(a.w)).mul(0.46)).toVar();
    const r = sqrt(odw(cos(kat)).mul(0.5).add(0.0036)).toVar();
    const profil = float(1.06).sub(r).toVar();
    const spadek = a.xyz.mul(sin(a.w).mul(0.46).add(1)).mul(sin(kat)).mul(-0.25).div(r);
    const sila = stopien(duze.add(male.mul(0.68)), -0.26, 0.245, 0.975).add(vec4(0, 0, 0, 0.025)).toVar();
    wynik.assign(vec4(spadek.mul(sila.w).add(sila.xyz.mul(profil)), profil.mul(sila.w)).mul(piach).mul(w.wysokosc));
  });
  if (w.i === 2) {
    const warstwa = duze.add(male.mul(0.49)).toVar();
    const stol = stopien(warstwa, -0.25, 0.22, 156).add(stopien(warstwa, 0.29, 0.50, 210)).add(vec4(0, 0, 0, 212));
    wynik.addAssign(stol.mul(prog.w).add(vec4(prog.xyz.mul(stol.w), 0)));
  }
  return wynik;
}

// Z daleka widać całe pokłady, z bliska nachylenie odsłania warstwy
// piaskowca, a na stokach wydm dochodzą zmarszczki nanoszone przez wiatr.
export function osady(u, v, podloze, sciana, ton, plyty, szorstkosc, mikro, region, piksel, pion, normalna, rozrzut) {
  const p = v.suche, rzeka = v.warunki.w, h = v.warunki.x;
  const kolor = vec3(podloze).toVar();
  If(p.x.greaterThan(0), () => {
    const osyp = region.g.sub(0.49).mul(0.71).add(region.r.sub(0.48).mul(0.49))
      .mul(odw(smoothstep(7100, 36000, piksel))).toVar();
    const rejon = p.w.add(szorstkosc.mul(0.84)).add(ton.mul(0.32)).add(osyp).toVar();
    const pyl = mix(vec3(0.23, 0.112, 0.055), vec3(0.58, 0.329, 0.137), smoothstep(0.09, 0.83, rejon));
    const wydmy = mix(vec3(0.45, 0.159, 0.048), vec3(0.84, 0.523, 0.244), smoothstep(-0.02, 0.91, rejon));
    const urwisko = smoothstep(0.069, 0.31, sciana.add(plyty.mul(0.12))).toVar();
    const pas = sin(h.mul(0.23).add(rejon.mul(4.2))).mul(0.11).add(sin(h.mul(0.71)).mul(0.08));
    const piaskowiec = mix(vec3(0.106, 0.038, 0.024), vec3(0.392, 0.145, 0.064),
      smoothstep(-0.30, 0.92, rejon.sub(ton))).mul(pas.mul(odw(smoothstep(1, 12, piksel))).add(1));
    const skala = mix(pyl, piaskowiec, urwisko.mul(0.6).add(0.39));
    const brzeg = p.z.add(osyp.mul(0.48)).add(szorstkosc.mul(0.67)).toVar();
    const sol = mix(vec3(0.51, 0.362, 0.244), vec3(0.94, 0.867, 0.71),
      smoothstep(0.54, 0.97, brzeg));
    const piach = smoothstep(0.04, 0.98, p.y.add(osyp.mul(0.56)).add(szorstkosc.mul(0.52)));
    const osad = mix(mix(skala, wydmy, piach), sol, smoothstep(0.18, 0.70, brzeg));
    const step = mix(podloze, pyl, smoothstep(0.05, 0.84, p.x.add(szorstkosc.mul(0.67))));
    const ziemia = mix(step, osad, smoothstep(0.37, 0.94, p.x));
    // Poziome ławice na stromych ścianach i ciemniejsze smugi
    // wzdłuż spękań. Filtr uwzględnia pionowy rozmiar piksela na klifie.
    const stromosc = odw(dot(normalna, pion)).toVar();
    const klif = smoothstep(0.12, 0.62, stromosc);
    const piarg = smoothstep(3, 83, v.stoliwo);
    const z = h.add(osyp.mul(29)).add(ton.mul(5.2)).add(mikro.mul(0.62)).toVar();
    const laczenie = sin(z.mul(0.156).add(sin(z.mul(0.07)).mul(1.7))).mul(0.098).add(sin(z.mul(0.47)).mul(0.056))
      .mul(odw(smoothstep(2, 14, rozrzut)));
    const szew = smoothstep(0.75, 0.99, sin(z.mul(1.37))).mul(0.12).mul(odw(smoothstep(0.6, 2.4, rozrzut)));
    const rdzawy = mix(vec3(0.19, 0.041, 0.019), vec3(0.56, 0.183, 0.075),
      smoothstep(-0.27, 0.6, rejon.mul(0.45).add(ton).add(szorstkosc.mul(1.8))));
    const zbocze = mix(vec3(0.37, 0.127, 0.045), rdzawy, klif).mul(laczenie.sub(szew).add(1));
    const skarpa = mix(ziemia, zbocze, piarg.mul(0.75).add(klif.mul(0.24)).mul(v.prog.w));
    const wilgoc = zielenOazy(p, rzeka.mul(clamp(szorstkosc.mul(2).add(osyp).add(1), 0.52, 1.65)))
      .mul(odw(urwisko.mul(0.92)));
    const zielone = mix(vec3(0.103, 0.139, 0.032), vec3(0.018, 0.053, 0.024), smoothstep(0.03, 0.93, rejon));
    kolor.assign(mix(podloze, mix(skarpa, zielone, wilgoc), smoothstep(0, 0.13, p.x)));
    If(p.y.greaterThan(0).and(piksel.lessThan(0.26)), () => {
      const os = vec3(...ZMARSZCZKI.os);
      const faza = dot(v.delta, os).mul(TAU / ZMARSZCZKI.okres).add(u.wiatr.w).add(ton.mul(7)).add(mikro.mul(4));
      const fala = sin(faza).mul(p.y).mul(odw(smoothstep(0.045, 0.14, piksel))).toVar();
      const lokalna = vec3(dot(os, u.E), dot(os, u.N), dot(os, u.Z));
      normalna.assign(normalna.add(lokalna.sub(pion.mul(dot(lokalna, pion))).mul(fala.mul(0.147))).normalize());
      kolor.mulAssign(fala.mul(0.04).add(1));
    });
  });
  return kolor;
}
