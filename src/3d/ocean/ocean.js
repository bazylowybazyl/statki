// Jedna symulacja na grę. Nieaktywna planeta nie ustawia jej parametrów.
import { Vector2, Vector3 } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { CASCADE_SIZES, STANY_MORZA } from './params.js';
import { symulacjaOceanu } from './symulacja.js';
import { oddajKopieCpu } from '../tsl/kopiaCpu.js';

// Stałe osie w układzie planety. Inny rzut dla każdego pasma,
// żeby przy skróceniu jednego z nich pozostałe nie układały się w linie.
export const OSIE = [
  [[Math.sqrt(0.75), 0, 0.5], [0, 1, 0]],
  [[0.6, 0.8, 0], [-0.48, 0.36, 0.8]],
  [[0.48, 0.64, -0.6], [0.36, 0.48, 0.8]]
];
const rzut = (s, o) => s.x * o[0] + s.y * o[1] + s.z * o[2];
const faza = (d, l) => d / l - Math.floor(d / l);
const zasieg = (h, od, doH) => {
  const t = Math.min(1, Math.max(0, (h - od) / (doH - od)));
  return 1 - t * t * (3 - 2 * t);
};

export class Ocean {
  constructor(core) {
    const gpu = this.gpu = symulacjaOceanu();
    this.kod = { mapa: gpu.mapa, wl: uniform(1), wagi: uniform(new Vector3()),
      fazy: CASCADE_SIZES.map(() => uniform(new Vector2())) };
    this.kroki = 0;
    this.stan = STANY_MORZA.fft;
    this.przelicz = false;
    this.reset();
    core.addFxStep({ name: 'Ocean FFT',
      warm: ({ renderer }) => {
        renderer.compute(gpu.rozgrzewka);
        this.przelicz = false;
        oddajKopieCpu(renderer, gpu.bufory);
      },
      update: ({ renderer }) => this.krok(renderer) });
  }

  reset() {
    this.t = this.poprz = NaN;
    this.kaskady = this.ile = 0;
    this.kod.wagi.value.set(0, 0, 0);
  }

  ustaw(tryb) {
    const wl = tryb !== 'dawny';
    this.kod.wl.value = Number(wl);
    if (!wl) { this.reset(); return; }
    const stan = STANY_MORZA[tryb];
    if (stan !== this.stan) {
      this.reset();
      this.stan = stan;
      this.gpu.ustaw(stan);
      this.przelicz = true;
    }
  }

  klatka(s, wys, czas, g) {
    if (!this.kod.wl.value) return;
    const w = this.kod.wagi.value;
    w.set(zasieg(wys, 3200, 6000), zasieg(wys, 750, 1500), zasieg(wys, 110, 340));
    this.ile = w.z ? 3 : w.y ? 2 : w.x ? 1 : 0;
    if (!this.ile) { this.reset(); return; }
    // Pozycja gruntu ma miliony metrów. Usuwamy pełne okresy przed wysyłką f32.
    for (let i = 0; i < this.ile; i++) {
      const L = CASCADE_SIZES[i], o = OSIE[i];
      this.kod.fazy[i].value.set(faza(rzut(s, o[0]), L), faza(rzut(s, o[1]), L));
    }
    this.t = czas * Math.sqrt(g / 9.81);
  }

  krok(renderer) {
    const t = this.t;
    if (!Number.isFinite(t)) return;
    this.t = NaN;
    if (t === this.poprz && this.kaskady === this.ile) return;
    const gpu = this.gpu, dt = t - this.poprz;
    gpu.czas.value = t;
    // Po zejściu niżej czyść tylko nowo włączane warstwy piany.
    const z = dt >= 0 ? Math.exp(-dt * this.stan.zanik) : 0;
    gpu.zanik.value.set(z, this.kaskady >= 2 ? z : 0, this.kaskady >= 3 ? z : 0);
    gpu.zakres(this.ile);
    renderer.compute(this.przelicz ? gpu.rozgrzewka : gpu.kroki);
    this.przelicz = false;
    this.poprz = t;
    this.kaskady = this.ile;
    this.kroki++;
  }
}
