// Powrót fali działa wyłącznie na swobodne odłamki. Ten sam zegar i tor ma powłoka DIST.
// Czasy względem zapłonu (plazma i Supernova po implozji), promień w wielokrotnościach kuli.
export const POWROT = Object.freeze({
  atom: Object.freeze({ powrotOd: 0.94, powrotDo: 1.68, promien: 3.1, kula: 290 }),
  plazma: Object.freeze({ powrotOd: 0.64, powrotDo: 1.12, promien: 2.85 }),
  supernova: Object.freeze({ powrotOd: 2.6, powrotDo: 4.7, promien: 3.85, kula: 1500 }),
  reaktor: Object.freeze({ powrotOd: 0.56, powrotDo: 1.08, promien: 4.1, size: 0.17, sizeMax: 240 })
});

export function promienPowrotu(R, u) { return R * (1 - u * u); }

// Każda aktywna fala ma swój bit, zatem odbicie od wraku nie wywoła drugiego impulsu.
// Pula pokrywa jednocześnie 24 bomby i 8 rdzeni. Reset świata kasuje oczekujące powroty.
export class PowrotyFal {
  constructor() {
    this.fale = Array.from({ length: 32 }, (_, i) => ({ bit: 1 << i, x: 0, y: 0, z: 0, R: 0, od: 0, do: 0, u: 0 }));
    this.n = 0;
  }

  dodaj(p, t, x, y, z, kula) {
    if (this.n === this.fale.length) return;
    const f = this.fale[this.n++];
    f.x = x; f.y = y; f.z = z; f.R = kula * p.promien;
    f.od = t + p.powrotOd; f.do = t + p.powrotDo; f.u = 0;
  }

  krok(okrety, t) {
    for (let i = this.n - 1; i >= 0; i--) {
      const f = this.fale[i];
      if (t <= f.od) continue;
      const u = Math.min(1, (t - f.od) / (f.do - f.od));
      const r0 = promienPowrotu(f.R, f.u), r1 = promienPowrotu(f.R, u);
      for (let j = 0; j < okrety.length; j++) {
        const st = okrety[j].stan;
        if (st.wolne.length) st.powrotFali(f, t, (u - f.u) * (f.do - f.od), r0, r1);
      }
      f.u = u;
      if (u === 1) { this.fale[i] = this.fale[--this.n]; this.fale[this.n] = f; }
    }
  }
}
