// ============================================================
// NOWA GRA — W CZYM WIDAĆ ŚWIATŁO (moduł czysty). Snop w próżni ledwie widać, w powietrzu planety, w kanale ringu i w dymie bitwy świeci
// wyraźnie. Ten moduł tylko mówi, gdzie jak gęsto (0…1); jaśniejszy snop robi z tego obraz (`wej.osrodek` w `styk.js`).
//
// DYM: kłęby po rakietach i po śmierci okrętu, najwyżej `MAX_KUL` naraz. Kłąb płynie z prędkością miejsca, w którym powstał, rośnie i rzednie;
// następny wybuch obok dokłada się do istniejącego. To, co widać (gęstość, promień), dochodzi do celu płynnie, więc seria rakiet w jedno
// miejsce nie kasuje dymu, który już tam jest.
// ============================================================
import { MAX_KUL } from '../../3d/swiatlaOkretow/styk.js';
import { powietrzeCiala } from '../../game/planeta21/powietrzeCial.js';

export const OSRODEK = Object.freeze({
  kanal: 0.2, zapasKanalu: 1400, sufitKanalu: 2700, dnoKanalu: -2250,
  pylPasa: Object.freeze([0.03, 0.09]),   // pole pasa asteroid (skupisko + obrzeże), od którego za gracza świeci para pasa: powrót, wejście
  poBitwie: 0.04,                         // resztki dymu wszędzie, gdy kłębów jest dużo
  powietrzePelne: 1.0,                    // [kg/m³] taka gęstość to pełna gęstość snopu
  narasta: 0.25,                          // [s] od zera do pełnej gęstości
  rakieta: Object.freeze({ r: 170, gestosc: 0.35, trwa: 7 }), smierc: Object.freeze({ r: 0.75, gestosc: 0.6, trwa: 45 })
});
const pas = (od, pol, zapas) => { const t = Math.max(0, Math.min(1, (pol + zapas - Math.abs(od)) / zapas)); return t * t * (3 - 2 * t); };

/** Gęstość w kanale ringu w punkcie (x, y, z) SCENY. `K` = { x, y (środek ringu), r (oś kanału), pol (połowa szerokości) }. */
export function gestoscKanalu(K, x, y, z) {
  if (!K || z > OSRODEK.sufitKanalu || z < OSRODEK.dnoKanalu) return 0;
  const dx = x - K.x, dy = y - K.y;
  return OSRODEK.kanal * pas(Math.sqrt(dx * dx + dy * dy) - K.r, K.pol, OSRODEK.zapasKanalu);
}

const _makro = { weight: 0, gap: 1, cluster: 0, rim: 0, depth: 0, density: 0, ice: 0, region: null, hole: 1, gas: 0 };
/**
 * Czy gracz w (x, y) świata gry jest w gęstym pyle pasa. `pole` — `beltWorld.field`, `byl` — poprzednia odpowiedź. Sam region pasa nie
 * wystarcza: rzadkie skały bliskie Ziemi budzą pas także nad ringiem, a pyłu tam nie ma.
 */
export function wPylePasa(pole, x, y, byl = false) {
  if (!pole || typeof pole.sampleMacro !== 'function') return false;
  const m = pole.sampleMacro(x, y, _makro);
  return m.cluster + m.rim > OSRODEK.pylPasa[byl ? 0 : 1];
}

const _a = { temp: 0, rho: 0, cis: 0, dzwiek: 0 }, _b = { temp: 0, rho: 0, cis: 0, dzwiek: 0 };
/**
 * Powietrze ciała `k` wokół wysokości `h` [m] jako wykładniczy profil do `out` { x, y, z, R, h, gestosc } (SCENA). Poziom odniesienia
 * stoi na wysokości okrętu, więc profil zgadza się dokładnie tam, gdzie świeci. null — próżnia.
 */
