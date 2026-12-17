// Perspektywa gry. Oko przenosimy do układu fizyki raz na klatkę, przed odjęciem początku instancji.
// Każda wieża ma własną kulę, także po oderwaniu płyty od okrętu.
export class KadrWiez {
  ustaw(cam, poczatek) {
    this.cam = cam;
    this.x = cam.position.x - poczatek.x;
    this.y = cam.position.y - poczatek.y;
    this.z = cam.position.z - poczatek.z;
    this.f = cam.pxNaJednostke * cam.odleglosc;
    this.ty = cam.viewH / (2 * this.f);
    this.tx = this.ty * cam.aspect;
    // Długości normalnych płaszczyzn bocznych. Przy krawędzi kadru zostaje cała wystająca lufa.
    this.rx = Math.sqrt(1 + this.tx * this.tx);
    this.ry = Math.sqrt(1 + this.ty * this.ty);
  }

  /** Długość modelu w px CSS na głębokości mocowania, -1 gdy cała kula jest poza kadrem. */
  piksele(p, promien, dlugosc) {
    const x = p[0] - this.x, y = p[1] - this.y, z = p[2] - this.z;
    const c = this.cam, F = c.przod, R = c.prawo, U = c.gora;
    const g = x * F[0] + y * F[1] + z * F[2];
    if (g + promien < c.near || g - promien > c.far ||
        Math.abs(x * R[0] + y * R[1] + z * R[2]) > g * this.tx + promien * this.rx ||
        Math.abs(x * U[0] + y * U[1] + z * U[2]) > g * this.ty + promien * this.ry) return -1;
    return dlugosc * this.f / Math.max(g, c.near);
  }
}

// -1 = pierwszy wybór, 0 = pełna, 1 = uproszczona, 2 = za mała.
// Histereza przy obu progach. Modele z Blendera mają dokładniejszy LOD 1 niż bryły małych działek.
export function lodWiezy(px, poprzedni, prog) {
  if (px < (poprzedni === 2 ? 3.5 : 3)) return 2;
  return px < prog * (poprzedni === 0 ? 0.9 : poprzedni === 1 ? 1.1 : 1) ? 1 : 0;
}
