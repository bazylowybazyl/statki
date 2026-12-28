// KONSTRUKCJA RINGU TWARDA DLA OKRĘTÓW: dolna ściana, plecy, klamry, kolumny z wieżami, brama odnogi. Ten sam sposób co ląd obok (`gruntLadu.js`):
// punkty pudła okrętu, najgłębszy z nich wypycha kadłub wzdłuż normalnej bryły i zabiera prędkość w jej stronę. Tani, gdy okręt jest daleko: jeden odczyt pola.
import { poleKonstrukcji } from '../../game/ringSzeroki/konstrukcjaZderzenia.js';

const KROK_PUNKTOW = 260, PROBA = 40;

/** `ziemia` — ciało z ringiem { x, y } w osiach fizyki (może się przesunąć), `k` — { r, kat } obręczy. */
export function konstrukcjaRingu(ziemia, k) {
  const G = poleKonstrukcji(k), Q = new Float64Array(4), naj = new Float64Array(5);
  function kontakt(ok) {
    const m = ok.model, b = m.bodies[0], a = b.pos, v = b.vel; if (b.dead || a.z > 14000 + b.radius || a.z < -168000 - b.radius) return false; const x = a.x - ziemia.x, y = a.y - ziemia.y, rho = Math.sqrt(x * x + y * y);
    if (rho < k.r - 54000 - b.radius || rho > k.r + 32000 + b.radius) return false; const s0 = (k.kat - Math.atan2(y, x)) * k.r; Q[0] = s0; Q[1] = rho - k.r; Q[2] = a.z; G.odstepT(Q); if (Q[3] > b.radius) return false;
    const R = m.D._refreshRot(b), ob = ok.d.obrys, nx = Math.max(6, Math.ceil((ob.x1 - ob.x0) / KROK_PUNKTOW)), ny = Math.max(2, Math.ceil((ob.y1 - ob.y0) / KROK_PUNKTOW)), nz = Math.max(1, Math.ceil((ob.z1 - ob.z0) / KROK_PUNKTOW)); naj[0] = 0;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) for (let l = 0; l <= nz; l++) {
      if (i > 0 && i < nx && j > 0 && j < ny && l > 0 && l < nz) continue; const px = ob.x0 + (ob.x1 - ob.x0) * i / nx, py = ob.y0 + (ob.y1 - ob.y0) * j / ny, pz = ob.z0 + (ob.z1 - ob.z0) * l / nz, X = x + R[0] * px + R[1] * py + R[2] * pz, Y = y + R[3] * px + R[4] * py + R[5] * pz;
      Q[0] = (k.kat - Math.atan2(Y, X)) * k.r; Q[1] = Math.sqrt(X * X + Y * Y) - k.r; Q[2] = a.z + R[6] * px + R[7] * py + R[8] * pz; const s = Q[0], bok = Q[1], z = Q[2]; G.odstepT(Q); if (Q[3] < naj[0]) { naj[0] = Q[3]; naj[1] = s; naj[2] = bok; naj[3] = z; }
    }
    if (!(naj[0] < -.05)) return false;      // kadłub oparty o ścianę zostaje w spokoju
    const s = naj[1], bok = naj[2], z = naj[3];
    // normalna: różnice pola wokół najgłębszego punktu, w osiach (droga, bok, z)
    Q[0] = s + PROBA; Q[1] = bok; Q[2] = z; G.odstepT(Q); let ns = Q[3]; Q[0] = s - PROBA; G.odstepT(Q); ns -= Q[3]; Q[0] = s; Q[1] = bok + PROBA; G.odstepT(Q); let nb = Q[3]; Q[1] = bok - PROBA; G.odstepT(Q); nb -= Q[3]; Q[1] = bok; Q[2] = z + PROBA; G.odstepT(Q); let nz_ = Q[3]; Q[2] = z - PROBA; G.odstepT(Q); nz_ -= Q[3];
    let d = Math.sqrt(ns * ns + nb * nb + nz_ * nz_); if (!(d > 1e-6)) { ns = 0; nb = bok < -1300 ? -1 : 1; nz_ = 0; d = 1; } ns /= d; nb /= d; nz_ /= d; const kat = k.kat - s / k.r, c = Math.cos(kat), t = Math.sin(kat), Nx = c * nb + t * ns, Ny = t * nb - c * ns, g = -naj[0];
    a.x += Nx * g; a.y += Ny * g; a.z += nz_ * g; const vn = v.x * Nx + v.y * Ny + v.z * nz_; if (vn < 0) { v.x -= vn * Nx; v.y -= vn * Ny; v.z -= vn * nz_; } b._hashTick = -1; return true;
  }
  return { kontakt, pole: G };
}
