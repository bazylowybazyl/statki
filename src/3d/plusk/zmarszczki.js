// Jedna para tekstur dla wszystkich planet. Pola zakotwiczone w ramie planety,
// więc przestawienie kamery ani początku pul efektów nie rusza już biegnącej fali.
import { Matrix4, Vector3, Vector4 } from 'three/webgpu';
import { ensureHalfRoundingProbe } from '../tsl/zapisF16.js';
import { BOK, OCZKO, POLA, IMPULSY, HZ, obrazZmarszczek, zmarszczkiTSL } from './zmarszczkiTSL.js';

const ZASIEG = BOK * OCZKO * 0.29, ZYCIE = 9, MAKS_KROKOW = 5;
const osZ = new Vector3(0, 0, 1), osY = new Vector3(0, 1, 0);
const pole = () => ({
  o: new Vector3(), a: new Vector3(), b: new Vector3(), do: -Infinity, nowe: true,
  n: 0, trafienie: -Infinity, impulsy: Array.from({ length: IMPULSY }, () => new Vector4())
});

export class Zmarszczki {
  constructor(core) {
    this.gpu = zmarszczkiTSL();
    this.kod = obrazZmarszczek(this.gpu.A);
    this.pola = Array.from({ length: POLA }, pole);
    this.v = new Vector3();
    this.D = new Matrix4();
    this.wl = this.widoczne = true;
    this.stat = { pola: 0, kroki: 0, strzaly: 0, odlamki: 0, dysze: 0, pominiete: 0 };
    this.reset();
    core.addFxStep({ name: 'Woda — krótkie fale',
      warm: ({ renderer }) => {
        ensureHalfRoundingProbe(renderer);
        renderer.compute(this.gpu.kroki, 64);
      },
      update: ({ renderer }) => this.krok(renderer) });
  }

  reset() {
    this.t = this.tick = NaN;
    this.teren = null;
    this.stat.pola = this.kod.ile.value = 0;
    for (const p of this.pola) { p.n = 0; p.do = -Infinity; p.nowe = true; }
  }

  /** Punkt uderzenia w metrach od środka planety. W pobliżu źródła korzystają z tej samej siatki.
   * Gdy zabraknie miejsca, nie wymazuj fali z innego miejsca tej samej salwy. */
  impuls(x, y, z, r, sila, t, dysza = false) {
    if (!this.wl || !(sila > 0)) return false;
    let cel = null, najstarsze = null, podDysza = null, d2 = ZASIEG ** 2;
    for (const p of this.pola) {
      if (!najstarsze || p.do < najstarsze.do) najstarsze = p;
      if (!dysza && p.trafienie < t - 0.4 && (!podDysza || p.do < podDysza.do)) podDysza = p;
      if (p.do <= t) continue;
      const d = (x - p.o.x) ** 2 + (y - p.o.y) ** 2 + (z - p.o.z) ** 2;
      if (d < d2) { cel = p; d2 = d; }
    }
    if (!cel) {
      // Ciąg odnawia pole co krok. Nawet przy wszystkich czynnych dyszach pozostaw miejsce na trafienie.
      cel = najstarsze.do > t + ZYCIE - 0.4 ? podDysza : najstarsze;
      if (!cel) { this.stat.pominiete++; return false; }
      cel.o.set(x, y, z);
      const pion = this.v.copy(cel.o).normalize();
      cel.a.crossVectors(Math.abs(pion.z) > 0.95 ? osY : osZ, pion).normalize();
      cel.b.crossVectors(pion, cel.a);
      cel.nowe = true; cel.n = 0; cel.trafienie = -Infinity;
    }
    const q = this.v.set(x, y, z).sub(cel.o), u = q.dot(cel.a), v = q.dot(cel.b);
    cel.do = t + ZYCIE;
    if (!dysza) cel.trafienie = t;
    // Impulsy z kilku pakietów fizyki przed jednym rysunkiem. Bliskie trafienia wzmacniają wspólny krąg.
    for (let i = 0; i < cel.n; i++) {
      const a = cel.impulsy[i];
      if ((a.x - u) ** 2 + (a.y - v) ** 2 < 0.04 * r * r) {
        a.w = Math.min(0.55, a.w + sila);
        a.z = Math.min(a.z, 1 / (r * r));
        return true;
      }
    }
    if (cel.n === IMPULSY) { this.stat.pominiete++; return false; }
    cel.impulsy[cel.n++].set(u, v, 1 / (r * r), sila);
    return true;
  }

