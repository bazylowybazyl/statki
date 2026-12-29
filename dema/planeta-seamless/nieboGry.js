// Oś promienia w lokalnej ramie pod kamerą, wysokości w metrach.
// Z kosmosu widać przede wszystkim długą drogę styczną. Na wprost
// nad głową kolumna powietrza szybko maleje ze wzrostem wysokości.
import { If, dot, exp, float, length, max, min, mix, normalize, smoothstep, sqrt, vec3, vec4 } from 'three/tsl';
import { chmury3D } from './chmury.js';
import { barwaProfilu } from './profil.js';
import { PELNY_PRZELOT } from './przelot.js';

const odw = t => float(1).sub(t);
const H = 8150;
export const KRES_POSWIATY = H * 10;

export function nieboGry(p, tex, u, ray, atmosfera) {
  const wys = u.wys.add(u.baza).toVar();
  const dol = min(0,ray.z).toVar();
  // Odległość od osi do punktu stycznego. Różnica promieni zapisana
  // jako z²/(1+cos), by nie odejmować dwóch liczb rzędu milionów.
  const spadek = dol.pow2().div(length(ray.xy).add(1)).mul(wys.add(p.R));
  const h = max(0,wys.sub(spadek)).toVar();
  const pion = max(0,ray.z).toVar();
  const droga = float(1).div(sqrt(pion.pow2().add(0.0025))).mul(smoothstep(0,0.12,dol.negate()).add(1));
  const kolumna = exp(h.mul(-1/H)).mul(droga).toVar();
  const nad = normalize(vec3(0,0,1).sub(ray.mul(dol)).add(vec3(1e-6,0,0)));
  const slonce = dot(nad,u.sun).toVar();
  const dzien = smoothstep(-0.2,0.2,slonce);
  const alfa = odw(exp(kolumna.mul(mix(-0.39,-3.3,dzien)))).toVar();
  const limb = p.profil?.limb;
  const blekit = mix(barwaProfilu(limb?.cienki,[0.035,0.17,0.66]),barwaProfilu(limb?.gesty,[0.39,0.66,1.05]),smoothstep(0.14,9,kolumna));
  const brzeg = mix(vec3(0.003,0.009,0.017),mix(barwaProfilu(limb?.zachod,[0.91,0.31,0.12]),blekit,smoothstep(-0.05,0.24,slonce)),dzien);
  const tlo = mix(atmosfera(ray,u),brzeg,smoothstep(2500,32000,wys));
  const kolor = tlo.mul(alfa).toVar(), przez = float(1).toVar();
  If(wys.lessThan(tex.globus?.koniec ?? PELNY_PRZELOT), () => {
    const chmury = chmury3D(tex, u.doChmur, u.promienChmur, ray, float(p.R*0.01), kolor, false, przez);
    const dal = tex.przelot?.waga ?? float(0);
    kolor.assign(mix(chmury,kolor,dal));
    przez.assign(mix(przez,1,dal));
  });
  // Premultiplikacja po stronie shadera. Niebo i gwiazdy z panoramy gry
  // prześwitują tylko przez tę część promienia, której nic nie zasłoniło.
  // Przy tarczy promień bezpośredni tłumi powietrze na drodze do Słońca.
  // Rozproszone tło zasłania gwiazdy, ale tarcza może świecić przez wyrwę.
  // W obu przypadkach przepuszczalność chmury jest dokładnie ta z marszu.
  const kuSloncu = smoothstep(0.9983,0.9998,dot(ray,u.sun));
  const gwiazdy = odw(alfa).mul(odw(smoothstep(0.18, 0.86, kolumna.mul(dzien))));
  let transmisja = mix(gwiazdy,exp(kolumna.mul(-0.2)),kuSloncu);
  // Miasto liczy noc światłem księżyca, dla którego powietrze jest dzienne i nie przepuszcza gwiazd. `gwiazdyNoca` 0…1 otwiera je
  // znad horyzontu, a zasłaniają tylko chmury. Gra tego uniformu nie ma.
  if (u.gwiazdyNoca) transmisja = max(transmisja,u.gwiazdyNoca.mul(smoothstep(0,0.07,ray.z)));
  return vec4(kolor,odw(transmisja.mul(przez)));
}

// Zasięg fragmentów nad horyzontem. Gdy planeta wypełnia ekran, nie
// wysyłamy siatki nieba. Odległą poświatę ograniczamy do rzutu kuli.
export function kadrNieba(out, kamera, R, h) {
  out.set(1,1,0,0);
  if (h < PELNY_PRZELOT) return true;
  const r = R+h;
  const M = kamera.matrixWorld.elements, P = kamera.projectionMatrix.elements;
  const z = M[10], kat = Math.acos(Math.min(1,Math.max(-1,z)));
  const pol = Math.atan(Math.sqrt(1/P[0]**2 + 1/P[5]**2));
  if (kat+pol < Math.asin((R-6000)/r)) return false;
  const a = (R+KRES_POSWIATY)/r;
  if (kat-pol > Math.asin(a)) return false;
  if (z <= a + 0.0001) return true;
  // Rzut dwóch stycznych do koła w płaszczyznach XZ i YZ.
  const x = -M[2], y = -M[6], d = (z-a)*(z+a);
  const rx = P[0]*a*Math.sqrt(x*x+d)/d, ry = P[5]*a*Math.sqrt(y*y+d)/d;
  // P[8] i P[9] to przesunięcie kadru (`setViewOffset`): mapa lądowania odsuwa glob od panelu. W grze są zerem.
  out.set(rx,ry,P[0]*x*z/d-P[8],P[5]*y*z/d-P[9]);
  return true;
}
