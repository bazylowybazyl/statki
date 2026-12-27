// Filary toru głównego na lądzie ringu jako twarde bryły. Noga i ściąg to prostopadłościany w osiach obręczy (obwód, w głąb, wysokość),
// okręt to pudło obrysu w swoim obrocie. Osie rozdzielające działają też wtedy, gdy noga jest węższa niż odstęp punktów kadłuba.
import { DOL, LICO } from '../../game/ringSzeroki/wymiary.js';
import { jestMapaLadu } from '../../game/ringSzeroki/mapa.js';
import { FILARY, NOGA, SCIAGI, WYS_KILA, filary, odsuniecieNogi, wymiarNogi } from '../../game/ringSzeroki/podpory.js';

export function filaryLadu(k, L) {
  const r = L.r, U = new Float64Array(9), H = new Float64Array(3), O = new Float64Array(3), W = new Float64Array(4), C = new Float64Array(3), B = new Float64Array(3);
  let lista = null;

  /** Pudło o środku C i półwymiarach B (obwód, w głąb, wysokość) wobec okrętu w O. Najpłytsze wejście trafia do W: [głębokość, kierunek]. */
  function pudlo() {
    const ds = O[0] - C[0], dd = O[1] - C[1], dh = O[2] - C[2];
    let naj = Infinity, ns = 0, nd = 0, nh = 0;
    // Trzy osie pudła, potem trzy boki okrętu w rzucie poziomym.
    for (let i = 0; i < 6; i++) {
      let a = i === 0 ? 1 : 0, b = i === 1 ? 1 : 0; const c = i === 2 ? 1 : 0;
      if (i > 2) { a = -U[3*(i - 3) + 1]; b = U[3*(i - 3)]; const l = Math.sqrt(a*a + b*b); if (l < .05) continue; a /= l; b /= l; }
      let zas = B[0]*Math.abs(a) + B[1]*Math.abs(b) + B[2]*c;
      for (let j = 0; j < 3; j++) zas += H[j] * Math.abs(U[3*j]*a + U[3*j + 1]*b + U[3*j + 2]*c);
      const od = ds*a + dd*b + dh*c, w = zas - Math.abs(od);
      if (w <= 0) return;
      if (w < naj) { const z = od < 0 ? -1 : 1; naj = w; ns = a*z; nd = b*z; nh = c*z; }
    }
    if (naj > W[0]) { W[0] = naj; W[1] = ns; W[2] = nd; W[3] = nh; }
  }

  return function filar(ok) {
    const m = ok.model, b = m.bodies[0], a = b.pos, v = b.vel, d = a.z - DOL;
    if (b.dead || Math.abs(d - (-75000 - DOL)) > b.radius + 1200 || !jestMapaLadu()) return false;
    const x = a.x - k.x, y = a.y - k.y, kat = Math.atan2(y, x), s = ((r*(L.kat - kat)) % L.obwod + L.obwod) % L.obwod;
    const nr = Math.round((s - FILARY.od)/FILARY.krok);
    if (nr < 0 || Math.abs(s - FILARY.od - nr*FILARY.krok) > b.radius + NOGA.rozstawDol + 600) return false;
    lista ??= filary(L);
    if (nr >= lista.length) return false;
    const F = lista[nr], rho = Math.sqrt(x*x + y*y), h = LICO - (rho - r);
    if (h - b.radius > WYS_KILA || h + b.radius < F.grunt) return false;
    // Osie okrętu w osiach obręczy: +s maleje z kątem, wysokość rośnie ku środkowi.
    const R = m.D._refreshRot(b), ob = ok.d.obrys, c = x/rho, t = y/rho;
    H[0] = (ob.x1 - ob.x0)/2; H[1] = (ob.y1 - ob.y0)/2; H[2] = (ob.z1 - ob.z0)/2;
    const mx = (ob.x0 + ob.x1)/2, my = (ob.y0 + ob.y1)/2, mz = (ob.z0 + ob.z1)/2;
    O[0] = s - F.s; O[1] = d - F.d; O[2] = h;
    for (let j = 0; j < 3; j++) {
      U[3*j] = R[j]*t - R[3 + j]*c; U[3*j + 1] = R[6 + j]; U[3*j + 2] = -(R[j]*c + R[3 + j]*t);
      const q = j === 0 ? mx : j === 1 ? my : mz;
      O[0] += U[3*j]*q; O[1] += U[3*j + 1]*q; O[2] += U[3*j + 2]*q;
    }
    W[0] = 0;
    const cala = WYS_KILA - F.grunt, u = Math.min(1, Math.max(0, (O[2] - F.grunt)/cala));
    for (let zn = -1; zn < 2; zn += 2) {
      C[0] = zn*odsuniecieNogi(u); C[1] = 0; C[2] = F.grunt + cala/2;
      B[0] = wymiarNogi(u, 0); B[1] = wymiarNogi(u, 1); B[2] = cala/2;
      pudlo();
    }
    for (let i = 0; i < SCIAGI.length; i++) {
      const q = SCIAGI[i][0];
      C[0] = 0; C[1] = 0; C[2] = F.grunt + cala*q;
      B[0] = odsuniecieNogi(q); B[1] = wymiarNogi(q, 1)*SCIAGI[i][2]; B[2] = SCIAGI[i][1]*.75;
      pudlo();
    }
    if (!(W[0] > 0)) return false;
    // Z osi obręczy z powrotem do świata.
    const nx = W[1]*t - W[3]*c, ny = -W[1]*c - W[3]*t, nz = W[2];
    a.x += nx*W[0]; a.y += ny*W[0]; a.z += nz*W[0];
    const vn = v.x*nx + v.y*ny + v.z*nz;
    if (vn < 0) { v.x -= vn*nx; v.y -= vn*ny; v.z -= vn*nz; }
    b._hashTick = -1;
    return true;
  };
}
