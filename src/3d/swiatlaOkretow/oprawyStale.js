// ============================================================
// OPRAWY NIERUCHOME: reflektory ringu, portu, stoczni. Ten sam rekord, więc ta sama plama, snop i soczewka co na okrętach.
//
//   const id = swiatla.oprawy.dodaj({ x, y, z, dx, dy, dz, kat, zasieg, moc, barwa: [r, g, b], grupa });
//   swiatla.oprawy.moc('brama', 0…1);  swiatla.oprawy.usun(id);  swiatla.oprawy.wyczysc();
//
// Położenie w SCENIE (X = x gry, Y = −y gry, Z w górę), dx dy dz — oś, `kat` — pełny kąt stożka [°], `zasieg` [j.], `moc` względem
// reflektora okrętu (1 = tyle samo), `barwa` liniowa. Do wyboru: `tylkoSnop` — sam snop i szkło, gdy materiał już liczy to światło
// (inaczej ściana dostałaby je dwa razy), `cien` — okręty rzucają w nim cień (domyślnie tak), `szklo` — promień szkła [j.],
// `obudowa` — dorysuj lampę (ring ma własne). Na klatkę idzie najwyżej `naKlatke` opraw najbliższych oka. Oprawa, która wypada z listy
// albo na nią wchodzi, robi to w `przejscie` sekund, a reszta świeci pełną mocą.
// ============================================================
import { CIEN, POLE, RODZAJ } from './styk.js';
import { krokObwiedni, krokWagi } from './zachowanie.js';

export const STALE = Object.freeze({ naKlatke: 64, gasnace: 16, gaszenie: 0.5, przejscie: 0.4, I: 14, J: 0.6, sigma: 0.27, rdzen: 0.82, dlugoscSnopu: 0.9 });

export class OprawyStale {
  constructor() {
    this.lista = [];
    this.grupy = new Map();
    this._nr = 0;
    this._d = new Float64Array(STALE.naKlatke); this._i = new Int32Array(STALE.naKlatke); this._klatka = 0;
  }

  dodaj(o) {
    const l = Math.sqrt(o.dx * o.dx + o.dy * o.dy + o.dz * o.dz);
    if (!(l > 0) || !(o.zasieg > 0) || !Number.isFinite(o.x + o.y + o.z + l)) throw new Error('oprawa: potrzebne położenie, oś i zasięg');
    const ax = o.dx / l, ay = o.dy / l, az = o.dz / l, pion = Math.abs(az) > 0.95, barwa = o.barwa || [1, 1, 1], naj = Math.max(barwa[0], barwa[1], barwa[2], 1e-6);
    // „góra” prostopadła do osi: pion świata, a przy osi pionowej — oś X
    const k = pion ? ax : az;
    let gx = (pion ? 1 : 0) - k * ax, gy = -k * ay, gz = (pion ? 0 : 1) - k * az;
    const g = Math.sqrt(gx * gx + gy * gy + gz * gz); gx /= g; gy /= g; gz /= g;
    const nazwa = o.grupa || '';
    let grupa = this.grupy.get(nazwa);
    if (!grupa) this.grupy.set(nazwa, grupa = { cel: 1, moc: 1 });
    const id = ++this._nr;
    this.lista.push({ id, grupa, x: o.x, y: o.y, z: o.z, ax, ay, az, gx, gy, gz, tg: Math.tan(Math.min(80, Math.max(1, (o.kat || 20) / 2)) * Math.PI / 180), R: o.zasieg, moc: o.moc ?? 1,
      r: barwa[0] / naj, g: barwa[1] / naj, b: barwa[2] / naj, snop: !!o.tylkoSnop, cien: o.cien !== false, szklo: o.szklo || Math.min(4, Math.max(1, o.zasieg / 500)), obudowa: !!o.obudowa, waga: 1, klatka: -1 });
    return id;
  }
  usun(id) { const i = this.lista.findIndex((o) => o.id === id); if (i >= 0) this.lista.splice(i, 1); return i >= 0; }
  /** Cel mocy grupy 0…1; dochodzi do niego w pół sekundy. */
  moc(grupa, m) { const g = this.grupy.get(grupa || ''); if (g) g.cel = Math.min(1, Math.max(0, m)); return !!g; }
  wyczysc() { this.lista.length = 0; this.grupy.clear(); }