export function powietrzeCialaDoSnopu(k, h, out) {
  if (!k || !Number.isFinite(h)) return null;
  powietrzeCiala(k, h, _a); powietrzeCiala(k, h + 1500, _b);
  if (!(_a.rho > 1e-4)) return null;
  const spadek = Math.log(_a.rho / Math.max(_b.rho, 1e-9));
  out.x = k.x; out.y = -k.y; out.z = 0; out.R = k.R + h; out.h = 1500 / Math.max(0.02, spadek); out.gestosc = Math.min(1, _a.rho / OSRODEK.powietrzePelne);
  return out;
}

export class OsrodekGry {
  /** `wej` — `wej.osrodek` modułu świateł. */
  constructor(wej) {
    this.wej = wej;
    this._pow = { x: 0, y: 0, z: 0, R: 0, h: 1, gestosc: 0 };
    this.klab = Array.from({ length: MAX_KUL }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r0: 0, g0: 0, t: 0, trwa: 0, r: 0, g: 0 }));
    wej.kule = Array.from({ length: MAX_KUL }, () => ({ x: 0, y: 0, z: 0, r: 0, gestosc: 0 }));
    wej.n = 0; wej.tlo = 0; wej.powietrze = null;
  }
  wyczysc() { for (const k of this.klab) k.trwa = 0; this.wej.n = 0; }

  _teraz(k) { return k.trwa > 0 ? k.g0 * (1 - k.t / k.trwa) ** 1.5 : 0; }

  /** Nowy kłąb w (x, y, z) SCENY z prędkością (vx, vy, vz). `sila` skaluje promień. */
  dym(x, y, z, vx, vy, vz, r, gestosc, trwa) {
    let slabe = null, naj = Infinity;
    for (const k of this.klab) {
      const g = this._teraz(k);
      if (g > 0 && (k.x - x) ** 2 + (k.y - y) ** 2 + (k.z - z) ** 2 < (0.6 * Math.max(k.r0, r)) ** 2) {
        // wybuch obok: ten sam dym gęstnieje i żyje dłużej
        k.g0 = Math.min(0.9, g + 0.5 * gestosc); k.r0 = Math.max(k.r0, r); k.trwa = Math.max(k.trwa - k.t, trwa); k.t = 0;
        return k;
      }
      const w = g * k.r0;
      if (w < naj) { naj = w; slabe = k; }
    }
    if (naj > gestosc * r) return null;     // pełno, a wszystkie większe
    Object.assign(slabe, { x, y, z, vx, vy, vz, r0: r, g0: gestosc, t: 0, trwa, r: 0.6 * r, g: 0 });
    return slabe;
  }

  /** Klatka: `dt` [s] gry, `kanal` — gęstość w kanale ringu, `cialo` i `h` — planeta pod okrętem i wysokość [m]. */
  klatka(dt, kanal = 0, cialo = null, h = 0) {
    const W = this.wej;
    let n = 0, suma = 0;
    for (const k of this.klab) {
      if (!(k.trwa > 0)) continue;
      k.t += dt;
      if (k.t >= k.trwa) { k.trwa = 0; continue; }
      k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt;
      // nowa porcja narasta w ćwierć sekundy na tym, co już jest, potem kłąb rośnie i rzednie; promień nigdy się nie cofa
      const cel = this._teraz(k), q = W.kule[n++];
      k.g = Math.min(cel, k.g + k.g0 * dt / OSRODEK.narasta);
      k.r = Math.max(k.r, k.r0 * (0.6 + 0.9 * Math.sqrt(k.t / k.trwa)));
      q.x = k.x; q.y = k.y; q.z = k.z; q.r = k.r; q.gestosc = k.g;
      suma += k.g;
    }
    W.n = n;
    W.tlo = Math.min(1, kanal + OSRODEK.poBitwie * Math.min(1, suma));
    W.powietrze = cialo ? powietrzeCialaDoSnopu(cialo, h, this._pow) : null;
  }
}
