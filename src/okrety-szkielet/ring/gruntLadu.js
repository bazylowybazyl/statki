// Twardy ląd niezależny od opcjonalnych ścian portu oraz od aktualnie wczytanej planety.
// Grunt planetarny ma tylko jedno dno i mierzy wysokość od środka kuli. Tutaj jeden
// przekrój ma cztery strony, każda może zatrzymać także burtę lub dach okrętu.
import { Q_SCIANA, Q_STAN, utworzLad } from '../../game/ringSzeroki/teren.js';
import { GRODZ_Z } from '../../game/ringSzeroki/konstrukcja.js';
import { konstrukcjaRingu } from './konstrukcjaRingu.js';
import { DOL, GORA, LICO, PLECY } from '../../game/ringSzeroki/wymiary.js';
import { jestMapaLadu } from '../../game/ringSzeroki/mapa.js';
import { filaryLadu } from './filaryLadu.js';
import { SKARPA } from '../../game/ringSzeroki/doki.js';

// Najwyższa grań lądu. Obrys dzielimy gęściej tylko nad stromym terenem.
const NAJWYZEJ = 8200, KROK_GRANI = 100, STROMO = .03;
// Dolna krawędź lądu: grodź konstrukcji. To, co stoi niżej (dolna ściana), zatrzymuje `konstrukcjaRingu.js`.
const SPOD = GRODZ_Z - DOL;

export function gruntLadu(k) {
  if (!k) return null;
  const L = utworzLad(k), q = {}, Z = { h: 0, gora: 0, spad: 0 }, r = L.r;
  const luk = new Float64Array(1);
  // Pomiar w miejscu z bufora [s, d], wynik w q.h: liczby idą bez pakowania na stertę.
  const gdzie = new Float64Array(2);
  function zmierz() {
    luk[0] = gdzie[0];
    const p = L.przekrojT(luk);
    L.q[0] = gdzie[1];
    L.probkaT(p, q, 0);
  }
  // Odstęp liczony po osi danej ściany. Dodatni w przestrzeni, zero na powierzchni.
  function odstep(s, bok, z) {
    const p = L.przekroj(s), d = z - DOL;
    const g = L.probka(p, Math.max(0, Math.min(d, p.do)), q).h;
    return Math.max(LICO - g - bok, bok - PLECY, SPOD - d, d - p.do);
  }

  function kontakt(ok) {
    const m = ok.model, b = m.bodies[0], a = b.pos, v = b.vel;
    if (b.dead || a.z > GORA + b.radius || a.z < DOL - b.radius) return false;
    const x = a.x - k.x, y = a.y - k.y, rho2 = x*x + y*y;
    const od = r + LICO - NAJWYZEJ - b.radius, doR = r + PLECY + b.radius;
    // Zanim strona wczyta mapę lądu, okręt stoi jeszcze pod kurtyną.
    if (rho2 > doR*doR || rho2 < od*od || !jestMapaLadu()) return false;
    luk[0] = r * (L.kat - Math.atan2(y, x));
    const ps = L.przekrojT(luk);
    L.q[0] = Math.max(0, Math.min(ps.do, a.z - DOL));
    L.zarysT(ps, Z);
    // Stromizna rośnie najwyżej tak, że w promieniu okrętu grunt nie podskoczy ponad ten zapas.
    if (r + LICO - Z.gora - b.radius * (2 + 2*Z.spad) > Math.sqrt(rho2) && Z.spad < .5) return false;
    const gory = Z.spad > STROMO;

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
          if (B <= LICO - NAJWYZEJ + wbicie) continue;
          const S = r * (L.kat - Math.atan2(Y, X));
          luk[0] = S;
          const p = L.przekrojT(luk);
          L.q[0] = D;
          if (D >= p.do - wbicie || B - LICO + L.zarysT(p, Z).gora <= wbicie) continue;
          L.q[0] = D;
          const w = B - LICO + L.probkaT(p, q, 0).h;
          if (w <= wbicie) continue;
          // Nabrzeże w dokach miasta wojskowego to pionowy mur. Burtę zatrzymuje pole ścian (`miastoZderzenia.js`), a grunt nie może wtedy wynieść okrętu na pokład.
          if (w > 40 && L.q[Q_STAN] > 1) { const za = D < 75000 ? D - L.q[Q_SCIANA] : L.q[Q_SCIANA] - D; if (za > -SKARPA && za < 500) continue; }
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
      gdzie[0] = s + 16; gdzie[1] = d; zmierz();
      let ds = q.h; gdzie[0] = s - 16; zmierz();
      ds = (ds - q.h)/32;
      gdzie[0] = s; gdzie[1] = d - 16; zmierz();
      let dz = q.h; gdzie[1] = d + 16; zmierz();
      dz = (dz - q.h)/32;
      nx = -c - t * ds; ny = -t + c * ds; nz = dz;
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
  const filar = filaryLadu(k, L), K = konstrukcjaRingu(k, L);
  function krok(sc, duch) {
    for (let i = 0; i < sc.okrety.length; i++) {
      const ok = sc.okrety[i];
      if (ok === duch) continue;
      filar(ok); kontakt(ok); K.kontakt(ok);
    }
  }
  return { odstep, krok, kontakt, filar, konstrukcja: K };
}