  krok(dt) { for (const g of this.grupy.values()) g.moc = krokObwiedni(g.moc, g.cel, STALE.gaszenie / 3, dt); }

  /** Rekordy najbliższych opraw. `sciana(D, o)` dopisuje ścianę, w którą świeci. Zwraca ile. */
  zapisz(L, oko, skala, sciana, dt = 0) {
    const A = this.lista, d = this._d, I = this._i, max = STALE.naKlatke, nr = ++this._klatka;
    let n = 0;
    for (let i = 0; i < A.length; i++) {
      const o = A[i];
      if (!(o.moc * o.grupa.moc > 0.002)) continue;
      const x = o.x - oko[12], y = o.y - oko[13], z = o.z - oko[14], q = (x * x + y * y + z * z) * (o.waga > 0.5 ? 0.9 : 1);     // kto już świeci, ustępuje dopiero wyraźnie bliższej
      if (n >= max && q >= d[max - 1]) continue;
      let k = Math.min(n, max - 1);
      while (k > 0 && d[k - 1] > q) { d[k] = d[k - 1]; I[k] = I[k - 1]; k--; }
      d[k] = q; I[k] = i;
      if (n < max) n++;
    }
    for (let k = 0; k < n; k++) A[I[k]].klatka = nr;
    let ile = 0;
    for (let k = 0; k < n; k++) { const o = A[I[k]]; o.waga = krokWagi(o.waga, 1, dt, STALE.przejscie); if (this._rekord(L, o, oko, skala, sciana)) ile++; }
    // te, które właśnie wypadły z listy, dogasają; gdy wypada ich naraz bardzo dużo (skok kamery), reszta znika od razu
    let gasnie = 0;
    for (let i = 0; i < A.length; i++) {
      const o = A[i];
      if (o.klatka === nr || !(o.waga > 0)) continue;
      o.waga = gasnie < STALE.gasnace ? krokWagi(o.waga, 0, dt, STALE.przejscie) : 0;
      if (o.waga > 0) { gasnie++; if (this._rekord(L, o, oko, skala, sciana)) ile++; }
    }
    return ile;
  }

  _rekord(L, o, oko, skala, sciana) {
    const m = o.moc * o.grupa.moc * o.waga, D = L.dane;
    if (!(m > 0.002)) return false;
    const b = L.nowy();
    if (b < 0) return false;
    const x = o.x - oko[12], y = o.y - oko[13], z = o.z - oko[14], r = Math.sqrt(x * x + y * y + z * z);
    D[b + POLE.X] = o.x; D[b + POLE.Y] = o.y; D[b + POLE.Z] = o.z;
    D[b + POLE.AX] = o.ax; D[b + POLE.AY] = o.ay; D[b + POLE.AZ] = o.az; D[b + POLE.GX] = o.gx; D[b + POLE.GY] = o.gy; D[b + POLE.GZ] = o.gz;
    D[b + POLE.TB] = o.tg; D[b + POLE.TG] = o.tg; D[b + POLE.SZKLO] = o.szklo; D[b + POLE.R] = o.R;
    D[b + POLE.CR] = o.r; D[b + POLE.CG] = o.g; D[b + POLE.CB] = o.b;
    D[b + POLE.I] = o.snop ? 0 : STALE.I * m; D[b + POLE.J] = STALE.J * m; D[b + POLE.S] = m;
    D[b + POLE.RODZAJ] = RODZAJ.OPRAWA; D[b + POLE.CIEN] = o.cien ? CIEN.MALY : CIEN.BRAK;
    D[b + POLE.SIGMA] = STALE.sigma; D[b + POLE.RDZEN] = STALE.rdzen; D[b + POLE.SNOP] = STALE.dlugoscSnopu; D[b + POLE.OSIOWO] = 10; D[b + POLE.BOKIEM] = 1.4;
    D[b + POLE.BRYLA] = o.obudowa ? 1 : 0; D[b + POLE.ZAR] = Math.min(1, m); D[b + POLE.PX] = o.R * skala / Math.max(r, 1); D[b + POLE.ID] = 1e7 + o.id;
    sciana(D, b);
    return true;
  }
}
