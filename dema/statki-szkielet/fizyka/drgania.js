// Demo „okręt na szkielecie z płytami” — SPRĘŻYSTOŚĆ KADŁUBA jako POSTACIE DRGAŃ (moduł czysty: bez three i DOM).
//
// 12-09, użytkownik: „skąd wynika fakt, że wszystko jest bardzo sztywne… czemu nie mamy sprężystości?”. W silniku belek
// poniżej granicy zgniotu węzły nie ruszają się wcale (impuls styku idzie w sztywną bryłę), a ponad nią prawo zgniotu
// przesuwa węzły PLASTYCZNIE (bez prędkości); węzeł, który się uspokoi, „wypieka” długości swoich belek (`_bakeRest`),
// a tłumienie węzłów to 0,12 na krok. Próba zakresu sprężystego belek w obszarze aktywnym (bez wypiekania, tłumienie 0,02,
// węzły z napiętymi belkami wracają do obszaru — `.tmp/szkielet-opt/sprez-a.mjs`) dawała wgniecenie PEŁZNĄCE zamiast
// powrotu (30 j/s: 5,7 → 7,9 j., 80 j/s: 27 → 36 j.), więcej zerwanych belek i krok droższy o 15–35%.
// Tu: ugięcie CAŁEGO kadłuba — trzy postacie (zginanie w pionie i w poziomie: kształt ξ² − 1/3 wzdłuż osi x kadłuba, węzły
// drgań w ±0,58 półdługości; skręcanie wokół osi x: kąt ∝ ξ), każda to tłumiony oscylator pobudzany impulsami styku
// (siła uogólniona = impuls · kształt postaci w punkcie styku). Postacie są TYLKO OBRAZEM (płyty i bryły belek w shaderze):
// fizyka, styk i kształt okrętu w locie bez zmian. Krok dokładny (rozwiązanie oscylatora tłumionego na kroku) — energia nie
// rośnie. Powrót: obwiednia e^(−ζωt) < 5% po 1 s.

export const STROJ_DRGAN = Object.freeze({
  f: [1.6, 1.4, 2.2],      // częstotliwości postaci [Hz]: zginanie pionowe, poziome, skręcanie
  zeta: 0.4,               // tłumienie względne (ζω · 1 s ≥ 3,5 dla f ≥ 1,4 Hz → obwiednia ~3% po 1 s)
  wzmocnienie: 8,          // prędkość postaci [j/s] na prędkość sztywną z impulsu [j/s] (· kształt / twardość)
  maksUdzial: 0.05,        // sufit ugięcia końca kadłuba: udział półdługości
  maksKata: 0.04           // sufit skręcenia końca [rad]
});

/** Krok dokładny oscylatora q'' + 2ζω q' + ω² q = 0 o dt (podkrytyczny): macierz 2 × 2 [q, v] ← A [q, v]. */
export function macierzKroku(omega, zeta, dt) {
  const wd = omega * Math.sqrt(1 - zeta * zeta), e = Math.exp(-zeta * omega * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt);
  const a = zeta * omega;
  return [e * (c + a / wd * s), e * s / wd, -e * omega * omega / wd * s, e * (c - a / wd * s)];
}

export class DrganiaKadluba {
  /**
   * @param obrys  obrys modelu (rama M: x0…x1 wzdłuż kadłuba, y, z)
   * @param masa   masa okrętu
   * @param twardosc  twardość okrętu (rejestr — twardszy ugina się mniej)
   */
  constructor(obrys, masa, twardosc = 1, dt = 1 / 60) {
    this.xc = (obrys.x0 + obrys.x1) / 2; this.L = Math.max(1, (obrys.x1 - obrys.x0) / 2);
    this.yc = (obrys.y0 + obrys.y1) / 2; this.zc = (obrys.z0 + obrys.z1) / 2;
    this.R = Math.max(1, Math.hypot((obrys.y1 - obrys.y0) / 2, (obrys.z1 - obrys.z0) / 2));
    this.masa = masa; this.twardosc = twardosc;
    this.q = new Float64Array(3); this.v = new Float64Array(3); this.qPoprz = new Float64Array(3);
    this.omega = STROJ_DRGAN.f.map((f) => 2 * Math.PI * f);
    this.A = this.omega.map((w) => macierzKroku(w, STROJ_DRGAN.zeta, dt));
    this.maks = [STROJ_DRGAN.maksUdzial * this.L, STROJ_DRGAN.maksUdzial * this.L, STROJ_DRGAN.maksKata];
    this.licz = { impulsy: 0 };
  }
  /** Kształt zginania w punkcie x (rama M): ξ² − 1/3, ξ = (x − środek) / półdługość. */
  ksztalt(x) { const xi = Math.max(-1, Math.min(1, (x - this.xc) / this.L)); return xi * xi - 1 / 3; }
  /**
   * Impuls styku w punkcie (rama M) — j w ramie M. Prędkość sztywna z impulsu (j / masa) przez kształt postaci w punkcie
   * → skok prędkości postaci (zginanie: składowe z i y impulsu; skręcanie: moment wokół osi x / promień przekroju).
   */
  impuls(x, y, z, jx, jy, jz) {
    const k = STROJ_DRGAN.wzmocnienie / (this.masa * this.twardosc), fi = this.ksztalt(x);
    const xi = Math.max(-1, Math.min(1, (x - this.xc) / this.L));
    this.v[0] += k * jz * fi;
    this.v[1] += k * jy * fi;
    this.v[2] += k * ((y - this.yc) * jz - (z - this.zc) * jy) / (this.R * this.R) * xi;
    this.licz.impulsy++;
  }
  /** Krok o dt (dokładny dla każdej postaci) z sufitem ugięcia. */
  krok() {
    for (let i = 0; i < 3; i++) {
      this.qPoprz[i] = this.q[i];
      const A = this.A[i], q = this.q[i], v = this.v[i];
      let nq = A[0] * q + A[1] * v, nv = A[2] * q + A[3] * v;
      // sufit: ugięcie końca (kształt w ξ = ±1 to 2/3) najwyżej maks; prędkość ku przekroczeniu zgaszona
      const lim = i < 2 ? this.maks[i] / (2 / 3) : this.maks[i];
      if (nq > lim) { nq = lim; if (nv > 0) nv = 0; } else if (nq < -lim) { nq = -lim; if (nv < 0) nv = 0; }
      this.q[i] = nq; this.v[i] = nv;
    }
  }
  /** Energia postaci (na masę modalną): ½ (v² + ω² q²) — suma. */
  energia() { let e = 0; for (let i = 0; i < 3; i++) e += 0.5 * (this.v[i] * this.v[i] + this.omega[i] * this.omega[i] * this.q[i] * this.q[i]); return e; }
  /** Obwiednia ugięcia [j.] (największa z postaci zginania w końcu kadłuba + skręcenie × promień). */
  amplituda() {
    let a = 0;
    for (let i = 0; i < 3; i++) { const env = Math.sqrt(this.q[i] * this.q[i] + (this.v[i] / this.omega[i]) ** 2) * (i < 2 ? 2 / 3 : this.R); if (env > a) a = env; }
    return a;
  }
  zeruj() { this.q.fill(0); this.v.fill(0); this.qPoprz.fill(0); }
}