  strzal(x, y, z, r, moc, t) {
    if (this.impuls(x, y, z, Math.min(43, 7 + r * 0.36), (0.18 + Math.min(0.21, r * 0.005)) * moc, t)) this.stat.strzaly++;
  }
  odlamek(x, y, z, rozmiar, v, t) {
    const r = Math.min(23, 5 + rozmiar * 0.37);
    if (this.impuls(x, y, z, r, Math.min(0.35, 0.055 * Math.sqrt(v * r / 100)), t)) this.stat.odlamki++;
  }

  // Ciąg działa w każdym kroku fal, także gdy w jednej klatce obrazu mieści się kilka kroków.
  _dysze(t) {
    const s = this.strugi;
    if (!s) return;
    for (let i = 0; i < s.cele.length; i++) {
      const p = s.cele[i], typ = s.rodzaj[i];
      if (!(p.w > 0 && typ.x > 0 && typ.w > 0)) continue;
      // Stały nacisk zostawia zagłębienie. Pierścienie niesie zmiana tego nacisku,
      // w rytmie zależnym od średnicy strugi i prędkości fali na danej planecie.
      const r = Math.max(14, Math.min(36, typ.w * 1.45));
      const faza = t * Math.sqrt(this.k.g * 130) * 4.2 / r + i * 2.3;
      const puls = Math.max(0, Math.sin(faza + 0.55 * Math.sin(t * 3.2 + i)));
      const sila = (0.008 + 0.094 * puls ** 6) * Math.sqrt(Math.min(1, p.w)) * (20 / r);
      if (this.impuls(p.x, p.y, p.z, r, sila, t, true)) this.stat.dysze++;
    }
  }

  klatka(t, teren, k, strugi) {
    if (!this.wl) return;
    if (t < this.t - 0.5) this.reset();
    this.t = t; this.teren = teren; this.k = k; this.strugi = strugi;
  }

  krok(renderer) {
    if (!this.teren) return;
    const { gpu, kod, t, teren, k, D, v } = this;
    this.teren = null;
    const tick = Math.floor(t * HZ + 1e-6);
    const ile = Number.isFinite(this.tick) ? Math.min(MAKS_KROKOW, Math.max(0, tick - this.tick)) : 1;
    this.tick = tick;
    // Dwa podkroki na klatkę symulacji. Powrót do A utrzymuje stałe wiązanie w materiale.
    gpu.c2.value = Math.min(0.4, k.g * 130 / (2 * HZ * OCZKO) ** 2);
    for (let j = ile - 1; j >= 0; j--) {
      const teraz = t - j / HZ;
      this._dysze(teraz);
      let n = 0;
      for (let i = 0; i < POLA; i++) {
        const p = this.pola[i];
        if (p.do <= teraz) continue;
        gpu.praca[n].set(i, p.n, Number(p.nowe), 0);
        for (let a = 0; a < p.n; a++) gpu.zrodla[n * IMPULSY + a].copy(p.impulsy[a]);
        p.nowe = false; p.n = 0; n++;
      }
      if (!n) continue;
      gpu.ziarno.value = (tick - j) >>> 0;
      renderer.compute(gpu.kroki, n * BOK * BOK);
      this.stat.kroki++;
    }
    let n = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < POLA; i++) {
      const p = this.pola[i];
      if (p.nowe || p.do <= t) continue;
      if (!n) D.makeRotationFromQuaternion(teren.quaternion).transpose();
      // Duże przesunięcie tylko tutaj, przed konwersją na float32.
      v.set(p.o.x - (teren.position.x - k.x), p.o.y - (teren.position.y + k.y), p.o.z - teren.position.z).applyMatrix4(D);
      x0 = Math.min(x0, v.x); y0 = Math.min(y0, v.y); x1 = Math.max(x1, v.x); y1 = Math.max(y1, v.y);
      const a = 3 * n++;
      kod.ramy[a].set(v.x, v.y, v.z, i);
      v.copy(p.a).applyMatrix4(D);
      kod.ramy[a + 1].set(v.x, v.y, v.z, Math.min(1, p.do - t));
      v.copy(p.b).applyMatrix4(D);
      kod.ramy[a + 2].set(v.x, v.y, v.z, 0);
    }
    const zapas = BOK * OCZKO * 0.72;
    if (n) kod.zakres.set(x0 - zapas, y0 - zapas, x1 + zapas, y1 + zapas);
    this.stat.pola = n;
    kod.ile.value = this.widoczne ? n : 0;
  }
}
