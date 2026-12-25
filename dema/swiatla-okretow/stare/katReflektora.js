// PODGLĄD ŚWIATEŁ OKRĘTÓW: zamrożona kopia dawnych świateł nowej gry (commit 4e9c945b) do porównania „nowe / stare” w
// dema/swiatla-okretow.html. Gra tego nie ładuje. Nie poprawiać; znika razem z wyborem „stare” po decyzji użytkownika.
// ============================================================
// NOWA GRA — KĄT REFLEKTORA DZIOBOWEGO (moduł czysty). Lampa siedzi na dziobie, więc kąty liczą się w ramie okrętu: `az` w lewo
// od dziobu, `el` w górę. Łuk ±60° i ograniczona prędkość obrotu (decyzja użytkownika 2026-11-11, dawny `PlayerSearchlight`);
// łuk w pionie doszedł z prawdziwą wysokością: cel bywa nad okrętem i pod nim.
// ============================================================
export const REFLEKTOR = Object.freeze({ luk: Math.PI / 3, lukPionu: 40 * Math.PI / 180, obrot: 2.6 });

const ogranicz = (v, m) => (v < -m ? -m : v > m ? m : v);

/**
 * Kąty do punktu odległego o (dx, dy, dz) od środka okrętu (osie fizyki); `R` — rama okrętu wierszami, `lampa` — jej miejsce
 * w ramie { x, y, z } (dziób superkapitału jest kilometr przed środkiem, więc kąt ze środka świeciłby obok celu). out = [az, el] w łuku.
 */
export function katyDoCelu(R, dx, dy, dz, lampa, out, T = REFLEKTOR) {
  const x = R[0] * dx + R[3] * dy + R[6] * dz - lampa.x, y = R[1] * dx + R[4] * dy + R[7] * dz - lampa.y, z = R[2] * dx + R[5] * dy + R[8] * dz - lampa.z;
  const w = Math.sqrt(x * x + y * y);
  if (!(w + Math.abs(z) > 1e-6)) { out[0] = 0; out[1] = 0; return out; }
  out[0] = ogranicz(Math.atan2(y, x), T.luk);
  out[1] = ogranicz(Math.atan2(z, w), T.lukPionu);
  return out;
}

/** Krok obrotu lampy ku (az, el): oba kąty razem, najwyżej `obrot` rad/s wzdłuż drogi. `stan` = { az, el }, zapis w miejscu. */
export function krokReflektora(stan, az, el, dt, T = REFLEKTOR) {
  const a = az - stan.az, e = el - stan.el, d = Math.sqrt(a * a + e * e), krok = T.obrot * (dt > 0 ? dt : 0);
  if (d <= krok || d < 1e-9) { stan.az = az; stan.el = el; } else { stan.az += a / d * krok; stan.el += e / d * krok; }
  return stan;
}

/**
 * Ile reflektory świecą przy tym stanie napędu (`fiz.napedStan`): w skoku 0, w ładowaniu gasną z postępem, poza tym 1.
 */
export function mocWNapedzie(naped) {
  const w = naped && naped.warp;
  if (!w) return 1;
  if (w.state === 'active') return 0;
  if (w.state !== 'charging') return 1;
  return 1 - Math.min(1, Math.max(0, (Number(w.charge) || 0) / Math.max(1e-3, Number(w.chargeTime) || 0)));
}
