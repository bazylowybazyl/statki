// Twardy ląd niezależny od opcjonalnych ścian portu oraz od aktualnie wczytanej planety.
// Grunt planetarny ma tylko jedno dno i mierzy wysokość od środka kuli. Tutaj jeden
// przekrój ma cztery strony, każda może zatrzymać także burtę lub dach okrętu.
import { ladKonstrukcji } from '../../game/ringSzeroki/ladKonstrukcji.js';
import { GRODZ_Z } from '../../game/ringSzeroki/konstrukcja.js';
import { konstrukcjaRingu } from './konstrukcjaRingu.js';
import { DOL, GORA, LICO, PLECY } from '../../game/ringSzeroki/wymiary.js';

// teren.js: za 35. kilometrem od dolnej krawędzi udział gór jest zerowy,
// a wysokość wzgórz nie przekracza 1980 m. Granie dochodzą do 7970 m.
const KONIEC_GOR = 35000, KROK_GRANI = 100;
// Dolna krawędź lądu: grodź konstrukcji. To, co stoi niżej (dolna ściana), zatrzymuje `konstrukcjaRingu.js`.
const SPOD = GRODZ_Z - DOL;

export function gruntLadu(k) {
  if (!k) return null;
  const L = ladKonstrukcji(k), q = {}, r = L.r;
  const luk = new Float64Array(1), gl = new Float64Array(1), wys = new Float64Array(4);
  // Wysokość lądu w (luk[0], gl[0]) → wys[nr]. Liczby idą tablicami, bo V8 pakuje ułamki w argumentach i wynikach funkcji.
  function wysokosc(nr) { wys[nr] = L.probkaT(L.przekrojT(luk), gl, q).h; }
  // Odstęp liczony po osi danej ściany. Dodatni w przestrzeni, zero na powierzchni.
  function odstep(s, bok, z) {
    const p = L.przekroj(s), d = z - DOL;
    const g = L.probka(p, Math.max(0, Math.min(d, p.do)), q).h;
    return Math.max(LICO - g - bok, bok - PLECY, SPOD - d, d - p.do);
  }

  function kontakt(ok) {
    const m = ok.model, b = m.bodies[0], a = b.pos, v = b.vel;
    if (b.dead || a.z > GORA + b.radius || a.z < DOL - b.radius) return false;
    const gory = a.z - b.radius < DOL + KONIEC_GOR;
    const x = a.x - k.x, y = a.y - k.y, rho2 = x*x + y*y;
    const od = r + LICO - (gory ? 8000 : 2000) - b.radius, doR = r + PLECY + b.radius;
    if (rho2 > doR*doR || rho2 < od*od) return false;

    // Na stromym zboczu grań mieści się między przekrojami dużego okrętu.
    // Dzielimy tylko tam i zawsze zachowujemy pierwotne punkty podparcia.
    // Przy przechyle skała może dosięgnąć również ściany bocznej pudła.
    const R = m.D._refreshRot(b), ob = ok.d.obrys;
    const gran = gory && rho2 <= (r + LICO + b.radius)**2;
    const podzialX = gran ? 6 * Math.max(1, Math.ceil((ob.x1 - ob.x0)/(6*KROK_GRANI))) : 6;
    const podzialY = gran ? 2 * Math.max(1, Math.ceil((ob.y1 - ob.y0)/(2*KROK_GRANI))) : 2;
    const podzialZ = gran ? Math.max(1, Math.ceil((ob.z1 - ob.z0)/KROK_GRANI)) : 1;
    let wbicie = 0, strona = 0, s = 0, d = 0;
    for (let i = 0; i <= podzialX; i++) {
      const px = ob.x0 + (ob.x1 - ob.x0)*i/podzialX;
      for (let j = 0; j <= podzialY; j++) {
        const py = ob.y0 + (ob.y1 - ob.y0)*j/podzialY;
        const n = i === 0 || i === podzialX || j === 0 || j === podzialY ? podzialZ : 1;
        for (let l = 0; l <= n; l++) {
          const pz = l === n ? ob.z1 : ob.z0 + (ob.z1 - ob.z0)*l/n;
          const X = x + R[0]*px + R[1]*py + R[2]*pz, Y = y + R[3]*px + R[4]*py + R[5]*pz;
          const D = a.z + R[6]*px + R[7]*py + R[8]*pz - DOL, B = Math.sqrt(X*X + Y*Y) - r;
          if (D <= SPOD + wbicie || D >= GORA - DOL - wbicie || B >= PLECY - wbicie) continue;
          if (B <= LICO - (D < KONIEC_GOR ? 8000 : 2000) + wbicie) continue;
          const S = r * (L.kat - Math.atan2(Y, X));
          luk[0] = S;
          const p = L.przekrojT(luk);
          if (D >= p.do - wbicie) continue;
          gl[0] = D;
          const w = B - LICO + L.probkaT(p, gl, q).h;
          if (w <= wbicie) continue;
          wbicie = Math.min(w, PLECY - B, D - SPOD, p.do - D);
          strona = wbicie === w ? 0 : wbicie === PLECY - B ? 1 : wbicie === D - SPOD ? 2 : 3;
          s = S; d = D;
        }
      }
    }
    if (!wbicie) return false;
    const rho = Math.sqrt(rho2), c = x/rho, t = y/rho;
    let nx = 0, ny = 0, nz = 0;
    if (strona === 0) {
      // Odsuwamy po promieniu, ale prędkość tracimy tylko w kierunku normalnej stoku.
      a.x -= c * wbicie; a.y -= t * wbicie;
      gl[0] = d;
      luk[0] = s + 16; wysokosc(0);
      luk[0] = s - 16; wysokosc(1);
      luk[0] = s;
      gl[0] = d - 16; wysokosc(2);
      gl[0] = d + 16; wysokosc(3);
      const ds = (wys[0] - wys[1])/32;
      nx = -c - t * ds; ny = -t + c * ds; nz = (wys[2] - wys[3])/32;
    } else if (strona === 1) {
      nx = c; ny = t; a.x += c * wbicie; a.y += t * wbicie;
    } else {
      nz = strona === 2 ? -1 : 1;
      a.z += nz * wbicie;
    }
    const vn = (v.x*nx + v.y*ny + v.z*nz) / (nx*nx + ny*ny + nz*nz);
    if (vn < 0) { v.x -= vn*nx; v.y -= vn*ny; v.z -= vn*nz; }
    b._hashTick = -1;
    return true;
  }
  const K = konstrukcjaRingu(k, L);
  function krok(sc, duch) {
    for (let i = 0; i < sc.okrety.length; i++) {
      const ok = sc.okrety[i];
      if (ok === duch) continue;
      kontakt(ok);
      K.kontakt(ok);
    }
  }
  return { odstep, krok, kontakt, konstrukcja: K };
}
