// Bryły hologramu celu: kolejka modeli do wątku `bryla.worker.js`, po jednym. Model trafia tu, gdy jego okręt pojawia się w świecie (przy ładowaniu
// albo z wezwania i bitwy testowej), więc przy naciśnięciu T bryła już jest. Kopia siatki trafień dla wątku kosztuje stronę 4–12 ms, dlatego
// w grze (`naRaty`) pozycje i trójkąty idą w osobnych klatkach.
import { podpisModelu } from '../okretySzkielet/lod.js';

const klatka = () => new Promise((ok) => setTimeout(ok, 30));

export class BrylyHologramow {
  /** o: { adres(klucz, poziom) → URL pliku LOD, objMat, blad(tekst) } */
  constructor(o) {
    this.o = o; this.naRaty = false;
    this.gotowe = new Map();                                 // klucz modelu → bryła albo null (nie da się policzyć)
    this.kolejka = []; this.w = null; this.biegnie = null; this.stat = { ms: {}, bajty: 0 };
  }

  /** Bryła modelu, undefined — jeszcze się liczy (albo nikt o nią nie prosił), null — brak plików. */
  bryla(klucz) { return this.gotowe.get(klucz); }

  /** Prośba o bryłę modelu; `pilne` — przed innymi (gracz już namierzył ten okręt). */
  zamow(d, pilne = false) {
    if (this.gotowe.has(d.klucz) || this.biegnie === d.klucz) return;
    const i = this.kolejka.findIndex((q) => q.klucz === d.klucz);
    if (i >= 0) { if (pilne && i) this.kolejka.unshift(...this.kolejka.splice(i, 1)); } else if (pilne) this.kolejka.unshift(d); else this.kolejka.push(d);
    if (!this.biegnie) this._nastepny();
  }

  async _nastepny() {
    const d = this.kolejka.shift();
    if (!d) return;
    const klucz = this.biegnie = d.klucz, t0 = performance.now();
    let bryla = null;
    try { bryla = await this._policz(d); } catch (e) { this.o.blad?.(`${klucz}: ${e?.message || e}`); }
    this.gotowe.set(klucz, bryla); this.biegnie = null;
    if (bryla) { this.stat.ms[klucz] = Math.round(performance.now() - t0); for (const T of [bryla.pos, bryla.nor, bryla.info, bryla.idx, bryla.linie.pos, bryla.linie.nr]) this.stat.bajty += T.byteLength; }
    this._nastepny();
  }

  async _policz(d) {
    const z = d.glb.trafienia.zagiete;
    if (this.naRaty) await klatka();
    const pos = z.pos.slice();
    if (this.naRaty) await klatka();
    const tri = z.tri.slice(), triStart = z.triStart.slice();
    if (!this.w) this.w = new Worker(new URL('./bryla.worker.js', import.meta.url), { type: 'module', name: 'hologram-celu' });
    return new Promise((ok, nie) => {
      this.w.onmessage = ({ data }) => (data.bryla ? ok(data.bryla) : nie(new Error(data.blad)));
      this.w.onerror = (e) => { this.w.terminate(); this.w = null; nie(new Error(e.message || 'wątek hologramu nie wstał')); };
      this.w.postMessage({ id: d.klucz, lod: [this.o.adres(d.klucz, 1), this.o.adres(d.klucz, 2)], podpis: podpisModelu(d), objMat: this.o.objMat, n: d.M.n, typ: d.M.typ.slice(), oczko: d.oczko, pos, tri, triStart },
        [pos.buffer, tri.buffer, triStart.buffer]);
    });
  }
}
