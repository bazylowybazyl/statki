// Twardy ląd niezależny od opcjonalnych ścian portu oraz od aktualnie wczytanej planety.
// Grunt planetarny ma tylko jedno dno i mierzy wysokość od środka kuli. Tutaj jeden
// przekrój ma cztery strony, każda może zatrzymać także burtę lub dach okrętu.
import { utworzLad } from '../../game/ringSzeroki/teren.js';
import { DOL, GORA, LICO, PLECY } from '../../game/ringSzeroki/wymiary.js';
import { jestMapaLadu } from '../../game/ringSzeroki/mapa.js';

// Najwyższa grań lądu. Obrys dzielimy gęściej tylko nad stromym terenem.
const NAJWYZEJ = 8200, KROK_GRANI = 100, STROMO = .03;

export function gruntLadu(k) {
  if (!k) return null;
  const L = utworzLad(k), q = {}, Z = { h: 0, gora: 0, spad: 0 }, r = L.r;
  const luk = new Float64Array(1);
  function h(s, d) {
    luk[0] = s;
    return L.probka(L.przekrojT(luk), d, q).h;
  }
  // Odstęp liczony po osi danej ściany. Dodatni w przestrzeni, zero na powierzchni.
  function odstep(s, bok, z) {
    const p = L.przekroj(s), d = z - DOL;
    const g = L.probka(p, Math.max(0, Math.min(d, p.do)), q).h;
    return Math.max(LICO - g - bok, bok - PLECY, -d, d - p.do);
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
    L.zarys(ps, Math.max(0, Math.min(ps.do, a.z - DOL)), Z);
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
          if (D <= wbicie || D >= GORA - DOL - wbicie || B >= PLECY - wbicie) continue;
          if (B <= LICO - NAJWYZEJ + wbicie) continue;
          const S = r * (L.kat - Math.atan2(Y, X)), p = L.przekroj(S);
          if (D >= p.do - wbicie || B - LICO + L.zarys(p, D, Z).gora <= wbicie) continue;
          const w = B - LICO + L.probka(p, D, q).h;
          if (w <= wbicie) continue;
          wbicie = Math.min(w, PLECY - B, D, p.do - D);
          strona = wbicie === w ? 0 : wbicie === PLECY - B ? 1 : wbicie === D ? 2 : 3;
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
      const ds = (h(s + 16, d) - h(s - 16, d))/32;
      nx = -c - t * ds; ny = -t + c * ds; nz = (h(s, d - 16) - h(s, d + 16))/32;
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
  function krok(sc, duch) {
    for (let i = 0; i < sc.okrety.length; i++) {
      const ok = sc.okrety[i];
      if (ok !== duch) kontakt(ok);
    }
  }
  return { odstep, krok, kontakt };
}
